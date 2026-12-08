import { chmodSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { baseline, planVersionUpdate, withdrawalBaseline } from "./check-version.mjs";

export function setVersion(root, version, stableRef, withdrawFrom) {
  root = realpathSync(root);
  if (!version || !stableRef) throw new Error("Usage: set-version.mjs --version <target> --stable <confirmed-production-commit> [--withdraw-from <pre-promotion-commit>] [--root <checkout>]");
  const stable = baseline(root, stableRef, "stable");
  const lock = join(root, ".affinity-version-update");
  mkdirSync(lock, { mode: 0o700 });
  const files = new Map();
  const applied = [];
  let keepBackups = false;
  try {
    function read(path) {
      if (!files.has(path)) {
        const file = join(root, path);
        const stat = lstatSync(file);
        if (!stat.isFile() || realpathSync(file) !== file) throw new Error(`Expected a regular version source: ${path}`);
        const before = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(file));
        files.set(path, { file, before, mode: stat.mode & 0o777 });
      }
      return files.get(path).before;
    }
    const withdrawal = withdrawFrom === undefined ? undefined : withdrawalBaseline(root, withdrawFrom, version);
    const changes = planVersionUpdate(read, version, stable.version, withdrawal);
    for (const [path, after] of changes) {
      const entry = files.get(path);
      entry.next = join(lock, path.replaceAll("/", "_"));
      entry.backup = entry.next + ".original";
      entry.after = after;
      writeFileSync(entry.next, after, { flag: "wx" });
      writeFileSync(entry.backup, entry.before, { flag: "wx" });
      chmodSync(entry.next, entry.mode);
      chmodSync(entry.backup, entry.mode);
    }
    for (const path of changes.keys()) {
      const entry = files.get(path);
      if (realpathSync(entry.file) !== entry.file || readFileSync(entry.file, "utf8") !== entry.before) throw new Error(`Version source changed during update: ${path}`);
      renameSync(entry.next, entry.file);
      applied.push(entry);
    }
    for (const { file, after } of applied) {
      if (realpathSync(file) !== file || readFileSync(file, "utf8") !== after) throw new Error(`Version update readback failed: ${file}`);
    }
    return { version, stable, ...(withdrawal && { withdrawal }), updated: [...changes.keys()] };
  } catch (error) {
    for (const entry of applied.reverse()) {
      try {
        if (realpathSync(entry.file) !== entry.file || readFileSync(entry.file, "utf8") !== entry.after) throw new Error("Concurrent edit");
        renameSync(entry.backup, entry.file);
      } catch { keepBackups = true; }
    }
    if (keepBackups) throw new Error(`Restore interrupted version update from ${lock}: ${error.message}`);
    throw error;
  } finally {
    if (!keepBackups) rmSync(lock, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { version: { type: "string" }, stable: { type: "string" }, "withdraw-from": { type: "string" }, root: { type: "string" } } });
    console.log(JSON.stringify(setVersion(values.root ?? process.cwd(), values.version, values.stable, values["withdraw-from"])));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
