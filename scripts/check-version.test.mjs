import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkRepository, extractReleaseNotes, parseVersion } from "./check-version.mjs";
import { setVersion } from "./set-version.mjs";

const cli = fileURLToPath(new URL("./check-version.mjs", import.meta.url));
const repo = fileURLToPath(new URL("../", import.meta.url));

function write(root, files) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
}

function baseFiles(version, { enChangelog, zhChangelog } = {}) {
  return {
    ".codex-plugin/plugin.json": JSON.stringify({ name: "affinity-mcp", version }, null, 2) + "\n",
    ".claude-plugin/plugin.json": JSON.stringify({ name: "affinity-mcp", version }, null, 2) + "\n",
    ".claude-plugin/marketplace.json": JSON.stringify({
      name: "affinity-mcp",
      metadata: { version: "9.9.9" },
      plugins: [{ name: "affinity-mcp", version }],
    }, null, 2) + "\n",
    ".antigravity-plugin/plugin.json": JSON.stringify({ name: "affinity-mcp", version }, null, 2) + "\n",
    "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs":
      `const PROXY_VERSION = "${version}";\n` +
      `const a = { clientInfo: { name: "affinity-mcp-proxy", version: PROXY_VERSION } };\n` +
      `const b = { serverInfo: { name: "affinity-mcp", version: PROXY_VERSION } };\n`,
    "CHANGELOG.md": enChangelog ?? "# Affinity MCP Changelog\n\n## Unreleased\n\n### Changed\n\n- Pending change.\n\n## 0.6.3 - 2026-12-15\n\n### Changed\n\n- Released item.\n",
    "CHANGELOG.zh-cn.md": zhChangelog ?? "# Affinity MCP 更新日志\n\n## 未发布\n\n### 变更\n\n- 待发布变更。\n\n## 0.6.3 - 2026-12-15\n\n### 变更\n\n- 已发布条目。\n",
  };
}

function fixture(t, files) {
  const root = mkdtempSync(join(tmpdir(), "affinity-mcp-test-version-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, files);
  return root;
}

test("current repository passes static development version check and extracts release notes", () => {
  const result = checkRepository(repo, { channel: "development" });
  assert.equal(result.mode, "static");
  assert.equal(result.channel, "development");

  const notes = execFileSync(process.execPath, [cli, "--root", repo, "--extract-notes", "0.6.3"], { encoding: "utf8" }).trim();
  assert.match(notes, /^### Changed\n\n- Updated plugin listing descriptions/);
  assert.doesNotMatch(notes, /## 0\.6\.2/);
});

test("parseVersion validates strict stable and SemVer development formats", () => {
  assert.equal(parseVersion("0.7.0", "stable").prerelease, null);
  assert.equal(parseVersion("0.7.0-dev.2", "development").prerelease, "dev.2");
  assert.equal(parseVersion("0.7.0-rc.1", "development").prerelease, "rc.1");
  assert.equal(parseVersion("0.7.0", "development").value, "0.7.0");
  for (const bad of ["v0.7.0", "0.7", "01.2.3", "0.7.0+build.1", "0.7.0-dev.01", ""]) {
    assert.throws(() => parseVersion(bad, "development"), /Invalid development version/, bad);
  }
  assert.throws(() => parseVersion("0.7.0-dev.1", "stable"), /Invalid stable version/);
});

test("five-source consistency catches mismatch and direct proxy string literals", t => {
  const root = fixture(t, baseFiles("0.7.0-dev.2"));
  assert.equal(checkRepository(root).version, "0.7.0-dev.2");

  write(root, { ".antigravity-plugin/plugin.json": JSON.stringify({ name: "affinity-mcp", version: "0.7.0-dev.3" }) });
  assert.throws(() => checkRepository(root), /Version mismatch: Antigravity manifest/);

  write(root, {
    ".antigravity-plugin/plugin.json": JSON.stringify({ name: "affinity-mcp", version: "0.7.0-dev.2" }),
    "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs":
      'const PROXY_VERSION = "0.7.0-dev.2";\nconst a = { clientInfo: { version: "0.7.0-dev.2" } };\nconst b = { serverInfo: { version: PROXY_VERSION } };\n',
  });
  assert.throws(() => checkRepository(root), /Expected one version declaration: proxy clientInfo/);
});

test("setVersion updates all five version sources and preserves marketplace metadata.version", t => {
  const root = fixture(t, baseFiles("0.7.0-dev.2"));
  assert.deepEqual(setVersion(root, "0.7.0-dev.2").updated, []);

  const result = setVersion(root, "0.7.0");
  assert.equal(result.version, "0.7.0");
  assert.equal(result.updated.length, 5);
  const market = JSON.parse(readFileSync(join(root, ".claude-plugin/marketplace.json"), "utf8"));
  assert.equal(market.metadata.version, "9.9.9");
  assert.equal(market.plugins[0].version, "0.7.0");
  assert.match(readFileSync(join(root, "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"), "utf8"), /const PROXY_VERSION = "0\.7\.0";/);
  assert.throws(() => setVersion(root, "v0.7.1"), /Invalid development version/);
});

test("supports standard Keep a Changelog releases and rejects invalid structures", t => {
  const standardEn = "# Affinity MCP Changelog\n\n## 0.7.0 - 2026-12-25\n\n### Added\n\n- New thing.\n\n### Fixed\n\n- Fix thing.\n\n## 0.6.3 - 2026-12-15\n\n### Changed\n\n- Old thing.\n";
  const standardZh = "# Affinity MCP 更新日志\n\n## 0.7.0 - 2026-12-25\n\n### 新增\n\n- 新功能。\n\n### 修复\n\n- 修复项。\n\n## 0.6.3 - 2026-12-15\n\n### 变更\n\n- 旧条目。\n";
  const root = fixture(t, baseFiles("0.7.0", { enChangelog: standardEn, zhChangelog: standardZh }));
  assert.equal(checkRepository(root, { channel: "stable" }).version, "0.7.0");
  assert.equal(extractReleaseNotes(standardEn, "0.7.0"), "### Added\n\n- New thing.\n\n### Fixed\n\n- Fix thing.");

  const bracketedEn = standardEn.replace("## 0.7.0 - 2026-12-25", "## [0.7.0] - 2026-12-25");
  const bracketedZh = standardZh.replace("## 0.7.0 - 2026-12-25", "## [0.7.0] - 2026-12-25");
  write(root, { "CHANGELOG.md": bracketedEn, "CHANGELOG.zh-cn.md": bracketedZh });
  assert.equal(checkRepository(root, { channel: "stable" }).version, "0.7.0");
  assert.equal(extractReleaseNotes(bracketedEn, "0.7.0"), "### Added\n\n- New thing.\n\n### Fixed\n\n- Fix thing.");
  assert.throws(() => extractReleaseNotes(bracketedEn, "0.9.9"), /not found/);

  for (const [en, zh, expected] of [
    [standardEn.replace("## 0.7.0 - 2026-12-25", "## Unreleased\n\n### Changed\n\n- Draft.\n\n## 0.7.0 - 2026-12-25"), standardZh.replace("## 0.7.0 - 2026-12-25", "## 未发布\n\n### 变更\n\n- 草稿。\n\n## 0.7.0 - 2026-12-25"), /Unreleased/],
    [standardEn.replace("2026-12-25", "2026-02-30"), standardZh.replace("2026-12-25", "2026-02-30"), /Invalid CHANGELOG date/],
    [standardEn.replace("## 0.7.0", "## v0.7.0"), standardZh.replace("## 0.7.0", "## v0.7.0"), /without a v prefix/],
    [standardEn.replace("### Fixed\n\n- Fix thing.\n\n", ""), standardZh, /Bilingual CHANGELOG/],
    [standardEn.replace("- New thing.", "- New thing.\n\n### Removed\n"), standardZh.replace("- 新功能。", "- 新功能。\n\n### 移除\n"), /Empty changelog category/],
    [standardEn.replace("### Added\n\n- New thing.\n\n### Fixed\n\n- Fix thing.", "### Fixed\n\n- Fix thing.\n\n### Added\n\n- New thing."), standardZh.replace("### 新增\n\n- 新功能。\n\n### 修复\n\n- 修复项。", "### 修复\n\n- 修复项。\n\n### 新增\n\n- 新功能。"), /standard order/],
    [standardEn.replace("- New thing.", "- <h3>0.9.0</h3>"), standardZh.replace("- 新功能。", "- <h3>0.9.0</h3>"), /HTML headings/],
    [standardEn.replace("- New thing.", "- Item.\n\n  ### 0.9.0"), standardZh.replace("- 新功能。", "- 项目。\n\n  ### 0.9.0"), /nested/],
    [standardEn.replace("0.6.3", "0.7.0"), standardZh.replace("0.6.3", "0.7.0"), /Duplicate CHANGELOG version/],
    [standardEn.replace("## 0.6.3 - 2026-12-15\n\n### Changed", "## 2026-12-15\n\n### 0.6.3\n\n#### Changed"), standardZh.replace("## 0.6.3 - 2026-12-15\n\n### 变更", "## 2026-12-15\n\n### 0.6.3\n\n#### 变更"), /Unexpected CHANGELOG heading/],
  ]) {
    write(root, { "CHANGELOG.md": en, "CHANGELOG.zh-cn.md": zh });
    assert.throws(() => checkRepository(root, { channel: "stable" }), expected);
  }
});

test("CLI rejects invalid flags and enforces stable checks", t => {
  const root = fixture(t, baseFiles("0.7.0-dev.2"));
  const devOk = spawnSync(process.execPath, [cli, "--root", root], { encoding: "utf8" });
  assert.equal(devOk.status, 0, devOk.stderr);

  const stableFail = spawnSync(process.execPath, [cli, "--root", root, "--channel", "stable"], { encoding: "utf8" });
  assert.equal(stableFail.status, 1);
  assert.match(stableFail.stderr, /Invalid stable version/);

  const badFlag = spawnSync(process.execPath, [cli, "--unknown"], { encoding: "utf8" });
  assert.equal(badFlag.status, 1);
  assert.match(badFlag.stderr, /Usage:/);
});
