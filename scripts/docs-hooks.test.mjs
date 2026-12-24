import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { handleHook, privacyFindings } from './docs-hooks.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const input = (event, extra = {}) => ({session_id:'test-session',turn_id:'test-turn',hook_event_name:event,...extra});
const context = value => value.hookSpecificOutput?.additionalContext || '';
const write = (root, name, value) => {
  fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
  fs.writeFileSync(path.join(root, name), value, 'utf8');
};
function fixture(t) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'docs-hooks-中文 space-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync('git', ['init', '--quiet'], { cwd: root, windowsHide: true });
  write(root, '.gitignore', '/docs/\n');
  write(root, 'docs/README.md', '# Synthetic private sentinel for context tests');
  fs.mkdirSync(path.join(root, 'scripts'));
  return root;
}

const config = JSON.parse(fs.readFileSync(path.join(repo, '.codex/hooks.json'), 'utf8')).hooks;
const indexFiles = ['AGENTS.md', 'docs/README.md', 'docs/maintaining.md', 'docs/agents/domain.md', 'docs/architecture.md',
  'docs/sdk/README.md', 'docs/versioning.md', 'docs/changelog.md', 'docs/hooks.md', 'skills/affinity-mcp/SKILL.md'];

test('session matcher covers all five sources and each receives only a short reading index', t => {
  const root = fixture(t);
  assert.deepEqual(Object.keys(config), ['SessionStart', 'PreToolUse', 'PostToolUse']);
  const matcher = new RegExp(config.SessionStart[0].matcher);
  for (const source of ['startup', 'resume', 'clear', 'compact', 'fork']) {
    assert.ok(matcher.test(source));
    const result = handleHook(root, input('SessionStart', {source}));
    assert.deepEqual(Object.keys(result), ['hookSpecificOutput']);
    assert.equal(result.hookSpecificOutput.hookEventName, 'SessionStart');
    const guide = context(result);
    for (const name of indexFiles) assert.ok(guide.includes(name), name);
    assert.ok(guide.length < 1200);
    assert.doesNotMatch(guide, /sentinel/);
    assert.match(guide, /实际 diff/);
  }
  for (const event of ['Stop', 'UserPromptSubmit']) assert.deepEqual(handleHook(root, input(event)), {});
});

function edit(root, event, tool_name, tool_input, extra = {}, now = Date.now()) {
  return handleHook(root, input(event, {cwd: root, tool_name, tool_input, ...extra}), {temp: root, now});
}

test('PostToolUse routes only in-repo edit paths, including both ends of patch moves', t => {
  const root = fixture(t);
  for (const event of ['PreToolUse','PostToolUse']) {
    const matcher = new RegExp(config[event][0].matcher);
    for (const name of ['apply_patch','Edit','Write']) assert.ok(matcher.test(name));
    for (const name of ['Bash','Read','mcp__fs__Write']) assert.equal(matcher.test(name), false);
  }
  const cwd = path.join(root, 'scripts');
  const patch = ['*** Begin Patch', '*** Update File: sample.mjs', '*** Move to: ../skills/affinity-mcp/references/sample.md',
    '@@', '-old', '+new', '*** Add File: ../.codex/hooks.json', '+{}', '*** Delete File: ../CHANGELOG.md', '*** End Patch'].join('\n');
  assert.deepEqual(edit(root,'PreToolUse','apply_patch',{command:patch},{cwd}), {});
  const result = edit(root,'PostToolUse','apply_patch',{command:patch},{cwd});
  assert.deepEqual(Object.keys(result), ['hookSpecificOutput']);
  assert.equal(result.hookSpecificOutput.hookEventName, 'PostToolUse');
  for (const doc of ['docs/architecture.md','docs/sdk/verification.md','docs/hooks.md','docs/changelog.md']) assert.ok(context(result).includes(doc));
  for (const name of ['../unrelated.mjs', 'docs/README.md', '.scratch/ignored.mjs']) {
    assert.deepEqual(edit(root,'PostToolUse','Edit',{file_path:name},{turn_id:name}), {});
  }
  assert.deepEqual(edit(root,'PostToolUse','Read',{path:'scripts/sample.mjs'}), {});
});

test('editPaths canonicalizes equivalent alias cwd paths back to the repo root', t => {
  const root = fixture(t);
  const aliasParent = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'docs-hooks-alias-'));
  t.after(() => fs.rmSync(aliasParent, { recursive: true, force: true }));
  const alias = path.join(aliasParent, 'repo-alias');
  fs.symlinkSync(root, alias, process.platform === 'win32' ? 'junction' : 'dir');
  write(root, '.codex-plugin/plugin.json', '{"version":"0.1.0"}');
  const extra = { cwd: path.join(alias, 'scripts'), tool_use_id: 'alias-edit', turn_id: 'alias-turn' };
  const toolInput = { command: '*** Begin Patch\n*** Update File: ../.codex-plugin/plugin.json\n@@\n-old\n+new\n*** End Patch' };
  assert.deepEqual(edit(root, 'PreToolUse', 'apply_patch', toolInput, extra), {});
  write(root, '.codex-plugin/plugin.json', '{"version":"0.2.0"}');
  const result = context(edit(root, 'PostToolUse', 'apply_patch', toolInput, extra));
  assert.match(result, /10 处/);
  assert.ok(result.includes('docs/architecture.md'));
});

test('general and changelog scopes are independent and repeat once per new turn', t => {
  const root = fixture(t);
  for (const [i, name] of ['skills/affinity-mcp/SKILL.md','skills/affinity-mcp/references/new.md','skills/affinity-mcp/scripts/test.mjs'].entries()) {
    const turn = {turn_id:String(i)};
    const file = {file_path:path.join(root,name)};
    const log = {file_path:i === 0 ? 'CHANGELOG.md' : 'CHANGELOG.zh-cn.md'};
    const general = () => edit(root,'PostToolUse','Write',file,turn);
    const changelog = () => edit(root,'PostToolUse','Edit',log,turn);
    if (i % 2) assert.match(context(changelog()), /随版交付/);
    const guidance = context(general());
    assert.match(guidance,/docs\/sdk\/verification.md/);
    assert.match(guidance,/docs\/versioning.md/);
    if (!(i % 2)) assert.match(context(changelog()), /实际 diff/);
    assert.deepEqual(general(), {});
    assert.deepEqual(changelog(), {});
  }
  for (const name of ['CHANGELOG.release.md','CHANGELOG.release.zh-cn.md']) {
    assert.match(context(edit(root,'PostToolUse','Edit',{file_path:name},{turn_id:name})), /build-release-changelog.mjs --check/);
  }
});

test('paired declarations compare the actual target fields, including both proxy versions', t => {
  const root = fixture(t);
  const proxy = 'skills/affinity-mcp/scripts/affinity-mcp-proxy.mjs';
  const market = '.claude-plugin/marketplace.json';
  for (const name of ['.codex-plugin/plugin.json','.claude-plugin/plugin.json',market,'.antigravity-plugin/plugin.json',proxy]) {
    const contents = (a,b,suffix) => name === proxy ? 'clientInfo: { version: "'+a+'" }, serverInfo: { version: "'+b+'" } // '+suffix :
      JSON.stringify(name === market ? {plugins:[{name:'affinity-mcp',version:a}],other:{version:suffix}} : {version:a,other:{version:suffix}});
    const cwd = path.join(root, 'scripts');
    const relative = path.relative(cwd, path.join(root, name));
    const tool = name === market ? 'Write' : name === '.claude-plugin/plugin.json' ? 'Edit' : 'apply_patch';
    const args = tool === 'apply_patch'
      ? {command:'*** Begin Patch\n*** Update File: '+relative+'\n@@\n-old\n+new\n*** End Patch'}
      : {file_path:relative};
    const change = (after,id,expectsVersion) => {
      const extra = {cwd, tool_use_id:id, turn_id:name+id};
      assert.deepEqual(edit(root,'PreToolUse',tool,args,extra), {});
      write(root,name,after);
      const message = context(edit(root,'PostToolUse',tool,args,extra));
      assert.equal(message.includes('10 处'), expectsVersion, name + id);
      assert.match(message,/docs\/architecture.md/);
    };
    write(root,name,contents('1','1','old'));
    change(contents('1','1','new'),'metadata',false);
    change(contents('2','1','new'),'version',true);
    if (name === proxy) change(contents('2','2','new'),'server',true);
  }
});

test('without turn_id each scope has a rolling 30-minute window and expired rows are reclaimed', t => {
  const root = fixture(t);
  const start = 1000;
  const post = (file, time) => edit(root,'PostToolUse','Write',{path:file},{turn_id:undefined},time);
  assert.ok(context(post('scripts/sample.mjs',start)));
  assert.ok(context(post('CHANGELOG.md', start + 10)));
  assert.deepEqual(post('scripts/sample.mjs', start + 1799999), {});
  assert.ok(context(post('scripts/sample.mjs', start + 1800000)));
  assert.deepEqual(post('CHANGELOG.md', start + 1800000), {});
  assert.ok(context(post('CHANGELOG.md', start + 1800010)));
  post('scripts/sample.mjs', start + 3600011);
  const dir = fs.readdirSync(root).find(name => name.startsWith('affinity-mcp-docs-hooks-'));
  const db = new (process.getBuiltinModule('node:sqlite').DatabaseSync)(path.join(root,dir,'reminders.sqlite'), {readOnly:true});
  try { assert.equal(db.prepare('SELECT count(*) AS n FROM markers').get().n, 1); }
  finally { db.close(); }
  assert.ok(!fs.existsSync(path.join(root,'.scratch')));
});

test('concurrent hook processes emit each scope once and keep separate sessions independent', async t => {
  const root = fixture(t);
  const cwd = path.join(root, 'scripts');
  write(root,'scripts/docs-hooks.mjs',fs.readFileSync(path.join(repo,'scripts/docs-hooks.mjs'),'utf8'));
  const payload = input('PostToolUse', {cwd, tool_name:'apply_patch', tool_input:{command:
    '*** Begin Patch\n*** Update File: ../CHANGELOG.md\n@@\n-old\n+new\n*** Update File: sample.mjs\n@@\n-a\n+b\n*** End Patch'}});
  function run(session_id) {
    return new Promise((resolve,reject) => {
      const child = spawn(process.execPath,['docs-hooks.mjs'],{
        cwd, windowsHide:true, env:{...process.env,TMPDIR:root,TEMP:root,TMP:root}});
      let output = '';
      child.stdout.setEncoding('utf8').on('data', chunk => {output += chunk;});
      child.stderr.resume();
      child.on('error',reject);
      child.on('close',code => {
        try { assert.equal(code,0); resolve(JSON.parse(output)); } catch (err) { reject(err); }
      });
      child.stdin.end(JSON.stringify({...payload,session_id}));
    });
  }
  const messages = await Promise.all(Array.from({length:4},() => run('one')));
  for (const text of ['docs/architecture.md','docs/changelog.md']) {
    assert.equal(messages.filter(message => context(message).includes(text)).length,1);
    assert.ok(context(await run('two-'+text)).includes(text));
  }
});

test('all public file families are scanned, with private text and filenames redacted', t => {
  const root = fixture(t);
  const email = 'private.owner@private-company.test';
  for (const name of ['skills/affinity-mcp/SKILL.md','skills/affinity-mcp/references/sample.md','skills/affinity-mcp/scripts/example.mjs',
    'CHANGELOG.release.zh-cn.md','CHANGELOG.md','README.alt.md','TERMS.md','PRIVACY.zh-cn.md']) {
    write(root,name,'# Public\n'+email);
    assert.deepEqual(privacyFindings(root), [{file:name,line:2,rule:'email'}]);
    assert.ok(!context(handleHook(root,input('SessionStart'))).includes(email));
    fs.unlinkSync(path.join(root,name));
  }
  write(root,'docs/'+email+'.md','public');
  assert.ok(!JSON.stringify(privacyFindings(root)).includes(email));
  fs.unlinkSync(path.join(root,'docs',email+'.md'));
  write(root,'README.md','`~/.gemini/config/plugins/affinity-mcp/` maintainer@example.com');
  assert.deepEqual(privacyFindings(root), []);
  write(root,'README.md','`~/.gemini/config/plugins/affinity-mcp/` /Users/synthetic/file');
  assert.deepEqual(privacyFindings(root), [{file:'README.md',line:1,rule:'absolute-machine-path'}]);
  write(root,'README.md','public');
  write(root,'CHANGELOG.md','thr_synthetic\n/private/var/folders/synthetic/file');
  assert.deepEqual(privacyFindings(root), [
    {file:'CHANGELOG.md',line:1,rule:'session-identifier'},
    {file:'CHANGELOG.md',line:2,rule:'absolute-machine-path'},
  ]);
  assert.doesNotMatch(context(handleHook(root,input('SessionStart'))), /thr_synthetic|\/private\/var/);
});

test('privacy scans ignored docs, refuses private context, never echoes sensitive text',t=>{
  const root=fixture(t);
  const secret='private.owner@private-company.test';
  write(root,'docs/private.md',`# Private\n${secret}\n[raw](../.scratch/internal.json)\n`);
  const findings=privacyFindings(root);
  assert.deepEqual(findings.map(x=>x.rule),['email','private-evidence-link']);
  const output=JSON.stringify(handleHook(root,input('SessionStart')));
  assert.ok(!output.includes(secret));
  assert.match(output,/隐私检查未通过/);
  assert.match(output,/docs\/private.md/);
});

test('privacy blocks local timezone disclosures without blocking dates or neutral UTC',t=>{
  const root=fixture(t);
  const samples=['Asia/Example_City','America/Example/City','UTC+03:30','UTC+00:30','GMT-0030','GMT-4','2026-01-01T12:34:56+02:30','2026-01-01 12:34-0230','北京时间'];
  for(const sample of samples){
    write(root,'docs/README.md',`# Context\nDO_NOT_INJECT_PRIVATE_DOCUMENT\n${sample}\n`);
    assert.deepEqual(privacyFindings(root),[{file:'docs/README.md',line:3,rule:'local-timezone'}]);
    const output=JSON.stringify(handleHook(root,input('SessionStart')));
    assert.match(output,/隐私检查未通过/);
    assert.ok(!output.includes(sample));
    assert.ok(!output.includes('DO_NOT_INJECT_PRIVATE_DOCUMENT'));
  }
  write(root,'docs/README.md','# Public\n观察日期：2026-01-01。发布采用 UTC 日期。\n2026-01-01T12:34:56Z\nUTC+00:00\nGMT-0000\nUTC+0\n2026-01-01T12:34:56+00:00\n');
  assert.deepEqual(privacyFindings(root),[]);
});

test('private file references are blocked across markup and bare paths without echoing them',t=>{
  const root=fixture(t);
  const samples=[
    '[raw](../.scratch/evidence.json)',
    '![image](../.scratch/evidence.png)',
    '[raw][evidence]\n[evidence]: ../.scratch/evidence.json',
    '<a href="../.scratch/evidence.json">raw</a>',
    '<img src="../.scratch/secret">',
    '<a href="../.scratch/evidence/(raw).md">raw</a>',
    '<img src="../.scratch/evidence/[raw].png">',
    '<a href="../.scratch/evidence/ raw file.md">raw</a>',
    '`../.scratch/evidence/ raw file`',
    '[raw](<../.scratch/evidence/ raw file.md>)',
    '[raw]: <../.scratch/evidence/ raw file.md>',
    '../.scratch/evidence/(raw).md',
    '../.scratch/evidence/(nested[raw]).md',
    '（../.scratch/evidence/【raw】.md）',
    '<a href="../.scratch/evidence/)raw.md">raw</a>',
    '../.scratch/evidence/)raw.md',
    '../.scratch/evidence/）raw.md',
    'Directory (.scratch/evidence/) and file .scratch/secret',
    '[directory](.scratch/evidence/)[file](.scratch/secret)',
    '`mv .scratch/evidence.json .scratch/archive/`',
    '`cp .scratch/secret .scratch/<effort>/`',
    '`cat "../.scratch/evidence/ raw file"`',
    '`./.scratch/run --output public/`',
    '`./.scratch/run public/`',
    '`.scratch/a b/`',
    '` .scratch/ a b/ `',
    '`".scratch/a b"`',
    '`<.scratch/a b>`',
    '".scratch/secret .scratch/archive/"',
    '`../.scratch/evidence/,raw`',
    '`../.scratch/evidence.json`',
    'Evidence: ../.scratch/internal.json',
    'Evidence: ..\\.scratch\\secret',
    '../.scratch/secret?download=1',
    '../.scratch/secret#section',
    '../.scratch/<effort>/evidence/ and ../.scratch/secret',
    '[raw]: ../transcript.jsonl',
    '<a href="../db.sqlite">raw</a>',
  ];
  for(const [i,sample] of samples.entries()) {
    write(root,'docs/README.md',`# Context\nDO_NOT_INJECT_PRIVATE_DOCUMENT\n${sample}\n`);
    const findings=privacyFindings(root);
    assert.deepEqual(findings,[{file:'docs/README.md',line:sample.includes('\n')?4:3,rule:'private-evidence-link'}],sample);
    for(const event of ['SessionStart']) {
      const output=JSON.stringify(handleHook(root,input(event,{turn_id:`private-${i}`})));
      assert.match(output,/隐私检查未通过/,sample);
      assert.ok(!output.includes('DO_NOT_INJECT_PRIVATE_DOCUMENT'),sample);
      assert.ok(!output.includes(sample),sample);
    }
  }
  write(root,'docs/README.md','# Public context\nPUBLIC_DOCUMENT_RESTORED');
  assert.match(context(handleHook(root,input('SessionStart'))),/AGENTS.md/);
});

test('directory descriptions and public references remain eligible for context',t=>{
  const root=fixture(t);
  write(root,'docs/README.md',[
    '# Public context',
    '.scratch', '.scratch/', '.scratch/docs-hooks/',
    '`../.scratch/<effort>/evidence/`', '.scratch/<effort>/archives/',
    '`../.scratch/(archive)/`', '`"../.scratch/ directory with spaces/"`',
    '`<.scratch/a b/>`', '`ls ".scratch/a b/"`',
    '<../.scratch/ directory with spaces/>',
    'Internal directory (.scratch/evidence/) stores raw data.',
    'Internal data is stored in .scratch/evidence/, for local use.',
    'Internal data is stored in .scratch/evidence/.',
    'Internal directory .scratch/evidence/: stores raw data.',
    '内部资料保存在 .scratch/evidence/，仅供本机使用。',
    '内部资料保存在 .scratch/evidence/。',
    '`"../.scratch/evidence/, directory/"`',
    '内部目录（.scratch/evidence/）用于存放原始资料。',
    '内部目录【.scratch/(archive)/】用于存放原始资料。',
    '[directory](.scratch/evidence/)',
    '`../.scratch/foo)/`',
    '..\\.scratch\\<effort>\\evidence\\', '.scratch/evidence/#说明',
    '[architecture](architecture.md)', '<a href="https://example.com/docs">public</a>',
  ].join('\n'));
  assert.deepEqual(privacyFindings(root),[]);
  assert.match(context(handleHook(root,input('SessionStart'))),/AGENTS.md/);
});

test('privacy reports dangling documentation links instead of skipping them',t=>{
  const root=fixture(t);
  const target=path.join(root,'missing-docs');
  fs.mkdirSync(target);
  fs.symlinkSync(target,path.join(root,'docs/dangling'),process.platform==='win32'?'junction':'dir');
  fs.rmdirSync(target);
  assert.deepEqual(privacyFindings(root),[{file:'docs/dangling',line:1,rule:'symbolic-link'}]);
  assert.match(context(handleHook(root,input('SessionStart'))),/隐私检查未通过/);
});

test('identifiers/paths/keys are detected but placeholders and public repo links are allowed',t=>{
  const root=fixture(t);
  write(root,'docs/safe.md','contact: maintainer@example.com\nhttps://github.com/org/repo\n<session-id>\n');
  assert.deepEqual(privacyFindings(root),[]);
  write(root,'docs/unsafe.md','C:\\Users\\Example\\work\n~/.gemini/config/plugins/affinity-mcp/\n12345678-1234-1234-1234-123456789abc\nsess_example\n-----BEGIN PRIVATE KEY-----');
  assert.equal(privacyFindings(root).length,5);
});

test('direct CLI executes through equivalent paths and imported modules stay silent',t=>{
  const root=fixture(t);
  const entry=path.join(root,'scripts/docs-hooks.mjs');
  write(root,'scripts/docs-hooks.mjs',fs.readFileSync(path.join(repo,'scripts/docs-hooks.mjs'),'utf8'));
  const entries=process.platform==='win32'?[entry,path.toNamespacedPath(entry)]:[entry];
  for(const file of entries){
    const clean=spawnSync(process.execPath,[file,'check'],{cwd:root,encoding:'utf8',timeout:10000,windowsHide:true});
    assert.equal(clean.status,0,clean.stderr);
    assert.equal(clean.stderr,'');
    assert.deepEqual(JSON.parse(clean.stdout),{ok:true,findings:[]});
    write(root,'docs/private.md','private.owner@private-company.test');
    const unsafe=spawnSync(process.execPath,[file,'check'],{cwd:root,encoding:'utf8',timeout:10000,windowsHide:true});
    assert.equal(unsafe.status,1,unsafe.stderr);
    assert.equal(unsafe.stderr,'');
    assert.deepEqual(JSON.parse(unsafe.stdout),{ok:false,findings:[{file:'docs/private.md',line:1,rule:'email'}]});
    assert.ok(!unsafe.stdout.includes('private.owner'));
    fs.unlinkSync(path.join(root,'docs/private.md'));
    const invalid=spawnSync(process.execPath,[file,'unknown'],{cwd:root,encoding:'utf8',timeout:10000,windowsHide:true});
    assert.equal(invalid.status,1);
    assert.equal(invalid.stdout,'');
    assert.match(invalid.stderr,/Expected hook or check/);
  }
  const imported=spawnSync(process.execPath,['--input-type=module','-e',`await import(${JSON.stringify(pathToFileURL(entry).href)}); console.log('import-only');`],{
    cwd:root,input:JSON.stringify(input('SessionStart')),encoding:'utf8',timeout:10000,windowsHide:true,
  });
  assert.equal(imported.status,0,imported.stderr);
  assert.equal(imported.stdout.trim(),'import-only');
  assert.equal(imported.stderr,'');
  assert.ok(!fs.existsSync(path.join(root,'.scratch')),'Importing hooks creates no state');
});

test('configuration launches real hooks from a Unicode subdirectory with JSON-only stdout',t=>{
  const root=fixture(t);
  write(root,'scripts/docs-hooks.mjs',fs.readFileSync(path.join(repo,'scripts/docs-hooks.mjs'),'utf8'));
  const config=JSON.parse(fs.readFileSync(path.join(repo,'.codex/hooks.json'),'utf8'));
  for(const [event,groups] of Object.entries(config.hooks)){
    assert.equal(groups.length,1);
    const hook=groups[0].hooks[0];
    assert.match(hook.command,/git rev-parse --show-toplevel/);
    assert.match(hook.commandWindows,/git rev-parse --show-toplevel/);
    const shell=process.platform==='win32'?'powershell.exe':'/bin/sh';
    const args=process.platform==='win32'?['-NoLogo','-NoProfile','-NonInteractive','-Command',hook.commandWindows]:['-c',hook.command];
    const cwd=path.join(root,'scripts');
    const payload=input(event,{source:'fork',cwd,tool_name:'apply_patch',tool_use_id:'edit',tool_input:{command:'*** Begin Patch\n*** Update File: ../.codex-plugin/plugin.json\n@@\n-old\n+new\n*** End Patch'}});
    if(event==='PostToolUse')write(root,'.codex-plugin/plugin.json','{"version":"0.2.0"}');
    const result=spawnSync(shell,args,{cwd,input:JSON.stringify(payload),encoding:'utf8',timeout:15000,windowsHide:true,
      env:{...process.env,TMPDIR:root,TEMP:root,TMP:root}});
    assert.equal(result.status,0,`${event}: ${result.stderr}`);
    const parsed=JSON.parse(result.stdout.trim());
    assert.ok(!parsed.systemMessage,`${event}: ${JSON.stringify(parsed)}`);
    if(event==='SessionStart') {
      assert.equal(parsed.hookSpecificOutput.hookEventName,event);
      assert.match(context(parsed),/docs\/changelog.md/);
    }
    if(event==='PreToolUse') assert.deepEqual(parsed,{});
    if(event==='PostToolUse') assert.match(context(parsed),/10 处/);
  }
});

test('configured launcher suppresses Git root lookup errors before Node starts',t=>{
  const root=fixture(t);
  const privateConfig=path.join(root,'private-gitconfig');
  write(root,'private-gitconfig','[broken\n');
  const config=JSON.parse(fs.readFileSync(path.join(repo,'.codex/hooks.json'),'utf8'));
  const windows=process.platform==='win32';
  const commands=new Set(Object.values(config.hooks).flatMap(groups=>groups.flatMap(group=>group.hooks.map(hook=>windows?hook.commandWindows:hook.command))));
  for(const command of commands){
    const result=spawnSync(windows?'powershell.exe':'/bin/sh',windows?['-NoLogo','-NoProfile','-NonInteractive','-Command',command]:['-c',command],{
      cwd:root,input:JSON.stringify(input('PreToolUse')),encoding:'utf8',timeout:15000,windowsHide:true,
      env:{...process.env,GIT_CONFIG_GLOBAL:privateConfig},
    });
    assert.equal(result.status,0);
    assert.match(JSON.parse(result.stdout).systemMessage,/Git root lookup failed/);
    assert.equal(result.stderr,'');
    assert.ok(!result.stdout.includes('private-gitconfig'));
  }
});

test('configured launcher suppresses missing, invalid and crashing Node entry output',t=>{
  const root=fixture(t);
  const hook=JSON.parse(fs.readFileSync(path.join(repo,'.codex/hooks.json'),'utf8')).hooks.PreToolUse[0].hooks[0];
  const windows=process.platform==='win32';
  for(const source of [null,'export const = ;','console.log("DO_NOT_ECHO_NATIVE_OUTPUT"); throw new Error("synthetic failure");']){
    if(source!==null)write(root,'scripts/docs-hooks.mjs',source);
    const result=spawnSync(windows?'powershell.exe':'/bin/sh',windows?['-NoLogo','-NoProfile','-NonInteractive','-Command',hook.commandWindows]:['-c',hook.command],{
      cwd:root,input:JSON.stringify(input('PreToolUse')),encoding:'utf8',timeout:15000,windowsHide:true,
    });
    assert.equal(result.status,0);
    assert.match(JSON.parse(result.stdout).systemMessage,/Node hook startup failed/);
    assert.equal(result.stderr,'');
    assert.ok(!result.stdout.includes(root));
    assert.ok(!result.stdout.includes('DO_NOT_ECHO_NATIVE_OUTPUT'));
  }
});

test('CLI handles malformed input with JSON warning and does not expose payload',t=>{
  const root=fixture(t);
  write(root,'scripts/docs-hooks.mjs',fs.readFileSync(path.join(repo,'scripts/docs-hooks.mjs'),'utf8'));
  for (const payload of ['{"private":"do-not-echo"', 'do-not-echo']) {
    const result=spawnSync(process.execPath,['scripts/docs-hooks.mjs'],{cwd:root,input:payload,encoding:'utf8',windowsHide:true});
    assert.equal(result.status,0);
    const output=JSON.parse(result.stdout);
    assert.ok(output.systemMessage);
    assert.ok(!result.stdout.includes('do-not-echo'));
  }
});
