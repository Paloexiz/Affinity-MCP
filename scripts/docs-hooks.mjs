import fs from 'node:fs';
import path from 'node:path';
import { constants as osConstants, tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Repository maintenance only. Never read transcripts or change project documents.
const MAX_FILE = 8 * 1024 * 1024;
const hash = value => createHash('sha256').update(value).digest('hex');
const ignored = name => /(^|\/)(?:\.git|\.scratch|\.serena|node_modules)(\/|$)/.test(name);
const inside = (root, target) => { const rel = path.relative(root, target); return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel); };

function canonicalPath(target) {
  let current = path.resolve(target);
  const suffix = [];
  while (true) {
    try {
      const real = fs.realpathSync.native(current);
      return suffix.length ? path.join(real, ...suffix.reverse()) : real;
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return path.resolve(target);
      suffix.push(path.basename(current));
      current = parent;
    }
  }
}

class HookDiagnostic extends Error {
  constructor(publicMessage, file) {
    super(file === undefined ? publicMessage : `${publicMessage}: ${file}`);
    this.publicMessage = publicMessage;
  }
}

function publicDiagnostic(error) {
  if (error instanceof HookDiagnostic) return error.publicMessage;
  if (error instanceof SyntaxError) return 'Invalid JSON input or state; no raw content was logged';
  if (error?.code || error?.syscall) {
    const code = typeof error.code === 'string' && Object.hasOwn(osConstants.errno, error.code) ? error.code : 'unknown';
    return `File/process operation failed (${code}); no raw content was logged`;
  }
  return 'Unexpected hook error; no raw content was logged';
}

function readBytes(root, name) {
  const target = path.join(root, name);
  const resolved = fs.realpathSync.native(target);
  if (!inside(fs.realpathSync.native(root), resolved)) throw new HookDiagnostic('Repository path escapes its root', name);
  const stat = fs.statSync(target);
  if (!stat.isFile() || stat.size > MAX_FILE) throw new HookDiagnostic('Unsupported file size/type', name);
  return fs.readFileSync(target);
}

function publicFiles(root) {
  const files = [];
  function walk(name) {
    const stat = fs.lstatSync(path.join(root, name), { throwIfNoEntry: false });
    if (!stat) return;
    if (stat.isSymbolicLink()) { files.push({ name, issue: 'symbolic-link' }); return; }
    if (stat.isDirectory()) {
      for (const item of fs.readdirSync(path.join(root, name)).sort()) walk(`${name}/${item}`);
    } else files.push({ name });
  }
  walk('docs');
  if (fs.lstatSync(path.join(root, 'skills'), { throwIfNoEntry: false })?.isSymbolicLink()) files.push({ name: 'skills', issue: 'symbolic-link' });
  else walk('skills/affinity-mcp');
  for (const name of fs.readdirSync(root).sort()) {
    if (/^(?:CHANGELOG|README|PRIVACY|TERMS).*\.md$/.test(name)) walk(name);
  }
  return files;
}

// ponytail: regex detects identifiers only; semantic privacy review remains an Agent responsibility.
const PRIVACY_RULES = [
  ['absolute-machine-path', /(?:\b[A-Za-z]:[\\/]|\/(?:Users|home|Volumes)\/|\/var\/folders\/|~[\\/]\.(?:codex|zcode|claude|gemini)[\\/])/],
  ['session-identifier', /\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b|\b(?:sess_|thr_[A-Za-z0-9]|part_|rollout-\d{4}|call_[A-Za-z0-9]{12})/i],
  ['private-key', /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|\bAKIA[0-9A-Z]{16}\b|\bsk-[a-zA-Z0-9_-]{24,}\b/],
  ['email', /\b[A-Z0-9._%+-]+@(?!example\.(?:com|org|net)\b|[^\s@]+\.invalid\b)[A-Z0-9.-]+\.[A-Z]{2,}\b/i],
  ['phone', /(?:^|[^\d])(?:1[3-9]\d{9}|\+\d(?:[ -]?\d){10,14})(?!\d)/],
  ['local-timezone', /\b(?:Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific|US|Canada|Mexico|Brazil|Chile)\/[A-Za-z_+\-]+(?:\/[A-Za-z_+\-]+)*\b|\b(?:UTC|GMT)\s*[+\-−]\s*(?!0{1,2}(?::?00)?(?![\d:]))(?:[01]?\d|2[0-3])(?::?[0-5]\d)?(?![\d:])|\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?[+\-](?!00:?00\b)\d{2}:?\d{2}\b|北京时间|中国标准时间/i],
];

function privateEvidenceReference(line) {
  if (/\.jsonl\b|\bdb\.sqlite\b/i.test(line)) return true;
  const paths = [];
  let nestedPrivate = false;
  const bare = line.replace(/(["'`])([^\r\n]*?)\1|<([^\s<>]*\.scratch[\\/][^<>\r\n]*)>/gi, (whole, quote, quoted, angled) => {
    const candidate = quoted ?? angled;
    // Keep a single path intact; code spans containing commands still need token scanning.
    const startsWithPath = /^[^\s"'`<>]*\.scratch[\\/]/i.test(candidate.trimStart());
    if (quote === '`' && startsWithPath && /\s/.test(candidate)) nestedPrivate = true;
    else if (startsWithPath && candidate.match(/\.scratch[\\/]/gi).length === 1) paths.push(candidate);
    else nestedPrivate ||= privateEvidenceReference(candidate);
    return ' '.repeat(whole.length);
  });
  const pairs = { '(': ')', '[': ']', '（': '）', '【': '】' };
  // shortcut: bare punctuation is prose; quote literal punctuation paths to disambiguate.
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
    paths.push(match[0].slice(0, end).replace(/([\\/])\.$/, '$1'));
    pathPattern.lastIndex = match.index + end;
  }
  // Directory descriptions must end in a slash; extensionless files are private too.
  return nestedPrivate || paths.some(candidate => {
    const start = candidate.search(/\.scratch[\\/]/i);
    return start >= 0 && !/[\\/]$/.test(candidate.slice(start).split(/[?#]/)[0]);
  });
}

export function privacyFindings(root) {
  const found = [];
  for (const { name, issue } of publicFiles(root)) {
    const privateName = PRIVACY_RULES.some(([, pattern]) => pattern.test(name)) || privateEvidenceReference(name) || /[\r\n]/.test(name);
    const file = privateName ? '[redacted filename]' : name;
    if (privateName) found.push({ file, line: 1, rule: 'private-filename' });
    if (issue) { found.push({ file, line: 1, rule: issue }); continue; }
    if (name.startsWith('docs/') && !/\.(?:md|mdx|txt|json|ya?ml|toml|csv)$/i.test(name)) {
      found.push({ file, line: 1, rule: 'unreviewed-document-format' }); continue;
    }
    let content;
    try { content = new TextDecoder('utf-8', { fatal: true }).decode(readBytes(root, name)); }
    catch { found.push({ file, line: 1, rule: 'unreadable-document' }); continue; }
    for (const [i, line] of content.split(/\r?\n/).entries()) {
      if (privateEvidenceReference(line)) found.push({ file, line: i + 1, rule: 'private-evidence-link' });
      // Only the literal, public installation example is exempt from the home-path rule.
      const pathText = /^README(?:\.zh-cn)?\.md$/.test(name) ? line.replaceAll('`~/.gemini/config/plugins/affinity-mcp/`', '') : line;
      for (const [rule, pattern] of PRIVACY_RULES) {
        if (pattern.test(rule === 'absolute-machine-path' ? pathText : line)) found.push({ file, line: i + 1, rule });
      }
    }
  }
  return found;
}

const readIndex = [
  '先读 AGENTS.md、docs/README.md 和 docs/maintaining.md。了解领域边界读 docs/agents/domain.md，改代理或连接行为读 docs/architecture.md。',
  '核对 SDK 证据读 docs/sdk/README.md，修改随包操作指引读 skills/affinity-mcp/SKILL.md。',
  '改版本声明前读 docs/versioning.md。编辑双语 CHANGELOG 前必读 docs/changelog.md 写作口径，对照本批实际 diff 检查分类、前后差异和覆盖度，不要只模仿顶部近邻条目。',
  '改项目 hooks 前读 docs/hooks.md 和 OpenAI 官方 Codex Hooks 文档。',
].join('\n');
const skill = 'skills/affinity-mcp/';
const proxy = skill + 'scripts/affinity-mcp-proxy.mjs';
const marketplace = '.claude-plugin/marketplace.json';
const versionFiles = new Set([proxy, marketplace, '.codex-plugin/plugin.json', '.claude-plugin/plugin.json', '.antigravity-plugin/plugin.json']);
const fullLog = /^CHANGELOG(?:\.zh-cn)?\.md$/;
const releaseLog = /^CHANGELOG\.release(?:\.[^/]+)?\.md$/;
const sent = (hookEventName, additionalContext) => ({ hookSpecificOutput: { hookEventName, additionalContext } });

function maintenanceDocs(name) {
  if (name.startsWith('.codex/') || name.startsWith('scripts/docs-hooks')) return ['docs/hooks.md'];
  if (name === proxy || name === skill + 'scripts/affinity-mcp-smoke.mjs') return ['docs/architecture.md'];
  if (name.startsWith(skill)) return ['docs/sdk/README.md', 'docs/sdk/verification.md'];
  if (name === '.gitignore' || name === '.gitattributes') return ['docs/maintaining.md'];
  if (name.startsWith('docs/') || /\.(?:md|mdx|rst|txt)$/i.test(name) || /^(?:LICENSE|NOTICE)(?:\.|$)/.test(name)) return [];
  return ['docs/architecture.md'];
}

function editPaths(root, input) {
  const args = input.tool_input;
  if (!args || !['apply_patch', 'Edit', 'Write'].includes(input.tool_name)) return [];
  const names = typeof args.command === 'string'
    ? Array.from(args.command.matchAll(/^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+)$/gm), match => match[1].trim())
    : [args.file_path ?? args.path];
  const canonicalRoot = canonicalPath(root);
  const baseCwd = input.cwd ? canonicalPath(input.cwd) : canonicalRoot;
  const paths = new Set();
  for (const name of names) {
    if (typeof name !== 'string' || !name || name.includes('\0')) continue;
    const absolute = canonicalPath(path.resolve(baseCwd, name));
    if (!inside(canonicalRoot, absolute)) continue;
    const relative = path.relative(canonicalRoot, absolute).split(path.sep).join('/');
    if (relative && !ignored(relative)) paths.add(relative);
  }
  return [...paths].sort();
}

function declaration(root, name) {
  try {
    const source = readBytes(root, name).toString('utf8');
    if (name === proxy) {
      return ['clientInfo', 'serverInfo'].map(key =>
        source.match(new RegExp(key + ':\\s*\\{[^{}]*?\\bversion:\\s*"([^"]+)"'))?.[1] ?? null);
    }
    const manifest = JSON.parse(source);
    return name === marketplace ? manifest.plugins?.find(item => item?.name === 'affinity-mcp')?.version ?? null : manifest.version ?? null;
  } catch { return null; }
}

const halfHour = 30 * 60 * 1000;
function reminders(root, input, files, temp, now) {
  const pre = input.hook_event_name === 'PreToolUse';
  const versions = files.filter(name => versionFiles.has(name));
  const logs = files.some(name => fullLog.test(name) || releaseLog.test(name));
  const documents = [...new Set(files.flatMap(maintenanceDocs))];
  if (pre ? !versions.length : !documents.length && !logs) return {};

  const dir = path.join(temp, 'affinity-mcp-docs-hooks-' + (process.getuid?.() ?? 'user'));
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stat = fs.lstatSync(dir);
  if (!stat.isDirectory() || (process.getuid && (stat.uid !== process.getuid() || (stat.mode & 0o077)))) {
    throw new HookDiagnostic('Invalid temporary hook directory');
  }
  const dbFile = path.join(dir, 'reminders.sqlite');
  const existing = fs.lstatSync(dbFile, { throwIfNoEntry: false });
  if (existing && !existing.isFile()) throw new HookDiagnostic('Invalid temporary hook database');
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const db = new DatabaseSync(dbFile, { timeout: 2000 });
  try {
    db.exec('BEGIN IMMEDIATE');
    db.exec('CREATE TABLE IF NOT EXISTS markers (id TEXT PRIMARY KEY, value TEXT, expires INTEGER)');
    db.exec('CREATE INDEX IF NOT EXISTS expiry ON markers(expires) WHERE expires IS NOT NULL');
    db.prepare('DELETE FROM markers WHERE expires <= ?').run(now);
    const scope = [canonicalPath(root), input.session_id || '', input.turn_id || ''];
    const key = (...parts) => hash(JSON.stringify([...scope, ...parts]));
    const pair = key('before', input.tool_use_id || input.tool_input, versions);
    const current = versions.length ? hash(JSON.stringify(versions.map(name => declaration(root, name)))) : '';
    let output = {};
    if (pre) {
      db.prepare('INSERT OR IGNORE INTO markers VALUES (?, ?, ?)').run(pair, current, now + halfHour);
    } else {
      const before = versions.length && db.prepare('DELETE FROM markers WHERE id = ? RETURNING value').get(pair);
      // Without a paired read, ask for a version check without asserting a bump.
      const checkVersion = versions.length && current !== before?.value;
      const claim = scopeName => db.prepare('INSERT OR IGNORE INTO markers VALUES (?, NULL, ?)').run(
        key(scopeName), input.turn_id ? null : now + halfHour).changes === 1;
      const notes = [];
      if (documents.length && claim('general')) {
        notes.push('请按本轮实际改动核对维护文档：' + documents.join('、') + '。');
        if (files.some(name => name.startsWith(skill))) notes.push('随包 Skill 变更需要递增开发版本时，按 docs/versioning.md 同步版本与双语 CHANGELOG。');
      }
      if ((checkVersion || logs) && claim('changelog')) notes.push(
        '版本声明有变化时，按 docs/versioning.md 核对 10 处版本同步。编辑双语 CHANGELOG 前必读 docs/changelog.md，对照本批实际 diff 核对分类、覆盖度、双语语义与脱敏边界，只记随版交付的用户可见变化，按需交代前后差异并保持简洁。涉及正式日志副本时用 node scripts/build-release-changelog.mjs --check 核对。');
      if (notes.length) output = sent(input.hook_event_name, notes.join('\n'));
    }
    db.exec('COMMIT');
    return output;
  } finally { db.close(); }
}

export function handleHook(root, input, { temp = tmpdir(), now = Date.now() } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new HookDiagnostic('Expected hook JSON object');
  const event = input.hook_event_name;
  if (event === 'SessionStart') {
    const found = privacyFindings(root);
    if (!found.length) return sent(event, readIndex);
    const locations = found.slice(0, 20).map(({ file, line, rule }) => file + ':' + line + ' [' + rule + ']');
    return sent(event, '公开文件隐私检查未通过，运行 node scripts/docs-hooks.mjs check 核对以下位置。\n' + locations.join('\n'));
  }
  if (!['PreToolUse', 'PostToolUse'].includes(event)) return {};
  if (event === 'PostToolUse' && (input.tool_response?.isError === true || input.tool_response?.success === false)) return {};
  return reminders(root, input, editPaths(root, input), temp, now);
}

async function main() {
  const root = canonicalPath(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const [mode = 'hook', ...args] = process.argv.slice(2);
  if (mode === 'check') {
    const findings = privacyFindings(root);
    console.log(JSON.stringify({ ok: !findings.length, findings }, null, 2));
    process.exitCode = findings.length ? 1 : 0;
  } else if (mode === 'hook') {
    let raw = '';
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) { raw += chunk; if (raw.length > 2 * 1024 * 1024) throw new HookDiagnostic('Hook input exceeds 2 MiB'); }
    console.log(JSON.stringify(handleHook(root, JSON.parse(raw))));
  } else throw new HookDiagnostic('Expected hook or check');
}

if (import.meta.main) {
  main().catch(error => {
    const safe = publicDiagnostic(error);
    if (!process.argv[2] || process.argv[2] === 'hook') console.log(JSON.stringify({ systemMessage: `文档 hook 未完成检查：${safe}` }));
    else { console.error(safe); process.exitCode = 1; }
  });
}
