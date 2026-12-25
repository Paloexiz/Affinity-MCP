import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkIncrement, checkRepository, parseVersion } from "./check-version.mjs";
import { setVersion } from "./set-version.mjs";

const cli = fileURLToPath(new URL("./check-version.mjs", import.meta.url));
const proxyPath = "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs";
const legacyProxyPath = "scripts/affinity-mcp-proxy.mjs";
const antigravityManifestPath = ".antigravity-plugin/plugin.json";
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "affinity-mcp-test-version-中文-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function files(version, layout = proxyPath, { includeAntigravity = true } = {}) {
  return {
    ".codex-plugin/plugin.json": JSON.stringify({ name: "affinity-mcp", version }),
    ".claude-plugin/plugin.json": JSON.stringify({ name: "affinity-mcp", version }),
    ".claude-plugin/marketplace.json": JSON.stringify({ plugins: [{ name: "affinity-mcp", version }] }),
    ...(includeAntigravity ? {
      [antigravityManifestPath]: JSON.stringify({
        $schema: "https://antigravity.google/schemas/v1/plugin.json",
        name: "affinity-mcp",
        displayName: "Affinity MCP",
        version,
        logo: "assets/affinity-mcp-icon.svg",
      }),
    } : {}),
    [layout]: `const a = { clientInfo: { name: "affinity-mcp-proxy", version: "${version}" } };\nconst b = { serverInfo: { name: "affinity-mcp", version: "${version}" } };\n`,
    "docs/README.md": `当前仓库清单为插件 \`${version}\`\n`,
    "docs/architecture.md": `插件标识 \`${version}\`\n`,
    "docs/sdk/README.md": `| 仓库插件版本 | \`${version}\` |\n| 代理报告版本 | \`${version}\` |\n历史观察：\`0.1.10\`\n`,
    "CHANGELOG.md": version.includes("-dev.")
      ? `# Affinity MCP 更新日志\n\n## 未发布\n\n### ${version}\n`
      : `# Affinity MCP 更新日志\n\n## 未发布\n\n## 2026-10-13\n\n### ${version}\n\n#### 修复\n\n- Sample fix.\n`,
  };
}

function write(root, contents) {
  for (const [path, content] of Object.entries(contents)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}

function git(root, args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: "pipe" }).trim();
}

function commit(root, version, layout = proxyPath, options = {}) {
  write(root, files(version, layout, options));
  git(root, ["add", "."]);
  git(root, ["-c", "core.hooksPath=.git/affinity-mcp-test-no-hooks", "-c", "user.name=Version test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false", "commit", "-m", "Synthetic version snapshot"]);
  return git(root, ["rev-parse", "HEAD"]);
}

test("channel is explicit and repository versions use the chosen SemVer subset", () => {
  for (const version of ["0.1.16-dev.1", "0.1.16-dev.10", "1.0.0-dev.12345678901234567890"]) assert.ok(parseVersion(version, "development"));
  for (const version of ["0.1.16", "0.01.16-dev.1", "0.1.16-dev.0", "0.1.16-dev.01", "0.1.16-beta.1", "0.1.16-dev.1+build", "v0.1.16-dev.1"]) assert.throws(() => parseVersion(version, "development"));
  assert.ok(parseVersion("0.1.15", "stable"));
  assert.throws(() => parseVersion("0.1.16-dev.1", "stable"));
  assert.throws(() => parseVersion("0.1.16-dev.1"));
});

test("same target increments numerically, including beyond nine, without skipped or reused batches", () => {
  for (const [previous, version] of [["0.1.16-dev.9", "0.1.16-dev.10"], ["0.1.16-dev.999999999999999999", "0.1.16-dev.1000000000000000000"]]) {
    assert.doesNotThrow(() => checkIncrement(version, previous, "0.1.15", "development"));
  }
  for (const version of ["0.1.16-dev.9", "0.1.16-dev.8", "0.1.16-dev.11"]) assert.throws(() => checkIncrement(version, "0.1.16-dev.9", "0.1.15", "development"));
});

test("confirmed stable baseline governs legacy migration, target selection and reset", () => {
  assert.doesNotThrow(() => checkIncrement("0.5.5-dev.1", "0.5.4", "0.5.4", "development"));
  assert.doesNotThrow(() => checkIncrement("0.1.16-dev.1", "0.1.14", "0.1.15", "development"));
  assert.doesNotThrow(() => checkIncrement("0.2.0-dev.1", "0.1.16-dev.3", "0.1.15", "development"));
  assert.doesNotThrow(() => checkIncrement("0.1.17-dev.1", "0.1.16-dev.3", "0.1.16", "development"));
  for (const [version, previous, stable] of [
    ["0.1.16-dev.2", "0.1.14", "0.1.15"],
    ["0.1.15-dev.1", "0.1.14", "0.1.15"],
    ["0.1.17-dev.1", "0.1.14", "0.1.15"],
    ["0.2.0-dev.4", "0.1.16-dev.3", "0.1.15"],
    ["0.1.16-dev.1", "0.2.0-dev.3", "0.1.15"],
    ["0.1.16-dev.1", "0.1.17", "0.1.15"],
  ]) assert.throws(() => checkIncrement(version, previous, stable, "development"));
  for (const version of ["0.1.16", "0.2.0", "1.0.0"]) assert.doesNotThrow(() => checkIncrement(version, "0.1.15", undefined, "stable"));
  for (const version of ["0.1.15", "0.1.17", "0.1.14"]) assert.throws(() => checkIncrement(version, "0.1.15", undefined, "stable"));
});

test("static checks reject a single missed declaration at every current identity location", t => {
  const root = fixture(t);
  const current = "0.1.16-dev.1";
  const clean = files(current);
  write(root, clean);
  assert.equal(checkRepository(root, { channel: "development" }).version, current);
  for (const [path, content] of Object.entries(clean)) {
    const occurrences = [...content.matchAll(/0\.1\.16-dev\.1/g)];
    for (const occurrence of occurrences) {
      write(root, clean);
      write(root, { [path]: content.slice(0, occurrence.index) + "0.1.16-dev.2" + content.slice(occurrence.index + current.length) });
      assert.throws(() => checkRepository(root, { channel: "development" }), /Version mismatch/, `${path} occurrence ${occurrence.index}`);
    }
  }
  write(root, clean);
  assert.equal(checkRepository(root, { channel: "development" }).mode, "static", "Historical SDK versions are not replaced or compared");
});

test("version writer changes only the ten declarations, supports retry and same-core promotion", t => {
  const root = fixture(t);
  git(root, ["init", "-q"]);
  const stable = commit(root, "0.5.4");
  function sample(version) {
    const result = files(version);
    result["docs/sdk/README.md"] += "Historical sample: 0.5.4\n";
    result[".claude-plugin/plugin.json"] = JSON.stringify({ name: "affinity-mcp", description: "0.5.4", version }, null, 4) + "\n";
    return Object.fromEntries(Object.entries(result).map(([path, body]) => [path, body.replaceAll("\n", "\r\n")]));
  }
  const before = sample("0.5.4");
  write(root, before);
  write(root, { "CHANGELOG.zh-cn.md": "review in progress", "CHANGELOG.release.md": "formal history", "CHANGELOG.release.zh-cn.md": "正式历史" });
  for (const version of ["0.6.0-dev.1", "0.6.0-dev.2", "0.6.0"]) {
    const args = [fileURLToPath(new URL("./set-version.mjs", import.meta.url)), "--root", root, "--stable", stable, "--version", version];
    const update = JSON.parse(execFileSync(process.execPath, args, { encoding: "utf8" }));
    assert.equal(update.updated.length, 8);
    assert.deepEqual(setVersion(root, version, stable).updated, []);
    for (const [path, body] of Object.entries(sample(version))) {
      assert.equal(readFileSync(join(root, path), "utf8"), path === "CHANGELOG.md" ? before[path] : body, path);
    }
    assert.equal(readFileSync(join(root, "CHANGELOG.zh-cn.md"), "utf8"), "review in progress");
    assert.equal(readFileSync(join(root, "CHANGELOG.release.md"), "utf8"), "formal history");
    assert.equal(readFileSync(join(root, "CHANGELOG.release.zh-cn.md"), "utf8"), "正式历史");
  }
});

test("invalid transitions and inconsistent or ambiguous declarations leave the entire tree unchanged", t => {
  const root = fixture(t);
  git(root, ["init", "-q"]);
  const stable = commit(root, "0.5.4");
  const wrongBaseline = commit(root, "1.0.0");
  const current = files("0.6.0-dev.1");
  for (const version of ["0.6.0-dev.1", "0.6.0"]) {
    write(root, files(version));
    assert.throws(() => setVersion(root, version, wrongBaseline), /stable baseline/);
  }
  for (const [version, differences] of [
    ["0.6.0-dev.3", {}], ["0.5.5", {}], ["0.6.0-dev.02", {}],
    ["0.6.0-dev.2", { "docs/architecture.md": "missing identity" }],
    ["0.6.0-dev.2", { "docs/sdk/README.md": current["docs/sdk/README.md"].replace("0.6.0-dev.1", "0.5.4") }],
    ["0.6.0-dev.2", { ".codex-plugin/plugin.json": '{"name":"affinity-mcp","version":"0.6.0-dev.1","metadata":{"version":"0.6.0-dev.1"}}' }],
  ]) {
    const input = { ...current, ...differences };
    write(root, input);
    assert.throws(() => setVersion(root, version, stable));
    for (const [path, body] of Object.entries(input)) assert.equal(readFileSync(join(root, path), "utf8"), body);
    assert.ok(!readdirSync(root).includes(".affinity-version-update"));
  }
});

test("withdrawal uses the last development baseline after promotion and date revisions", t => {
  const root = fixture(t);
  git(root, ["init", "-q"]);
  const stable = commit(root, "0.5.4");
  const older = commit(root, "0.6.0-dev.3");
  const previous = commit(root, "0.6.0-dev.4");
  const candidate = commit(root, "0.6.0");
  const commitStaged = message => git(root, ["-c", "core.hooksPath=.git/no-hooks", "-c", "user.name=Version test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false", "commit", "-qm", message]);
  write(root, { "CHANGELOG.md": files("0.6.0")["CHANGELOG.md"].replace("2026-10-13", "2026-10-14") });
  git(root, ["add", "CHANGELOG.md"]);
  commitStaged("Revise planned date");
  const writer = fileURLToPath(new URL("./set-version.mjs", import.meta.url));
  const run = (version, from, production = stable) => spawnSync(process.execPath,
    [writer, "--root", root, "--version", version, "--stable", production, ...(from === undefined ? [] : ["--withdraw-from", from])], { encoding: "utf8" });
  const rejected = (version, from, production) => {
    const result = run(version, from, production);
    assert.equal(result.status, 1, result.stdout);
    assert.equal(git(root, ["status", "--porcelain"]), "");
  };
  rejected("0.6.0-dev.5", undefined);
  rejected("0.6.0-dev.5", "");
  rejected("0.6.0-dev.4", older);
  rejected("0.6.0-dev.4", previous);
  rejected("0.6.0-dev.6", previous);
  rejected("0.6.0-dev.5", candidate);
  rejected("0.6.0-dev.5", previous, candidate);
  rejected("0.7.0-dev.1", previous);
  git(root, ["tag", "v0.6.0", candidate]);
  rejected("0.6.0-dev.5", previous);
  git(root, ["tag", "-d", "v0.6.0"]);
  git(root, ["update-ref", "refs/remotes/origin/main", candidate]);
  rejected("0.6.0-dev.5", previous);
  git(root, ["update-ref", "refs/remotes/origin/main", stable]);
  const accepted = run("0.6.0-dev.5", previous);
  assert.equal(accepted.status, 0, accepted.stderr);
  const result = JSON.parse(accepted.stdout);
  assert.deepEqual(result.withdrawal, { commit: previous, version: "0.6.0-dev.4" });
  assert.equal(result.updated.length, 8);
  assert.deepEqual(JSON.parse(run("0.6.0-dev.5", previous).stdout).updated, []);
  assert.match(readFileSync(join(root, "CHANGELOG.md"), "utf8"), /2026-10-14/);
  git(root, ["add", "-u"]);
  commitStaged("Record withdrawal");
  const repeat = run("0.6.0-dev.5", previous);
  assert.equal(repeat.status, 1);
  assert.match(repeat.stderr, /not the latest pre-promotion development version/);
  assert.deepEqual(JSON.parse(run("0.6.0-dev.5").stdout).updated, []);
  assert.equal(git(root, ["status", "--porcelain"]), "");
});

test("a write failure after the first replacement restores the originals and allows a retry", t => {
  const root = fixture(t);
  git(root, ["init", "-q"]);
  const stable = commit(root, "0.5.4");
  const rename = fs.renameSync;
  const failure = t.mock.method(fs, "renameSync", (from, to) => {
    if (to === join(fs.realpathSync(root), ".claude-plugin/plugin.json")) throw new Error("Injected rename failure");
    return rename(from, to);
  });
  syncBuiltinESMExports();
  try {
    assert.throws(() => setVersion(root, "0.6.0-dev.1", stable), /Injected rename failure/);
  } finally {
    failure.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(git(root, ["status", "--porcelain"]), "");
  assert.equal(setVersion(root, "0.6.0-dev.1", stable).updated.length, 8);
});

test("version writer preserves independent marketplace metadata and edits only the plugin value", t => {
  const root = fixture(t);
  git(root, ["init", "-q"]);
  const stable = commit(root, "0.5.4");
  const path = ".claude-plugin/marketplace.json";
  for (const marketVersion of ["1.3.0", "0.5.4"]) {
    const sample = value => [
      "{", `  "metadata": { "version": "${marketVersion}", "plugins": [ { "version": "old" } ] },`,
      '  "plugins": [ { "name": "affinity-mcp", "metadata": {"version": "0.5.4", "note": "braces } ]"},',
      `      "version" : "${value}" } ],`, '  "version": "0.5.4"', "}", "",
    ].join("\r\n");
    write(root, { ...files("0.5.4"), [path]: sample("0.5.4") });
    setVersion(root, "0.6.0-dev.1", stable);
    assert.equal(readFileSync(join(root, path), "utf8"), sample("0.6.0-dev.1"));
  }
  for (const ambiguous of [
    '{"plugins":[{"name":"affinity-mcp","version":"0.5.4","version":"0.5.4"}]}',
    '{"plugins":[{"name":"other","name":"affinity-mcp","version":"0.5.4"}]}',
    '{"plugins":[],"plugins":[{"name":"affinity-mcp","version":"0.5.4"}]}',
    '{"plugins":[{"name":"affinity-mcp","version":"0.5.4"},{"name":"other","version":"1.0.0"}]}',
    '{"plugins":{"0":{"name":"affinity-mcp","version":"0.5.4"},"length":1}}',
    '{"plugins":[{"name":"affinity-mcp","version":"0.5.3"}]}',
  ]) {
    const original = { ...files("0.5.4"), [path]: ambiguous };
    write(root, original);
    assert.throws(() => setVersion(root, "0.6.0-dev.1", stable));
    assert.throws(() => setVersion(root, "0.5.4", stable));
    for (const [name, content] of Object.entries(original)) assert.equal(readFileSync(join(root, name), "utf8"), content);
  }
});

test("English changelogs support optional Chinese counterparts and reject structural drift", t => {
  const root = fixture(t);
  for (const channel of ["development", "stable"]) {
    const version = channel === "development" ? "0.1.16-dev.1" : "0.1.16";
    const group = channel === "development" ? "Unreleased" : "2026-10-14";
    const english = `# Affinity MCP Changelog\n\n## ${group}\n\n### ${version}\n\n#### Changed\n\n- Current changes.\n\n## 2026-10-13\n\n### 0.1.15\n\n#### Fixed\n\n- Earlier fix.\n\n### 0.1.14\n\nNo user-visible changes.\n`;
    const chinese = english.replace("Affinity MCP Changelog", "Affinity MCP 更新日志")
      .replace("## Unreleased", "## 未发布").replace("#### Changed", "#### 变更").replace("#### Fixed", "#### 修复")
      .replace("Current changes.", "当前变更。").replace("Earlier fix.", "历史修复。")
      .replace("No user-visible changes.", "无用户可见变更。");
    write(root, { ...files(version), "CHANGELOG.md": english, "CHANGELOG.zh-cn.md": chinese.replaceAll("\n", "\r\n") });
    assert.equal(checkRepository(root, { channel }).version, version);
    for (const drift of [
      chinese.replace(version, "0.1.17"),
      chinese.replace("2026-10-13", "2026-10-12"),
      chinese.replace("#### 修复", "#### 新增"),
      chinese.replace("- 历史修复。\n", ""),
      chinese.replace("无用户可见变更。\n", ""),
      chinese.replace("### 0.1.14\n\n无用户可见变更。", "无用户可见变更。\n\n### 0.1.14"),
    ]) {
      write(root, { "CHANGELOG.zh-cn.md": drift });
      assert.throws(() => checkRepository(root, { channel }), /Bilingual CHANGELOG/);
    }
    write(root, { "CHANGELOG.md": english.replace("No user-visible changes.\n", ""), "CHANGELOG.zh-cn.md": chinese });
    assert.throws(() => checkRepository(root, { channel }), /Bilingual CHANGELOG/);
    write(root, { "CHANGELOG.md": english });
    rmSync(join(root, "CHANGELOG.zh-cn.md"));
    assert.equal(checkRepository(root, { channel }).version, version, "Legacy single-log snapshots remain readable");
  }
});

test("stable checks reject a legacy candidate declaration in either changelog", t => {
  const root = fixture(t);
  const version = "0.5.4";
  const primary = "# Affinity MCP Changelog\n\n## 2026-10-21\n\n### 0.5.4\n\nNo user-visible changes.\n";
  const localized = primary.replace("Affinity MCP Changelog", "Affinity MCP 更新日志")
    .replace("No user-visible changes.", "无用户可见变更。").replaceAll("\n", "\r\n");
  const logs = { "CHANGELOG.md": primary, "CHANGELOG.zh-cn.md": localized };
  write(root, { ...files(version), ...logs });
  const check = () => checkRepository(root, { channel: "stable" });
  assert.equal(check().version, version);
  for (const [path, text] of Object.entries(logs)) {
    write(root, { ...logs, [path]: text + "当前开发候选：`0.5.5-dev.1`\n" });
    assert.throws(check, /must not retain a current development candidate/, path);
  }
  for (const style of ["atx", "setext"]) {
    const empty = {};
    for (const [path, text] of Object.entries(logs)) {
      const title = path === "CHANGELOG.md" ? "Unreleased" : "未发布";
      const group = style === "atx" ? "## " + title : title + "\n---";
      empty[path] = text.replace(/^## /m, group + "\n\n## ");
    }
    for (const path of Object.keys(logs)) {
      const declaration = "当前开发候选：`0.5.5-dev.1`";
      const note = `<!-- Keep the --from example.\n${declaration}\n-->\n\n`;
      const withComment = empty[path].replace("## 2026-10-21", note + "## 2026-10-21");
      write(root, { ...empty, [path]: withComment });
      assert.equal(check().version, version);
      write(root, { [path]: withComment + "\n" + declaration + "\n" });
      assert.throws(check, /must not retain a current development candidate/);
    }
  }
});

test("stable preparation validates development docs while production trees omit them", t => {
  const root = fixture(t);
  const clean = files("0.1.16");
  write(root, clean);
  assert.equal(checkRepository(root, { channel: "stable" }).version, "0.1.16");
  for (const [path, content] of Object.entries(clean).filter(([path]) => path.startsWith("docs/"))) {
    write(root, clean);
    write(root, { [path]: content.replace("0.1.16", "0.1.16-dev.1") });
    assert.throws(() => checkRepository(root, { channel: "stable" }), /Version mismatch/, path);
  }
  rmSync(join(root, "docs"), { recursive: true });
  assert.equal(checkRepository(root, { channel: "stable" }).version, "0.1.16");
  write(root, { "docs/README.md": clean["docs/README.md"] });
  assert.throws(() => checkRepository(root, { channel: "stable" }), /Cannot read required file/);
});

test("static mode needs no Git and CLI requires an explicit channel", t => {
  const root = fixture(t);
  write(root, files("0.1.16-dev.1"));
  const missing = spawnSync(process.execPath, [cli, "--root", root], { encoding: "utf8" });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Specify channel/);
  assert.equal(missing.stderr.includes(root), false);
  const success = spawnSync(process.execPath, [cli, "--root", root, "--channel", "development"], { encoding: "utf8" });
  assert.equal(success.status, 0, success.stderr);
  assert.equal(JSON.parse(success.stdout).mode, "static");
  assert.throws(() => checkRepository(root, { channel: "development", from: "" }), /nonempty commit reference/);
  write(root, { "CHANGELOG.md": "## 未发布\n\n## 日期待核实\n\n### 0.1.16-dev.1\n" });
  assert.throws(() => checkRepository(root, { channel: "development" }), /valid YYYY-MM-DD date/);
});

test("unpublished stable candidates pass both CLI modes and invalid changelog metadata fails", t => {
  const root = fixture(t);
  git(root, ["init", "--quiet"]);
  const baseline = commit(root, "0.1.15");
  const candidate = files("0.1.16");
  candidate["CHANGELOG.md"] = candidate["CHANGELOG.md"].replace("2026-10-13", "2099-12-31");
  write(root, candidate);
  const refs = git(root, ["for-each-ref", "--format=%(refname) %(objectname)"]);
  assert.equal(git(root, ["remote"]), "", "The fixture has no publication remote");
  assert.equal(JSON.parse(git(root, ["show", "HEAD:.codex-plugin/plugin.json"])).version, "0.1.15", "The stable candidate is not committed");
  const run = args => spawnSync(process.execPath, [cli, "--root", root, "--channel", "stable", ...args], { encoding: "utf8" });
  for (const [mode, args] of [["static", []], ["increment", ["--from", baseline]]]) {
    const result = run(args);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, "");
    const expected = { mode, channel: "stable", version: "0.1.16" };
    if (mode === "increment") expected.baselines = { from: { commit: baseline, version: "0.1.15" } };
    assert.deepEqual(JSON.parse(result.stdout), expected, "Successful checks describe candidate metadata, not a publication event");
  }
  const invalid = {
    missing: "# Affinity MCP 更新日志\n\n## 未发布\n",
    wrongVersion: candidate["CHANGELOG.md"].replace("### 0.1.16", "### 0.1.17"),
    duplicate: candidate["CHANGELOG.md"] + "\n## 2099-12-31\n\n### 0.1.16\n\n- Duplicate entry.\n",
    crossGroupDuplicate: candidate["CHANGELOG.md"].replace("## 未发布", "## 未发布\n\n### 0.1.16"),
    invalidDate: candidate["CHANGELOG.md"].replace("2099-12-31", "2099-02-30"),
  };
  for (const [name, changelog] of Object.entries(invalid)) {
    write(root, { "CHANGELOG.md": changelog });
    for (const args of [[], ["--from", baseline]]) {
      const result = run(args);
      assert.equal(result.status, 1, name);
      assert.equal(result.stdout, "", name);
      assert.match(result.stderr, /Stable candidate requires exactly one matching CHANGELOG entry with a valid YYYY-MM-DD date/, name);
      assert.equal(result.stderr.includes(root), false, name);
    }
  }
  for (const changelog of [candidate["CHANGELOG.md"] + "当前开发候选：`0.1.16-dev.1`\n", candidate["CHANGELOG.md"].replace("## 未发布", "## 未发布\n\n### 0.1.16-dev.1")]) {
    write(root, { "CHANGELOG.md": changelog });
    const developmentMarker = run([]);
    assert.equal(developmentMarker.status, 1);
    assert.match(developmentMarker.stderr, /must not retain/);
  }
  write(root, { "CHANGELOG.md": candidate["CHANGELOG.md"] });
  assert.equal(git(root, ["rev-parse", "HEAD"]), baseline);
  assert.equal(git(root, ["for-each-ref", "--format=%(refname) %(objectname)"]), refs);
  assert.equal(git(root, ["remote"]), "");
  t.diagnostic(JSON.stringify({ uncommittedCandidate: true, remotes: 0, staticExit: 0, incrementExit: 0, rejectedInBothModes: Object.keys(invalid), retainedDevelopmentMarkerRejected: true }));
});

test("dated changelog groups bind versions to their own date and retain legacy stable readback", t => {
  const root = fixture(t);
  write(root, files("0.1.16"));
  const sameDay = "# Affinity MCP 更新日志\n\n## 未发布\n\n## 2026-10-13\n\n### 0.1.16\n\n#### 修复\n\n- Sample fix.\n\n### 0.1.15\n\n#### 变更\n\n- Earlier version on the same day.\n";
  for (const changelog of [sameDay, sameDay.replaceAll("\n", "\r\n"), "# Changelog\n\n## [Unreleased]\n\n## [0.1.16] - 2026-10-13\n\n### Fixed\n\n- Legacy published tree.\n"]) {
    write(root, { "CHANGELOG.md": changelog });
    assert.equal(checkRepository(root, { channel: "stable" }).version, "0.1.16");
  }
  for (const changelog of [
    "## 未发布\n\n### 0.1.16\n",
    sameDay.replace("## 2026-10-13", "## 历史源码记录"),
    sameDay.replace("## 2026-10-13", "## 2026-02-30"),
    sameDay + "\n## 2026-10-14\n\n### 0.1.16\n",
    sameDay + "\n## [0.1.16] - 2026-10-14\n",
  ]) {
    write(root, { "CHANGELOG.md": changelog });
    assert.throws(() => checkRepository(root, { channel: "stable" }), /valid YYYY-MM-DD date/);
  }
  write(root, files("0.1.16-dev.1"));
  const development = files("0.1.16-dev.1")["CHANGELOG.md"].replaceAll("\n", "\r\n");
  write(root, { "CHANGELOG.md": development });
  assert.equal(checkRepository(root, { channel: "development" }).version, "0.1.16-dev.1");
  for (const changelog of ["## 未发布\n\n### 0.1.16-dev.1\n\n### 0.1.16-dev.2\n", "## 未发布\n\n## [Unreleased]\n\n### 0.1.16-dev.1\n", "## 未发布\n\n##\t2026-10-13\n\n### 0.1.16-dev.1\n", "## 未发布\n\n##\n\n### 0.1.16-dev.1\n"]) {
    write(root, { "CHANGELOG.md": changelog });
    assert.throws(() => checkRepository(root, { channel: "development" }), /Expected one version declaration|one Unreleased section|valid YYYY-MM-DD date/);
  }
});

test("stable identity matches the first stable entry across dated and legacy headings", t => {
  const root = fixture(t);
  write(root, files("1.0.0"));
  for (const first of ["## 2026-10-13\n\n### 1.0.1", "## [1.0.1] - 2026-10-13"]) {
    write(root, { "CHANGELOG.md": first + "\n\n## 2026-10-12\n\n### 1.0.0\n" });
    assert.throws(() => checkRepository(root, { channel: "stable" }), /First stable CHANGELOG entry/);
  }
  write(root, { "CHANGELOG.md": "## 2026-10-13\n\n### 1.0.0-dev.2\n\n### 1.0.0\n\n## [0.9.0] - 2026-10-12\n" });
  assert.equal(checkRepository(root, { channel: "stable" }).version, "1.0.0");
  for (const later of ["### 1.0.1", " ### 1.0.10", "  ###\t1.0.10 ###", "## [1.1.0] - 2026-10-12"]) {
    write(root, { "CHANGELOG.md": "## 2026-10-13\n\n### 1.0.0\n\n" + later + "\n" });
    assert.throws(() => checkRepository(root, { channel: "stable" }), /newer than the plugin version/);
  }
  write(root, { "CHANGELOG.md": "## 2026-10-13\n\n### 1.0.0\n\n- Item.\n\n ### 1.0.0\n" });
  assert.throws(() => checkRepository(root, { channel: "stable" }), /exactly one matching CHANGELOG entry/);
  write(root, { "CHANGELOG.md": "## 2026-10-13\n\n ## 2026-02-30\n\n### 1.0.0\n" });
  assert.throws(() => checkRepository(root, { channel: "stable" }), /valid YYYY-MM-DD date/);
  write(root, { "CHANGELOG.md": "## [1.0.0] - 2026-10-13\n\n### Fixed\n\n- Fix.\n\n[1.0.0]: https://example.invalid/release\n" });
  assert.equal(checkRepository(root, { channel: "stable" }).version, "1.0.0");
  for (const label of ["[1.0.0](release)", "<!-- note --> [1.0.0](release)", "**[1.0.0](release)**", "<span>[1.0.0](release)</span>"]) {
    write(root, { "CHANGELOG.md": `## ${label} - 2026-10-13\n\n### Fixed\n\n- Fix.\n` });
    assert.equal(checkRepository(root, { channel: "stable" }).version, "1.0.0");
  }
  for (const heading of ["[1.0.0](release) - [2026-10-13](date)", '<a href="release">1.0.0</a> - 2026-10-13']) {
    write(root, { "CHANGELOG.md": "## " + heading + "\n" });
    assert.equal(checkRepository(root, { channel: "stable" }).version, "1.0.0");
  }
  write(root, { "CHANGELOG.md": "## [1.0.1-dev.1] - 2026-10-13\n\n### 1.0.0\n" });
  assert.throws(() => checkRepository(root, { channel: "stable" }), /valid YYYY-MM-DD date/);
});

test("Unreleased always starts a level-two group in either channel", t => {
  const root = fixture(t);
  for (const [channel, version] of [["development", "1.0.0-dev.1"], ["stable", "1.0.0"]]) {
    write(root, files(version));
    for (const group of ["# Unreleased", "Unreleased\n===", "### 未发布"]) {
      write(root, { "CHANGELOG.md": `## 2026-10-12\n\n### ${version}\n\n${group}\n\n### 1.0.1-dev.1\n` });
      assert.throws(() => checkRepository(root, { channel }), /top-level date group/);
    }
  }
});

test("an empty historical Unreleased group can contain comments but no unversioned notes", t => {
  const root = fixture(t);
  write(root, files("1.0.0"));
  const read = text => {
    write(root, { "CHANGELOG.md": "## [Unreleased]\n\n" + text + "\n\n## 2026-10-12\n\n### 1.0.0\n" });
    return checkRepository(root, { channel: "stable" });
  };
  for (const comment of [
    "<!-- release notes -->",
    "<!-- Keep the --from option. -->",
    "<!-- --from\r\n   and --stable -->\t<!-- 版本说明 -->",
    "<!-- literal <h3>example</h3> and --from -->",
  ]) {
    assert.equal(read(comment).version, "1.0.0", comment);
  }
  assert.equal(read('[manual]: guide.md "Example:\n当前开发候选：用于说明\n"').version, "1.0.0");
  for (const note of [
    "- Pending.", "Pending.", "<!-- note -->\n<p>Pending.</p>",
    "<!-- --from -->Pending.<!-- end -->", "<!-- --from -->&nbsp;<!-- end -->",
    "<!-- --from --!>Pending.<!-- end -->", "<!-->Pending.<!-- end -->",
    "<?note>", "<!DOCTYPE html>", "<!-- no closing delimiter",
  ]) {
    assert.throws(() => read(note), /Unreleased content requires a version heading/);
  }
});

test("published snapshots permit historical development entries only up to the published core", t => {
  const root = fixture(t);
  write(root, files("1.0.0"));
  rmSync(join(root, "docs"), { recursive: true });
  const check = () => checkRepository(root, { channel: "stable" });
  for (const [dev, valid] of [["0.9.0-dev.2", true], ["1.0.0-dev.1", true], ["1.0.1-dev.1", false]]) {
    write(root, { "CHANGELOG.md": `## 2026-10-12\n\n### 1.0.0\n\n### ${dev}\n` });
    if (valid) assert.equal(check().version, "1.0.0");
    else assert.throws(check, /newer than the plugin version/);
  }
});

test("stable snapshots reject orphan subheadings in an otherwise empty Unreleased group", t => {
  const root = fixture(t);
  write(root, files("1.0.0"));
  function history(group, content, dated) {
    write(root, {
      "CHANGELOG.md": [group, content, dated].join("\n\n") + "\n",
      "CHANGELOG.zh-cn.md": [group.replace("Unreleased", "未发布"), content.replace("Fixed", "修复"), dated].join("\n\n") + "\n",
    });
  }
  const check = () => checkRepository(root, { channel: "stable" });
  for (const hasDocs of [true, false]) {
    if (!hasDocs) rmSync(join(root, "docs"), { recursive: true });
    for (const group of ["## [Unreleased]", "Unreleased\n---"]) {
      for (const dated of ["## 2026-10-12\n\n### 1.0.0", "## [1.0.0] - 2026-10-12"]) {
        history(group, "[manual]: guide.md\n\n<!-- Keep the --from option. -->", dated);
        assert.equal(check().version, "1.0.0");
      }
      for (const heading of ["#### Fixed", "### 1.1.0-beta.1", "##### Note", "###### Note"]) {
        history(group, "<!-- Keep --from. -->\n\n" + heading, "## 2026-10-12\n\n### 1.0.0");
        assert.throws(check, /Unreleased content requires a version heading/);
      }
      history(group, "### 1.1.0-dev.1\n\n#### Fixed\n\n- Pending.", "## 2026-10-12\n\n### 1.0.0");
      assert.throws(check, /must not retain a current development candidate/);
    }
  }
});

test("delivered development snapshots use one dated entry without inventing a pending candidate", t => {
  const root = fixture(t);
  const current = "0.1.16-dev.1";
  write(root, files(current));
  const delivered = `# Affinity MCP 更新日志\n\n## 未发布\n\n## 2026-10-14\n\n### ${current}\n\n#### 变更\n\n- Delivered development changes.\n`;
  write(root, { "CHANGELOG.md": delivered });
  assert.equal(checkRepository(root, { channel: "development" }).version, current);
  const cliResult = spawnSync(process.execPath, [cli, "--root", root, "--channel", "development"], { encoding: "utf8" });
  assert.equal(cliResult.status, 0, cliResult.stderr);
  assert.equal(JSON.parse(cliResult.stdout).mode, "static");
  for (const changelog of [
    delivered.replace("### 0.1.16-dev.1", "### 0.1.16-dev.2"),
    delivered.replace("2026-10-14", "2026-02-30"),
    delivered.replace("## 2026-10-14", "## 日期待核实"),
    delivered + `\n## 2026-10-15\n\n### ${current}\n`,
    delivered.replace("## 未发布", `## 未发布\n\n### ${current}`),
  ]) {
    write(root, { "CHANGELOG.md": changelog });
    assert.throws(() => checkRepository(root, { channel: "development" }), /requires exactly one/);
  }
});

test("development candidates use visible top-level headings in both languages", t => {
  const root = fixture(t);
  const version = "0.1.16-dev.1";
  const source = files(version);
  const sample = "\n\n```md\n### " + version + "\n```\n";
  const groups = { "CHANGELOG.md": "## Unreleased", "CHANGELOG.zh-cn.md": "## 未发布" };
  for (const [path, group] of Object.entries(groups)) source[path] = `${group}\n\n### ${version}${sample}`;
  source["CHANGELOG.zh-cn.md"] = source["CHANGELOG.zh-cn.md"].replace("md\n###", "md\n## 示例\n###");
  write(root, source);
  const check = () => checkRepository(root, { channel: "development" });
  assert.equal(check().version, version);
  for (const [path, group] of Object.entries(groups)) {
    for (const candidate of [sample, `- Example\n\n  ### ${version}`, `<h3>${version}</h3>`]) {
      write(root, { ...source, [path]: group + "\n\n" + candidate });
      assert.throws(check);
    }
  }
  for (const [heading, candidate] of [["Unreleased\n---", "### " + version], [" ## Unreleased", "### " + version], ["## 未发布", " ### " + version]]) {
    write(root, { ...source, "CHANGELOG.md": heading + "\n\n" + candidate + "\n" });
    assert.throws(check, /heading for a development candidate/);
  }
});

test("development static and increment checks require the current source headings in each language", t => {
  const root = fixture(t);
  const version = "1.0.1-dev.1";
  git(root, ["init", "--quiet"]);
  const base = commit(root, "1.0.0");
  write(root, files(version));
  const options = [{ channel: "development" }, { channel: "development", from: base, stable: base }];
  function histories(englishGroup, chineseGroup, versionHeading, tail = "") {
    write(root, {
      "CHANGELOG.md": `${englishGroup}\n\n${versionHeading}\n\n#### Changed\n\n- Change.\n${tail}`,
      "CHANGELOG.zh-cn.md": `${chineseGroup}\n\n${versionHeading}\n\n#### 变更\n\n- 变更。\n${tail}`,
    });
  }
  const heading = "### " + version;
  const dated = "## 2026-12-08";
  for (const check of options) {
    histories("## Unreleased", "## 未发布", heading);
    assert.equal(checkRepository(root, check).version, version);
    histories(dated, dated, heading, "\n### 1.0.0\n");
    assert.equal(checkRepository(root, check).version, version);
    for (const bad of [`### [${version}]`, " " + heading]) {
      histories(dated, dated, bad);
      assert.throws(() => checkRepository(root, check), /version heading for a development candidate/);
    }
    for (const label of [version, `[${version}]`]) {
      const combined = `## ${label} - 2026-12-08`;
      histories(combined, combined, "");
      assert.throws(() => checkRepository(root, check), /version heading for a development candidate/);
    }
    for (const [en, zh] of [["## [Unreleased]", "## [未发布]"], ["## 未发布", "## Unreleased"],
      ["## 未发布", "## 未发布"], ["## Unreleased", "## Unreleased"]]) {
      histories(en, zh, heading);
      assert.throws(() => checkRepository(root, check), /heading for a development candidate/);
    }
  }
  rmSync(join(root, "CHANGELOG.zh-cn.md"));
  for (const group of ["Unreleased", "未发布"]) {
    write(root, { "CHANGELOG.md": `## ${group}\r\n\r\n${heading}\r\n` });
    assert.equal(checkRepository(root, options[0]).version, version);
  }
  write(root, { "CHANGELOG.md": `## [${version}] - 2026-12-08\n` });
  assert.equal(checkRepository(root, options[0]).version, version);
});

test("stable snapshots compare the rendered version and date sequence in both languages", t => {
  const root = fixture(t);
  write(root, files("1.0.0"));
  for (const group of [date => " ## " + date, date => date + "\n---"]) {
    const history = (date, earlier) => group(date) + "\n\n### 1.0.0\n\n" + group("2026-10-01") + "\n\n ### " + earlier + "\n";
    const english = history("2026-10-13", "0.9.0");
    write(root, { "CHANGELOG.md": english, "CHANGELOG.zh-cn.md": english });
    assert.equal(checkRepository(root, { channel: "stable" }).version, "1.0.0");
    for (const chinese of [history("2026-10-14", "0.9.0"), history("2026-10-13", "0.8.0")]) {
      write(root, { "CHANGELOG.zh-cn.md": chinese });
      assert.throws(() => checkRepository(root, { channel: "stable" }), /Bilingual CHANGELOG/);
    }
  }
});

test("dated releases omit the Unreleased heading while retaining version and date validation", t => {
  const root = fixture(t);
  for (const [channel, version] of [["development", "0.1.16-dev.1"], ["stable", "0.1.16"]]) {
    write(root, files(version));
    const dated = `# Affinity MCP 更新日志\n\n## 2026-10-16\n\n### ${version}\n\n#### 变更\n\n- Delivered changes.\n`;
    for (const changelog of [dated, dated.replaceAll("\n", "\r\n")]) {
      write(root, { "CHANGELOG.md": changelog });
      assert.equal(checkRepository(root, { channel }).version, version);
    }
    const result = spawnSync(process.execPath, [cli, "--root", root, "--channel", channel], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).version, version);
    for (const changelog of [
      dated.replace("2026-10-16", "2026-02-30"),
      dated.replace("## 2026-10-16\n", ""),
      dated + `\n## 2026-10-17\n\n### ${version}\n`,
    ]) {
      write(root, { "CHANGELOG.md": changelog });
      assert.throws(() => checkRepository(root, { channel }), /requires exactly one/);
    }
  }
});

test("increment mode resolves explicit snapshots and rejects missing or inconsistent baselines without raw Git errors", t => {
  const root = fixture(t);
  git(root, ["init", "--quiet"]);
  const previous = commit(root, "0.1.14");
  const stable = commit(root, "0.1.15");
  write(root, files("0.1.16-dev.1"));
  const options = { channel: "development", from: previous, stable };
  const result = checkRepository(root, options);
  assert.deepEqual(result.baselines, { from: { commit: previous, version: "0.1.14" }, stable: { commit: stable, version: "0.1.15" } });
  assert.throws(() => checkRepository(root, { ...options, stable: undefined }), /also requires --stable/);
  const missing = spawnSync(process.execPath, [cli, "--root", root, "--channel", "development", "--from", "missing-private-ref", "--stable", stable], { encoding: "utf8" });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Cannot verify the requested Git baseline locally/);
  assert.equal(missing.stderr.includes(root), false);
  assert.equal(missing.stderr.includes("missing-private-ref"), false);
  assert.equal(missing.stderr.includes("fatal:"), false);
  write(root, { ".claude-plugin/plugin.json": JSON.stringify({ name: "affinity-mcp", version: "0.1.14" }) });
  git(root, ["add", "."]);
  git(root, ["-c", "core.hooksPath=.git/affinity-mcp-test-no-hooks", "-c", "user.name=Version test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false", "commit", "-m", "Synthetic inconsistent snapshot"]);
  const inconsistent = git(root, ["rev-parse", "HEAD"]);
  write(root, files("0.1.16-dev.1"));
  assert.throws(() => checkRepository(root, { ...options, from: inconsistent }), /Version mismatch/);
});

test("partial clones fail on missing baseline blobs without fetching or adding local objects", t => {
  for (const layout of [proxyPath, legacyProxyPath]) {
  const root = mkdtempSync(join(tmpdir(), "affinity-mcp-test-version-partial-"));
  try {
    const seed = join(root, "seed");
    const clone = join(root, "clone");
    const tracePath = join(root, "affinity-mcp-test-git-trace.log");
    mkdirSync(seed);
    git(seed, ["init", "--quiet"]);
    git(seed, ["config", "uploadpack.allowFilter", "true"]);
    const baseline = commit(seed, "0.1.15", layout);
    const blob = git(seed, ["rev-parse", `${baseline}:${layout}`]);
    git(root, ["-c", "protocol.file.allow=always", "clone", "--filter=blob:none", "--no-checkout", pathToFileURL(seed).href, clone]);
    write(clone, files("0.1.16-dev.1"));
    assert.equal(git(clone, ["config", "remote.origin.promisor"]), "true");
    for (const path of [".codex-plugin/plugin.json", ".claude-plugin/plugin.json", ".claude-plugin/marketplace.json", antigravityManifestPath]) {
      const bytes = execFileSync("git", ["--no-lazy-fetch", "show", `${baseline}:${path}`], { cwd: seed, stdio: "pipe" });
      const inserted = execFileSync("git", ["--no-lazy-fetch", "hash-object", "-w", "--stdin"], { cwd: clone, input: bytes, encoding: "utf8", stdio: "pipe" }).trim();
      assert.equal(inserted, git(seed, ["rev-parse", `${baseline}:${path}`]));
    }
    const localObjects = () => ({
      packs: readdirSync(join(clone, ".git", "objects", "pack")).sort(),
      ids: git(clone, ["--no-lazy-fetch", "cat-file", "--batch-all-objects", "--batch-check=%(objectname)"]).split(/\r?\n/).sort(),
    });
    const before = localObjects();
    assert.equal(before.ids.includes(blob), false, "The baseline proxy blob is absent before the actual CLI check");
    const result = spawnSync(process.execPath, [cli, "--root", clone, "--channel", "development", "--from", baseline, "--stable", baseline], {
      encoding: "utf8",
      env: { ...process.env, GIT_TRACE: tracePath, GIT_NO_LAZY_FETCH: "0" },
    });
    const trace = readFileSync(tracePath, "utf8");
    const after = localObjects();
    const fetches = [...trace.matchAll(/built-in: git fetch\b/g)].length;
    t.diagnostic(JSON.stringify({ layout, exit: result.status, fetches, packsBefore: before.packs.filter(name => name.endsWith(".pack")).length, packsAfter: after.packs.filter(name => name.endsWith(".pack")).length, objectsBefore: before.ids.length, objectsAfter: after.ids.length }));
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "Cannot verify the requested Git baseline locally; confirm the commit and available objects. No fetch was attempted.\n");
    assert.match(trace, /built-in: git (?:rev-parse|show)\b/, "Trace confirms the CLI actually read the baseline");
    assert.ok(trace.includes(`show ${baseline}:${layout}`), "Failure reaches the selected missing proxy blob after all manifests are available");
    assert.equal(fetches, 0);
    assert.deepEqual(after, before, "No pack or local object is added by the failed check");
    assert.equal(result.stderr.includes(root), false);
    assert.equal(result.stderr.includes("fatal:"), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  }
});

test("legacy baselines support uncommitted stable CLI candidates and still enforce every package identity", t => {
  for (const layout of [legacyProxyPath, proxyPath]) {
    const root = fixture(t);
    git(root, ["init", "--quiet"]);
    const baseline = commit(root, "0.3.0", layout);
    rmSync(join(root, layout));
    write(root, files("0.4.0"));
    for (const args of [[], ["--from", baseline]]) {
      const result = spawnSync(process.execPath, [cli, "--root", root, "--channel", "stable", ...args], { encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      const actual = JSON.parse(result.stdout);
      assert.equal(actual.version, "0.4.0");
      if (args.length) assert.deepEqual(actual.baselines.from, { commit: baseline, version: "0.3.0" });
    }
    const clean = files("0.3.0", layout);
    for (const path of [".codex-plugin/plugin.json", ".claude-plugin/plugin.json", ".claude-plugin/marketplace.json", antigravityManifestPath, layout]) {
      for (const occurrence of clean[path].matchAll(/0\.3\.0/g)) {
        rmSync(join(root, proxyPath), { force: true });
        write(root, clean);
        write(root, { [path]: clean[path].slice(0, occurrence.index) + "0.2.0" + clean[path].slice(occurrence.index + "0.3.0".length) });
        git(root, ["add", "."]);
        git(root, ["-c", "core.hooksPath=.git/affinity-mcp-test-no-hooks", "-c", "user.name=Version test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false", "commit", "-m", "Synthetic mismatched identity"]);
        const inconsistent = git(root, ["rev-parse", "HEAD"]);
        rmSync(join(root, layout));
        write(root, files("0.4.0"));
        assert.throws(() => checkRepository(root, { channel: "stable", from: inconsistent }), /Version mismatch/, `${layout}: ${path} ${occurrence.index}`);
      }
    }
  }
});

test("zero or two historical proxy paths fail and current files still require the new layout", t => {
  for (const ambiguous of [false, true]) {
    const root = fixture(t);
    git(root, ["init", "--quiet"]);
    commit(root, "0.3.0");
    if (ambiguous) write(root, { [legacyProxyPath]: files("0.3.0")[proxyPath] });
    else rmSync(join(root, proxyPath));
    git(root, ["add", "."]);
    git(root, ["-c", "core.hooksPath=.git/affinity-mcp-test-no-hooks", "-c", "user.name=Version test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false", "commit", "-m", "Synthetic unsupported layout"]);
    const baseline = git(root, ["rev-parse", "HEAD"]);
    write(root, files("0.4.0"));
    const result = spawnSync(process.execPath, [cli, "--root", root, "--channel", "stable", "--from", baseline], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "Git baseline must contain exactly one supported proxy path.\n");
  }
  const root = fixture(t);
  write(root, files("0.4.1-dev.1", legacyProxyPath));
  assert.throws(() => checkRepository(root, { channel: "development" }), /Cannot read required file: skills\/affinity-mcp\/scripts\/affinity-mcp-proxy\.mjs/);
});

test("current tree requires Antigravity manifest while legacy three-manifest commits remain readable", t => {
  const root = fixture(t);
  git(root, ["init", "--quiet"]);
  const legacyStable = commit(root, "0.5.4", proxyPath, { includeAntigravity: false });
  assert.throws(
    () => git(root, ["rev-parse", "--verify", `${legacyStable}:${antigravityManifestPath}`]),
    /./,
    "Legacy baseline tree must not contain .antigravity-plugin/plugin.json",
  );
  write(root, files("0.6.0-dev.1"));
  assert.equal(checkRepository(root, { channel: "development", from: legacyStable, stable: legacyStable }).baselines.from.version, "0.5.4");

  rmSync(join(root, antigravityManifestPath));
  assert.throws(
    () => checkRepository(root, { channel: "development" }),
    /Cannot read required file: \.antigravity-plugin\/plugin\.json\./,
  );

  const badAntigravity = commit(root, "0.5.5-dev.1");
  write(root, { [antigravityManifestPath]: files("0.5.5-dev.1")[antigravityManifestPath].replace("0.5.5-dev.1", "0.5.5-dev.2") });
  git(root, ["add", "."]);
  git(root, ["-c", "core.hooksPath=.git/affinity-mcp-test-no-hooks", "-c", "user.name=Version test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false", "commit", "-m", "Mismatched Antigravity version"]);
  const mismatchedCommit = git(root, ["rev-parse", "HEAD"]);
  write(root, { [antigravityManifestPath]: "{corrupt" });
  git(root, ["add", "."]);
  git(root, ["-c", "core.hooksPath=.git/affinity-mcp-test-no-hooks", "-c", "user.name=Version test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false", "commit", "-m", "Corrupt Antigravity JSON"]);
  const corruptCommit = git(root, ["rev-parse", "HEAD"]);
  git(root, ["rm", "--quiet", antigravityManifestPath]);
  write(root, { [`${antigravityManifestPath}/nested.txt`]: "directory-entry" });
  git(root, ["add", "."]);
  git(root, ["-c", "core.hooksPath=.git/affinity-mcp-test-no-hooks", "-c", "user.name=Version test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false", "commit", "-m", "Directory at Antigravity manifest path"]);
  const directoryCommit = git(root, ["rev-parse", "HEAD"]);
  rmSync(join(root, antigravityManifestPath), { recursive: true, force: true });

  git(root, ["read-tree", "--reset", badAntigravity]);
  const symlinkBlob = execFileSync("git", ["hash-object", "-w", "--stdin"], {
    cwd: root,
    input: JSON.stringify({ name: "affinity-mcp", version: "0.5.5-dev.1" }),
    encoding: "utf8",
    stdio: "pipe",
  }).trim();
  git(root, ["update-index", "--add", "--cacheinfo", `120000,${symlinkBlob},.codex-plugin/plugin.json`]);
  const symlinkTree = git(root, ["write-tree"]);
  const symlinkManifestCommit = git(root, [
    "-c", "user.name=Version test", "-c", "user.email=test@example.invalid",
    "commit-tree", symlinkTree, "-p", badAntigravity, "-m", "Symlink at Codex manifest path",
  ]);
  git(root, ["read-tree", "--reset", badAntigravity]);

  write(root, files("0.6.0-dev.1"));
  assert.throws(() => checkRepository(root, { channel: "development", from: mismatchedCommit, stable: legacyStable }), /Version mismatch: Antigravity manifest\./);
  assert.throws(() => checkRepository(root, { channel: "development", from: corruptCommit, stable: legacyStable }), /Invalid JSON: \.antigravity-plugin\/plugin\.json\./);
  assert.throws(() => checkRepository(root, { channel: "development", from: directoryCommit, stable: legacyStable }), /Invalid Git baseline entry: \.antigravity-plugin\/plugin\.json\./);
  assert.throws(() => checkRepository(root, { channel: "development", from: symlinkManifestCommit, stable: legacyStable }), /Invalid Git baseline entry: \.codex-plugin\/plugin\.json\./);
  assert.equal(checkRepository(root, { channel: "development", from: badAntigravity, stable: legacyStable }).baselines.from.version, "0.5.5-dev.1");
});

test("partial clones fail when only the Antigravity manifest blob is missing without fetching or adding local objects", t => {
  const root = mkdtempSync(join(tmpdir(), "affinity-mcp-test-version-antigravity-partial-"));
  try {
    const seed = join(root, "seed");
    const clone = join(root, "clone");
    const tracePath = join(root, "affinity-mcp-test-git-trace.log");
    mkdirSync(seed);
    git(seed, ["init", "--quiet"]);
    git(seed, ["config", "uploadpack.allowFilter", "true"]);
    const stable = commit(seed, "0.5.4", proxyPath, { includeAntigravity: false });
    assert.equal(
      git(seed, ["ls-tree", "-r", "--name-only", stable, "--", antigravityManifestPath]),
      "",
      "Legacy baseline tree must not contain .antigravity-plugin/plugin.json",
    );
    const baseline = commit(seed, "0.6.0-dev.2");
    const antigravityBlob = git(seed, ["rev-parse", `${baseline}:${antigravityManifestPath}`]);
    const otherPaths = [".codex-plugin/plugin.json", ".claude-plugin/plugin.json", ".claude-plugin/marketplace.json", proxyPath];
    for (const path of otherPaths) {
      assert.notEqual(antigravityBlob, git(seed, ["rev-parse", `${baseline}:${path}`]), "Antigravity manifest must have a distinct blob ID");
    }
    git(root, ["-c", "protocol.file.allow=always", "clone", "--filter=blob:none", "--no-checkout", pathToFileURL(seed).href, clone]);
    write(clone, files("0.6.0-dev.3"));
    for (const [targetCommit, paths] of [[baseline, otherPaths], [stable, otherPaths]]) {
      for (const path of paths) {
        const bytes = execFileSync("git", ["--no-lazy-fetch", "show", `${targetCommit}:${path}`], { cwd: seed, stdio: "pipe" });
        const inserted = execFileSync("git", ["--no-lazy-fetch", "hash-object", "-w", "--stdin"], { cwd: clone, input: bytes, encoding: "utf8", stdio: "pipe" }).trim();
        assert.equal(inserted, git(seed, ["rev-parse", `${targetCommit}:${path}`]));
      }
    }
    const localObjects = () => ({
      packs: readdirSync(join(clone, ".git", "objects", "pack")).sort(),
      ids: git(clone, ["--no-lazy-fetch", "cat-file", "--batch-all-objects", "--batch-check=%(objectname)"]).split(/\r?\n/).sort(),
    });
    const before = localObjects();
    assert.equal(before.ids.includes(antigravityBlob), false, "Only the Antigravity manifest blob is absent before the CLI check");
    const result = spawnSync(process.execPath, [cli, "--root", clone, "--channel", "development", "--from", baseline, "--stable", stable], {
      encoding: "utf8",
      env: { ...process.env, GIT_TRACE: tracePath, GIT_NO_LAZY_FETCH: "0" },
    });
    const trace = readFileSync(tracePath, "utf8");
    const after = localObjects();
    const fetches = [...trace.matchAll(/built-in: git fetch\b/g)].length;
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "Cannot verify the requested Git baseline locally; confirm the commit and available objects. No fetch was attempted.\n");
    assert.ok(trace.includes(`show ${baseline}:${antigravityManifestPath}`), "Trace reaches the missing Antigravity manifest blob");
    assert.equal(fetches, 0);
    assert.deepEqual(after, before, "No pack or local object is added by the failed check");

    const antigravityBytes = execFileSync("git", ["--no-lazy-fetch", "show", `${baseline}:${antigravityManifestPath}`], { cwd: seed, stdio: "pipe" });
    const restoredBlob = execFileSync("git", ["--no-lazy-fetch", "hash-object", "-w", "--stdin"], { cwd: clone, input: antigravityBytes, encoding: "utf8", stdio: "pipe" }).trim();
    assert.equal(restoredBlob, antigravityBlob);
    const okTracePath = join(root, "affinity-mcp-test-git-trace-ok.log");
    const okResult = spawnSync(process.execPath, [cli, "--root", clone, "--channel", "development", "--from", baseline, "--stable", stable], {
      encoding: "utf8",
      env: { ...process.env, GIT_TRACE: okTracePath, GIT_NO_LAZY_FETCH: "0" },
    });
    const okTrace = readFileSync(okTracePath, "utf8");
    assert.equal(okResult.status, 0, okResult.stderr);
    assert.equal([...okTrace.matchAll(/built-in: git fetch\b/g)].length, 0);
    const parsed = JSON.parse(okResult.stdout);
    assert.equal(parsed.version, "0.6.0-dev.3");
    assert.equal(parsed.baselines.from.version, "0.6.0-dev.2");
    assert.equal(parsed.baselines.stable.version, "0.5.4");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("legacy merged bilingual changelogs map level-three categories without relaxing dated groups", t => {
  const root = fixture(t);
  const pairs = [
    ["Added", "新增"],
    ["Changed", "变更"],
    ["Fixed", "修复"],
    ["Deprecated", "废弃"],
    ["Removed", "移除"],
    ["Security", "安全"],
  ];
  const enBody = pairs.map(([en]) => `### ${en}\n\n- Entry.`).join("\n\n");
  const zhBody = pairs.map(([, zh]) => `### ${zh}\n\n- 条目。`).join("\n\n");
  write(root, files("0.6.0"));
  for (const heading of ["## [0.6.0] - 2026-12-07", "## [0.6.0](release) - 2026-12-07", "## **[0.6.0]** - 2026-12-07"]) {
    write(root, {
      "CHANGELOG.md": `# Affinity MCP Changelog\n\n${heading}\n\n${enBody}\n`,
      "CHANGELOG.zh-cn.md": `# Affinity MCP 更新日志\n\n${heading}\n\n${zhBody}\n`,
    });
    assert.equal(checkRepository(root, { channel: "stable" }).version, "0.6.0", heading);
  }
  for (const badZh of [zhBody.replace("### 修复", "### 变更"), zhBody.replace("### 修复", "#### 修复")]) {
    write(root, {
      "CHANGELOG.md": `# Affinity MCP Changelog\n\n## [0.6.0] - 2026-12-07\n\n${enBody}\n`,
      "CHANGELOG.zh-cn.md": `# Affinity MCP 更新日志\n\n## [0.6.0] - 2026-12-07\n\n${badZh}\n`,
    });
    assert.throws(() => checkRepository(root, { channel: "stable" }), /Bilingual CHANGELOG/);
  }
  write(root, files("0.6.1"));
  write(root, {
    "CHANGELOG.md": "# Affinity MCP Changelog\n\n## 2026-12-14\n\n### 0.6.1\n\n#### Fixed\n\n- Fix.\n\n## [0.6.0] - 2026-12-07\n\n### Fixed\n\n- Legacy fix.\n\n## 2026-10-27\n\n### 0.5.4\n\n#### Changed\n\n- Earlier.\n",
    "CHANGELOG.zh-cn.md": "# Affinity MCP 更新日志\n\n## 2026-12-14\n\n### 0.6.1\n\n#### 修复\n\n- 修复。\n\n## [0.6.0] - 2026-12-07\n\n### 修复\n\n- 旧修复。\n\n## 2026-10-27\n\n### 0.5.4\n\n#### 变更\n\n- 更早。\n",
  });
  assert.equal(checkRepository(root, { channel: "stable" }).version, "0.6.1");
  for (const [en, zh] of [
    ["# Affinity MCP Changelog\n\n## 2026-12-07\n\n### 0.6.0\n\n### Fixed\n\n- Fix.\n",
     "# Affinity MCP 更新日志\n\n## 2026-12-07\n\n### 0.6.0\n\n### 修复\n\n- 修复。\n"],
    ["# Affinity MCP Changelog\n\n## [0.6.0] - 2026-12-07\n\n### Fixed\n\n- Legacy.\n\n## 2026-10-27\n\n### 0.5.4\n\n### Fixed\n\n- Dated.\n",
     "# Affinity MCP 更新日志\n\n## [0.6.0] - 2026-12-07\n\n### 修复\n\n- 旧。\n\n## 2026-10-27\n\n### 0.5.4\n\n### 修复\n\n- 日期。\n"],
  ]) {
    write(root, files("0.6.0"));
    write(root, { "CHANGELOG.md": en, "CHANGELOG.zh-cn.md": zh });
    assert.throws(() => checkRepository(root, { channel: "stable" }), /Bilingual CHANGELOG/);
  }
});
