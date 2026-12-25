import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { privacyFindings } from "./check-privacy.mjs";

const cli = fileURLToPath(new URL("./check-privacy.mjs", import.meta.url));
const repo = fileURLToPath(new URL("../", import.meta.url));

function write(root, name, content) {
  fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
  fs.writeFileSync(path.join(root, name), content);
}

function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "affinity-mcp-test-privacy-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync("git", ["init", "-q"], { cwd: root });
  write(root, ".gitignore", "/docs/agents/issue-tracker.md\n/.scratch/\n");
  write(root, "docs/README.md", "# Clean docs\n");
  write(root, "README.md", "Install to `~/.gemini/config/plugins/affinity-mcp/`.\n");
  write(root, "skills/affinity-mcp/SKILL.md", "# Skill\nLocal notes stay in `.scratch/`.\n");
  return root;
}

test("clean repository passes privacy scan", () => {
  const { files, findings } = privacyFindings(repo);
  assert.ok(files > 0);
  assert.deepEqual(findings, []);
});

test("gitignored local files inside docs/ are excluded while tracked public docs are checked", t => {
  const root = fixture(t);
  write(root, "docs/agents/issue-tracker.md", "Private /Users/alice/notes alice@company.com\n");
  write(root, ".scratch/secret.md", "sk-abcdefghijklmnopqrstuvwxyz012345\n");
  assert.deepEqual(privacyFindings(root).findings, []);

  write(root, "docs/leak.md", "Path /Users/alice/file\n");
  assert.deepEqual(privacyFindings(root).findings, [{ file: "docs/leak.md", line: 1, rule: "absolute-machine-path" }]);
});

test("all privacy rules and private evidence references are detected without leaking contents", t => {
  const root = fixture(t);
  write(root, "docs/rules.md", [
    "C:\\Users\\alice\\project",
    "123e4567-e89b-12d3-a456-426614174000",
    "AKIAIOSFODNN7EXAMPLE",
    "alice@company.com",
    "+86 138 0013 8000",
    "Asia/Shanghai",
    "See .scratch/report.md for details",
    "Trace file transcript.jsonl",
  ].join("\n"));
  const { findings } = privacyFindings(root);
  const rules = findings.map(item => item.rule);
  for (const expected of [
    "absolute-machine-path",
    "session-identifier",
    "private-key",
    "email",
    "phone",
    "local-timezone",
    "private-evidence-link",
  ]) {
    assert.ok(rules.includes(expected), `missing rule ${expected}`);
  }
  assert.equal(findings.some(item => JSON.stringify(item).includes("alice")), false);
});

test("README exempts only the literal Antigravity plugin path example", t => {
  const root = fixture(t);
  write(root, "README.md", "Copy to `~/.gemini/config/plugins/affinity-mcp/` and check `~/.codex/config.toml`.\n");
  const { findings } = privacyFindings(root);
  assert.deepEqual(findings, [{ file: "README.md", line: 1, rule: "absolute-machine-path" }]);
});

test("unreviewed docs formats, invalid UTF-8, private filenames, and symlinks are flagged", t => {
  const root = fixture(t);
  write(root, "docs/raw.bin", Buffer.from([0x00, 0x01]));
  write(root, "docs/bad-utf8.md", Buffer.from([0xff, 0xfe]));
  write(root, "docs/alice@company.com.md", "# test\n");
  if (process.platform !== "win32") {
    fs.symlinkSync(path.join(root, "README.md"), path.join(root, "docs/link.md"));
  }
  const { findings } = privacyFindings(root);
  const rules = findings.map(item => item.rule);
  assert.ok(rules.includes("unreviewed-document-format"));
  assert.ok(rules.includes("unreadable-document"));
  assert.ok(rules.includes("private-filename"));
  assert.equal(findings.some(item => item.file.includes("alice@company.com")), false);
  if (process.platform !== "win32") assert.ok(rules.includes("symbolic-link"));
});

test("CLI exits 0 when clean and 1 when findings exist", t => {
  const root = fixture(t);
  const ok = spawnSync(process.execPath, [cli, "--root", root], { encoding: "utf8" });
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(JSON.parse(ok.stdout).ok, true);

  write(root, "SECURITY.md", "Email alice@company.com\n");
  const bad = spawnSync(process.execPath, [cli, "--root", root], { encoding: "utf8" });
  assert.equal(bad.status, 1, bad.stderr);
  assert.equal(JSON.parse(bad.stdout).ok, false);
});
