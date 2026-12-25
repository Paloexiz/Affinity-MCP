import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs, { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkLinks, checkProductionTree } from "./check-links.mjs";
import { checkRepository } from "./check-version.mjs";
import { exportProduction } from "./export-production.mjs";

const cli = fileURLToPath(new URL("./export-production.mjs", import.meta.url));
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "affinity-mcp-test-export-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, "source");
  mkdirSync(root);
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: "pipe" }).trim();
  function write(path, bytes) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), bytes);
  }
  function commit() {
    git("add", "-A");
    git("-c", "user.name=Export test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgSign=false", "-c", "core.hooksPath=.git/no-hooks", "commit", "-qm", "Synthetic release");
    return git("rev-parse", "HEAD");
  }
  git("init", "-q");
  git("config", "core.autocrlf", "false");
  const manifest = { name: "affinity-mcp", version: "1.0.0", repository: "https://github.com/example/plugin" };
  const proxy = "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs";
  const production = {
    ".codex-plugin/plugin.json": JSON.stringify(manifest),
    ".claude-plugin/plugin.json": JSON.stringify(manifest),
    ".antigravity-plugin/plugin.json": JSON.stringify(manifest),
    ".claude-plugin/marketplace.json": JSON.stringify({ plugins: [manifest] }),
    [proxy]: 'const PROXY_VERSION = "1.0.0";\nconst a = { clientInfo: { version: PROXY_VERSION }, serverInfo: { version: PROXY_VERSION } };\n',
    "assets/image.png": Buffer.from([0xff, 0x00, 0x0d, 0x0a, 0xfe]),
    "README.md": "[Versions](docs/versioning.md)\n",
    "README.zh-cn.md": "[版本](docs/versioning.md#rules)\n",
    ".gitignore": "ignored-only-in-production\n",
    "CHANGELOG.md": "# Affinity MCP Changelog\n\n## 1.0.0 - 2026-01-01\n\n### Changed\n\n- Release.\n",
    "CHANGELOG.zh-cn.md": "# Affinity MCP 更新日志\n\n## 1.0.0 - 2026-01-01\n\n### 变更\n\n- 发布。\n",
  };
  const entries = Object.keys(production).map(path => ({
    path,
    source: path === ".gitignore" ? "scripts/production.gitignore" : path,
    transform: path.startsWith("README") ? "readme" : "copy",
  }));
  for (const { path, source } of entries) write(source, production[path]);
  write(".gitignore", "ignored-only-in-development\n");
  write("scripts/production-files.json", JSON.stringify(entries));
  write("docs/versioning.md", '<a id="production-content"></a>\n# Versioning\n');
  chmodSync(join(root, proxy), 0o755);
  return { root, out: join(dir, "export"), git, write, commit, proxy, entries };
}

test("export CLI uses one pinned commit despite dirty files, preserving mappings, bytes and executable mode", t => {
  const { root, out, git, write, commit, proxy, entries } = fixture(t);
  const sha = commit();
  const expected = new Map(entries.map(({ source }) => [source, readFileSync(join(root, source))]));
  for (const path of ["scripts/production-files.json", "CHANGELOG.md", "CHANGELOG.zh-cn.md", "assets/image.png", "README.md", proxy]) write(path, "dirty");
  write("private.txt", "untracked");
  const status = git("status", "--porcelain");
  const result = JSON.parse(execFileSync(process.execPath, [cli, "--root", root, "--commit", sha, "--output", out], { encoding: "utf8" }));
  assert.equal(result.files, entries.length);
  assert.equal(result.commit, sha);
  assert.equal(result.version, "1.0.0");
  for (const { path, source, transform } of entries) {
    const bytes = expected.get(source);
    const wanted = transform === "readme" ? Buffer.from(bytes.toString().replace("docs/versioning.md", `https://github.com/example/plugin/blob/${sha}/docs/versioning.md`)) : bytes;
    assert.deepEqual(readFileSync(join(out, path)), wanted, path);
  }
  if (process.platform !== "win32") assert.ok(statSync(join(out, proxy)).mode & 0o111);
  assert.ok(!existsSync(join(out, "private.txt")));
  writeFileSync(join(out, "keep"), "keep");
  assert.throws(() => exportProduction(root, sha, out), { code: "EEXIST" });
  assert.equal(readFileSync(join(out, "keep"), "utf8"), "keep");
  assert.equal(git("status", "--porcelain"), status);
});

test("export rejects moving refs, unreleased changelogs, development versions, and missing README link", t => {
  const { root, out, write, commit } = fixture(t);
  const sha = commit();
  assert.throws(() => exportProduction(root, "HEAD", out), /full-development-commit-SHA/);
  assert.throws(() => exportProduction(root, sha, join(root, ".git", "export")), /outside/);
  write("README.md", "No development guide link");
  assert.throws(() => exportProduction(root, commit(), out), /Missing versioning guide link/);
  assert.ok(!existsSync(out));
  write("README.md", "[Versions](docs/versioning.md)\n");
  write("CHANGELOG.md", "# Affinity MCP Changelog\n\n## Unreleased\n\n### Changed\n\n- Pending.\n\n## 1.0.0 - 2026-01-01\n\n### Changed\n\n- Release.\n");
  write("CHANGELOG.zh-cn.md", "# Affinity MCP 更新日志\n\n## 未发布\n\n### 变更\n\n- 待定。\n\n## 1.0.0 - 2026-01-01\n\n### 变更\n\n- 发布。\n");
  assert.throws(() => exportProduction(root, commit(), out), /Unreleased/);
  write("CHANGELOG.md", "# Affinity MCP Changelog\n\n## 1.0.0 - 2026-01-01\n\n### Changed\n\n- Release.\n");
  write("CHANGELOG.zh-cn.md", "# Affinity MCP 更新日志\n\n## 1.0.0 - 2026-01-01\n\n### 变更\n\n- 发布。\n");
  write(".codex-plugin/plugin.json", '{"name":"affinity-mcp","version":"1.0.0-dev.1"}');
  assert.throws(() => exportProduction(root, commit(), out), /Invalid stable version/);
  assert.ok(!existsSync(out));
});

test("failed production tree validation preserves files added by another writer", t => {
  const { root, out, commit } = fixture(t);
  const sha = commit();
  const destination = join(fs.realpathSync(dirname(out)), "export");
  const note = join(destination, "review-note.txt");
  const readdir = fs.readdirSync;
  const inspection = t.mock.method(fs, "readdirSync", function (path, ...args) {
    if (path === destination) writeFileSync(note, "independent bytes\n", { flag: "wx" });
    return readdir(path, ...args);
  });
  syncBuiltinESMExports();
  try {
    assert.throws(() => exportProduction(root, sha, out), /Incomplete production export retained.*Unexpected production entry: review-note.txt/);
    assert.equal(readFileSync(note, "utf8"), "independent bytes\n");
  } finally {
    inspection.mock.restore();
    syncBuiltinESMExports();
  }
});

test("stable checks and exports reject future releases, nested headings, and HTML headings", t => {
  const { root, out, write, commit } = fixture(t);
  const originals = new Map(["CHANGELOG.md", "CHANGELOG.zh-cn.md"].map(path => [path, readFileSync(join(root, path), "utf8")]));
  const check = () => checkRepository(root, { channel: "stable" });
  const cases = [
    [(s, p) => s.replace("## 1.0.0 - 2026-01-01", `## 1.0.1 - 2026-01-02\n\n${p === "CHANGELOG.md" ? "No user-visible changes." : "无用户可见变更。"}\n\n## 1.0.0 - 2026-01-01`), /First stable CHANGELOG entry/],
    [s => s.replace("- Release.", "- Item.\n\n  ### 1.1.0\n\n  - Future.").replace("- 发布。", "- 项目。\n\n  ### 1.1.0\n\n  - 未来。"), /heading cannot be nested/],
    [s => s.replace("- Release.", "- <H3 title='details'>1.1.0</H3>").replace("- 发布。", "- <H3 title='details'>1.1.0</H3>"), /HTML headings/],
    [s => s.replace("## 1.0.0 - 2026-01-01", "## v1.1.0 - 2026-01-02\n\n## 1.0.0 - 2026-01-01"), /without a v prefix/],
    [(s, p) => s.replace("## 1.0.0 - 2026-01-01", `## [1.1.0](guide) - 2026-01-02\n\n${p === "CHANGELOG.md" ? "No user-visible changes." : "无用户可见变更。"}\n\n## 1.0.0 - 2026-01-01`), /First stable CHANGELOG entry/],
  ];
  for (const [change, diagnostic] of cases) {
    for (const [path, source] of originals) write(path, change(source, path));
    assert.throws(check, diagnostic);
    assert.throws(() => exportProduction(root, commit(), out), diagnostic);
    assert.ok(!existsSync(out));
  }
  for (const [path, original] of originals) {
    write(path, original.replace("- Release.", '- Literal `<h3>1.1.0</h3>` and <span title="<h3>">text</span>. <!-- <h2> -->').replace("- 发布。", '- 字面 `<h3>1.1.0</h3>` 和 <span title="<h3>">文本</span>。 <!-- <h2> -->'));
  }
  assert.equal(check().version, "1.0.0");
  assert.equal(exportProduction(root, commit(), out).version, "1.0.0");
});

test("both README spellings pin to the same commit and preserve fragments and other links", t => {
  const { root, out, write, commit } = fixture(t);
  const body = base => `[Guide](${base}docs/versioning.md) / [File list](${base}docs/versioning.md#production-content) / [Other](assets/image.png)\n`;
  const sources = { "README.md": body("./") + body(""), "README.zh-cn.md": body("") + body("./") };
  for (const [path, markdown] of Object.entries(sources)) write(path, markdown);
  const sha = commit();
  exportProduction(root, sha, out);
  const pinned = body(`https://github.com/example/plugin/blob/${sha}/`);
  for (const [path, markdown] of Object.entries(sources)) {
    assert.equal(readFileSync(join(out, path), "utf8"), pinned + pinned);
    assert.equal(readFileSync(join(root, path), "utf8"), markdown);
  }
});

test("pin rendered guide destinations without rewriting Markdown examples, titles or labels", t => {
  const { root, out, write, commit, entries } = fixture(t);
  function guideMarkup(path) {
    return [
      ...["<!-->", "<!--->", "<!-- note --!>"].map(comment => `${comment}<a href="${path}#production-content">Guide</a><!-- end -->`),
      `<?layout>\n<a href="${path}">Guide</a>\n?>`,
      `<![CDATA[layout>\n<a href="${path}">Guide</a>\n]]>`,
      `<p><a title=a"b href="${path}">Guide</a></p>`,
      `<p><a href=${path} title=a'b>Guide</a></p>`,
      `<div>\n<a title=a<b href=${path}>Guide</a>\n</div>`,
      `Note <textarea> and [Guide](${path})`,
      `Note <style> and <a href="${path}">Guide</a>`,
      `<noscript><a href="${path}">Guide</a></noscript>`,
      `Note <noscript> and [Guide](${path}) and <a href="${path}">Guide</a>`,
      `<a href="${path === "docs/versioning.md" ? "d&#111;cs&sol;versioning&period;md" : path}#production-content">Guide</a>`,
    ];
  }
  function markdown(plain, dotted, escaped, entityNumeric = plain, entityNamed = plain, entityAngle = plain, entityRef = plain) {
    return [
      `[Guide](${dotted} "docs/versioning.md")`,
      `[Details](<${plain}#production-content> 'File list')`,
      `[Escaped](${escaped}#production-content "File list")`,
      `[EntityNumeric](${entityNumeric}#production-content "docs&#47;versioning.md")`,
      `[EntityNamed](${entityNamed}#production-content)`,
      `[EntityAngle](<${entityAngle}#production-content>)`,
      "[EntityRef][entity-ref]",
      `[entity-ref]: ${entityRef}#production-content`,
      "[Read][docs/versioning.md] and [docs/versioning.md].",
      `[docs/versioning.md]: <${dotted}#production-content> "Details"`,
      `<a href="${plain}">docs/versioning.md</a>`,
      ...guideMarkup(plain),
      '<svg><![CDATA[<a href="docs/versioning.md">example</a>]]></svg>',
      '<!-- <a href="docs/versioning.md">commented out</a> -->',
      "[External](https://example.org/docs/versioning.md)",
      "Mirror at ftp://example.org/archive",
      "[Other](assets/image.png)",
      "[Other file][./docs/versioning.md]",
      "[./docs/versioning.md]: assets/image.png",
      String.raw`[AFFINITY-GUIDE-DESTINATION.MD]: affinity-guide-destination\.md`,
      "[AFFINITYVERSIONINGLINKPROBE]: assets/image.png",
      "`[Example](./docs/versioning.md)`",
      "`[Example](docs&#47;versioning.md)`",
      "```md\n[Example](docs/versioning.md)\n```",
    ].join("\n\n") + "\n";
  }
  const original = markdown(
    "docs/versioning.md",
    "./docs/versioning.md",
    String.raw`\.\/docs\/versioning\.md`,
    "docs&#47;versioning.md",
    "d&#111;cs&#x2F;versioning&period;md",
    "./docs&sol;versioning.md",
    "docs&#47;versioning.md",
  );
  for (const path of ["README.md", "README.zh-cn.md"]) write(path, original);
  assert.equal(checkLinks(root).ok, true);
  const sha = commit();
  exportProduction(root, sha, out);
  const pinned = `https://github.com/example/plugin/blob/${sha}/docs/versioning.md`;
  for (const path of ["README.md", "README.zh-cn.md"]) {
    assert.equal(readFileSync(join(out, path), "utf8"), markdown(pinned, pinned, pinned));
    assert.equal(readFileSync(join(root, path), "utf8"), original);
  }
  for (const markup of [
    ...guideMarkup("docs/versioning.md"),
    "[Guide](docs&#47;versioning.md)",
    ...["<?layout>", "<![CDATA[layout>"].map(prefix => `${prefix}\n<a href="docs/versioning.md">Guide</a>`),
  ]) {
    writeFileSync(join(out, "README.md"), `[Pinned](${pinned})\n\n${markup}\n`);
    assert.throws(() => checkProductionTree(out, entries, root), /Production link requires a development file/);
  }
});

test("all packaged Markdown checks rendered local dependencies", t => {
  const { root, out, write, commit, entries } = fixture(t);
  const markup = "Note <textarea> and [Guide](docs/internal.md)";
  write("docs/internal.md", "# Internal\n");
  write("README.md", "<noscript><a href='./docs/versioning.md'>Guide</a></noscript>");
  write("README.zh-cn.md", "说明 <noscript> [版本](docs/versioning.md)");
  const good = commit();
  exportProduction(root, good, out);
  for (const path of ["README.md", "README.zh-cn.md"]) {
    assert.ok(readFileSync(join(out, path), "utf8").includes(`/blob/${good}/docs/versioning.md`));
  }
  for (const path of ["README.md", "CHANGELOG.md"]) {
    const published = readFileSync(join(out, path));
    writeFileSync(join(out, path), markup);
    assert.throws(() => checkProductionTree(out, entries, root), /Production link requires a development file/);
    writeFileSync(join(out, path), published);
  }
  write("README.md", "[Guide](docs/versioning.md)\n\n" + markup);
  assert.throws(() => checkLinks(root), /Production link requires a development file/);
  assert.throws(() => exportProduction(root, commit(), out + "-invalid"), /Production link requires a development file/);
});
