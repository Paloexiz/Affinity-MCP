import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildReleaseChangelogs } from "./build-release-changelog.mjs";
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
