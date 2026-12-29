// Offline test: a request that FAILED must never look like "nothing there" or 0 (2026-12-28).
//   1. Manage Validator → stake accounts: a JSON-RPC error shows the error state with a Retry, not
//      "No stake accounts found"; a late answer for another validator (or for a closed window) is dropped.
//   2. fetchTotalValidatorRewards: an epoch whose request failed is left out and the result is not
//      cached; "not indexed yet" and "earned nothing" are still told apart from it; many self-stake
//      accounts are asked for in chunks of 250.
//   3. What the page shows then: last-epoch tile, portfolio total, XNT chart, comparison table.
//   node scripts/c2-tests/failed-lookups-test.js /path/to/repo
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || '.');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const EPOCH = 491;
let ledger = null;      // null = data/rewards.json is not there, everything comes from the RPC
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  if (p === '/data/rewards.json') { if (!ledger) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(ledger)); }
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
let fails = 0;
const check = (ok, label, extra) => { console.log((ok ? '  ✓ ' : '  ✗ ') + label + (ok || extra === undefined ? '' : ' — ' + JSON.stringify(extra))); if (!ok) fails++; };
const errors = [], warnings = [];

const A = '9RqMzFzi7BDWMTGfCZhiBsXvLQjXK5UacAm6nNsyAfNp', B = '5ar5xXjefcD2sXZmhExfg4Sur5CJfBKRCp2LmATvQNac', W = 'CkMwg4TM6jaSC5rJALQjvLc51XFY5pJ1H9f1Tmu5Qdxs';
const VOTE_REWARD = 2e9, SELF_REWARD = 1e7;
const stakeAcct = (i, vote, w = W) => ({ pubkey: `Stake${vote[0]}${String(i).padStart(38, '1')}`, account: { lamports: (100 + i) * 1e9, data: { parsed: { type: 'delegated', info: { meta: { rentExemptReserve: '2282880', authorized: { staker: w, withdrawer: w } }, stake: { delegation: { voter: vote, stake: String((100 + i) * 1e9 - 2282880), activationEpoch: '300', deactivationEpoch: '18446744073709551615' } } } } } } });

// The mocked RPC. `rule(method, params)` decides about the calls under test: undefined = healthy
// answer, { error } = JSON-RPC error, { gate } = healthy but held until the test releases it. Everything else is healthy,
// so the site's own retry and circuit breaker stay out of the picture.
let rule = () => undefined, calls = [], selfCount = 3;
const FAIL = { error: { code: -32005, message: 'Node is unhealthy' } };
const PENDING = { error: { code: -32004, message: 'Block not available for slot 106056000' } };
const voteOf = (params) => { const f = ((params[1] || {}).filters || []).find(x => x.memcmp && x.memcmp.offset === 124); return f ? f.memcmp.bytes : null; };
function healthy(method, params) {
  switch (method) {
    case 'getEpochInfo': return { epoch: EPOCH, slotIndex: 100000, slotsInEpoch: 216000, absoluteSlot: EPOCH * 216000 + 100000, blockHeight: 1 };
    case 'getAccountInfo': return { context: { slot: 1 }, value: params[0] === A || params[0] === B ? { lamports: 1e9, owner: 'Vote111111111111111111111111111111111111111', data: { parsed: { type: 'vote', info: { authorizedWithdrawer: W, authorizedVoters: [], epochCredits: [], commission: 10, nodePubkey: W } } } } : null };
    case 'getProgramAccounts': { const vote = voteOf(params); if (!vote) return []; return Array.from({ length: selfCount }, (_, i) => stakeAcct(i, vote)); }
    case 'getInflationReward': return params[0].map(a => ({ amount: a === A || a === B ? VOTE_REWARD : SELF_REWARD, epoch: params[1].epoch, postBalance: 1e11, commission: null, commissionBps: 1000 }));
    case 'getVoteAccounts': return { current: [A, B].map(v => ({ votePubkey: v, nodePubkey: W, activatedStake: 1e15, commission: 10, epochVoteAccount: true, lastVote: 1, rootSlot: 1, epochCredits: [[EPOCH - 1, 3400000, 0], [EPOCH, 5000000, 3400000]] })), delinquent: [] };   // an empty list would switch the site to its outage mode
    case 'getMultipleAccounts': return { context: { slot: 1 }, value: params[0].map(() => null) };
    case 'getBalance': return { context: { slot: 1 }, value: 1e9 };
    case 'getClusterNodes': case 'getRecentPerformanceSamples': return [];
    case 'getTransactionCount': case 'getSlot': case 'getBlockHeight': return EPOCH * 216000 + 100000;
    case 'getSupply': return { value: { total: 1e18, circulating: 1e18, nonCirculating: 0, nonCirculatingAccounts: [] } };
    default: return null;
  }
}
async function rpc(route) {
  let body; try { body = JSON.parse(route.request().postData()); } catch (e) { return route.abort(); }
  const one = async (q) => {
    calls.push({ method: q.method, params: q.params });
    const r = rule(q.method, q.params) || {};
    if (r.gate) { r.gate.reached(); await r.gate.released; }
    return r.error ? { jsonrpc: '2.0', id: q.id, error: r.error } : { jsonrpc: '2.0', id: q.id, result: r.result !== undefined ? r.result : healthy(q.method, q.params) };
  };
  const out = Array.isArray(body) ? await Promise.all(body.map(one)) : await one(body);
  try { await route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(out) }); } catch (e) { /* page gone */ }
}
const isReward = (m, p, self, epoch) => m === 'getInflationReward' && (epoch === undefined || p[1].epoch === epoch) && (p[0][0] === A || p[0][0] === B) === !self;

(async () => {
  await new Promise(r => srv.listen(0, r));
  const browser = await chromium.launch();
  const open = async () => {
    const page = await (await browser.newContext({ viewport: { width: 1300, height: 1000 } })).newPage();
    page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { const t = m.text(); if (/\[Actions\]/.test(t)) warnings.push(t); });
    await page.addInitScript(() => localStorage.setItem('x1_validator_hq_disclaimer_accepted', JSON.stringify({ version: '1.0', acceptedAt: new Date().toISOString() })));
    await page.route(/^(?!http:\/\/127\.0\.0\.1)/, r => r.request().method() === 'POST' ? rpc(r) : r.abort());
    await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof openManageValidator === 'function' && typeof renderComparison === 'function' && typeof Chart !== 'undefined', null, { timeout: 20000 });
    await page.waitForTimeout(1200);
    await page.evaluate((e) => setEpochBaseline({ epoch: e, slotIndex: 100000, slotsInEpoch: 216000 }), EPOCH);
    if (await page.evaluate(() => isSnapshotMode())) throw new Error('the page is in outage mode, the mock is not healthy enough');
    return page;
  };
  const page = await open();

  console.log('Manage Validator: stake accounts');
  const box = () => page.evaluate(() => { const el = document.getElementById('stakeAccountsContainer'); return { text: el.innerText.replace(/\s+/g, ' ').trim(), rows: el.querySelectorAll('.account-row').length, retry: !!el.querySelector('button'), inline: el.querySelectorAll('[onclick]').length, first: (el.querySelector('.account-row') || {}).innerText || '' }; });
  const openManage = (v, name) => page.evaluate(([v, name]) => openManageValidator(v, name, 1, 10, '', ''), [v, name]);
  const settled = () => page.waitForFunction(() => !/Loading|Refreshing/.test(document.getElementById('stakeAccountsContainer').innerText), null, { timeout: 15000 });
  const gpa = (m) => m === 'getProgramAccounts';
  await page.evaluate(() => { window.toasts = []; const real = showToast; showToast = (t, ...a) => { window.toasts.push(t); return real(t, ...a); }; });
  rule = (m) => gpa(m) ? FAIL : undefined;
  await openManage(A, 'Alpha'); await settled();
  let b = await box();
  check(/Error loading stake accounts/.test(b.text) && !/No stake accounts/.test(b.text) && b.retry && b.inline === 0, 'JSON-RPC error: error state with a Retry button, not "No stake accounts found"', b);
  const merge = await page.evaluate(() => { let said = ''; const a = window.alert, w = walletPublicKey; window.alert = (t) => { said = t; }; walletPublicKey = 'x'; try { initiateMergeStakes(); } finally { window.alert = a; walletPublicKey = w; } return said; });
  check(/could not be loaded/.test(merge), 'Merge says the list could not be loaded, not "you need at least 2"', merge);
  rule = () => undefined;
  if (b.retry) { await page.click('#stakeAccountsContainer button'); await settled(); }
  b = await box();
  check(b.rows === 3, 'Retry loads the list', b);
  // refresh that fails: the list must not come back as if it were fresh when the vote account details arrive
  rule = (m) => gpa(m) ? FAIL : undefined;
  await page.evaluate(() => { window.toasts = []; refreshStakeAccounts(); }); await settled();
  await page.evaluate(() => fetchVoteAccountAuthoritiesForDisplay());
  await page.waitForTimeout(300);
  b = await box();
  check(/Error loading/.test(b.text) && b.rows === 0, 'a failed refresh keeps saying so', b);
  check(!(await page.evaluate(() => window.toasts)).some(t => /refreshed/.test(t)), '… and does not announce "Stake accounts refreshed"');
  rule = (m) => gpa(m) ? { result: [] } : undefined;
  await page.evaluate(() => refreshStakeAccounts()); await settled();
  b = await box();
  check(/^No stake accounts found$/.test(b.text) && !b.retry && await page.evaluate(() => stakeAccounts.length) === 0, 'a validator that really has none: "No stake accounts found"', b);

  // Hold the older answer until the newer load has finished, then wait until the older load itself
  // has finished. Fixed sleeps made this flaky: on a slow machine the next step started too early.
  await page.evaluate(() => {
    const real = fetchStakeAccounts;
    window.testStakeLoads = [];
    fetchStakeAccounts = function (...args) {
      const entry = { done: false };
      window.testStakeLoads.push(entry);
      const p = real.apply(this, args);
      p.then(() => { entry.done = true; }, () => { entry.done = true; });
      return p;
    };
    window.restoreFetchStakeAccounts = () => { fetchStakeAccounts = real; };
  });
  const loadDone = (i) => page.waitForFunction(i => window.testStakeLoads[i] && window.testStakeLoads[i].done, i, { timeout: 30000, polling: 20 });
  const startHeld = async (extra = {}) => {
    let reached, release;
    const gate = {};
    const arrived = new Promise(r => reached = r);
    gate.reached = reached;
    gate.released = new Promise(r => release = r);
    gate.release = release;
    let taken = false;
    rule = (m, p) => {
      if (!taken && gpa(m) && p[0] === 'Stake11111111111111111111111111111111111111' && voteOf(p) === A) {
        taken = true;
        return Object.assign({ gate }, extra);
      }
      return undefined;
    };
    const i = await page.evaluate(() => window.testStakeLoads.length);
    await openManage(A, 'Alpha');
    let timer;
    try {
      await Promise.race([arrived, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Timed out waiting for the older stake-account request')), 30000); })]);
    } finally { clearTimeout(timer); }
    return { gate, older: i };
  };

  // A is held, B is opened meanwhile
  let held = await startHeld();
  await openManage(B, 'Beta'); await loadDone(held.older + 1);
  held.gate.release(); await loadDone(held.older);
  const owner = await page.evaluate(() => stakeAccounts.map(s => s.data.stake.delegation.voter));
  check(owner.length === 3 && owner.every(v => v === B), 'a late answer for the validator opened before is dropped', owner);
  held = await startHeld({ error: FAIL.error });
  await openManage(B, 'Beta'); await loadDone(held.older + 1);
  held.gate.release(); await loadDone(held.older);
  b = await box();
  check(b.rows === 3 && !/Error/.test(b.text), 'a late ERROR for it does not replace the list either', b);
  held = await startHeld();
  await page.evaluate(() => closeManageValidator());
  held.gate.release(); await loadDone(held.older);
  check(await page.evaluate(() => stakeAccounts.length) === 0, 'an answer that comes after the window was closed is dropped');
  // two loads of the same validator, the older one answers last
  held = await startHeld({ result: [stakeAcct(0, A)] });
  await page.evaluate(() => { fetchStakeAccounts(currentManageValidator.voteAccount); });
  await loadDone(held.older + 1);
  held.gate.release(); await loadDone(held.older);
  const newerLength = await page.evaluate(() => stakeAccounts.length);
  check(newerLength === 3, 'of two loads the newer one wins, whatever the order of the answers', newerLength);
  await page.evaluate(() => { window.restoreFetchStakeAccounts(); closeManageValidator(); });
  rule = () => undefined;

  console.log('Rewards from the live RPC (no ledger)');
  const rewards = (v = A, n = 6) => page.evaluate(async ([v, n]) => { const r = await fetchTotalValidatorRewards(v, 10, n); return { rows: r.map(x => [x.epoch, x.amount, x.indexed]), incomplete: !!r.incomplete, cached: !!totalRewardsCache[`${v}_total_${n}`] }; }, [v, n]);
  const clear = () => page.evaluate(() => { totalRewardsCache = {}; });
  const FULL = VOTE_REWARD + 3 * SELF_REWARD, has = (r, e) => r.rows.some(x => x[0] === e);
  rule = () => undefined; await clear();
  let r = await rewards();
  check(r.rows.length === 6 && r.rows.every(x => x[1] === FULL && x[2]) && !r.incomplete && r.cached, 'all fine: 6 full epochs, cached', r);
  rule = (m, p) => isReward(m, p, true, 488) ? FAIL : undefined; await clear();
  r = await rewards();
  check(r.rows.length === 5 && !has(r, 488) && r.rows.every(x => x[1] === FULL) && r.incomplete && !r.cached, 'self-stake request for one epoch fails: that epoch is left out (not the vote reward alone), nothing cached', r);
  rule = () => undefined;
  r = await rewards();
  check(r.rows.length === 6 && has(r, 488) && r.cached, '… and the next call asks again and gets it', r);
  rule = (m, p) => isReward(m, p, false, 489) ? FAIL : undefined; await clear();
  r = await rewards();
  check(r.rows.length === 5 && !has(r, 489) && r.incomplete && !r.cached, 'vote reward request fails: same, not 0', r);
  rule = (m, p) => isReward(m, p, false, 490) ? FAIL : undefined; await clear();
  r = await rewards();
  check(r.rows.length === 5 && !has(r, 490) && !r.cached, 'the newest epoch fails: left out, not "not indexed"', r);
  for (const [what, method] of [['stake accounts', 'getProgramAccounts'], ['vote account', 'getAccountInfo']]) {
    rule = (m) => m === method ? FAIL : undefined; await clear();
    r = await rewards();
    check(r.rows.length === 0 && r.incomplete && !r.cached, `the lookup of the ${what} fails: no total can be given, nothing cached`, r);
  }
  rule = (m, p) => m === 'getInflationReward' && p[1].epoch === 490 ? { result: p[0].map(() => null) } : undefined; await clear();
  r = await rewards();
  check(r.rows.length === 6 && r.rows[0][0] === 490 && r.rows[0][2] === false && !r.incomplete && !r.cached, 'newest epoch answered with null: "not indexed yet", not a failure', r);
  rule = (m, p) => m === 'getInflationReward' && p[1].epoch === 490 ? PENDING : undefined; await clear();
  r = await rewards();
  check(r.rows.length === 6 && r.rows[0][2] === false && !r.incomplete && !r.cached, '"block not available" for the newest epoch: not indexed yet as well', r);
  rule = (m, p) => m === 'getInflationReward' && p[1].epoch === 487 ? PENDING : undefined; await clear();
  r = await rewards();
  check(r.rows.length === 5 && !has(r, 487) && r.incomplete, 'the same error for an older epoch is a failure', r);
  selfCount = 600; calls = []; rule = (m, p) => m === 'getInflationReward' && p[0].length > 350 ? { error: { code: 413, message: 'request body size exceeds allowed maximum' } } : undefined; await clear();
  r = await rewards(A, 2);
  const sizes = calls.filter(c => c.method === 'getInflationReward' && c.params[0][0] !== A && c.params[1].epoch === 490).map(c => c.params[0].length).sort((a, b) => a - b);
  check(sizes.join() === '100,250,250' && r.rows.length === 2 && r.rows.every(x => x[1] === VOTE_REWARD + 600 * SELF_REWARD), '600 self-stake accounts: asked for in chunks of 250, all counted', { sizes, r });
  rule = (m, p) => m === 'getInflationReward' && p[0].length === 100 ? FAIL : undefined; await clear();
  r = await rewards(A, 2);
  check(r.rows.length === 0 && r.incomplete && !r.cached, 'one of the chunks fails: no partial sum', r);
  selfCount = 3; rule = (m) => m === 'getEpochInfo' ? FAIL : undefined; await clear();
  r = await page.evaluate(async (v) => { const real = getEpochInfoCached; getEpochInfoCached = async () => { getEpochInfoCached = real; throw new Error('Node is unhealthy'); }; const x = await fetchTotalValidatorRewards(v, 10, 6); getEpochInfoCached = real; return { n: x.length, incomplete: !!x.incomplete }; }, A);
  check(r.n === 0 && r.incomplete, 'the epoch itself cannot be read: no vote-reward-only stand-in for the total', r);

  console.log('What the page shows');
  const DOM = `<div id="t"><div id="lastEpoch-${A.slice(0, 8)}"><div class="stat-value">Loading...</div><span class="stat-subtext"></span><span id="lastEpochChange-${A.slice(0, 8)}"></span></div></div>`;
  const tile = async () => { await clear(); return page.evaluate(async ([html, v]) => { const d = document.createElement('div'); d.innerHTML = html; document.body.appendChild(d); await fetchLastEpochForCards([{ voteAccount: v, commission: 10 }]); const out = [d.querySelector('.stat-value').textContent, d.querySelector('.stat-subtext').textContent, d.querySelector('[id^=lastEpochChange]').textContent]; d.remove(); return out; }, [DOM, A]); };
  rule = (m, p) => isReward(m, p, true, 490) ? FAIL : undefined;
  let t = await tile();
  check(t[0] === '2.03' && /#489/.test(t[1]), 'last-epoch tile: newest epoch failed → the epoch before, with its number', t);
  rule = (m) => gpa(m) ? FAIL : undefined;
  t = await tile();
  check(t[0] === '—', 'last-epoch tile: nothing known → "—", not 0 or a part of it', t);
  const total = async () => { await clear(); return page.evaluate(async (vs) => { const v = document.getElementById('portfolioLastEpochRewards'); let el = v, made = null; if (!v) { made = document.createElement('div'); made.innerHTML = '<div><span class="portfolio-stat-label"></span><span id="portfolioLastEpochRewards"></span></div>'; document.body.appendChild(made); el = document.getElementById('portfolioLastEpochRewards'); } await fetchPortfolioLastEpochRewards(vs.map(x => ({ voteAccount: x, commission: 10 }))); const out = [el.textContent, el.parentElement.querySelector('.portfolio-stat-label').textContent]; if (made) made.remove(); return out; }, [A, B]); };
  t = await total();
  check(t[0] === '—' && /fetch failed/.test(t[1]), 'portfolio total: "fetch failed", not "awaiting RPC indexing"', t);
  rule = (m, p) => m === 'getInflationReward' ? { result: p[0].map(() => null) } : undefined;
  t = await total();
  check(t[0] === '—' && /awaiting RPC indexing/.test(t[1]), 'portfolio total: really not indexed yet → still says so', t);
  // XNT chart of one card
  const chart = () => page.evaluate(async (v) => {
    if (!document.getElementById('tc')) { const d = document.createElement('div'); d.id = 'tcwrap'; d.innerHTML = '<div><button class="chart-toggle-btn" id="tcb"></button></div><canvas id="tc"></canvas><span id="tc-title"></span><span id="tc-subtitle"></span><span id="tc-last"></span><span id="tc-avg"></span>'; document.body.appendChild(d); window.chartDataStore = window.chartDataStore || {}; window.chartDataStore.tc = { voteAccount: v, commission: 10, labels: [1], data: [1] }; }
    await switchChartType('tc', 'xnt', document.getElementById('tcb')); const d = window.chartDataStore.tc; return { labels: d.xntLabels, min: Math.min(...d.xntData), avg: document.getElementById('tc-avg').textContent, last: document.getElementById('tc-last').textContent };
  }, A);
  rule = (m, p) => isReward(m, p, true, 480) ? FAIL : isReward(m, p, false, 490) ? { result: [{ amount: 5e9 }] } : undefined; await clear();
  let c = await chart();
  check(c.labels.length === 29 && !c.labels.includes(480) && c.min > 2 && c.labels[0] < c.labels[28] && c.last === '5.03 XNT', 'XNT chart: the failed epoch is a gap, not a drop to 0; oldest first', c);
  rule = () => undefined;
  c = await chart();
  check(c.labels.length === 30 && c.labels.includes(480), '… and it is asked for again when the chart is opened next', c);
  // stake breakdown (APY part)
  const inline = async () => { await clear(); return page.evaluate(async (v) => { stakeBreakdownCache = {}; const d = document.createElement('div'); d.innerHTML = `<div class="validator-card"><button></button><div class="stake-inline-section" id="stake-section-${v.slice(0, 8)}"></div></div>`; document.body.appendChild(d); await openStakeBreakdown(v, 'T', 1000, 10).catch(() => {}); const out = !!Object.keys(stakeBreakdownCache).length; d.remove(); if (typeof closeStakeBreakdown === 'function') closeStakeBreakdown(); return out; }, A); };
  rule = (m, p) => isReward(m, p, true, 488) ? FAIL : undefined;
  const cachedBad = await inline(); rule = () => undefined; const cachedGood = await inline();
  check(!cachedBad && cachedGood, 'stake breakdown: kept for 5 minutes only when every reward request worked', { cachedBad, cachedGood });

  console.log('With the ledger');
  ledger = { v: 1, generatedAt: new Date().toISOString(), currentEpoch: EPOCH, epochs: Array.from({ length: 35 }, (_, i) => EPOCH - 36 + i), validators: { [A]: { w: W, self: ['S1'], v: new Array(35).fill(1e9), s: new Array(35).fill(5e8) } } };
  const page2 = await open(); page2.on('pageerror', e => errors.push(e.message));
  rule = (m, p) => isReward(m, p, false, 490) ? FAIL : undefined;
  r = await page2.evaluate(async (v) => { totalRewardsCache = {}; const x = await fetchTotalValidatorRewards(v, 10, 6); return { rows: x.map(y => [y.epoch, y.amount]), incomplete: !!x.incomplete, cached: Object.keys(totalRewardsCache).length }; }, A);
  check(r.rows.length === 5 && r.rows[0][0] === 489 && r.rows.every(x => x[1] === 1.5e9) && r.incomplete && !r.cached, 'the epoch the ledger lacks fails live: the ledger rows stay, nothing is cached', r);

  console.log('Comparison table');
  const cmp = (hist) => page.evaluate((hist) => {
    compareValidators = hist.map((h, i) => Object.assign({ votePubkey: 'V' + i, name: 'V' + i, performanceScore: 90, commission: 10, activatedStake: 1e15, epochCreditsHistory: [], skipRate: 0.5, version: '4.1.3' }, h));
    renderComparisonTable();
    const rows = [...document.querySelectorAll('#compareTable .compare-row')].map(r => [...r.children].map(c => c.textContent.trim()));
    compareValidators = [];
    return { skip: rows.find(r => /^Skip Rate/.test(r[0])), last: rows.find(r => /^Last Epoch/.test(r[0])) };
  }, hist);
  const h = (n) => ({ skipRateHistory: { avgSkipRate: 0.4, epochCount: n, epochs: [] } });
  let k = await cmp([Object.assign(h(4), { lastEpochReward: 3 }), h(4)]);
  check(k.skip[0] === 'Skip Rate (4-epoch avg)', 'skip rate row names the window that was really measured', k.skip);
  check(/3\.00 XNT/.test(k.last[1]) && /^N\/A/.test(k.last[2]), 'a last-epoch reward that could not be read is "N/A", not "Loading..." for ever', k.last);
  k = await cmp([h(7), h(5)]); check(k.skip[0] === 'Skip Rate (5–7-epoch avg)', 'different windows: the range', k.skip);
  k = await cmp([h(7), { skipRateHistory: null }]); check(k.skip[0] === 'Skip Rate (7-epoch avg / this epoch)', 'one validator only has the running epoch: said so', k.skip);
  k = await cmp([{ skipRateHistory: null }, { skipRateHistory: null }]); check(k.skip[0] === 'Skip Rate (this epoch)', 'no history at all: this epoch', k.skip);

  check(errors.length === 0, 'no page errors', errors); check(warnings.length === 0, 'no [Actions] warnings', warnings);
  await browser.close(); srv.close();
  console.log(fails ? `\nFAILED: ${fails}` : '\nALL TESTS PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
