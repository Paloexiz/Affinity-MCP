import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs, { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildReleaseChangelogs } from "./build-release-changelog.mjs";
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
    [proxy]: 'const a = { clientInfo: { version: "1.0.0" }, serverInfo: { version: "1.0.0" } };\n',
    "assets/image.png": Buffer.from([0xff, 0x00, 0x0d, 0x0a, 0xfe]),
    "README.md": "[Versions](docs/versioning.md)\n",
    "README.zh-cn.md": "[版本](docs/versioning.md#rules)\n",
    ".gitignore": "ignored-only-in-production\n",
    "CHANGELOG.md": "",
    "CHANGELOG.zh-cn.md": "",
  };
  const entries = Object.keys(production).map(path => ({
    path, source: ({ ".gitignore": "scripts/production.gitignore", "CHANGELOG.md": "CHANGELOG.release.md", "CHANGELOG.zh-cn.md": "CHANGELOG.release.zh-cn.md" })[path] ?? path,
    transform: path.startsWith("README") ? "readme" : "copy",
  }));
  for (const { path, source } of entries) write(source, production[path]);
  write(".gitignore", "ignored-only-in-development\n");
  write("scripts/production-files.json", JSON.stringify(entries));
  write("docs/README.md", "当前仓库清单为插件 `1.0.0`");
  write("docs/architecture.md", "插件标识 `1.0.0`");
  write("docs/sdk/README.md", "| 仓库插件版本 | `1.0.0`\n| 代理报告版本 | `1.0.0`");
  write("docs/versioning.md", '<a id="production-content"></a>\n## Files\n' + entries.map(({ path }) => "| `" + path + "` |").join("\n"));
  for (const [path, title, changed] of [
    ["CHANGELOG.md", "Affinity MCP Changelog", "Changed"], ["CHANGELOG.zh-cn.md", "Affinity MCP 更新日志", "变更"],
  ]) write(path, `# ${title}\n\n## 2026-01-01\n\n### 1.0.0\n\n#### ${changed}\n\n- Release.\n\n### 1.0.0-dev.1\n\n#### ${changed}\n\n- Development.\n`);
  for (const [path, content] of buildReleaseChangelogs(path => readFileSync(join(root, path), "utf8"))) write(path, content);
  chmodSync(join(root, proxy), 0o755);
  return { root, out: join(dir, "export"), git, write, commit, proxy, entries };
}

test("export CLI uses one pinned commit despite dirty files, preserving mappings, bytes and executable mode", t => {
  const { root, out, git, write, commit, proxy, entries } = fixture(t);
  const sha = commit();
  const expected = new Map(entries.map(({ source }) => [source, readFileSync(join(root, source))]));
  for (const path of ["scripts/production-files.json", "CHANGELOG.release.md", "CHANGELOG.release.zh-cn.md", "assets/image.png", "README.md", proxy]) write(path, "dirty");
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

test("export rejects moving refs, stale release notes, development versions, and incomplete exports", t => {
  const { root, out, write, commit } = fixture(t);
  const sha = commit();
  assert.throws(() => exportProduction(root, "HEAD", out), /full-development-commit-SHA/);
  assert.throws(() => exportProduction(root, sha, join(root, ".git", "export")), /outside/);
  write("README.md", "No development guide link");
  const badReadme = commit();
  assert.throws(() => exportProduction(root, badReadme, out), /Missing versioning guide link/);
  assert.ok(!existsSync(out));
  write("CHANGELOG.release.md", "stale");
  assert.throws(() => exportProduction(root, commit(), out), /Regenerate/);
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

test("a future bilingual release cannot be exported under an older manifest version", t => {
  const { root, out, write, commit } = fixture(t);
  const read = path => readFileSync(join(root, path), "utf8");
  const originals = new Map(["CHANGELOG.md", "CHANGELOG.zh-cn.md"].map(path => [path, read(path)]));
  for (const [before, diagnostic] of [["1.0.0", /First stable CHANGELOG entry/], ["1.0.0-dev.1", /newer than the plugin version/]]) {
    for (const [path, marker] of [["CHANGELOG.md", "No user-visible changes."], ["CHANGELOG.zh-cn.md", "无用户可见变更。"]]) {
      write(path, originals.get(path).replace(`### ${before}\n`, `### 1.0.1\n\n${marker}\n\n### ${before}\n`));
    }
    for (const [path, content] of buildReleaseChangelogs(read)) write(path, content);
    assert.throws(() => exportProduction(root, commit(), out), diagnostic);
    assert.ok(!existsSync(out));
  }
  for (const [path, original] of originals) write(path, original.replace("- Release.\n", "- Release.\n\n ### 1.10.0\n\n- Future.\n"));
  assert.throws(() => buildReleaseChangelogs(read), /Invalid release entry/);
  assert.throws(() => exportProduction(root, commit(), out), /newer than the plugin version/);
  assert.ok(!existsSync(out));
  for (const nested of ["### 1.10.0 ###", "### 1.10.0 <!-- Note -->", "### <span>1.10.0</span>", "### &nbsp;1&period;10&period;0&nbsp;",
    "## [1&period;10&period;0] - 2026-01-01", "## [**1.10.0**]  - 2026-01-01", "## 1.10.0", "1.10.0\n  ---", "##### 1.10.0"]) {
    for (const [path, original] of originals) write(path, original.replace("- Release.\n", `- Release.\n\n  ${nested}\n\n  - Future.\n`));
    assert.throws(() => buildReleaseChangelogs(read), /heading cannot be nested/);
    assert.throws(() => exportProduction(root, commit(), out), /heading cannot be nested/);
    assert.ok(!existsSync(out));
  }
  for (const [path, original] of originals) write(path, original.replace("- Release.\n", "- Release.\n\n  ## 2030-01-01\n\n  - Other.\n"));
  assert.throws(() => buildReleaseChangelogs(read), /top-level date group/);
  assert.throws(() => exportProduction(root, commit(), out), /top-level date group/);
  assert.ok(!existsSync(out));
  for (const [path, original] of originals) write(path, original.replace("- Release.\n", "- <H3 title='details'>1.10.0</H3>\n"));
  assert.throws(() => buildReleaseChangelogs(read), /instead of HTML headings/);
  assert.throws(() => exportProduction(root, commit(), out), /instead of HTML headings/);
  assert.ok(!existsSync(out));
  for (const [path, original] of originals) {
    write(path, original.replace("- Release.\n", '- Literal `<h3>1.10.0</h3>` and <span title="<h3>">text</span>. <!-- <h2> -->\n'));
  }
  for (const [path, content] of buildReleaseChangelogs(read)) write(path, content);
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

test("stable checks, release histories and exports reject hidden headings and pending releases", t => {
  const { root, out, write, commit } = fixture(t);
  const read = path => readFileSync(join(root, path), "utf8");
  const originals = new Map(["CHANGELOG.md", "CHANGELOG.zh-cn.md"].map(path => [path, read(path)]));
  const check = () => checkRepository(root, { channel: "stable" });
  const htmlItems = [
    ...["title", "textarea", "style", "script", "noscript"].map(tag => `- A <${tag}> example.\n- <h3>1.1.0</h3>`),
    "- Release. <noscript><h3>1.1.0</h3></noscript>",
    '- <textarea>example</textarea end="value"><h3>1.1.0</h3>',
    ...["<!-->", "<!--->", "<!-- note --!>"].map(comment => `- Item.\n\n  ${comment}<h3>1.1.0</h3>`),
    ...['a"b', "a'b", "a<b"].map(value => `- Item.\n\n  <h3 title=${value}>1.1.0</h3>`),
    '- Item.\n\n  <div class=a"b>\n  <h3>1.1.0</h3>\n  <!-- " -->\n  </div>',
    ...["<?layout>", "<![CDATA[layout>"].map(prefix => `- Item.\n\n  ${prefix}\n  <h3>1.1.0</h3>`),
  ];
  const nestedTitles = ["## [1.1.0](https://example.invalid) - 2026-01-02", "### [1.1.0]", "### v1.1.0", "### Release 1.1.0"];
  const cases = [
    ...htmlItems.map(item => [source => source.replace("- Release.", item), /instead of HTML headings/]),
    ...nestedTitles.map(title => [source => source.replace("- Release.", `- Item.\n\n  ${title}\n\n  - Future.`), /heading cannot be nested/]),
    ...["[1.1.0](guide)", "<!-- note --> [1.1.0](guide)", "**[1.1.0](guide)**", "<span>[1.1.0](guide)</span>"].flatMap(label =>
      ["## ", " ## "].map(prefix => [source => source.replace("## 2026-01-01", `${prefix}${label} - 2026-01-02\n\n## 2026-01-01`), /First stable CHANGELOG entry/])),
    ...["## [1.1.0](release) - [2026-01-02](date)", '## <a href="release">1.1.0</a> - 2026-01-02',
      "## [1.1.0] - [2026-01-02]", "### [1.1.0]", " ### [1.1.0]"].map(title =>
      [source => source.replace("## 2026-01-01", title + "\n\n## 2026-01-01"), /First stable CHANGELOG entry/]),
    ...[" ### v1.1.0", "v1.1.0\n---", "## [v1.1.0] - 2026-01-02",
      "## v1.1.0 - 2026-01-02", " ## v1.1.0 - 2026-01-02"].map(title =>
      [source => source.replace("## 2026-01-01", title + "\n\n## 2026-01-01"), /without a v prefix/]),
    [source => source.replace("## 2026-01-01", "[1.1.0]\n---\n\n## 2026-01-01"), /version heading level/],
    [(source, path) => source.replace("## 2026-01-01", (path === "CHANGELOG.md" ? "Unreleased" : "未发布") +
      "\n---\n\n- Pending.\n\n## 2026-01-01"), /Unreleased content requires a version heading/],
    [source => source.replace("## 2026-01-01", "### 1.1.0-dev.1\n\n## 2026-01-01"), /outside a date group/],
    [(source, path) => source + (path === "CHANGELOG.md" ? "\n## Unreleased\n" : "\n## 未发布\n"), /unreleased group must come first/],
    [(source, path) => source.replace("## 2026-01-01", (path === "CHANGELOG.md" ? "## [Unreleased]" : "## [未发布]") + "\n\n### 1.1.0-dev.1\n\n## 2026-01-01"), /must not retain a current development candidate/],
    ...["indented", "closing", "setext"].map(style => [(source, path) => {
      const group = path === "CHANGELOG.md" ? "Unreleased" : "未发布";
      const heading = style === "setext" ? group + "\n---" : "## " + group;
      const candidate = style === "indented" ? " ### 1.1.0-dev.1" : style === "closing" ? "### 1.1.0-dev.1 ###" : "### 1.1.0-dev.1";
      const category = path === "CHANGELOG.md" ? "Changed" : "变更";
      return source.replace("## 2026-01-01", `${heading}\n\n${candidate}\n\n#### ${category}\n\n- Pending.\n\n## 2026-01-01`);
    }, /must not retain a current development candidate/]),
  ];
  for (const [change, diagnostic] of cases) {
    for (const [path, source] of originals) write(path, change(source, path));
    assert.throws(check, diagnostic);
    assert.throws(() => buildReleaseChangelogs(read));
    assert.throws(() => exportProduction(root, commit(), out), diagnostic);
    assert.ok(!existsSync(out));
  }
  for (const [path, original] of originals) {
    write(path, original.replace("### 1.0.0\n", "### 1.0.0 \t\n").replace("- Release.", "- Release.\n\n  ```md\n  ### Example\n  <h3>Example</h3>\n  ```\n\n  <svg><![CDATA[<h3>Example</h3>]]></svg>"));
  }
  for (const [path, content] of buildReleaseChangelogs(read)) write(path, content);
  assert.equal(check().version, "1.0.0");
  assert.equal(exportProduction(root, commit(), out).version, "1.0.0");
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
