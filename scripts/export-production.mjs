import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep, isAbsolute } from "node:path";
import { parseArgs } from "node:util";
import { checkReleaseChangelogs } from "./build-release-changelog.mjs";
import { checkProductionTree, productionAllowlist } from "./check-links.mjs";
import { checkRepository, checkSnapshot } from "./check-version.mjs";

export function writeProductionFiles(output, entries, commit, readBlob) {
  const { repository } = JSON.parse(readBlob(".codex-plugin/plugin.json").bytes);
  if (new URL(repository).protocol !== "https:") throw new Error("Production README links require an HTTPS repository URL.");
  const url = `${repository}/blob/${commit}/docs/versioning.md`;
  for (const { path, source, transform } of entries) {
    let { bytes, mode } = readBlob(source);
    if (transform === "readme") {
      const markdown = bytes.toString("utf8");
      const linked = markdown.replace(/\]\(docs\/versioning\.md(?=[)#])/g, () => `](${url}`);
      if (linked === markdown) throw new Error(`Missing versioning guide link in ${source}.`);
      bytes = Buffer.from(linked);
    }
    const target = join(output, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes, { flag: "wx", mode });
    chmodSync(target, mode);
  }
}

export function exportProduction(root, commit, destination) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) || !destination) {
    throw new Error("Usage: export-production.mjs --commit <full-development-commit-SHA> --output <new-directory> [--root <checkout>]");
  }
  const git = args => execFileSync("git", ["--no-replace-objects", "--no-lazy-fetch", ...args], { cwd: root, stdio: "pipe", maxBuffer: 64 * 1024 * 1024 });
  if (git(["cat-file", "-t", commit]).toString().trim() !== "commit") throw new Error("Source must be a commit object.");
  const output = join(realpathSync(dirname(resolve(destination))), basename(resolve(destination)));
  const gitDir = git(["rev-parse", "--path-format=absolute", "--git-common-dir"]).toString().trimEnd();
  const rel = relative(realpathSync(gitDir), output);
  if (!(rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel)) || output.split(sep).some(part => part.toLowerCase() === ".git")) {
    throw new Error("Export outside Git metadata.");
  }

  const blobs = new Map();
  for (const record of git(["ls-tree", "--full-tree", "-rz", commit]).toString().split("\0")) {
    const match = /^(100644|100755) blob ([0-9a-f]+)\t([\s\S]+)$/.exec(record);
    if (match) blobs.set(match[3], { oid: match[2], mode: match[1] === "100755" ? 0o755 : 0o644 });
  }
  function readBlob(path) {
    const item = blobs.get(path);
    if (!item) throw new Error(`Missing regular source file in commit: ${path}`);
    item.bytes ??= git(["cat-file", "blob", item.oid]);
    return item;
  }
  const read = path => readBlob(path).bytes.toString("utf8");
  const entries = productionAllowlist(read, path => blobs.has(path));
  checkSnapshot(read, path => path === "docs" || blobs.has(path), { channel: "stable" });
  checkReleaseChangelogs(read);

  mkdirSync(output); // Claim a new directory exclusively before writing any files.
  try {
    writeProductionFiles(output, entries, commit, readBlob);
    checkProductionTree(output, entries, path => readBlob(path).bytes);
    const { version } = checkRepository(output, { channel: "stable" });
    return { commit, version, output, files: entries.length };
  } catch (error) {
    rmSync(output, { recursive: true, force: true });
    throw error;
  }
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { commit: { type: "string" }, output: { type: "string" }, root: { type: "string" } } });
    console.log(JSON.stringify(exportProduction(values.root ?? process.cwd(), values.commit, values.output)));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
