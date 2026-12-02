import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, parse } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const repository = fileURLToPath(new URL("../", import.meta.url));
const scripts = "skills/affinity-mcp/scripts";
const cli = join(repository, scripts, "affinity-mcp-smoke.mjs");
const codexManifest = ".codex-plugin/plugin.json";
const sharedManifest = ".claude-plugin/plugin.json";
const sharedConfig = ".mcp.json";

function installedPlugin(t) {
  const workspace = mkdtempSync(join(tmpdir(), "affinity-mcp-test-smoke-"));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const root = join(workspace, "Plugin 中文 $1");
  for (const file of [codexManifest, sharedManifest, sharedConfig]) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    copyFileSync(join(repository, file), join(root, file));
  }
  function run(config, pluginRoot = root) {
    return spawnSync(process.execPath, [cli, "--plugin-root", pluginRoot, "--config", config], {
      cwd: workspace, encoding: "utf8", timeout: 10000, windowsHide: true,
    });
  }
  function configure(config, update) {
    const file = join(root, config === "codex" ? codexManifest : sharedConfig);
    const data = JSON.parse(readFileSync(file, "utf8"));
    update(data.mcpServers["affinity-by-canva"]);
    writeFileSync(file, JSON.stringify(data));
  }
  return { root, workspace, run, configure };
}

function expectFailure(result, message) {
  assert.ifError(result.error);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr.trimEnd(), "FAIL " + message);
}

// The installed child only speaks stdio. The caller controls its reply and EOF behavior.
function installProxy(root, {
  text = "JavaScript SDK for the Affinity application require('/document') console.log()",
  isError, fallback = false, afterPreamble = "", onClose = "", throughPreambleBytes = 0,
} = {}) {
  const { name, version } = JSON.parse(readFileSync(join(root, codexManifest), "utf8"));
  const replies = {
    initialize: { protocolVersion: "2025-11-25", serverInfo: { name, version } },
    "tools/list": { tools: [{ name: "read_sdk_documentation_topic" }] },
    "tools/call": { content: [{ type: "text", text }], isError },
  };
  mkdirSync(join(root, scripts), { recursive: true });
  writeFileSync(join(root, scripts, "affinity-mcp-proxy.mjs"), `
    import { createInterface } from "node:readline";
    const replies = ${JSON.stringify(replies)};
    let sentBytes = 0;
    for await (const line of createInterface({ input: process.stdin })) {
      const { id, method } = JSON.parse(line);
      if (id === undefined) continue;
      if (method === "tools/list" && ${fallback}) console.error("Affinity discovery unavailable; using fallback tools:");
      let reply = JSON.stringify({ jsonrpc: "2.0", id, result: replies[method] });
      if (method === "tools/list" && ${throughPreambleBytes}) {
        const lastReply = JSON.stringify({ jsonrpc: "2.0", id: id + 1, result: replies["tools/call"] });
        reply = reply.padEnd(${throughPreambleBytes} - sentBytes - Buffer.byteLength(lastReply) - 2);
      }
      sentBytes += Buffer.byteLength(reply) + 1;
      process.stdout.write(reply + "\\n" + (method === "tools/call" ? ${JSON.stringify(afterPreamble)} : ""));
    }
    ${onClose}
  `);
}

for (const [file, config] of [[codexManifest, "codex"], [sharedManifest, "shared"], [sharedConfig, "shared"]]) {
  test(`connection CLI identifies a null ${file}`, t => {
    const { root, run } = installedPlugin(t);
    writeFileSync(join(root, file), "null");
    expectFailure(run(config), `configuration: Expected a JSON object in ${file}`);
  });
}

for (const config of ["codex", "shared"]) {
  test(`connection CLI checks the preamble error flag for ${config}`, t => {
    const { root, run } = installedPlugin(t);
    for (const isError of ["true", "false", 0, 1, null, ["private-example"], { note: "private-example" }]) {
      installProxy(root, { isError });
      expectFailure(run(config), "tools/call: Invalid preamble isError flag");
    }
    for (const isError of [undefined, false]) {
      installProxy(root, { isError });
      const result = run(config);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(JSON.parse(result.stdout).status, "PASS");
      installProxy(root, { isError, text: "" });
      expectFailure(run(config), "tools/call: Empty or unrecognized SDK preamble");
    }
  });

  test(`connection CLI redacts missing installation paths for ${config}`, t => {
    const { root, run } = installedPlugin(t);
    expectFailure(run(config, join(root, "missing")), "configuration: Cannot resolve plugin root (ENOENT)");
    expectFailure(run(config), "configuration: Cannot read proxy script (ENOENT)");
    if (process.platform !== "win32") {
      expectFailure(run(config, root + "/missing/.."), "configuration: Cannot resolve plugin root (ENOENT)");
    }
  });

  test(`connection CLI attributes failures after the preamble for ${config}`, t => {
    const { root, run } = installedPlugin(t);
    installProxy(root, { onClose: "process.exitCode = 3;" });
    expectFailure(run(config), "cleanup: Proxy exited unsuccessfully");
    installProxy(root, { onClose: "process.stdout.write('{');" });
    expectFailure(run(config), "cleanup: Incomplete proxy output after close");
    installProxy(root, { text: "", onClose: "process.exitCode = 3;" });
    expectFailure(run(config), "tools/call: Empty or unrecognized SDK preamble");
  });

  test(`discovery fallback takes priority over cleanup for ${config}`, t => {
    const { root, run } = installedPlugin(t);
    const diagnostic = "Discovery used fallback tools; online discovery was not verified";
    for (const onClose of ["process.exitCode = 3;", "process.stdout.write('{');"]) {
      installProxy(root, { fallback: true, onClose });
      expectFailure(run(config), "tools/list: " + diagnostic);
    }
    installProxy(root, { fallback: true, text: "", onClose: "process.exitCode = 3;" });
    expectFailure(run(config), "tools/call: Empty or unrecognized SDK preamble (" + diagnostic + ")");
  });

  test(`extra lines after a valid preamble belong to cleanup for ${config}`, t => {
    const { root, run } = installedPlugin(t);
    for (const extraLine of ["bad JSON\n", '{"jsonrpc":"2.0","id":3,"result":{}}\n']) {
      installProxy(root, { afterPreamble: extraLine });
      expectFailure(run(config), "cleanup: Invalid or unexpected proxy output");
      installProxy(root, { onClose: `process.stdout.write(${JSON.stringify(extraLine)});` });
      expectFailure(run(config), "cleanup: Invalid or unexpected proxy output");
    }
    installProxy(root, { text: "", afterPreamble: "bad JSON\n" });
    expectFailure(run(config), "tools/call: Empty or unrecognized SDK preamble");
  });

  test(`the output limit attributes the first excess byte for ${config}`, t => {
    const { root, run } = installedPlugin(t);
    const limit = 8 * 1024 * 1024;
    installProxy(root, { throughPreambleBytes: limit });
    assert.equal(run(config).status, 0);
    for (const extra of [{ afterPreamble: "{}\n" }, { onClose: "console.log('{}');" }]) {
      installProxy(root, { throughPreambleBytes: limit, ...extra });
      expectFailure(run(config), "cleanup: Proxy output exceeded the check limit");
    }
    installProxy(root, { throughPreambleBytes: limit + 1 });
    expectFailure(run(config), "tools/call: Proxy output exceeded the check limit");
  });

  test(`proxy path casing follows the installation filesystem for ${config}`, t => {
    const { root, run, configure } = installedPlugin(t);
    const alternateRoot = join(dirname(realpathSync.native(root)), "PLUGIN 中文 $1");
    const proxy = join(scripts, "affinity-mcp-proxy.mjs");
    const sharesDirectory = existsSync(alternateRoot);
    if (!sharesDirectory) mkdirSync(alternateRoot);
    configure(config, launch => { launch.args = [join(alternateRoot, proxy)]; });
    installProxy(root);
    if (sharesDirectory) {
      assert.equal(run(config, alternateRoot).status, 0);
      const alternateScript = join(alternateRoot, scripts.toUpperCase(), "AFFINITY-MCP-PROXY.mjs");
      if (existsSync(alternateScript)) {
        configure(config, launch => { launch.args = [alternateScript]; });
        assert.equal(run(config, alternateRoot).status, 0);
      }
      rmSync(join(root, proxy));
      expectFailure(run(config, alternateRoot), "configuration: Cannot read proxy script (ENOENT)");
      configure(config, launch => { launch.args = [join(alternateRoot, proxy)]; });
      expectFailure(run(config, alternateRoot), "configuration: Cannot read proxy script (ENOENT)");
    } else {
      mkdirSync(dirname(join(alternateRoot, proxy)), { recursive: true });
      copyFileSync(join(root, proxy), join(alternateRoot, proxy));
      expectFailure(run(config), "configuration: Unsupported proxy path");
    }
    configure(config, launch => { launch.args = [join(dirname(root), "other-plugin", proxy)]; });
    expectFailure(run(config), "configuration: Unsupported proxy path");
  });
}

test("connection CLI resolves the selected host's launcher from a separate work directory", t => {
  const { root, workspace, run, configure } = installedPlugin(t);
  const relative = scripts + "/affinity-mcp-proxy.mjs";
  function expectLaunch(config, expectedCwd) {
    installProxy(root, { onClose: `if (process.cwd() !== ${JSON.stringify(realpathSync(expectedCwd))}) process.exitCode = 3;` });
    const result = run(config);
    assert.ifError(result.error);
    assert.equal(result.stderr, "");
    assert.equal(result.status, 0);
    assert.equal(JSON.parse(result.stdout).status, "PASS");
  }

  expectLaunch("codex", root);
  expectLaunch("shared", workspace);
  configure("codex", launch => { launch.args = ["${CLAUDE_PLUGIN_ROOT}/" + relative]; });
  expectFailure(run("codex"), "configuration: Unknown launcher variable");
  configure("codex", launch => { launch.args = [relative]; delete launch.cwd; });
  expectFailure(run("codex"), "configuration: Relative proxy path requires a Codex plugin root cwd");
  configure("codex", launch => { launch.args = [join(realpathSync(root), relative)]; });
  expectLaunch("codex", workspace);

  configure("shared", launch => { launch.cwd = "."; });
  expectLaunch("shared", workspace);
  configure("shared", launch => { launch.cwd = root; });
  expectFailure(run("shared"), "configuration: Unsupported shared launcher cwd");
  configure("shared", launch => { delete launch.cwd; });
  configure("shared", launch => { launch.args = [relative]; });
  expectFailure(run("shared"), "configuration: Shared proxy path must be absolute after variable expansion");
});

test("Codex requires a traversable working directory before launching its relative script", t => {
  const { root, workspace, run } = installedPlugin(t);
  installProxy(root);
  const file = join(root, codexManifest);
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  manifest.mcpServers["affinity-by-canva"].cwd = "nested/..";
  writeFileSync(file, JSON.stringify(manifest));
  // POSIX traverses nested before ..; Windows may normalize .. before checking the directory.
  if (process.platform !== "win32") expectFailure(run("codex"), "configuration: Cannot resolve launcher cwd (ENOENT)");
  mkdirSync(join(root, "nested"));
  assert.equal(run("codex").status, 0);
  if (process.platform !== "win32") {
    const outside = join(workspace, "outside", "leaf");
    mkdirSync(outside, { recursive: true });
    symlinkSync(outside, join(root, "alias"), "dir");
    manifest.mcpServers["affinity-by-canva"].cwd = "alias/..";
    writeFileSync(file, JSON.stringify(manifest));
    expectFailure(run("codex"), "configuration: Only the plugin root cwd is supported");
  }
});

test("Windows launch paths distinguish a missing drive from an equivalent drive or directory spelling", { skip: process.platform !== "win32" }, t => {
  const { root, run } = installedPlugin(t);
  installProxy(root);
  const absolute = join(realpathSync(root), scripts, "affinity-mcp-proxy.mjs");
  const driveRelative = "\\" + absolute.slice(parse(absolute).root.length);
  for (const [config, file] of [["codex", codexManifest], ["shared", sharedConfig]]) {
    const manifest = JSON.parse(readFileSync(join(root, file), "utf8"));
    const launch = manifest.mcpServers["affinity-by-canva"];
    delete launch.cwd;
    launch.args = [driveRelative];
    writeFileSync(join(root, file), JSON.stringify(manifest));
    const message = config === "shared" ? "Shared proxy path must be absolute after variable expansion" :
      "Relative proxy path requires a Codex plugin root cwd";
    expectFailure(run(config), "configuration: " + message);
    const alternateRoot = join(dirname(realpathSync(root)), "PLUGIN 中文 $1");
    const alternate = join(alternateRoot, scripts, "affinity-mcp-proxy.mjs");
    if (existsSync(alternate)) {
      launch.args = [alternate];
      if (config === "codex") launch.cwd = alternateRoot;
      writeFileSync(join(root, file), JSON.stringify(manifest));
      assert.equal(run(config).status, 0);
    }
  }
});
