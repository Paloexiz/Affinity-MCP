import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";

const MAX_FILE = 8 * 1024 * 1024;
const ROOT_PUBLIC_DOC = /^(?:AGENTS|CHANGELOG|CONTRIBUTING|PRIVACY|README|SECURITY|TERMS)(?:\.[^/]+)?\.md$/;

const PRIVACY_RULES = [
  ["absolute-machine-path", /(?:\b[A-Za-z]:[\\/]|\/(?:Users|home|Volumes)\/|\/var\/folders\/|~[\\/]\.(?:codex|zcode|claude|gemini)[\\/])/],
  ["session-identifier", /\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b|\b(?:sess_|thr_[A-Za-z0-9]|part_|rollout-\d{4}|call_[A-Za-z0-9]{12})/i],
  ["private-key", /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|\bAKIA[0-9A-Z]{16}\b|\bsk-[a-zA-Z0-9_-]{24,}\b/],
  ["email", /\b[A-Z0-9._%+-]+@(?!example\.(?:com|org|net)\b|[^\s@]+\.invalid\b)[A-Z0-9.-]+\.[A-Z]{2,}\b/i],
  ["phone", /(?:^|[^\d])(?:1[3-9]\d{9}|\+\d(?:[ -]?\d){10,14})(?!\d)/],
  ["local-timezone", /\b(?:Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific|US|Canada|Mexico|Brazil|Chile)\/[A-Za-z_+\-]+(?:\/[A-Za-z_+\-]+)*\b|\b(?:UTC|GMT)\s*[+\-−]\s*(?!0{1,2}(?::?00)?(?![\d:]))(?:[01]?\d|2[0-3])(?::?[0-5]\d)?(?![\d:])|\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?[+\-](?!00:?00\b)\d{2}:?\d{2}\b|北京时间|中国标准时间/i],
];

const inside = (root, target) => {
  const rel = path.relative(root, target);
  return rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
};

function isPublicTarget(name) {
  return name.startsWith("docs/") || name.startsWith("skills/affinity-mcp/") || (!name.includes("/") && ROOT_PUBLIC_DOC.test(name));
}

function publicFiles(root) {
  const raw = execFileSync("git", ["--no-replace-objects", "--no-lazy-fetch", "ls-files", "--cached", "--others", "--exclude-standard", "-z"], {
    cwd: root, stdio: "pipe", maxBuffer: 32 * 1024 * 1024,
  });
  const names = [...new Set(raw.toString("utf8").split("\0").filter(Boolean))].sort();
  return names.filter(isPublicTarget);
}

function inspectPath(root, name) {
  let current = root;
  for (const part of name.split("/")) {
    current = path.join(current, part);
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!stat) return { missing: true };
    if (stat.isSymbolicLink()) return { issue: "symbolic-link" };
  }
  const realRoot = fs.realpathSync.native(root);
  const resolved = fs.realpathSync.native(current);
  if (!inside(realRoot, resolved)) return { issue: "symbolic-link" };
  const stat = fs.statSync(current);
  if (!stat.isFile() || stat.size > MAX_FILE) return { issue: "unreadable-document" };
  return { file: current };
}

function privateEvidenceReference(line) {
  if (/\.jsonl\b|\bdb\.sqlite\b/i.test(line)) return true;
  const paths = [];
  let nestedPrivate = false;
  const bare = line.replace(/(["'`])([^\r\n]*?)\1|<([^\s<>]*\.scratch[\\/][^<>\r\n]*)>/gi, (whole, quote, quoted, angled) => {
    const candidate = quoted ?? angled;
    const startsWithPath = /^[^\s"'`<>]*\.scratch[\\/]/i.test(candidate.trimStart());
    if (quote === "`" && startsWithPath && /\s/.test(candidate)) nestedPrivate = true;
    else if (startsWithPath && candidate.match(/\.scratch[\\/]/gi).length === 1) paths.push(candidate);
    else nestedPrivate ||= privateEvidenceReference(candidate);
    return " ".repeat(whole.length);
  });
  const pairs = { "(": ")", "[": "]", "（": "）", "【": "】" };
  const pathPattern = /\.scratch[\\/](?:<[^<>\s]+>|[^\s<>"'`|,:;!，。；、！？：])+/gi;
  for (let match; (match = pathPattern.exec(bare));) {
    const outer = bare.slice(0, match.index).match(/([([（【])[^\s()[\]（）【】]*$/)?.[1];
    const stack = [];
    let end = match[0].length;
    for (let i = 0; i < end; i++) {
      const char = match[0][i];
      if (pairs[char]) stack.push(pairs[char]);
      else if (char === stack.at(-1)) stack.pop();
      else if (!stack.length && char === pairs[outer]) { end = i; break; }
    }
    paths.push(match[0].slice(0, end).replace(/([\\/])\.$/, "$1"));
    pathPattern.lastIndex = match.index + end;
  }
  return nestedPrivate || paths.some(candidate => {
    const start = candidate.search(/\.scratch[\\/]/i);
    return start >= 0 && !/[\\/]$/.test(candidate.slice(start).split(/[?#]/)[0]);
  });
}

export function privacyFindings(root) {
  const files = publicFiles(path.resolve(root));
  const findings = [];
  for (const name of files) {
    const privateName = PRIVACY_RULES.some(([, pattern]) => pattern.test(name)) || privateEvidenceReference(name) || /[\r\n]/.test(name);
    const file = privateName ? "[redacted filename]" : name;
    if (privateName) findings.push({ file, line: 1, rule: "private-filename" });
    const inspected = inspectPath(path.resolve(root), name);
    if (inspected.missing) continue;
    if (inspected.issue) { findings.push({ file, line: 1, rule: inspected.issue }); continue; }
    if (name.startsWith("docs/") && !/\.(?:md|mdx|txt|json|ya?ml|toml|csv)$/i.test(name)) {
      findings.push({ file, line: 1, rule: "unreviewed-document-format" });
      continue;
    }
    let content;
    try { content = new TextDecoder("utf-8", { fatal: true }).decode(fs.readFileSync(inspected.file)); }
    catch { findings.push({ file, line: 1, rule: "unreadable-document" }); continue; }
    for (const [i, line] of content.split(/\r?\n/).entries()) {
      if (privateEvidenceReference(line)) findings.push({ file, line: i + 1, rule: "private-evidence-link" });
      // Only the literal, public installation example is exempt from the home-path rule.
      const pathText = /^README(?:\.zh-cn)?\.md$/.test(name) ? line.replaceAll("`~/.gemini/config/plugins/affinity-mcp/`", "") : line;
      for (const [rule, pattern] of PRIVACY_RULES) {
        if (pattern.test(rule === "absolute-machine-path" ? pathText : line)) findings.push({ file, line: i + 1, rule });
      }
    }
  }
  return { files: files.length, findings };
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { root: { type: "string" } }, strict: true, allowPositionals: false });
    const root = path.resolve(values.root ?? process.cwd());
    const { files, findings } = privacyFindings(root);
    console.log(JSON.stringify({ ok: !findings.length, files, findings }, null, 2));
    process.exitCode = findings.length ? 1 : 0;
  } catch {
    console.error("Privacy check failed; verify the repository root and Git access.");
    process.exitCode = 1;
  }
}
