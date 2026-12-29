// Fleet Health leader-slot numbers (js/fleet.js + fetchEpochBlockProduction in js/core.js +
// the snapshot reload in js/delegation.js). Bug of 2026-12-05: a tab opened before an epoch
// boundary showed "EPOCH 463" and "Skipped 5 of 372 leader slots this epoch (1.43% · cluster
// 0.25%)" for a validator that skipped 0 of 372 in epoch 463 and 2 of 140 in epoch 466 —
// the live rate times the Delegation Program snapshot's slot count, next to the snapshot's
// cluster rate, all while the snapshot itself was never re-read.
// Mock RPC (epoch 466, finalized production for three validators + the rest of the cluster),
// the Program snapshot served as the epoch-463 copy first and the epoch-465 copy later, and
// Playwright's clock to jump over the 2-min board refresh and the 10-min snapshot reload.
// Checks: every row's skipped / slots / % and the cluster rate equal an independent
// calculation over the same getBlockProduction answer; the bar shows the live epoch; no
// number from the old snapshot is on screen; the board refreshes on its own while My Data
// Center is open (not when another tab is); the snapshot is re-read once 10 min old;
// getBlockProduction failing → the snapshot's own figures for its epoch, labelled, never
// mixed with a live rate; the RPC is asked at finalized, without an identity filter.
//   node scripts/c2-tests/fleet-skip-test.js /path/to/repo
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || '.');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };

// ── the Program snapshot: today's file, three validators set to the numbers of the report ──
const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/delegation.json')));
let picks = Object.entries(base.validators).filter(([, v]) => /^Shaka_Vibes_[123]$/.test(v.name || '')).sort((a, b) => a[1].name.localeCompare(b[1].name));
if (picks.length < 3) picks = Object.entries(base.validators).filter(([, v]) => v.st === 'Approved' && v.id).slice(0, 3);   // file without them: any three
const SV = picks.map(([vote, e], i) => ({ vote, id: e.id, name: 'Shaka_Vibes_' + (i + 1) }));
function snapshotDoc(epoch, clusterSkip, slots, generatedAt) {
  const d = JSON.parse(JSON.stringify(base));
  d.generatedAt = generatedAt;
  d.cluster = Object.assign({}, d.cluster, { epoch, skipRatePct: clusterSkip });
  SV.forEach((s, i) => Object.assign(d.validators[s.vote], { name: s.name, st: 'Approved', fc: [], dq: false, ep: epoch, sk: 0, ls: slots[i], ver: d.config.minValidatorVersion }));
  return JSON.stringify(d);
}
const SNAP_463 = snapshotDoc(463, 0.2541666, [352, 372, 300], '2026-12-04T09:15:00.000Z');
const SNAP_465 = snapshotDoc(465, 0.1726852, [328, 368, 324], '2026-12-05T15:03:07.610Z');
let snapBody = SNAP_463;

// ── the chain (epoch 466), as read at 15:5x UTC on 2026-12-05 ──
const SCHED = { firstNormalEpoch: 13, firstNormalSlot: 262112, leaderScheduleSlotOffset: 216000, slotsPerEpoch: 216000, warmup: true };
const EPOCH = 466, FIRST = SCHED.firstNormalSlot + (EPOCH - SCHED.firstNormalEpoch) * SCHED.slotsPerEpoch;   // 98,110,112
const chain = {
  last: 98192233,
  prod: { [SV[0].id]: [136, 136], [SV[1].id]: [144, 142], [SV[2].id]: [124, 124], Fi11er111111111111111111111111111111111111: [81718, 81567] },
  failProduction: false,
  calls: [],
};
const sum = (by) => Object.values(by).reduce((a, x) => [a[0] + x[0], a[1] + x[1]], [0, 0]);

const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  if (p === '/data/delegation.json') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(snapBody); }
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});

let fails = 0;
const check = (ok, label, extra) => { console.log((ok ? '  ✓ ' : '  ✗ ') + label + (ok || extra === undefined ? '' : ' — ' + JSON.stringify(extra))); if (!ok) fails++; };
const pct2 = (n) => n.toFixed(2) + '%';

async function openPage(browser, port) {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('x1_validator_hq_disclaimer_accepted', JSON.stringify({ version: '1.0', acceptedAt: new Date().toISOString() })); localStorage.setItem('x1FleetOpen', '1'); } catch (e) {} });
  const page = await ctx.newPage();
  const errors = [], warnings = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { const t = m.text(); if (/\[Actions\]/.test(t)) warnings.push(t); });
  await page.route(/^(?!http:\/\/127\.0\.0\.1)/, async r => {
    const u = r.request().url();
    if (!/rpc\.mainnet\.x1\.xyz/.test(u) || r.request().method() !== 'POST') return r.abort();
    let body; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) { body = {}; }
    const one = (q) => {
      const ok = (result) => ({ jsonrpc: '2.0', id: q.id, result });
      switch (q.method) {
        case 'getBlockProduction': {
          const cfg = (q.params || [])[0] || {};
          chain.calls.push(cfg);
          if (chain.failProduction) return { jsonrpc: '2.0', id: q.id, error: { code: -32005, message: 'Node is behind' } };
          let by = chain.prod;
          if (cfg.identity) by = chain.prod[cfg.identity] ? { [cfg.identity]: chain.prod[cfg.identity] } : {};
          return ok({ context: { apiVersion: '4.1.3', slot: chain.last }, value: { byIdentity: by, range: { firstSlot: FIRST, lastSlot: chain.last } } });
        }
        case 'getEpochSchedule': return ok(SCHED);
        case 'getEpochInfo': return ok({ absoluteSlot: chain.last, blockHeight: 97670434, epoch: EPOCH, slotIndex: chain.last - FIRST, slotsInEpoch: 216000, transactionCount: 1 });
        case 'getSlot': return ok(chain.last);
        case 'getVoteAccounts': return ok({ current: SV.map(s => ({ votePubkey: s.vote, nodePubkey: s.id, activatedStake: 1e15, commission: 10, epochVoteAccount: true, epochCredits: [[465, 1600000000, 1596600000]], lastVote: chain.last, rootSlot: chain.last - 32 })), delinquent: [] });
        case 'getClusterNodes': return ok(SV.map(s => ({ pubkey: s.id, version: '4.1.3' })));
        case 'getSupply': return ok({ context: { slot: 1 }, value: { total: 1079000000000000000, circulating: 1, nonCirculating: 1, nonCirculatingAccounts: [] } });
        case 'getRecentPerformanceSamples': return ok(Array.from({ length: (q.params || [1])[0] || 1 }, () => ({ slot: 1, numSlots: 164, numTransactions: 1, numNonVoteTransactions: 1, samplePeriodSecs: 60 })));
        case 'getBalance': return ok({ context: { slot: 1 }, value: 1 });
        case 'getProgramAccounts': return ok([]);
        case 'getAccountInfo': return ok({ context: { slot: 1 }, value: null });
        case 'getMultipleAccounts': return ok({ context: { slot: 1 }, value: [] });
        case 'getInflationReward': return ok([]);
        case 'getLeaderSchedule': return ok({});
        default: return ok(null);
      }
    };
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(Array.isArray(body) ? body.map(one) : one(body)) });
  });
  await page.clock.install();            // the clock runs normally; fastForward() jumps it (Date.now and timers)
  await page.goto(`http://127.0.0.1:${port}/#/datacenter`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof window.fleetRender === 'function' && typeof window.delegLoad === 'function', null, { timeout: 15000 });
  await page.waitForTimeout(1500);
  return { ctx, page, errors, warnings };
}

// What loadPortfolio() hands fleetRender(): the card objects, including the card's own live
// skipRate (Shaka_Vibes_2: 1.43 % — the number that ended up next to the snapshot's slots).
const VALS = SV.map((s, i) => ({ voteAccount: s.vote, nodePubkey: s.id, name: s.name, commission: 10, activatedStake: 1e6, rewardsBalance: 1, isDelinquent: false, version: '4.1.3', performanceScore: 98, skipRate: i === 1 ? 1.4285714 : 0, epochCredits: 1, epochCreditsHistory: [], iconUrl: '' }));

async function renderFleet(page) {
  await page.evaluate(async (vals) => {
    document.getElementById('emptyPortfolio').style.display = 'none';
    document.getElementById('portfolioResults').style.display = 'block';
    try { await window.delegLoad(); } catch (e) {}
    window.fleetRender(vals);
  }, VALS);
  await page.waitForTimeout(600);
}
const readBoard = (page) => page.evaluate(() => {
  const host = document.getElementById('fleetHealth');
  const ep = host.querySelector('.fleet-stat.ep b');
  const rows = {};
  host.querySelectorAll('#fleetBoard tbody tr').forEach(tr => {
    const name = tr.querySelector('.fleet-name-text').childNodes[0].textContent.trim();
    const td = tr.children[3];
    rows[name] = { pct: (td.children[0] || {}).textContent, sub: (td.children[1] || {}).textContent, title: (td.children[0] || {}).title || '', issues: [...tr.querySelectorAll('.fleet-issue')].map(x => x.textContent) };
  });
  return { epoch: ep ? ep.textContent : null, text: host.textContent, rows, cluster: window.delegationCluster && window.delegationCluster.epoch };
});

(async () => {
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const browser = await chromium.launch();

  // ── 1. The report's situation: old snapshot in memory, live chain at epoch 466 ──
  const A = await openPage(browser, port);
  const page = A.page;
  await renderFleet(page);
  let b = await readBoard(page);
  const [L, P] = sum(chain.prod), clusterPct = (L - P) / L * 100;    // independent: 153 of 82,122
  check(b.cluster === 463, 'the page holds the epoch-463 Program snapshot (the situation of the report)', b.cluster);
  check(b.epoch === String(EPOCH), 'bar Epoch = the live epoch 466, not the snapshot\'s', b.epoch);
  SV.forEach((s, i) => {
    const [l, p] = chain.prod[s.id], sk = l - p, r = b.rows[s.name] || {};
    check(r.pct === pct2(sk / l * 100) && r.sub === sk + '/' + l + ' slots', s.name + ': ' + pct2(sk / l * 100) + ' · ' + sk + '/' + l + ' slots (count, slots and % from one response)', r);
    check(r.title.includes('Epoch 466 so far, finalized') && r.title.includes('cluster ' + pct2(clusterPct)), s.name + ': tooltip names the epoch, finalized, and the same-moment cluster rate', r.title);
  });
  const sv2 = b.rows[SV[1].name] || {};
  check(sv2.issues.length === 1 && sv2.issues[0] === 'Skipped 2 of 144 leader slots this epoch (1.39% · cluster ' + pct2(clusterPct) + ')', 'Shaka_Vibes_2 issue line: 2 of 144 · 1.39% · cluster 0.19%', sv2.issues);
  // whole numbers only: the board also shows live figures from data/, such as "113,463 over min"
  const LEFTOVER = /(?<![\d,.])(372|352|300|463)(?![\d,])|0\.25%|1\.43%/g;
  check(!b.text.match(LEFTOVER), 'nothing from the epoch-463 snapshot or the card\'s rate is on the board', b.text.match(LEFTOVER));
  check('Skipped 5 of 372 leader slots'.match(LEFTOVER) && '0/300 slots'.match(LEFTOVER) && 'Epoch463'.match(LEFTOVER) && !'113,46393,463 over min'.match(LEFTOVER), '(control: that check does see such leftovers)');
  // the board's call (the Network tab's skip monitor makes its own, parameterless one = the RPC default)
  const boardCalls = chain.calls.filter(c => c.commitment);
  check(boardCalls.length >= 1 && boardCalls.every(c => c.commitment === 'finalized' && !c.identity && !c.range), 'board: getBlockProduction at finalized, all leaders, current epoch', chain.calls);
  // the same numbers as getBlockProduction({identity}) for each validator (what the report checked by hand)
  const perId = await page.evaluate(async (ids) => {
    const out = {};
    for (const id of ids) { const r = await rpcCall('getBlockProduction', [{ identity: id, commitment: 'finalized' }]); out[id] = r.value.byIdentity[id]; }
    return out;
  }, SV.map(s => s.id));
  check(SV.every(s => { const a = perId[s.id], [l, p] = chain.prod[s.id]; const r = b.rows[s.name]; return a && r.sub === (a[0] - a[1]) + '/' + a[0] + ' slots' && a[0] === l && a[1] === p; }), 'every row equals the per-identity getBlockProduction answer', perId);

  // ── 2. The board refreshes on its own while My Data Center is open ──
  chain.prod[SV[1].id] = [150, 147]; chain.last += 2400;
  await page.clock.fastForward('02:05');
  await page.waitForTimeout(700);
  b = await readBoard(page);
  check((b.rows[SV[1].name] || {}).sub === '3/150 slots' && (b.rows[SV[1].name] || {}).pct === '2.00%', 'after 2 min: Shaka_Vibes_2 3/150 · 2.00% without a reload', b.rows[SV[1].name]);
  // another tab active → no refresh
  await page.evaluate(() => { document.getElementById('portfolioTab').classList.remove('active'); });
  const before = chain.calls.length;
  chain.prod[SV[1].id] = [160, 156];
  await page.clock.fastForward('02:05');
  await page.waitForTimeout(500);
  check(chain.calls.length === before && (await readBoard(page)).rows[SV[1].name].sub === '3/150 slots', 'no refresh while another tab is open', { calls: chain.calls.length - before });
  await page.evaluate(() => { document.getElementById('portfolioTab').classList.add('active'); });

  // ── 3. The Program snapshot is re-read once the copy in memory is 10 min old ──
  snapBody = SNAP_465;
  const early = await page.evaluate(async () => (await window.delegLoad()).cluster.epoch);
  check(early === 463, 'within 10 min the same copy is used (no extra download)', early);
  await page.clock.fastForward('06:30');      // 2:05 + 2:05 + 6:30 > 10 min since the first load
  const late = await page.evaluate(async () => (await window.delegLoad()).cluster.epoch);
  check(late === 465 && (await page.evaluate(() => window.delegationCluster.epoch)) === 465, 'after 10 min delegLoad() re-reads the file → epoch-465 snapshot', late);
  check(A.errors.length === 0, 'live page: 0 page errors', A.errors);
  check(A.warnings.length === 0, 'live page: 0 [Actions] warnings', A.warnings);
  await A.ctx.close();

  // ── 4. getBlockProduction failing → the snapshot's own figures for its epoch, labelled ──
  chain.failProduction = true; snapBody = SNAP_465; chain.calls.length = 0;
  const B = await openPage(browser, port);
  await renderFleet(B.page);
  await B.page.waitForTimeout(3000);           // the RPC throttle may retry once
  b = await readBoard(B.page);
  const snap = JSON.parse(SNAP_465);
  SV.forEach(s => {
    const e = snap.validators[s.vote], r = b.rows[s.name] || {};
    check(r.pct === pct2(e.sk) && r.sub === Math.round(e.sk * e.ls / 100) + '/' + e.ls + ' slots · ep 465 snapshot', s.name + ': ' + r.sub + ' (the snapshot\'s own epoch, labelled)', r);
  });
  check(!/1\.43%/.test(b.text), 'the card\'s live rate is never put next to snapshot slot counts', b.text.match(/1\.43%/g));
  check(b.epoch === String(EPOCH), 'bar Epoch still the live epoch (getEpochInfo), not the snapshot\'s', b.epoch);
  check(B.errors.length === 0, 'fallback page: 0 page errors', B.errors);
  await B.ctx.close();

  await browser.close(); srv.close();
  console.log(fails ? `\n${fails} check(s) FAILED` : '\nall checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
