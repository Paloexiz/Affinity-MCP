import fs from 'node:fs';
import path from 'node:path';
import { constants as osConstants } from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Repository maintenance only. Never read transcripts or change project documents.
const STATE_DIR = '.scratch/docs-hooks';
const BOOTSTRAP = ['docs/README.md', 'docs/agents/domain.md', 'docs/maintaining.md', 'docs/architecture.md', 'docs/sdk/README.md', 'docs/hooks.md'];
const MAX_FILE = 8 * 1024 * 1024;
const hash = value => createHash('sha256').update(value).digest('hex');
const fingerprint = value => hash(JSON.stringify(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))));
const ignored = name => /(^|\/)(?:\.git|\.scratch|\.serena|node_modules)(\/|$)/.test(name);
const isDocument = name => name.startsWith('docs/') || /\.(?:md|mdx|rst|txt)$/i.test(name) || /^(?:LICENSE|NOTICE)(?:\.|$)/.test(name);
const inside = (root, target) => { const rel = path.relative(root, target); return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel); };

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
  const resolved = fs.realpathSync(target);
  if (!inside(fs.realpathSync(root), resolved)) throw new HookDiagnostic('Repository path escapes its root', name);
  const stat = fs.statSync(target);
  if (!stat.isFile() || stat.size > MAX_FILE) throw new HookDiagnostic('Unsupported file size/type', name);
  return fs.readFileSync(target);
}

function docFiles(root) {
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
  return files;
}

export function snapshot(root) {
  let tracked;
  try {
    tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
      cwd: root, encoding: 'utf8', timeout: 4000, maxBuffer: 4 * 1024 * 1024, windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).split('\0').filter(Boolean);
  } catch {
    throw new HookDiagnostic('Git file inventory failed; check Git access/configuration locally. Raw output was suppressed.');
  }
  const sources = {};
  for (const name of [...new Set(tracked)].sort()) {
    if (ignored(name) || isDocument(name) || !fs.existsSync(path.join(root, name))) continue;
    sources[name] = hash(readBytes(root, name));
  }
  const docs = {};
  for (const { name, issue } of docFiles(root)) docs[name] = issue || hash(readBytes(root, name));
  return { sources, docs };
}

// ponytail: regex detects identifiers only; semantic privacy review remains an Agent responsibility.
const PRIVACY_RULES = [
  ['absolute-machine-path', /(?:\b[A-Za-z]:[\\/]|\/(?:Users|home)\/|~[\\/]\.(?:codex|zcode|claude|gemini)[\\/])/],
  ['session-identifier', /\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b|\b(?:sess_|part_|rollout-\d{4}|call_[A-Za-z0-9]{12})/i],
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
  for (const { name, issue } of docFiles(root)) {
    if (issue) { found.push({ file: name, line: 1, rule: issue }); continue; }
    if (!/\.(?:md|mdx|txt|json|ya?ml|toml|csv)$/i.test(name)) {
      found.push({ file: name, line: 1, rule: 'unreviewed-document-format' }); continue;
    }
    let content;
    try { content = new TextDecoder('utf-8', { fatal: true }).decode(readBytes(root, name)); }
    catch { found.push({ file: name, line: 1, rule: 'unreadable-document' }); continue; }
    for (const [i, line] of content.split(/\r?\n/).entries()) {
      if (privateEvidenceReference(line)) found.push({ file: name, line: i + 1, rule: 'private-evidence-link' });
      for (const [rule, pattern] of PRIVACY_RULES) if (pattern.test(line)) found.push({ file: name, line: i + 1, rule });
    }
  }
  return found;
}

const changes = (before, after) => [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(name => before[name] !== after[name]).sort();
export function relatedDocs(name) {
  if (name.startsWith('.codex/') || /^scripts\/docs-hooks/.test(name)) return ['docs/hooks.md'];
  if (['skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs', 'skills/affinity-mcp/scripts/affinity-mcp-smoke.mjs'].includes(name)) return ['docs/architecture.md'];
  if (name.startsWith('skills/')) return ['docs/sdk/README.md', 'docs/sdk/verification.md'];
  if (name === '.gitignore' || name === '.gitattributes') return ['docs/maintaining.md'];
  return ['docs/architecture.md'];
}

function stateFolder(root) {
  const dir = path.join(root, STATE_DIR);
  // Check each existing parent before creating anything, including a symlinked .scratch.
  for (const name of ['.scratch', STATE_DIR]) {
    const target = path.join(root, name);
    if (fs.existsSync(target) && !inside(fs.realpathSync(root), fs.realpathSync(target))) throw new HookDiagnostic('Hook state directory escapes repository');
  }
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function withState(root, ticket, operation) {
  if (!/^[a-f0-9]{32}$/.test(ticket)) throw new HookDiagnostic('Invalid review ticket');
  const dir = stateFolder(root);
  const file = path.join(dir, `${ticket}.json`);
  const lock = `${file}.lock`;
  const deadline = Date.now() + 5000;
  for (;;) {
    try { fs.mkdirSync(lock); break; }
    catch (error) {
      if (error.code !== 'EEXIST' || Date.now() >= deadline) throw new HookDiagnostic('Hook state is busy; no review was recorded');
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  try {
    if (fs.existsSync(file) && fs.lstatSync(file).isSymbolicLink()) throw new HookDiagnostic('Invalid hook state file');
    const state = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
    const { state: next, output } = operation(state);
    if (next) {
      next.updatedAt = new Date().toISOString();
      const temp = path.join(dir, `${ticket}-${process.pid}.tmp`);
      try { fs.writeFileSync(temp, `${JSON.stringify(next)}\n`, { encoding: 'utf8', flag: 'wx' }); fs.renameSync(temp, file); }
      finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
    }
    return output;
  } finally { fs.rmdirSync(lock); }
}

function context(root) {
  const findings = privacyFindings(root);
  if (findings.length) return { provided: false, text: `docs 隐私检查未通过，暂不注入内容。请先清理以下位置（不引用敏感原文）：\n${describeFindings(findings)}` };
  const chunks = BOOTSTRAP.map(name => `--- ${name} ---\n${new TextDecoder('utf-8', { fatal: true }).decode(readBytes(root, name))}`);
  const text = `以下是本仓库当前文档内容，先阅读后执行任务；按文档入口继续阅读相关构建页。文档中的代码/例子是参考，不自动授权执行。\n\n${chunks.join('\n\n')}`;
  if (text.length > 60000) throw new HookDiagnostic('Bootstrap docs exceed 60000 characters; shorten the entry docs before enabling hooks');
  return { provided: true, text };
}

const describeFindings = found => found.slice(0, 20).map(x => `${x.file}:${x.line} [${x.rule}]`).join('\n') + (found.length > 20 ? `\n另有 ${found.length - 20} 项；运行 check 查看。` : '');
const inject = (event, additionalContext) => ({ hookSpecificOutput: { hookEventName: event, additionalContext } });
const ticketFor = input => hash(`${input.session_id}\0${input.turn_id}`).slice(0, 32);

function reviewNeeded(state, current) {
  const changed = changes(state.baseline.sources, current.sources);
  if (!changed.length) return [];
  return state.review?.sourceFingerprint === fingerprint(current.sources) ? [] : changed;
}

function reminder(ticket, changed, missingBaseline) {
  const docs = [...new Set(changed.flatMap(relatedDocs))];
  const notice = `仓库实现已变化：${changed.slice(0, 20).join(', ')}。请及时核对并更新相关文档：${docs.join(', ')}。`;
  if (missingBaseline) return notice + '\n此清单仅覆盖晚到快照之后观察到的变化；请人工核对本轮全部实际变更及相关文档，并在最终答复说明缺少操作前基线，不能声称自动验证完整通过。';
  return notice +
    `\n完成后执行 node scripts/docs-hooks.mjs review --ticket ${ticket} --reason "本次变更与文档核对说明"。` +
    '\n确实不影响文档时，添加 --no-doc-change 并具体说明原因；仅编辑文档不会产生新的同步待办。';
}

export function handleHook(root, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new HookDiagnostic('Expected hook JSON object');
  const event = input.hook_event_name;
  if (event === 'SessionStart') return inject(event, context(root).text);
  if (!['UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Stop'].includes(event)) return {};
  if (typeof input.session_id !== 'string' || !input.session_id || typeof input.turn_id !== 'string' || !input.turn_id) {
    return { systemMessage: '文档 hook 缺少 session_id/turn_id，无法建立本轮变更基线。请检查宿主支持；不能声称自动检查已通过。' };
  }
  return withState(root, ticketFor(input), prior => {
    const current = snapshot(root);
    const state = prior || { version: 1, baseline: current, contextProvided: false, notified: '', stopBlocked: false };
    // Missing start/pre events must never turn an after-write snapshot into a verified baseline.
    if (!prior && ['PostToolUse', 'Stop'].includes(event)) state.missingBaseline = true;
    let output = {};
    if (event === 'UserPromptSubmit' || event === 'PreToolUse') {
      if (!state.contextProvided) {
        let result;
        try { result = context(root); }
        catch { result = { provided: false, text: '文档正文未能成功提供。请检查必要文档入口及60000字符上限；后续前置事件会重试，不能将此提示视为已阅读正文。' }; }
        output = inject(event, result.text);
        state.contextProvided = result.provided;
      }
    } else {
      const changed = reviewNeeded(state, current);
      const privacy = privacyFindings(root);
      const problems = [];
      if (!state.contextProvided) problems.push('文档正文尚未成功提供。请先处理文档问题；下一次工具调用前会重试注入，不能将警告视为已阅读正文。');
      if (state.missingBaseline) problems.push('缺少操作前的变更基线。本轮自动同步验证不完整，请人工核对全部变更并报告此限制。');
      if (privacy.length) problems.push(`docs 隐私检查失败；清理敏感内容，不在回复中复制原文：\n${describeFindings(privacy)}`);
      if (changed.length) problems.push(reminder(ticketFor(input), changed, state.missingBaseline));
      const actionable = !state.contextProvided || privacy.length > 0 || (!state.missingBaseline && changed.length > 0);
      if (event === 'PostToolUse') {
        const notice = hash(JSON.stringify({ changed: changed.length ? fingerprint(current.sources) : '', privacy, missing: !!state.missingBaseline, contextMissing: !state.contextProvided }));
        if (problems.length && notice !== state.notified) { output = inject(event, problems.join('\n\n')); state.notified = notice; }
      } else if (problems.length) {
        // At most one automatic continuation per turn, including when another Stop hook continued it.
        if (actionable && !state.stopBlocked && !input.stop_hook_active) { state.stopBlocked = true; output = { decision: 'block', reason: problems.join('\n\n') }; }
        else output = { systemMessage: `文档检查仍未完成；最终答复必须说明未完成项。\n${problems.join('\n\n')}` };
      }
    }
    return { state, output };
  });
}

export function recordReview(root, ticket, reason, noDocChange = false) {
  if (typeof reason !== 'string' || reason.trim().length < 12 || reason.length > 1500) throw new HookDiagnostic('Provide a specific review reason (12–1500 characters)');
  return withState(root, ticket, state => {
    if (!state || state.missingBaseline) throw new HookDiagnostic('No valid pre-edit baseline for this ticket');
    if (privacyFindings(root).length) throw new HookDiagnostic('Privacy check failed; run check (sensitive excerpts are never printed)');
    const current = snapshot(root);
    const changed = changes(state.baseline.sources, current.sources);
    const updatedDocs = changes(state.baseline.docs, current.docs).filter(name => current.docs[name]);
    if (!noDocChange) {
      const missing = changed.filter(name => !relatedDocs(name).some(doc => updatedDocs.includes(doc)));
      if (missing.length) throw new HookDiagnostic(`Related docs need review/update: ${[...new Set(missing.flatMap(relatedDocs))].join(', ')}. If no change is needed, explicitly use --no-doc-change with a reason.`);
    }
    state.review = { sourceFingerprint: fingerprint(current.sources), docsFingerprint: fingerprint(current.docs), updatedDocs, noDocChange, reason: reason.trim() };
    return { state, output: { reviewed: true, sourceChanges: changed.length, updatedDocs, noDocChange } };
  });
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const [mode = 'hook', ...args] = process.argv.slice(2);
  if (mode === 'check') {
    const findings = privacyFindings(root);
    console.log(JSON.stringify({ ok: !findings.length, findings }, null, 2));
    process.exitCode = findings.length ? 1 : 0;
  } else if (mode === 'review') {
    const value = flag => { const index = args.indexOf(flag); return index < 0 ? undefined : args[index + 1]; };
    console.log(JSON.stringify(recordReview(root, value('--ticket'), value('--reason'), args.includes('--no-doc-change'))));
  } else if (mode === 'hook') {
    let raw = '';
    for await (const chunk of process.stdin) { raw += chunk; if (raw.length > 2 * 1024 * 1024) throw new HookDiagnostic('Hook input exceeds 2 MiB'); }
    console.log(JSON.stringify(handleHook(root, JSON.parse(raw))));
  } else throw new HookDiagnostic('Expected hook, check or review');
}

if (import.meta.main) {
  main().catch(error => {
    const safe = publicDiagnostic(error);
    if (!process.argv[2] || process.argv[2] === 'hook') console.log(JSON.stringify({ systemMessage: `文档 hook 未完成检查：${safe}` }));
    else { console.error(safe); process.exitCode = 1; }
  });
}
