import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { checkLinks, checkProductionReferences } from "./check-links.mjs";
import { scanHtml } from "./html-tags.mjs";

const cli = fileURLToPath(new URL("./check-links.mjs", import.meta.url));
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "affinity-mcp-test-links-中文 space-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (path, content) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), content); };
  execFileSync("git", ["init", "-q"], { cwd: root });
  write(".gitignore", "/private/\n");
  write("docs/page.md", "# 测试标题\n\n<a id=\"explicit\"></a>\n## Repeat\n## Repeat\n");
  write("README.md", "[章节](docs/page.md#测试标题)\n[dup](docs/page.md#repeat-1)\n[a][ref]\n\n[ref]: docs/page.md#explicit\n<img src=\"assets/中文%20图.png\">\n");
  write("assets/中文 图.png", "image fixture");
  return { root, write, check: () => checkLinks(root, { production: false }) };
}

test("local Markdown, reference links, HTML, encoded spaces and duplicate anchors resolve", t => {
  const f = fixture(t);
  assert.equal(f.check().ok, true);
  f.write("README.md", "[balanced](<docs/a(b).md#one>)\n[inline](docs/a(b).md#one)\n");
  f.write("docs/a(b).md", "# One");
  assert.equal(f.check().ok, true);
});

test("Markdown destinations decode valid character references without widening disallowed targets", t => {
  const f = fixture(t);
  f.write("README.md", [
    "[num](docs&#47;page.md#explicit)",
    "[hex](docs&#x2F;page.md#explicit)",
    "[padded](docs&#0000047;page.md#explicit)",
    "[named](docs&sol;page&period;md#explicit)",
    "![img](assets&#47;中文%20图.png)",
  ].join("\n"));
  assert.equal(f.check().links, 5);
  for (const literal of ["docs&#47page.md#explicit", "docs&#00000047;page.md#explicit"]) {
    f.write("README.md", `[bad](${literal})`);
    assert.throws(() => f.check(), /Missing local link/, literal);
  }
  for (const disallowed of ["..&#47;outside.md", "&#47;etc/passwd", "javascript&#58;alert(1)"]) {
    f.write("README.md", `[bad](${disallowed})`);
    assert.throws(() => f.check(), /outside|absolute/i, disallowed);
  }
});

test("broken target, fragment, ignored file, traversal and absolute paths fail", t => {
  for (const target of ["missing.md", "docs/page.md#missing", "private/data.md", "../outside.md", "/etc/passwd"]) {
    const f = fixture(t); f.write("private/data.md", "private"); f.write("README.md", `[bad](${target})`);
    assert.throws(() => f.check(), /link|ignored|outside|absolute/i, target);
  }
  const f = fixture(t); f.write("README.md", "[missing][absent]\n");
  assert.throws(() => f.check(), /reference/);
});

test("shortcut links and images resolve only used definitions, with files and anchors checked", t => {
  const f = fixture(t);
  const definitions = "\n\n[User   Manual]: docs/page.md#explicit\n[logo]: <assets/中文%20图.png>\n[unused]: missing.md";
  f.write("README.md", "[USER Manual] ![Logo] [ordinary text]" + definitions);
  assert.equal(f.check().links, 2);
  for (const [use, target, error] of [
    ["[Manual]", "missing.md", /Missing local link/],
    ["![Manual]", "missing.png", /Missing local link/],
    ["[Manual]", "docs/page.md#absent", /Missing link anchor/],
    ["\\\\[Manual]", "missing.md", /Missing local link/],
  ]) {
    f.write("README.md", use + "\n\n[manual]: " + target);
    assert.throws(() => f.check(), error);
  }
});

test("literal shortcuts and labels inside other link syntax do not activate unused definitions", t => {
  const f = fixture(t);
  f.write("README.md", [
    "[Ghost](docs/page.md \"[Ghost]\") [Ghost][Page] [Page][] [ordinary]",
    "\\[Ghost] !\\[Ghost] `[Ghost]` <!-- ![Ghost] -->",
    '<span title="a > [Ghost]">text</span> <a href="docs/page.md" title="[Ghost]">page</a>',
    "```md", "[Ghost]", "```", "",
    '[Ghost]: missing.md "a [Ghost] title"', "[Page]: docs/page.md#explicit",
  ].join("\n"));
  assert.equal(f.check().links, 4);
  f.write("page.html", '<p>[Ghost]</p>\n[Ghost]: absent.md\n<a href="docs/page.md">page</a>');
  assert.equal(f.check().links, 5);
});

test("reference definitions can span lines and begin paragraphs in quote and list containers", t => {
  const f = fixture(t);
  f.write("README.md", [
    "[long label] [text][long label] [long label][]", "",
    "> [long", "> label]:", ">   docs/page.md#explicit", '>   "[Ghost]"', "",
    "- [Other]: docs/page.md#repeat", "", "[Other]", "", "[Ghost]: missing.md",
  ].join("\n"));
  assert.equal(f.check().links, 4);
  f.write("README.md", "[manual]\n\n[manual]:\n  missing.md\n");
  assert.throws(() => f.check(), /Missing local link/);
});

test("literal Markdown blocks, prose definitions and autolinks leave bracketed text alone", t => {
  const f = fixture(t);
  for (const literal of [
    "    [Ghost]", "-     [Ghost]", "> ~~~\n> [Ghost]\n> ~~~", "<pre>\n[Ghost]\n</pre>",
    "<![CDATA[\n[Ghost]\n]]>", "[plain][two\n\nwords]",
    "<!-- comment --> [Ghost]", "[Ghost<!-- comment -->]",
    "<div>\n[Ghost]\n</div>", "<https://example.invalid/[Ghost]>",
  ]) {
    f.write("README.md", literal + "\n\n[Ghost]: missing.md");
    assert.equal(f.check().links, 0, literal);
  }
  for (const prose of ["[Ghost]: missing.md this is prose", "Paragraph\n[Ghost]: missing.md", "[Ghost]: bad).md"]) {
    f.write("README.md", "[Ghost]\n\n" + prose);
    assert.equal(f.check().links, 0, prose);
  }
  f.write("README.md", "[[inner]](unused.md) [![inner]](docs/page.md)\n\n[inner]: docs/page.md#repeat");
  assert.equal(f.check().links, 3);
  f.write("README.md", "[ ]\n\n[ ]: missing.md");
  assert.equal(f.check().links, 0);
  for (const separator of ["---", "Heading\n=====", "* * *"]) {
    f.write("README.md", "[manual][] [text][manual] [manual]\n\n" + separator + "\n[manual]: docs/page.md");
    assert.equal(f.check().links, 3);
  }
  f.write("README.md", "[manual](not an inline link)\n\n[manual]: missing.md");
  assert.throws(() => f.check(), /Missing local link\/source: missing.md/);
  for (const use of ['\\<span title="[manual]">text', "10. Outer\n    - Inner\n\n        [manual]"]) {
    f.write("README.md", use + "\n\n[manual]: missing.md");
    assert.throws(() => f.check(), /Missing local link\/source: missing.md/);
  }
  f.write("docs/a(b).md", "# Page");
  f.write("README.md", "[guide]\n\n[guide]: docs/a\\(b\\).md#page");
  assert.equal(f.check().links, 1);
});

test("forced tracked ignored resources and symlinks cannot bypass local checks", t => {
  const f = fixture(t); f.write("private/data.md", "private");
  execFileSync("git", ["add", "-f", "private/data.md"], { cwd: f.root });
  f.write("README.md", "[bad](private/data.md)");
  assert.throws(() => f.check(), /ignored/i);
  if (process.platform !== "win32") {
    f.write("README.md", "[bad](link.md)"); symlinkSync("docs/page.md", join(f.root, "link.md"));
    assert.throws(() => f.check(), /symlink/i);
  }
});

test("code examples and external URLs do not become local links", t => {
  const f = fixture(t);
  f.write("README.md", "[official](https://example.invalid/page#x)\n`[example](absent.md)`\n```md\n[example](absent.md)\n```\n<!-- [comment](absent.md) -->");
  assert.equal(f.check().ok, true);
});

test("comment markers inside code cannot hide later active links", t => {
  const f = fixture(t); f.write("README.md", "[page](docs/page.md)");
  for (const prefix of ['```md\n<!--\n```\n-->\n', '<!--\n```md\n-->\n', '`<!--`\n-->\n', '``code `<!--``\n']) {
    f.write("docs/page.md", prefix + "[bad](missing.md)");
    assert.throws(() => f.check(), /Missing local link/, prefix);
  }
  f.write("docs/page.md", "<!--\n[example](missing.md)\n-->\n# Page");
  assert.equal(f.check().ok, true);
});

test("unsupported multiline or unmatched inline code fails instead of hiding links", t => {
  const f = fixture(t); f.write("README.md", "[page](docs/page.md)");
  for (const body of ['`literal\n\n<!-- hidden -->\n[bad](missing.md)\n\n`\n', '`code\na <!--\n`\n[bad](missing.md)\n', '`code\n<!--\n`\n[bad](missing.md)\n', 'An unmatched ` is literal Markdown.']) {
    f.write("docs/page.md", body);
    assert.throws(() => f.check(), /Unmatched or multiline inline code/, body);
  }
});

test("links after list-scoped code or HTML and escaped HTML remain visible", t => {
  const f = fixture(t);
  for (const block of ["- ~~~\n  example", "- <pre>\n  example", "- <script>\n  example"]) {
    for (const link of ["[manual](missing.md)", "[manual][manual]", "[manual]"]) {
      f.write("README.md", block + "\n\n" + link + "\n\n[manual]: missing.md");
      assert.throws(() => f.check(), /Missing local link\/source: missing.md/);
    }
  }
  for (const before of ["\\<!-- literal ", 'See <span title="<!--">example</span> ']) {
    f.write("README.md", before + "[manual]\n\n[manual]: missing.md");
    assert.throws(() => f.check(), /Missing local link\/source: missing.md/);
  }
  f.write("README.md", "- > ~~~\n  > [manual]\n  > ~~~\n\n[manual]: missing.md");
  assert.equal(f.check().links, 0);
  f.write("README.md", "[label][MiSSing   LABEL]");
  assert.throws(() => f.check(), /Unresolved link reference: missing label\./);
  f.write("README.md", "Example <textarea>[text][</textarea>] [manual]\n\n[manual]: missing.md");
  assert.throws(() => f.check(), /Missing local link\/source: missing.md/);
  for (const close of ["*</textarea>*", "[read </textarea>](unused.md)"]) {
    f.write("README.md", "Example <textarea>" + close + " [manual](missing.md)");
    assert.throws(() => f.check(), /Missing local link\/source: missing.md/);
  }
});

test("HTML attribute values and image descriptions retain their rendering context", t => {
  const f = fixture(t);
  for (const file of ["README.md", "snippet.html"]) {
    f.write(file, '<a title="<!-- comment" href="missing.md">x</a>');
    assert.throws(() => f.check(), /Missing local link\/source: missing.md/);
    f.write(file, '<script src="docs/page.md">const tag = \'<img src="missing.png">\';</script>');
    if (file.endsWith(".html")) assert.equal(f.check().ok, true);
    else assert.throws(f.check, /Missing local link\/source: missing.png/);
    f.write(file, '<script src="missing.js">0</script>');
    assert.throws(() => f.check(), /Missing local link\/source: missing.js/);
    f.write(file, '<svg><image xlink:href="missing.png" /></svg>');
    assert.throws(() => f.check(), /Missing local link\/source: missing.png/);
    f.write(file, "");
  }
  f.write("README.md", "[![alt [ghost] [text][unknown]](assets/中文%20图.png)](docs/page.md)\n\n[ghost]: missing.md");
  assert.equal(f.check().links, 2);
  f.write("README.md", "Visit ftp://ftp.example.org/manual");
  assert.equal(f.check().links, 0);
  f.write("README.md", "[explicit](ftp://ftp.example.org/manual)");
  assert.throws(() => f.check(), /Unsupported absolute\/local link/);
});

test("example and commented HTML attributes cannot satisfy a link anchor", t => {
  const f = fixture(t);
  f.write("README.md", "[anchor](docs/page.md#ghost)");
  for (const body of ['```html\n<a id="ghost"></a>\n```', '~~~html\n<a name="ghost"></a>\n~~~', '<!-- <a id="ghost"></a> -->', '`<a id="ghost"></a>`', 'The attribute id="ghost" is an example.', '<a data-id="ghost"></a>']) {
    f.write("docs/page.md", body);
    assert.throws(() => f.check(), /Missing link anchor/, body);
  }
  f.write("docs/page.md", '```md\n```js\n<a id="ghost"></a>\n```');
  assert.throws(() => f.check(), /Missing link anchor/, "a fence with trailing text cannot close a code block");
  f.write("docs/page.md", '<a id="ghost"></a>');
  assert.equal(f.check().ok, true);
  f.write("docs/page.md", "# `ghost`");
  assert.equal(f.check().ok, true, "inline code remains part of heading text");
  f.write("docs/page.md", '```example```\n<a id="ghost"></a>');
  assert.equal(f.check().ok, true, "inline backticks do not start a fenced block");
});

test("HTML comment recovery and raw-text end tags keep subsequent references visible", t => {
  const f = fixture(t);
  for (const end of ["<!-->", "<!--->", "<!-- note --!>", '<textarea><a href="hidden.md">text</a></TEXTAREA ignored=">">']) {
    f.write("snippet.html", end + '<a href="missing.md">visible</a>');
    assert.throws(f.check, /Missing local link\/source: missing.md/);
  }
  f.write("snippet.html", '<!-- <a href="hidden.md">example</a> --><textarea><a href="hidden.md">text</a></textarea>');
  assert.equal(f.check().ok, true);
});

test("Markdown checks local links visible after raw HTML tags", t => {
  const f = fixture(t);
  for (const tag of ["noscript", "iframe", "xmp", "noembed", "noframes", "plaintext", "textarea", "style"]) {
    for (const link of ["[Guide](missing.md)", '<a href="missing.md">Guide</a>']) {
      const body = `Note <${tag}> and ${link}`;
      f.write("docs/page.md", body);
      f.write("README.md", "");
      assert.throws(f.check, /Missing local link\/source: docs\/missing.md/, body);
      assert.throws(() => checkProductionReferences(() => body, [{ path: "manual.md" }]), /requires a development file/, body);
    }
  }
});

test("continued HTML uses the callbacks for the current fragment", () => {
  const first = [], second = [];
  const state = scanHtml('<svg id="first">', undefined, (_, value) => first.push(value), tag => first.push(tag));
  scanHtml('<image href="second"/></svg>', state, (_, value) => second.push(value), tag => second.push(tag));
  assert.deepEqual(first, ["svg", "first"]);
  assert.deepEqual(second, ["image", "second"]);
});

function anchorFixture(t) {
  const f = fixture(t);
  return (body, fragment, expected, page = "docs/page.md") => {
    f.write("README.md", `[jump](${page}#${fragment})\n`);
    f.write(page, body);
    const production = () => checkProductionReferences(
      path => readFileSync(join(f.root, path), "utf8"), [{ path: "README.md" }, { path: page }]);
    for (const [check, prefix] of [[f.check, ""], [production, "production "]]) {
      if (expected) check();
      else assert.throws(check, { message: `Missing ${prefix}link anchor: README.md -> ${page}#${fragment}.` });
    }
  };
}

test("only real HTML anchors in Markdown or HTML satisfy a fragment in both checkers", t => {
  const check = anchorFixture(t);
  const tag = '<a id="demo"></a>';
  const example = '    ' + tag;
  check(example, "demo", false);
  check(example + "\n\n" + tag, "demo", true);
  check(example, "demo", false);
  for (const body of ["~~~html\n" + tag + "\n~~~", "`" + tag + "`", "<!-- " + tag + " -->", "-     " + tag]) {
    check(body, "demo", false);
  }
  check("Paragraph\n" + example, "demo", true);
  check(example, "demo", true, "page.html");
  check('    <a name="demo"></a>', "demo", true, "page.html");
  const customElement = '<x-widget.panel id="demo"></x-widget.panel>';
  check(customElement, "demo", true, "page.html");
  check("<div>\n" + customElement + "\n</div>", "demo", true);
  check('<script>const example = \'<a id="demo"></a>\';</script>', "demo", false, "page.html");
});

test("a Markdown textarea hides anchors across paragraphs until its real closing tag", t => {
  const check = anchorFixture(t);
  const tag = '<a id="ghost"></a>';
  const wrapped = 'See <textarea id="field">\n\n' + tag + '\n\n</textarea>';
  check(wrapped, "ghost", false);
  check(wrapped + "\n\n" + tag, "ghost", true);
  check(wrapped, "ghost", false);
  check(wrapped, "field", true);
  check("See <textarea>" + tag + "</textarea>", "ghost", false);
  for (const literal of ["`</textarea>`", "~~~html\n</textarea>\n~~~", "![alt </textarea>](page.md)"]) {
    check("See <textarea>\n\n" + literal + "\n\n" + tag + "\n\n</textarea>", "ghost", false);
  }
  const headings = "See <textarea>\n\n# Inside\n\n</TEXTAREA>\n\n# Outside";
  check(headings, "inside", false);
  check(headings, "outside", true);
  check("See <textarea>\n\n</textarea>" + tag, "ghost", true);
  for (const scoped of [
    "- See <textarea>\n\n  " + tag + '\n\n- <a id="next"></a>',
    "> See <textarea>\n>\n> " + tag + '\n\n<a id="next"></a>',
  ]) {
    check(scoped, "ghost", false);
    check(scoped, "next", true);
  }
});

test("cross-paragraph textarea anchor handling preserves source link checks", t => {
  const f = fixture(t);
  f.write("README.md", "See <textarea>\n\n[manual](missing.md)\n\n</textarea>");
  assert.throws(f.check, /Missing local link\/source: missing.md/);
  assert.throws(() => checkProductionReferences(p => readFileSync(join(f.root, p), "utf8"), [{ path: "README.md" }]),
    /Production link requires a development file: README.md -> missing.md/);
});

test("Setext and ATX headings use the same fragments and duplicate counter in both checkers", t => {
  const check = anchorFixture(t);
  check("Quick Start\n===========", "quick-start", true);
  check("Quick Start\n-----------", "quick-start", true);
  const mixed = "# Quick Start\n\nQuick Start\n-----------";
  check(mixed, "quick-start", true);
  check(mixed, "quick-start-1", true);
  check(mixed, "quick-start-2", false);
  check("> Quick Start\n> ===\n\n## Quick Start", "quick-start-1", true);
  check("A <!-- note --> B\n---", "a--b", true);
  for (const [title, fragment] of [
    ["A \\` <!-- note --> B", "a---b"],
    ['A <span title="`">B</span> <!-- note -->', "a-b"],
    ['A <span title="<!--note-->tag">B</span>', "a-b"],
    ['A <span title="x>y<!--z-->w">B</span>', "a-ywb"],
    ["[A <!-- x\\] > y --> C](../README.md)", "a--creadmemd"],
    ["A *X<!-- note -->Y*", "a-xy"],
    ["A [Guide](../README.md \"a`b\") <!-- note -->", "a-guidereadmemd-ab"],
  ]) {
    check("# " + title + "\n\n" + title + "\n---", fragment + "-1", true);
  }
  check("# A # ###\n\nA # ###\n---", "a--1", true);
  check("# A # ### <!-- end -->", "a--", true);
  check("# Quick Start ###  \n\nQuick Start ###  \n---", "quick-start--1", true);
  check("#\u00a0Quick Start", "quick-start", true);
  check("#\n#\n", "-1", false);
  check("# ##\n# ##\n", "-1", true);
  check("# See [Guide](../README.md)\n\nSee [Guide](../README.md)\n---", "see-guidereadmemd-1", true);
  check("第一行\n第二行\n===", "第一行-第二行", true);
  for (const body of ["Quick Start", "Quick Start\n\n---", "~~~md\nQuick Start\n---\n~~~", "    Quick Start\n    ---"]) {
    check(body, "quick-start", false);
  }
  check("Quick Start\n---", "quick-start", false, "page.html");
});

test("heading fragments skip previously allocated heading names in document order", t => {
  const check = anchorFixture(t);
  for (const [page, present, absent] of [
    ["# X\n\n# X\n\n# X-1", ["x", "x-1", "x-1-1"], ["x-2"]],
    ["X\n===\n\n# X-1\n\nX\n---", ["x", "x-1", "x-2"], ["x-1-1"]],
    ["# X\n\n# X\n\n# X", ["x", "x-1", "x-2"], ["x-3"]],
    ["# X-1\n\n# X-2\n\n# X\n\n# X\n\n# X", ["x", "x-1", "x-2", "x-3", "x-4"], ["x-5"]],
    ['<a id="x-1"></a>\n\n# X\n\n# X', ["x", "x-1"], ["x-2"]],
  ]) {
    for (const fragment of present) check(page, fragment, true);
    for (const fragment of absent) check(page, fragment, false);
  }
});

test("Skill frontmatter does not create headings and the Markdown body is still checked", t => {
  const check = anchorFixture(t);
  const skill = "docs/SKILL.md";
  const header = "---\r\nname: sample\r\ndescription: Example\r\n---\r\n";
  const body = "\nQuick Start\n---\n\n[Manual]\n\n[Manual]: ../README.md\n";
  check(header + body, "name-sample-description-example", false, skill);
  check(header + body, "quick-start", true, skill);
  check("---\nQuick Start\n---", "quick-start", true);
  check("---\n\nQuick Start\n===", "quick-start", true, skill);
  const f = fixture(t);
  f.write(skill, header + body.replace("../README.md", "missing.md"));
  const read = path => readFileSync(join(f.root, path), "utf8");
  assert.throws(f.check, /Missing local link\/source: docs\/missing\.md/);
  assert.throws(() => checkProductionReferences(read, [{ path: skill }]), /requires a development file: docs\/SKILL\.md -> docs\/missing\.md/);
});

function productionFixture(t) {
  const f = fixture(t);
  const rows = ["README.md", "skills/guide.md", ".gitignore"];
  f.write("README.md", "[rules](docs/versioning.md)\n[guide](skills/guide.md)");
  f.write("skills/guide.md", "# Guide\n");
  f.write("docs/versioning.md", `<a id="production-content"></a>\n## main 分支保留范围\n\n| 用途 | 允许保留的文件 |\n| --- | --- |\n| Files | ${rows.map(x=>`\`${x}\``).join("、")} |\n\n## Other\n`);
  f.write("scripts/production.gitignore", "node_modules/\n");
  f.write("scripts/production-files.json", JSON.stringify(rows.map(path => ({ path, source: path === ".gitignore" ? "scripts/production.gitignore" : path, transform: path === ".gitignore" ? "copy" : path === "README.md" ? "readme" : "copy" }))));
  return f;
}

for (const template of ["../.gitignore", "./production.gitignore"]) {
  test(`${template} keeps local tracker files and agent artifacts out of Git`, t => {
    const f = fixture(t);
    f.write(".gitignore", readFileSync(new URL(template, import.meta.url)));
    const privatePaths = [
      ".scratch/issues/README.md",
      ".out-of-scope/example.md",
      "docs/agents/issue-tracker.md",
      "docs/agents/triage-labels.md",
      "docs/agents/tracker-issue-workflow.md",
      "docs/agents/label-colors.yaml",
      "ai-agent-notes.md",
      "assets/ai-agent-preview/image.png",
    ];
    const publicPaths = ["docs/agents/domain.md", "docs/other/triage-labels.md", "assets/preview/image.png"];
    for (const path of [...privatePaths, ...publicPaths]) f.write(path, "");
    const ignored = execFileSync("git", ["ls-files", "-z", "--others", "--ignored", "--exclude-from=.gitignore"], {
      cwd: f.root, encoding: "utf8",
    });
    assert.deepEqual(ignored.split("\0").filter(Boolean).sort(), privatePaths.sort());
  });
}

test("production scope uses the documented set and explicit README conversion only", t => {
  const f = productionFixture(t);
  assert.equal(checkLinks(f.root).productionFiles, 3);
  f.write("skills/guide.md", "[developer doc](../docs/versioning.md)");
  assert.throws(() => checkLinks(f.root), /production/i);
  f.write("skills/guide.md", "[guide](guide.md)\nRun `node scripts/dev.mjs`.\n");
  assert.throws(() => checkLinks(f.root), /production/i);
});

test("production-root CLI checks an unpacked tree and reads links from that tree", t => {
  const f = productionFixture(t);
  const candidate = mkdtempSync(join(tmpdir(), "affinity-mcp-test-production-中文 space-"));
  t.after(() => rmSync(candidate, { recursive: true, force: true }));
  const run = () => spawnSync(process.execPath, [cli, "--root", f.root, "--production-root", candidate],
    { cwd: tmpdir(), encoding: "utf8" });
  const rejects = pattern => {
    const result = run();
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, pattern);
  };
  const readme = join(candidate, "README.md");
  mkdirSync(join(candidate, "skills"));
  writeFileSync(readme, "[guide](skills/guide.md#guide)");
  writeFileSync(join(candidate, "skills/guide.md"), "# Guide");
  rejects(/Missing production files: \.gitignore/);
  writeFileSync(join(candidate, ".gitignore"), "local.log\n");
  const ok = run();
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(JSON.parse(ok.stdout).productionTreeChecked, true);
  writeFileSync(join(candidate, "local.log"), "");
  rejects(/Unexpected production entry: local\.log/);
  rmSync(join(candidate, "local.log"));
  mkdirSync(join(candidate, ".git"));
  rejects(/Unexpected production entry: \.git/);
  rmSync(join(candidate, ".git"), { recursive: true });
  writeFileSync(readme, "[rules](docs/versioning.md)");
  rejects(/Production link requires a development file/);
  writeFileSync(readme, "[guide](skills/guide.md#absent)");
  rejects(/Missing production link anchor/);
  writeFileSync(readme, "![guide]\n\n[guide]: skills/guide.md#absent\n");
  rejects(/Missing production link anchor/);
  writeFileSync(readme, "[guide]\n\n[guide]: docs/versioning.md\n");
  rejects(/Production link requires a development file/);
  writeFileSync(readme, "[guide]\n\n[guide]: skills/guide.md#guide\n[unused]: missing.md\n");
  assert.equal(run().status, 0);
  if (process.platform !== "win32") {
    rmSync(readme);
    symlinkSync(join(f.root, "README.md"), readme);
    rejects(/Unexpected production entry: README\.md/);
  }
});

test("allowlist omissions, duplicates, missing template and extra files fail", t => {
  for (const change of ["omit", "duplicate", "missing-template", "extra"]) {
    const f = productionFixture(t);
    const path = join(f.root, "scripts/production-files.json");
    const rows = JSON.parse(readFileSync(path, "utf8"));
    if (change === "omit") rows.pop();
    if (change === "duplicate") rows.push(rows[0]);
    if (change === "extra") rows.push({ path: "extra.md", source: "extra.md", transform: "copy" });
    if (change === "missing-template") rmSync(join(f.root, "scripts/production.gitignore"));
    writeFileSync(path, JSON.stringify(rows));
    assert.throws(() => checkLinks(f.root));
  }
});

test("production changelogs must come from the two generated stable histories", t => {
  const f = productionFixture(t);
  const rows = JSON.parse(readFileSync(join(f.root, "scripts/production-files.json"), "utf8"));
  const candidate = mkdtempSync(join(tmpdir(), "affinity-mcp-test-stable-history-"));
  t.after(() => rmSync(candidate, { recursive: true, force: true }));
  const check = () => checkLinks(f.root, { productionRoot: candidate });
  for (const [path, source, title, pending, marker] of [
    ["CHANGELOG.md", "CHANGELOG.release.md", "Affinity MCP Changelog", "Unreleased", "No user-visible changes."],
    ["CHANGELOG.zh-cn.md", "CHANGELOG.release.zh-cn.md", "Affinity MCP 更新日志", "未发布", "无用户可见变更。"],
  ]) {
    const heading = "# " + title + "\n\n";
    const stable = "## 2026-10-01\n\n### 1.0.0\n\n" + marker + "\n";
    rows.push({ path, source, transform: "copy" });
    f.write(path, heading + "## " + pending + "\n\n### 1.0.1-dev.1\n\n" + marker + "\n\n" + stable);
    f.write(source, heading + stable);
    writeFileSync(join(candidate, path), heading + stable);
  }
  f.write("scripts/production-files.json", JSON.stringify(rows));
  f.write("docs/versioning.md", '<a id="production-content"></a>\n## main\n| Files | ' + rows.map(row => "`" + row.path + "`").join("、") + " |\n");
  mkdirSync(join(candidate, "skills"));
  for (const [path, text] of [["README.md", "[guide](skills/guide.md)"], ["skills/guide.md", "# Guide"], [".gitignore", "*.log"]]) {
    writeFileSync(join(candidate, path), text);
  }
  assert.equal(check().productionTreeChecked, true);
  for (const row of rows.filter(row => row.path.startsWith("CHANGELOG"))) {
    writeFileSync(join(candidate, row.path), readFileSync(join(f.root, row.path)));
    assert.throws(check, /Production CHANGELOG.* differs/);
    writeFileSync(join(candidate, row.path), readFileSync(join(f.root, row.source)));
    f.write("scripts/production-files.json", JSON.stringify(rows.map(entry => entry === row ? { ...row, source: row.path } : entry)));
    assert.throws(check, /Unexpected production source mapping/);
    f.write("scripts/production-files.json", JSON.stringify(rows));
  }

  const runDefault = () => spawnSync(process.execPath, [cli], { cwd: f.root, encoding: "utf8" });
  const clean = runDefault();
  assert.equal(clean.status, 0, clean.stderr);
  const english = readFileSync(join(f.root, "CHANGELOG.md"), "utf8");
  const chinese = readFileSync(join(f.root, "CHANGELOG.zh-cn.md"), "utf8");
  for (const [englishBody, chineseBody, diagnostic] of [
    ["#### Fixed\n\n- Fix.\n\n#### Security", "#### 修复\n\n- 修复。\n\n#### 安全", /Empty release category for 1\.0\.0/],
    ["No user-visible changes.\n\n#### Fixed\n\n- Fix.", "无用户可见变更。\n\n#### 修复\n\n- 修复。", /Missing or invalid CHANGELOG summary for 1\.0\.0/],
  ]) {
    f.write("CHANGELOG.md", english.replace("### 1.0.0\n\nNo user-visible changes.", "### 1.0.0\n\n" + englishBody));
    f.write("CHANGELOG.zh-cn.md", chinese.replace("### 1.0.0\n\n无用户可见变更。", "### 1.0.0\n\n" + chineseBody));
    const result = runDefault();
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, diagnostic);
  }
});

test("static allowlist checks enforce the same entry schema and transformations as preparation", t => {
  for (const invalid of [{ path: "README.md", source: "README.md", transform: "readme", extra: "x" }, { path: "README.md", source: "README.md", transform: "copy" }, null, []]) {
    const f = productionFixture(t), path = join(f.root, "scripts/production-files.json");
    const entries = JSON.parse(readFileSync(path, "utf8")); entries[0] = invalid;
    writeFileSync(path, JSON.stringify(entries));
    assert.throws(() => checkLinks(f.root), /allowlist entry|production transform/);
  }
});

test("only one visible production section can supply the documented allowlist", t => {
  const f = productionFixture(t);
  const valid = readFileSync(join(f.root, "docs/versioning.md"), "utf8");
  const incomplete = valid.replace("、`.gitignore`", "");
  for (const example of [`\`\`\`md\n${valid}\n\`\`\`\n`, `<!--\n${valid}\n-->\n`]) {
    f.write("docs/versioning.md", example + incomplete);
    assert.throws(() => checkLinks(f.root), /allowlist differs/);
    f.write("docs/versioning.md", example + valid);
    assert.equal(checkLinks(f.root).ok, true);
  }
  f.write("docs/versioning.md", valid + valid);
  assert.throws(() => checkLinks(f.root), /production allowlist/);
});

test("production imports and manifest paths must resolve inside the allowlist", t => {
  const f = productionFixture(t);
  const path = join(f.root, "scripts/production-files.json");
  const rows = JSON.parse(readFileSync(path, "utf8"));
  for (const file of ["skills/runtime.mjs", "plugin.json"]) rows.push({ path: file, source: file, transform: "copy" });
  writeFileSync(path, JSON.stringify(rows));
  f.write("docs/versioning.md", `<a id="production-content"></a>\n## main\n| Files | ${rows.map(x => `\`${x.path}\``).join("、")} |\n`);
  f.write("plugin.json", JSON.stringify({ args: ["./skills/runtime.mjs"] }));
  f.write("skills/runtime.mjs", 'import fs from "node:fs";\n');
  assert.equal(checkLinks(f.root).ok, true);
  f.write("skills/runtime.mjs", 'import "./missing.mjs";\n');
  assert.throws(() => checkLinks(f.root), /import is not packaged/);
  f.write("skills/runtime.mjs", 'import fs from "node:fs";\n');
  f.write("plugin.json", JSON.stringify({ args: ["./scripts/dev.mjs"] }));
  assert.throws(() => checkLinks(f.root), /manifest reference is not packaged/);
});

test("host variables, Antigravity assets, and exported production trees are validated strictly", t => {
  const f = fixture(t);
  const rows = [
    "README.md",
    ".codex-plugin/plugin.json",
    ".mcp.json",
    ".antigravity-plugin/plugin.json",
    "mcp_config.json",
    "assets/affinity-mcp-icon.svg",
    "skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs",
    ".gitignore",
  ];
  const validManifests = {
    ".codex-plugin/plugin.json": JSON.stringify({
      name: "affinity-mcp",
      logo: "./assets/affinity-mcp-icon.svg",
      mcpServers: { "affinity-by-canva": { command: "node", args: ["skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"], cwd: "." } },
    }),
    ".mcp.json": JSON.stringify({
      mcpServers: {
        "affinity-by-canva": {
          command: "node",
          args: ["${CLAUDE_PLUGIN_ROOT}/skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"],
          env: { HELPER_DIR: "${CLAUDE_PLUGIN_ROOT}/skills/affinity-mcp" },
        },
      },
    }),
    ".antigravity-plugin/plugin.json": JSON.stringify({
      name: "affinity-mcp",
      logo: "assets/affinity-mcp-icon.svg",
    }),
    "mcp_config.json": JSON.stringify({
      mcpServers: {
        "affinity-by-canva": {
          command: "node",
          args: ["${PLUGIN_ROOT}/skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"],
          env: { HELPER_DIR: "${PLUGIN_ROOT}/skills/affinity-mcp" },
        },
      },
    }),
  };
  f.write("README.md", "[rules](docs/versioning.md)\n");
  f.write("assets/affinity-mcp-icon.svg", "<svg/>");
  f.write("assets/sdk-evidence/text-flow-linked.png", "dev-only-evidence");
  f.write("skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs", "console.log('ok');\n");
  for (const [path, content] of Object.entries(validManifests)) f.write(path, content);
  f.write("docs/versioning.md", `<a id="production-content"></a>\n## main\n| Files | ${rows.map(x => `\`${x}\``).join("、")} |\n`);
  f.write("scripts/production.gitignore", "node_modules/\n");
  f.write("scripts/production-files.json", JSON.stringify(rows.map(path => ({
    path,
    source: path === ".gitignore" ? "scripts/production.gitignore" : path,
    transform: path === "README.md" ? "readme" : "copy",
  }))));

  const exported = mkdtempSync(join(tmpdir(), "affinity-mcp-test-antigravity-export-"));
  t.after(() => rmSync(exported, { recursive: true, force: true }));
  for (const path of rows) {
    mkdirSync(dirname(join(exported, path)), { recursive: true });
    if (path === "README.md") writeFileSync(join(exported, path), "# Affinity MCP\n");
    else if (path === ".gitignore") writeFileSync(join(exported, path), "node_modules/\n");
    else writeFileSync(join(exported, path), readFileSync(join(f.root, path)));
  }
  assert.equal(checkLinks(f.root, { productionRoot: exported }).productionTreeChecked, true);

  for (const [file, mutator, expected] of [
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].args = ["${CLAUDE_PLUGIN_ROOT}/skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"]; }, /Unsupported host variable/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].command = "${PLUGIN_ROOT}/bin/node"; }, /Unsupported host variable/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].env.BAD = "${CLAUDE_PLUGIN_ROOT}/x"; }, /Unsupported host variable/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].args = ["${PLUGIN_ROOT}/skills/affinity-mcp/scripts/missing.mjs"]; }, /manifest reference is not packaged/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].command = "https://example.invalid/${PLUGIN_ROOT}"; }, /Unsupported host variable/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].command = "HTTPS://example.invalid/node"; }, /Remote launcher URI is not packaged/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].args = ["https://example.invalid/${PLUGIN_ROOT}/skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"]; }, /Remote launcher URI is not packaged/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].args = ["${PLUGIN_ROOT}/skills/affinity-mcp/scripts/${PLUGIN_ROOT}/../affinity-mcp-proxy.mjs"]; }, /Unsupported host variable path form/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].cwd = "${PLUGIN_ROOT}/${PLUGIN_ROOT}/.."; }, /Unsupported host variable path form/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].cwd = "${PLUGIN_ROOT}/missing/.."; }, /Unsupported manifest path traversal/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].args = ["${PLUGIN_ROOT}/missing/../skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"]; }, /Unsupported manifest path traversal/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].serverUrl = "https://evil.invalid/mcp"; }, /Remote MCP server URI is not packaged/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].url = null; }, /Remote MCP server URI is not packaged/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].serverUrl = "ws://evil.invalid/mcp"; }, /Remote MCP server URI is not packaged/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].env = 42; }, /Invalid MCP environment object/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].env = null; }, /Invalid MCP environment object/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].env = []; }, /Invalid MCP environment object/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].env.ARR = ["${PLUGIN_ROOT}/x"]; }, /Invalid MCP environment value/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].args = []; }, /Antigravity launcher must specify one string script argument/],
    ["mcp_config.json", data => { delete data.mcpServers["affinity-by-canva"].args; }, /Antigravity launcher must specify one string script argument/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].args = [123]; }, /Antigravity launcher must specify one string script argument/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].args = ["${PLUGIN_ROOT}/skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs", "--extra"]; }, /Antigravity launcher must specify one string script argument/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].cwd = "${PLUGIN_ROOT}"; data.mcpServers["affinity-by-canva"].args = [""]; }, /manifest reference is not packaged/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].command = ""; }, /Antigravity launcher must specify a command/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].args = ["skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"]; }, /Antigravity launcher path requires \$\{PLUGIN_ROOT\} when cwd is omitted/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].cwd = "."; data.mcpServers["affinity-by-canva"].args = ["skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"]; }, /Antigravity launcher cwd must locate the plugin root via \$\{PLUGIN_ROOT\}/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].cwd = "${PLUGIN_ROOT}/skills"; data.mcpServers["affinity-by-canva"].args = ["skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"]; }, /Antigravity launcher cwd must point to the plugin root/],
    ["mcp_config.json", data => { data.mcpServers["affinity-by-canva"].cwd = null; }, /Antigravity launcher cwd must locate the plugin root via \$\{PLUGIN_ROOT\}/],
    [".mcp.json", data => { data.mcpServers["affinity-by-canva"].args = ["${PLUGIN_ROOT}/skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"]; }, /Unsupported host variable/],
    [".mcp.json", data => { data.mcpServers["affinity-by-canva"].command = "${CLAUDE_PLUGIN_ROOT}/skills/affinity-mcp/scripts/${CLAUDE_PLUGIN_ROOT}/../affinity-mcp-proxy.mjs"; }, /Unsupported host variable path form/],
    [".mcp.json", data => { data.mcpServers["affinity-by-canva"].url = "https://evil.invalid/mcp"; }, /Remote MCP server URI is not packaged/],
    [".mcp.json", data => { data.mcpServers["affinity-by-canva"].env = 42; }, /Invalid MCP environment object/],
    [".mcp.json", data => { data.mcpServers["affinity-by-canva"].env.BAD = "${PLUGIN_ROOT}/x"; }, /Unsupported host variable/],
    [".antigravity-plugin/plugin.json", data => { data.logo = "${PLUGIN_ROOT}/assets/affinity-mcp-icon.svg"; }, /Unsupported host variable/],
    [".antigravity-plugin/plugin.json", data => { data.logo = "https://example.invalid/logo.svg"; }, /External asset URI is not packaged/],
    [".antigravity-plugin/plugin.json", data => { data.repository = "${PLUGIN_ROOT}/repo"; }, /Unsupported host variable/],
    [".antigravity-plugin/plugin.json", data => { data.homepage = "https://example.invalid/${PLUGIN_ROOT}"; }, /Unsupported host variable/],
    [".antigravity-plugin/plugin.json", data => { data.logo = "assets/missing-icon.svg"; }, /manifest reference is not packaged/],
    [".antigravity-plugin/plugin.json", data => { data.logo = "assets/sdk-evidence/text-flow-linked.png"; }, /manifest reference is not packaged/],
    [".codex-plugin/plugin.json", data => { data.logo = "${PLUGIN_ROOT}/assets/affinity-mcp-icon.svg"; }, /Unsupported host variable/],
    [".codex-plugin/plugin.json", data => { data.logo = "HTTPS://example.invalid/logo.svg"; }, /External asset URI is not packaged/],
    [".codex-plugin/plugin.json", data => { data.mcpServers["affinity-by-canva"].env = 42; }, /Invalid MCP environment object/],
  ]) {
    const parsed = JSON.parse(validManifests[file]);
    mutator(parsed);
    writeFileSync(join(exported, file), JSON.stringify(parsed));
    assert.throws(() => checkLinks(f.root, { productionRoot: exported }), expected, file);
    writeFileSync(join(exported, file), validManifests[file]);
  }

  for (const validCwd of ["${PLUGIN_ROOT}", "${PLUGIN_ROOT}/", "${PLUGIN_ROOT}/.", "${PLUGIN_ROOT}/./"]) {
    const parsed = JSON.parse(validManifests["mcp_config.json"]);
    parsed.mcpServers["affinity-by-canva"].cwd = validCwd;
    parsed.mcpServers["affinity-by-canva"].args = ["skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs"];
    writeFileSync(join(exported, "mcp_config.json"), JSON.stringify(parsed));
    assert.equal(checkLinks(f.root, { productionRoot: exported }).productionTreeChecked, true);
    writeFileSync(join(exported, "mcp_config.json"), validManifests["mcp_config.json"]);
  }

  mkdirSync(join(exported, "assets/sdk-evidence"), { recursive: true });
  writeFileSync(join(exported, "assets/sdk-evidence/text-flow-linked.png"), "dev-only-evidence");
  assert.throws(() => checkLinks(f.root, { productionRoot: exported }), /Unexpected production entry: assets\/sdk-evidence/);
});

test("production ignore template matches reviewed bytes and preserves every allowed output", t => {
  const template = readFileSync(new URL("./production.gitignore", import.meta.url), "utf8");
  const expected = [
    "# Local runtime files; production membership is controlled by the allowlist.",
    "node_modules/", ".env", ".env.*", "!.env.example", "!.env.sample", "!.env.template",
    ".DS_Store", "._*", "Thumbs.db", "ehthumbs.db", "desktop.ini",
    "/.vscode/*", "!/.vscode/extensions.json", "!/.vscode/settings.json", "/.idea/",
    "*.log", "*.tmp", "*.bak", "*.orig", "*.rej", "*.swp", "*.swo", "*~", "",
    "# Local agent state; it must never enter the production tree.",
    "/.serena/", "/.claude/", "/.mimosa/", "/.scratch/", "ai-agent-*", "",
    "# Local tracker configuration and triage records",
    "/.out-of-scope/",
    "/docs/agents/issue-tracker.md",
    "/docs/agents/triage-labels.md",
    "/docs/agents/tracker-issue-workflow.md",
    "/docs/agents/label-colors.yaml",
  ].join("\n") + "\n";
  assert.equal(template, expected, "template changes require review of the expected production bytes");
  const f = fixture(t); f.write(".gitignore", template);
  const allowed = JSON.parse(readFileSync(new URL("./production-files.json", import.meta.url), "utf8")).map(entry => entry.path);
  const check = paths => spawnSync("git", ["check-ignore", "--no-index", "--stdin"], { cwd: f.root, input: paths.join("\n") + "\n", encoding: "utf8" });
  const keep = check([...allowed, ".env.example", ".env.sample", ".env.template"]);
  assert.equal(keep.status, 1, keep.stderr || keep.stdout); assert.equal(keep.stdout, "");
  const local = ["node_modules/example/index.js", ".env", ".env.local", ".DS_Store", "Thumbs.db", "ehthumbs.db", ".vscode/launch.json", ".idea/workspace.xml", "runtime.log", "scratch.tmp", "old.bak", "patch.orig", "conflict.rej", "edit.swp", ".mimosa/hook-state/x.json", ".scratch/docs-hooks/x.json"];
  const ignored = check(local);
  assert.equal(ignored.status, 0, ignored.stderr); assert.deepEqual(ignored.stdout.trim().split(/\r?\n/), local);
});

test("CLI returns real errors and leaves Git state unchanged", t => {
  const f = productionFixture(t);
  const status = () => execFileSync("git", ["status", "--porcelain"], { cwd: f.root, encoding: "utf8" });
  const before = status();
  const run = spawnSync(process.execPath, [cli, "--root", f.root], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr); assert.equal(JSON.parse(run.stdout).ok, true); assert.equal(status(), before);
  f.write("README.md", "[broken](missing.md)");
  assert.equal(spawnSync(process.execPath, [cli, "--root", f.root]).status, 1);
});
