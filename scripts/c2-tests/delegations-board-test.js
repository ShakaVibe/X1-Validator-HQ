// Offline test of the Delegations leaderboard on a COLD load of #/leaderboard/delegations
// (js/leaderboards.js). Until 2026-12-28 the page froze there: while the stake accounts were still
// loading, loadDelegationsData() resolved with null at once and the renderer called itself again
// without ever yielding. Checks, with a slow mocked RPC: the page keeps running while it loads, each
// source is fetched once however often the board is drawn, the rows match the mocked stake, a failed
// load shows Retry (error text escaped) and Retry works. 1300 and 375 px.
//   node scripts/c2-tests/delegations-board-test.js /path/to/repo
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || '.');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});

const terminal = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/terminal.json')));
const ti = Object.fromEntries(terminal.validatorFields.map((f, i) => [f, i]));
const [A, B] = terminal.validators.filter(r => !r[ti.delinquent] && !r[ti.x1Labs]).map(r => r[ti.votePubkey]);
const never = '18446744073709551615';
const stake = (voter, xnt, deactivationEpoch = never) => ({ pubkey: 'x', account: { data: { parsed: { type: 'delegated', info: { stake: { delegation: { voter, stake: String(xnt * 1e9), deactivationEpoch } } } } } } });
let fails = 0;
const check = (ok, label, extra) => { console.log((ok ? '  ✓ ' : '  ✗ ') + label + (ok || extra === undefined ? '' : ' — ' + JSON.stringify(extra))); if (!ok) fails++; };
const errors = [], warnings = [];
const listen = (page) => { page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { const t = m.text(); if (/\[Actions\]/.test(t)) warnings.push(t); }); };

// The rest of the RPC answers normally, with the validators of data/terminal.json
const rowsOf = (del) => terminal.validators.filter(r => !!r[ti.delinquent] === del).map(r => ({ votePubkey: r[ti.votePubkey], nodePubkey: r[ti.nodePubkey], activatedStake: Number(r[ti.activatedStake]), commission: 10, epochCredits: [[446, 3400000, 0], [447, 5000000, 3400000]], lastVote: 1, rootSlot: 1 }));
const general = {
  getVoteAccounts: () => ({ current: rowsOf(false), delinquent: rowsOf(true) }),
  getEpochInfo: () => ({ absoluteSlot: 96100000, blockHeight: 95000000, epoch: 447, slotIndex: 100000, slotsInEpoch: 216000, transactionCount: 1 }),
  getSlot: () => 96100000, getClusterNodes: () => [], getProgramAccounts: () => [], getRecentPerformanceSamples: () => [], getBlocks: () => [], getLeaderSchedule: () => ({}),
  getSupply: () => ({ context: { slot: 1 }, value: { total: 1e18, circulating: 1, nonCirculating: 1, nonCirculatingAccounts: [] } }),
  getBlockProduction: () => ({ context: { slot: 1 }, value: { byIdentity: {}, range: { firstSlot: 0, lastSlot: 1 } } }),
};
// rpc.mode, for the two stake-account queries of the board: 'slow' answers after 2.5 s, 'fail' returns an error
async function open(browser, width, rpc) {
  const ctx = await browser.newContext({ viewport: { width, height: 850 } });
  const page = await ctx.newPage(); listen(page);
  await page.route(/^(?!http:\/\/127\.0\.0\.1)/, async r => {
    let q; try { q = JSON.parse(r.request().postData() || '{}'); } catch (e) { q = {}; }
    const f = q.method === 'getProgramAccounts' && q.params[1] && (q.params[1].filters || []).find(x => x.memcmp && x.memcmp.offset === 12);
    if (!/rpc\.mainnet\.x1\.xyz/.test(r.request().url())) return r.abort();
    const send = (body) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(Object.assign({ jsonrpc: '2.0', id: q.id }, body)) }).catch(() => {});
    if (!f) return send({ result: general[q.method] ? general[q.method]() : null });
    rpc.calls.push(f.memcmp.bytes);
    const first = f.memcmp.bytes === rpc.x1Labs || (!rpc.x1Labs && (rpc.x1Labs = f.memcmp.bytes));   // the site asks for X1 Labs first
    const mode = rpc.mode;
    if (mode === 'slow') await new Promise(res => setTimeout(res, 2500));
    return send(mode === 'fail' ? { error: { code: -32000, message: 'mock <b id="inj">down</b>' } }
      : { result: first ? [stake(A, 3000), stake(A, 1000), stake(B, 500), stake(B, 9e6, '400')] : [stake(B, 7000)] });
  });
  await page.addInitScript(() => { try { localStorage.setItem('x1_validator_hq_disclaimer_accepted', JSON.stringify({ version: '1.0', acceptedAt: new Date().toISOString() })); } catch (e) { /* fine */ } window.__beats = 0; setInterval(() => window.__beats++, 100); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/#/leaderboard/delegations`, { waitUntil: 'domcontentloaded' });
  return { ctx, page };
}
// A frozen page never answers evaluate(): give up after `ms`
const alive = (p, ms) => Promise.race([p, new Promise(res => setTimeout(() => res('FROZEN'), ms))]);
const until = (page, fn, arg, ms = 30000) => alive(page.waitForFunction(fn, arg, { timeout: ms - 500 }).then(() => true, () => false), ms);
const listText = () => document.getElementById('leaderboardList').innerText;

(async () => {
  await new Promise(r => srv.listen(0, r));
  const browser = await chromium.launch();
  for (const width of [1300, 375]) {
    console.log(`Cold load, slow RPC, ${width} px`);
    const rpc = { mode: 'slow', calls: [] };
    const { ctx, page } = await open(browser, width, rpc);
    const loading = await until(page, () => /Fetching delegation data/.test((document.getElementById('leaderboardList') || {}).innerText || ''));
    check(loading === true, 'the board says it is loading', loading);
    if (loading !== true) { console.log('  (page frozen: skipping the rest of this section)'); await alive(ctx.close(), 3000); continue; }
    const b0 = await alive(page.evaluate(() => window.__beats), 3000);
    await new Promise(r => setTimeout(r, 1000));
    const b1 = await alive(page.evaluate(() => window.__beats), 3000);
    check(b1 !== 'FROZEN' && b1 - b0 >= 5, 'timers keep running while it loads (not frozen)', { b0, b1 });
    if (b1 === 'FROZEN') { await alive(ctx.close(), 3000); continue; }
    await page.evaluate(() => { for (let i = 0; i < 5; i++) renderLeaderboard('delegations'); });     // drawn again while loading
    const done = await until(page, () => document.querySelectorAll('#leaderboardList .leaderboard-item').length > 0);
    const rows = await page.evaluate(() => [...document.querySelectorAll('#leaderboardList .leaderboard-item')].map(e => [e.dataset.vote, e.querySelector('.leaderboard-stat-value').textContent.trim()]));
    check(done === true && rows.length === 2 && rows[0][0] === B && rows[1][0] === A, 'the rows appear by themselves, largest first, cooling-down stake left out', { done, rows });
    check(/^7\.50?K/.test(rows[0] && rows[0][1]) && /^4(\.0+)?K/.test(rows[1] && rows[1][1]), 'totals add up both sources (7,500 and 4,000 XNT)', rows);
    check(rpc.calls.length === 2, 'each source is fetched once', rpc.calls.length);
    await page.evaluate(() => { switchLeaderboard('stake'); switchLeaderboard('delegations'); });
    check(await page.evaluate(() => document.querySelectorAll('#leaderboardList .leaderboard-item').length) === 2 && rpc.calls.length === 2, 'coming back shows them at once, from memory');
    await ctx.close();
  }

  console.log('Failed load → Retry');
  {
    const rpc = { mode: 'fail', calls: [] };
    const { ctx, page } = await open(browser, 1300, rpc);
    const shown = await until(page, () => !!document.querySelector('#leaderboardList [data-action="lb-delegations-retry"]'));
    check(shown === true, 'the error shows a Retry button', shown === true ? undefined : shown);
    if (shown === true) {
      check(/Could not load delegation data: mock <b id="inj">down<\/b>/.test(await page.evaluate(listText)) && await page.evaluate(() => !document.getElementById('inj')), 'the reason is shown as text, not as markup');
      rpc.mode = 'slow';
      await page.click('#leaderboardList [data-action="lb-delegations-retry"]');
      check(/Fetching delegation data/.test(await page.evaluate(listText)), 'Retry loads again');
      check(await until(page, () => document.querySelectorAll('#leaderboardList .leaderboard-item').length === 2) === true, '… and the rows appear');
    }
    await alive(ctx.close(), 3000);
  }

  check(errors.length === 0, '0 page errors', errors);
  check(warnings.length === 0, '0 [Actions] warnings', warnings);
  await browser.close(); srv.close();
  console.log(fails ? fails + ' check(s) FAILED' : 'all checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
