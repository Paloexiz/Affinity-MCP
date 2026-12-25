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
const antigravityManifest = ".antigravity-plugin/plugin.json";
const antigravityConfig = "mcp_config.json";

function installedPlugin(t) {
  const workspace = mkdtempSync(join(tmpdir(), "affinity-mcp-test-smoke-"));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const root = join(workspace, "Plugin 中文 $1");
  for (const file of [codexManifest, sharedManifest, sharedConfig, antigravityManifest, antigravityConfig]) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    copyFileSync(join(repository, file), join(root, file));
  }
  function run(config, pluginRoot = root) {
    return spawnSync(process.execPath, [cli, "--plugin-root", pluginRoot, "--config", config], {
      cwd: workspace, encoding: "utf8", timeout: 10000, windowsHide: true,
    });
  }
  function configure(config, update) {
    const file = join(root, config === "codex" ? codexManifest : config === "shared" ? sharedConfig : antigravityConfig);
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
  initializeMeta, toolPages = [[{ name: "read_sdk_documentation_topic" }]], verifyOnline = false,
} = {}) {
  const { name, version } = JSON.parse(readFileSync(join(root, codexManifest), "utf8"));
  const replies = {
    initialize: { protocolVersion: "2025-11-25", serverInfo: { name, version }, _meta: initializeMeta },
    "tools/call": { content: [{ type: "text", text }], isError },
  };
  mkdirSync(join(root, scripts), { recursive: true });
  writeFileSync(join(root, scripts, "affinity-mcp-proxy.mjs"), `
    import assert from "node:assert/strict";
    import { realpathSync } from "node:fs";
    import { createInterface } from "node:readline";
    const replies = ${JSON.stringify(replies)};
    const toolPages = ${JSON.stringify(toolPages)};
    let sentBytes = 0;
    for await (const line of createInterface({ input: process.stdin })) {
      const { id, method, params } = JSON.parse(line);
      if (id === undefined) continue;
      if (method === "initialize" && ${verifyOnline}) {
        assert.equal(process.env.AFFINITY_MCP_DISCOVERY, "online");
        assert.equal(params._meta["affinity-mcp/compareCatalog"], true);
      }
      let result = replies[method];
      if (method === "tools/list") {
        if (${fallback}) console.error("Affinity discovery unavailable; using fallback tools:");
        const index = Number(params.cursor ?? 0);
        result = { tools: toolPages[index], nextCursor: index + 1 < toolPages.length ? String(index + 1) : undefined };
      }
      let reply = JSON.stringify({ jsonrpc: "2.0", id, result });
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

test("connection CLI forces online discovery and compares all catalog pages", t => {
  const { root, run, configure } = installedPlugin(t);
  const reader = {
    name: "read_sdk_documentation_topic", description: "Read a topic",
    inputSchema: { type: "object", properties: { filename: { type: "string" } }, required: ["filename"] },
  };
  const otherTool = { name: "list_sdk_documentation_topics", description: "List topics", inputSchema: { type: "object" } };
  const staticReader = {
    name: reader.name, description: reader.description, _meta: { extra: true },
    inputSchema: { required: ["filename"], properties: { filename: { type: "string" } }, type: "object" },
  };
  for (const config of ["codex", "shared", "antigravity"]) {
    configure(config, launch => {
      launch.env.AFFINITY_MCP_DISCOVERY = "local";
      if (process.platform === "win32") launch.env.Affinity_Mcp_Discovery = "local";
    });
    function check(staticTools, matches, toolPages = [[reader], [otherTool]]) {
      installProxy(root, {
        toolPages, verifyOnline: true,
        initializeMeta: { "affinity-mcp/discovery": "online", "affinity-mcp/staticTools": staticTools },
      });
      const result = run(config);
      assert.equal(result.status, 0, `${config}: ${result.stderr}`);
      assert.equal(JSON.parse(result.stdout).catalogMatchesStatic, matches, config);
    }
    check([otherTool, staticReader], true);
    check([otherTool, { ...staticReader, description: "Different topic reader" }], false);
    check([otherTool, { ...staticReader, inputSchema: { ...staticReader.inputSchema, required: [] } }], false);
    check([otherTool, { ...staticReader, inputSchema: { ...staticReader.inputSchema, properties: { filename: { type: "number" } } } }], false);
    check([otherTool, staticReader, staticReader], false);
    check([otherTool, staticReader], false, [[reader], [otherTool, reader]]);
  }
});

test("connection CLI accepts older metadata and rejects false online discovery", t => {
  const { root, run } = installedPlugin(t);
  for (const config of ["codex", "shared", "antigravity"]) {
    for (const initializeMeta of [undefined, { unrelated: true }]) {
      installProxy(root, { initializeMeta });
      const result = run(config);
      assert.equal(result.status, 0, `${config}: ${result.stderr}`);
      assert.equal(JSON.parse(result.stdout).catalogMatchesStatic, null, config);
    }
    for (const initializeMeta of [{ "affinity-mcp/discovery": "local" }, { "affinity-mcp/staticTools": [] }]) {
      installProxy(root, { initializeMeta });
      expectFailure(run(config), "initialize: The configured proxy did not initialize in online discovery mode");
    }
  }
});

test("stderr uses a byte budget and only retains fallback diagnostics inside it", t => {
  const { root, run } = installedPlugin(t);
  const fill = 'process.stderr.write("é".repeat(512 * 1024));';
  installProxy(root, { onClose: fill });
  assert.equal(run("codex").status, 0);
  installProxy(root, { onClose: fill + 'process.stderr.write("Affinity discovery unavailable; using fallback tools:");' });
  expectFailure(run("codex"), "cleanup: Proxy diagnostics exceeded the check limit");
  installProxy(root, { fallback: true, onClose: fill });
  expectFailure(run("codex"), "tools/list: Discovery used fallback tools; online discovery was not verified");
});

for (const [file, config] of [
  [codexManifest, "codex"],
  [sharedManifest, "shared"],
  [sharedConfig, "shared"],
  [antigravityManifest, "antigravity"],
  [antigravityConfig, "antigravity"],
]) {
  test(`connection CLI identifies a null ${file}`, t => {
    const { root, run } = installedPlugin(t);
    writeFileSync(join(root, file), "null");
    expectFailure(run(config), `configuration: Expected a JSON object in ${file}`);
  });
}

for (const config of ["codex", "shared", "antigravity"]) {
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
    const rootVar = config === "shared" ? "${CLAUDE_PLUGIN_ROOT}" : config === "antigravity" ? "${PLUGIN_ROOT}" : null;
    const prefix = rootVar ? `${rootVar}/` : "";
    configure(config, launch => { launch.args = [`${prefix}missing/../${scripts}/affinity-mcp-proxy.mjs`]; });
    expectFailure(run(config), "configuration: Unsupported proxy path");
    if (rootVar) {
      configure(config, launch => { launch.args = [`${rootVar}/${rootVar}/../${scripts}/affinity-mcp-proxy.mjs`]; });
      expectFailure(run(config), "configuration: Unsupported proxy path");
    }
  });

  test(`connection CLI rejects non-stdio type and non-enabled launcher flags for ${config}`, t => {
    const { root, run, configure } = installedPlugin(t);
    const configPath = join(root, config === "codex" ? ".codex-plugin/plugin.json" : config === "shared" ? ".mcp.json" : "mcp_config.json");
    const original = readFileSync(configPath, "utf8");
    installProxy(root);
    for (const badType of ["http", "", null, false, 0]) {
      configure(config, launch => { launch.type = badType; });
      expectFailure(run(config), "configuration: Unsupported or disabled MCP config");
    }
    writeFileSync(configPath, original);
    for (const badEnabled of [false, "true", null, 0]) {
      configure(config, launch => { launch.enabled = badEnabled; });
      expectFailure(run(config), "configuration: Unsupported or disabled MCP config");
    }
    writeFileSync(configPath, original);
    configure(config, launch => { launch.type = "stdio"; launch.enabled = true; });
    assert.equal(run(config).status, 0);
  });
}

test("connection CLI resolves the selected host's launcher from a separate work directory", t => {
  const { root, workspace, run, configure } = installedPlugin(t);
  const relative = scripts + "/affinity-mcp-proxy.mjs";
  function expectLaunch(config, expectedCwd) {
    installProxy(root, { onClose: `if (realpathSync.native(process.cwd()) !== ${JSON.stringify(realpathSync.native(expectedCwd))}) process.exitCode = 3;` });
    const result = run(config);
    assert.ifError(result.error);
    assert.equal(result.stderr, "");
    assert.equal(result.status, 0);
    assert.equal(JSON.parse(result.stdout).status, "PASS");
  }

  expectLaunch("codex", root);
  expectLaunch("shared", workspace);
  expectLaunch("antigravity", workspace);
  configure("codex", launch => { launch.args = ["${CLAUDE_PLUGIN_ROOT}/" + relative]; });
  expectFailure(run("codex"), "configuration: Unknown launcher variable");
  configure("codex", launch => { launch.args = ["${PLUGIN_ROOT}/" + relative]; });
  expectFailure(run("codex"), "configuration: Unknown launcher variable");
  configure("codex", launch => { launch.args = [relative]; delete launch.cwd; });
  expectFailure(run("codex"), "configuration: Relative proxy path requires a Codex plugin root cwd");
  configure("codex", launch => { launch.args = [join(realpathSync.native(root), relative)]; });
  expectLaunch("codex", workspace);

  configure("shared", launch => { launch.cwd = "."; });
  expectLaunch("shared", workspace);
  configure("shared", launch => { launch.cwd = root; });
  expectFailure(run("shared"), "configuration: Unsupported shared launcher cwd");
  configure("shared", launch => { delete launch.cwd; launch.args = ["${PLUGIN_ROOT}/" + relative]; });
  expectFailure(run("shared"), "configuration: Unknown launcher variable");
  configure("shared", launch => { launch.args = [relative]; });
  expectFailure(run("shared"), "configuration: Shared proxy path must be absolute after variable expansion");

  configure("antigravity", launch => { launch.env.CUSTOM_ROOT = "${PLUGIN_ROOT}/skills"; launch.env.LITERAL_DOLLAR = "$100"; });
  installProxy(root, {
    onClose: `if (realpathSync.native(process.cwd()) !== ${JSON.stringify(realpathSync.native(workspace))} || process.env.CUSTOM_ROOT !== ${JSON.stringify(`${realpathSync.native(root)}/skills`)} || process.env.LITERAL_DOLLAR !== "$100") process.exitCode = 3;`,
  });
  assert.equal(run("antigravity").status, 0);

  configure("antigravity", launch => { launch.cwd = "${PLUGIN_ROOT}"; });
  expectLaunch("antigravity", root);
  configure("antigravity", launch => { launch.cwd = "."; });
  expectFailure(run("antigravity"), "configuration: Antigravity launcher cwd must be an absolute path pointing to the plugin root");
  configure("antigravity", launch => { launch.cwd = workspace; });
  expectFailure(run("antigravity"), "configuration: Only the plugin root cwd is supported");
  configure("antigravity", launch => { launch.cwd = null; });
  expectFailure(run("antigravity"), "configuration: Launcher values must be strings");
  configure("antigravity", launch => { delete launch.cwd; launch.args = [relative]; });
  expectFailure(run("antigravity"), "configuration: Antigravity proxy path must be absolute after variable expansion");

  configure("antigravity", launch => { launch.args = ["${CLAUDE_PLUGIN_ROOT}/" + relative]; });
  expectFailure(run("antigravity"), "configuration: Unknown launcher variable");
  configure("antigravity", launch => { launch.args = ["${PLUGIN_ROOT}/" + relative]; launch.cwd = "${CLAUDE_PLUGIN_ROOT}"; });
  expectFailure(run("antigravity"), "configuration: Unknown launcher variable");
  configure("antigravity", launch => { delete launch.cwd; launch.env.BAD = "${CLAUDE_PLUGIN_ROOT}/x"; });
  expectFailure(run("antigravity"), "configuration: Unknown launcher variable");
  configure("antigravity", launch => { delete launch.env.BAD; launch.command = "${PLUGIN_ROOT}/node"; });
  expectFailure(run("antigravity"), "configuration: Antigravity does not expand ${PLUGIN_ROOT} in command");
});

test("Antigravity rejects disabled manifests/servers, remote URLs, bad cwds, legacy layout, and skill-only installs", t => {
  const { root, workspace, run, configure } = installedPlugin(t);
  installProxy(root);
  const manifestFile = join(root, antigravityManifest);
  const originalManifest = readFileSync(manifestFile, "utf8");
  const configFile = join(root, antigravityConfig);
  const originalConfig = readFileSync(configFile, "utf8");

  writeFileSync(manifestFile, JSON.stringify({ ...JSON.parse(originalManifest), disabled: true }));
  expectFailure(run("antigravity"), "configuration: Plugin manifest is disabled");
  for (const bad of ["true", "false", 0, 1, null]) {
    writeFileSync(manifestFile, JSON.stringify({ ...JSON.parse(originalManifest), disabled: bad }));
    expectFailure(run("antigravity"), "configuration: Invalid plugin manifest disabled flag");
  }
  writeFileSync(manifestFile, originalManifest);

  configure("antigravity", launch => { launch.disabled = true; });
  expectFailure(run("antigravity"), "configuration: MCP server config is disabled");
  for (const bad of ["true", "false", 0, 1, null]) {
    configure("antigravity", launch => { launch.disabled = bad; });
    expectFailure(run("antigravity"), "configuration: Invalid MCP server disabled flag");
  }
  writeFileSync(configFile, originalConfig);

  for (const field of ["url", "serverUrl"]) {
    configure("antigravity", launch => { launch[field] = "https://example.invalid/mcp"; });
    expectFailure(run("antigravity"), "configuration: Remote MCP server URLs are not supported");
    writeFileSync(configFile, originalConfig);
  }
  configure("antigravity", launch => { launch.type = "http"; });
  expectFailure(run("antigravity"), "configuration: Unsupported or disabled MCP config");
  writeFileSync(configFile, originalConfig);

  if (process.platform !== "win32") {
    configure("antigravity", launch => { launch.cwd = "${PLUGIN_ROOT}/missing/.."; });
    expectFailure(run("antigravity"), "configuration: Cannot resolve launcher cwd (ENOENT)");
    const outside = join(workspace, "outside", "leaf");
    mkdirSync(outside, { recursive: true });
    symlinkSync(outside, join(root, "alias"), "dir");
    configure("antigravity", launch => { launch.cwd = "${PLUGIN_ROOT}/alias/.."; });
    expectFailure(run("antigravity"), "configuration: Only the plugin root cwd is supported");
    writeFileSync(configFile, originalConfig);
  }

  configure("antigravity", launch => { launch.args = ["${PLUGIN_ROOT}/scripts/affinity-mcp-proxy.mjs"]; });
  mkdirSync(join(root, "scripts"), { recursive: true });
  copyFileSync(join(root, scripts, "affinity-mcp-proxy.mjs"), join(root, "scripts/affinity-mcp-proxy.mjs"));
  expectFailure(run("antigravity"), "configuration: Unsupported proxy path");
  writeFileSync(configFile, originalConfig);

  rmSync(manifestFile);
  expectFailure(run("antigravity"), "configuration: Cannot read .antigravity-plugin/plugin.json (ENOENT)");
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

test("Windows launch paths distinguish a missing drive from an equivalent drive or directory spelling", { skip: process.platform !== "win32" ? "Windows-only path semantics" : false }, t => {
  const { root, run } = installedPlugin(t);
  installProxy(root);
  const absolute = join(realpathSync(root), scripts, "affinity-mcp-proxy.mjs");
  const driveRelative = "\\" + absolute.slice(parse(absolute).root.length);
  for (const [config, file] of [["codex", codexManifest], ["shared", sharedConfig], ["antigravity", antigravityConfig]]) {
    const manifest = JSON.parse(readFileSync(join(root, file), "utf8"));
    const launch = manifest.mcpServers["affinity-by-canva"];
    delete launch.cwd;
    launch.args = [driveRelative];
    writeFileSync(join(root, file), JSON.stringify(manifest));
    const message = config === "shared"
      ? "Shared proxy path must be absolute after variable expansion"
      : config === "antigravity"
        ? "Antigravity proxy path must be absolute after variable expansion"
        : "Relative proxy path requires a Codex plugin root cwd";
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
