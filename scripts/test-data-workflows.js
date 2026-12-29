'use strict';
// Tests for the publishing part of update-scores.yml and update-terminal-snapshot.yml together with
// scripts/run-data-check.sh (audit 2026-12-28): when the data check crashes, nothing may be published.
//   node scripts/test-data-workflows.js
// Takes the real steps out of the workflow files and runs them the way GitHub does (bash -e, one
// step after the other, the `if:` conditions, $GITHUB_OUTPUT) in a throw-away repository with a
// local bare repository as "origin". What counts is what ends up on origin/main.
const fs = require('fs'), os = require('os'), path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
let n = 0;
const ok = (cond, label, extra) => { n++; if (!cond) { console.error('  ✗ ' + label, extra === undefined ? '' : JSON.stringify(extra)); process.exitCode = 1; } else console.log('  ✓ ' + label); };

// Just enough YAML for these two files: the steps from "Check the new data" up to "Alert on failure".
function steps(file) {
  const lines = fs.readFileSync(path.join(ROOT, '.github/workflows', file), 'utf8').split('\n');
  const out = []; let cur = null;
  for (let i = 0; i < lines.length; i++) {
    const name = /^      - name: (.+)$/.exec(lines[i]);
    if (name) { cur = { name: name[1], id: null, if: null, cont: false, run: null }; out.push(cur); continue; }
    if (!cur) continue;
    const kv = /^        (id|if|continue-on-error|run): (.*)$/.exec(lines[i]);
    if (!kv) continue;
    if (kv[1] === 'id') cur.id = kv[2];
    else if (kv[1] === 'if') cur.if = kv[2];
    else if (kv[1] === 'continue-on-error') cur.cont = kv[2] === 'true';
    else if (kv[2] === '|') { const body = []; while (i + 1 < lines.length && (/^ {10}/.test(lines[i + 1]) || lines[i + 1].trim() === '')) body.push(lines[++i].slice(10)); cur.run = body.join('\n'); }
    else cur.run = kv[2];
  }
  const from = out.findIndex(s => s.id === 'gate'), to = out.findIndex(s => s.name === 'Alert on failure');
  if (from < 0 || to < from) throw new Error(file + ': steps not found');
  return out.slice(from, to);
}
function condition(expr, st) {
  if (expr === null) return true;
  const m = /^steps\.gate\.(outputs\.publish|outcome) (==|!=) '(\w+)'$/.exec(expr);
  if (!m) throw new Error('unknown condition: ' + expr);
  const v = m[1] === 'outcome' ? st.outcome : (st.outputs.publish || '');
  return m[2] === '==' ? v === m[3] : v !== m[3];
}

const FAULTS = {
  'throws (exit 2)': "process.exit(2);",
  'cannot be loaded (a syntax error, exit 1)': "this is not javascript",
  'exits 1 without having finished': "process.exit(1);",
  'exits 0 without having finished': "process.exit(0);",
  'is killed (out of memory, for example)': "process.kill(process.pid, 'SIGKILL'); setTimeout(() => {}, 5000);",
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'workflow-test-'));
let count = 0;
function scenario(file, { checker, before }) {
  const dir = path.join(tmp, String(++count)), origin = dir + '.git', out = dir + '.out', report = dir + '.md';
  const git = (...a) => execFileSync('git', a, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true }); fs.mkdirSync(path.join(dir, 'scripts'));
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  git('init', '-q', '-b', 'main'); git('config', 'user.name', 't'); git('config', 'user.email', 't@example.invalid'); git('config', 'commit.gpgsign', 'false');
  const names = file === 'update-scores.yml' ? ['scores', 'history'] : ['terminal', 'delegation', 'rewards'];
  for (const f of names) fs.writeFileSync(path.join(dir, 'data', f + '.json'), JSON.stringify({ published: f }));
  if (fs.existsSync(path.join(ROOT, 'scripts/run-data-check.sh'))) fs.copyFileSync(path.join(ROOT, 'scripts/run-data-check.sh'), path.join(dir, 'scripts/run-data-check.sh'));
  if (checker !== null) fs.writeFileSync(path.join(dir, 'scripts/check-published-data.js'), checker);
  git('add', '-A'); git('commit', '-qm', 'published'); git('remote', 'add', 'origin', origin); git('push', '-q', '-u', 'origin', 'main');
  for (const f of names) fs.writeFileSync(path.join(dir, 'data', f + '.json'), JSON.stringify({ fresh: f }));   // "the build step"
  if (before) before(dir, git);
  const st = { outcome: null, outputs: {} }; let failed = false; const ran = [];
  for (const s of steps(file)) {
    if (failed || !condition(s.if, st)) continue;
    ran.push(s.name); fs.writeFileSync(out, '');
    const r = spawnSync('bash', ['-e', '-c', s.run], { cwd: dir, encoding: 'utf8', timeout: 60000, env: { ...process.env, GITHUB_OUTPUT: out, GATE_REPORT: report, GITHUB_STEP_SUMMARY: '', GITHUB_REF_NAME: 'main' } });
    const good = r.status === 0;
    if (s.id === 'gate') { st.outcome = good ? 'success' : 'failure'; for (const l of fs.readFileSync(out, 'utf8').split('\n')) { const i = l.indexOf('='); if (i > 0) st.outputs[l.slice(0, i)] = l.slice(i + 1); } }
    if (!good && !s.cont) failed = true;
  }
  const live = Object.fromEntries(names.map(f => { try { return [f, execFileSync('git', ['--git-dir', origin, 'show', 'main:data/' + f + '.json'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString()]; } catch (e) { return [f, null]; } }));
  const disk = Object.fromEntries(names.map(f => { const p = path.join(dir, 'data', f + '.json'); return [f, fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null]; }));
  return { names, failed, live, disk, ran, report: fs.existsSync(report) ? fs.readFileSync(report, 'utf8') : '' };
}
// A checker that finishes: `held` files are put back like the real one does.
const finishing = (held) => `const cp = require('child_process'), fs = require('fs'); for (const f of ${JSON.stringify(held)}) cp.execFileSync('git', ['checkout', 'HEAD', '--', f]);
const code = ${held.length ? 1 : 0}; if (process.env.GATE_RESULT) fs.writeFileSync(process.env.GATE_RESULT, String(code)); process.exit(code);`;
const pubOf = (f) => JSON.stringify({ published: f }), freshOf = (f) => JSON.stringify({ fresh: f });

try {
  for (const file of ['update-scores.yml', 'update-terminal-snapshot.yml']) {
    console.log(file);
    let r = scenario(file, { checker: finishing([]) });
    ok(!r.failed && r.names.every(f => r.live[f] === freshOf(f)), 'check passes: every file is published, the run is green', r);
    const bad = r.names[r.names.length - 1];
    r = scenario(file, { checker: finishing(file === 'update-scores.yml' ? ['data/scores.json', 'data/history.json'] : ['data/' + bad + '.json']) });
    ok(r.failed && r.live[bad] === pubOf(bad) && (file === 'update-scores.yml' || r.live.terminal === freshOf('terminal')), 'a file is held back: the others are published, the run fails', r);
    for (const [what, checker] of Object.entries(FAULTS)) {
      r = scenario(file, { checker });
      ok(r.failed && r.names.every(f => r.live[f] === pubOf(f) && r.disk[f] === pubOf(f)), `the check ${what}: nothing is published, all files are put back, the run fails`, { failed: r.failed, live: r.live, disk: r.disk });
    }
    r = scenario(file, { checker: null });
    ok(r.failed && r.names.every(f => r.live[f] === pubOf(f)) && /did not finish/.test(r.report), 'the check script is missing: same, and the report for the issue says why', r);
    r = scenario(file, { checker: FAULTS['throws (exit 2)'], before: (dir, git) => { git('rm', '-q', '--cached', 'data/' + bad + '.json'); git('commit', '-qm', 'never published'); git('push', '-q'); } });
    ok(r.failed && r.live[bad] === null && r.disk[bad] === null, 'the check crashes and one file was never published: it is not published now either', r);
    r = scenario(file, { checker: `require('fs').unlinkSync('data/${bad}.json'); require('fs').writeFileSync(process.env.GATE_RESULT || '/dev/null', '1'); process.exit(1);` });
    ok(r.failed && r.live[bad] === pubOf(bad), 'a held file could not be put back: its deletion is not published', r);
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(process.exitCode ? '\nFAILED' : `\n${n} passed`);
