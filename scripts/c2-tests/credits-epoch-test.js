// Offline test of two rules the browser shares with the hourly scores (2026-12-28):
//   1. A validator that stopped voting looks stopped. Its newest epochCredits entry is the epoch it
//      stopped in, not the current one: the card's pace badge, the fallback scoring (used when
//      data/scores.json is missing or old) and the network averages pick epochs by NUMBER.
//      (Dzik Two, offline since epoch 417, showed a pace of 110 % and a fine score.)
//   2. Client versions go through js/version.js everywhere: a pre-release is never "latest", a
//      suffixed build counts as its final. A cached index.html without version.js still works.
//   node scripts/c2-tests/credits-epoch-test.js /path/to/repo
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || '.');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
let oldIndex = false;   // serve index.html without the version.js tag
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); let body = fs.readFileSync(f);
  if (oldIndex && p === '/index.html') body = body.toString().replace('<script src="js/version.js"></script>', '');
  res.end(body);
});
let fails = 0;
const check = (ok, label, extra) => { console.log((ok ? '  ✓ ' : '  ✗ ') + label + (ok || extra === undefined ? '' : ' — ' + JSON.stringify(extra))); if (!ok) fails++; };
const errors = [], warnings = [];
const listen = (page) => { page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { const t = m.text(); if (/\[Actions\]/.test(t)) warnings.push(t); }); };

const EPOCH = 491, FULL = 3400000;
// `n` epochs of full credits ending with epoch `last`; the current epoch has half of them
const credits = (last, n = 20) => { const out = []; let c = 0; for (let e = last - n + 1; e <= last; e++) { const p = c; c += e === EPOCH ? FULL / 2 : FULL; out.push([e, c, p]); } return out; };

(async () => {
  await new Promise(r => srv.listen(0, r));
  const browser = await chromium.launch();
  const open = async () => {
    const page = await (await browser.newContext({ viewport: { width: 1300, height: 900 } })).newPage(); listen(page);
    await page.route(/^(?!http:\/\/127\.0\.0\.1)/, r => r.abort());
    await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof renderValidatorCard === 'function' && typeof Chart !== 'undefined', null, { timeout: 20000 });
    await page.waitForTimeout(1500);
    return page;
  };
  const page = await open();

  console.log('Credits by epoch number');
  const r = await page.evaluate(({ EPOCH, live, dead, justStopped, young }) => {
    const slots = 216000;
    setEpochBaseline({ epoch: EPOCH, slotIndex: slots / 2, slotsInEpoch: slots });
    const ones = (c) => completedEpochCredits(c, EPOCH).map(e => e.earned / 3400000);
    const out = { live: ones(live), dead: ones(dead), justStopped: ones(justStopped), young: ones(young), epochs: completedEpochCredits(live, EPOCH).map(e => e.epoch), noEpoch: completedEpochCredits(live).length, empty: completedEpochCredits([], EPOCH).length };
    // network averages: 9 voting validators and 3 long-dead ones with twice the credits
    const mk = (i, c, del) => ({ votePubkey: 'V' + i, nodePubkey: 'N' + i, activatedStake: 1e15, epochCredits: c, delinquent: del, commission: 10 });
    allValidators = [...Array(9).keys()].map(i => mk(i, live, false)).concat([10, 11, 12].map(i => mk(i, dead.map(e => [e[0], e[1] * 2, e[2] * 2]), true)));
    calculateNetworkAverageCredits();
    out.full = window.networkFullEpochCredits; out.now = window.networkAverageCredits;
    // fallback scoring
    window.canonicalScores = null;
    const score = (c, del) => { const b = calculatePerformanceBreakdown({ voteAccount: 'x', epochCredits: c, delinquent: del, isDelinquent: del, commission: 10, version: '4.1.3', skipRate: 0 }); return { eff: b.voteEfficiency.score, cons: b.consistency.score, consText: b.consistency.details, rel: b.reliability.details, total: b.totalScore }; };
    out.sLive = score(live, false); out.sDead = score(dead, true);
    // card
    const card = (c, del, extra) => { const d = document.createElement('div'); d.innerHTML = renderValidatorCard(Object.assign({ name: 'T', voteAccount: '9RqMzFzi7BDWMTGfCZhiBsXvLQjXK5UacAm6nNsyAfNp', nodePubkey: 'CkMwg4TM6jaSC5rJALQjvLc51XFY5pJ1H9f1Tmu5Qdxs', activatedStake: 1000, rewardsBalance: 1, commission: 10, isDelinquent: del, epochCredits: 1, epochCreditsHistory: c, skipRate: 0, skipRateHistory: null, rank: 1, totalValidators: 12, version: '4.1.3', performanceScore: 50 }, extra), true, false); const b = d.querySelector('.cred-pct-badge'); return b ? [b.firstChild.textContent.trim(), (b.querySelector('.cred-tooltip-status') || {}).textContent] : null; };
    out.cLive = card(live, false); out.cDead = card(dead, true); out.cJust = card(justStopped, true);
    out.cNewEpoch = card(live.slice(0, -1), false);                              // voting, no entry for this epoch yet
    out.cOldRead = card(justStopped, true, { creditsAsOfEpoch: EPOCH - 1 });     // read before the epoch changed
    return out;
  }, { EPOCH, live: credits(EPOCH), dead: credits(417), justStopped: credits(EPOCH - 3), young: credits(EPOCH, 4) });
  const all = (a, v) => a.every(x => x === v);
  check(r.live.length === 7 && all(r.live, 1) && r.epochs[0] === EPOCH - 1 && r.epochs[6] === EPOCH - 7, 'voting validator: the 7 completed epochs, current one left out', r);
  check(r.dead.length === 7 && all(r.dead, 0), 'offline since epoch 417: seven epochs of 0', r.dead);
  check(r.justStopped.join() === '0,0,1,1,1,1,1', 'stopped 3 epochs ago: the missed ones are 0', r.justStopped);
  check(r.young.length === 3 && all(r.young, 1), 'epochs before the first one on record are left out', r.young);
  check(r.noEpoch === 7 && r.empty === 0, 'unknown epoch: newest entry is taken as current; no history: empty');
  check(r.full === FULL && r.now === FULL / 2, 'network averages ignore validators without an entry for that epoch', [r.full, r.now]);
  check(r.sDead.eff <= 15 && r.sDead.cons === 15 && /No credits/.test(r.sDead.consText) && /Gaps/.test(r.sDead.rel) && r.sDead.total < 45, 'fallback score of the stopped validator is low', r.sDead);
  check(r.sLive.cons === 100 && /Consistent/.test(r.sLive.rel) && r.sLive.total > 85, 'fallback score of the voting one is not touched', r.sLive);
  check(r.cLive && /^(99|100)\.\d%$/.test(r.cLive[0]) && /ON TRACK/.test(r.cLive[1]), 'pace badge of the voting validator: on track', r.cLive);
  check(r.cDead && r.cDead[0] === '0.0%' && /AT RISK/.test(r.cDead[1]), 'pace badge of the stopped one: 0.0 %, at risk', r.cDead);
  check(r.cJust && r.cJust[0] === '0.0%', 'the same for one that stopped 3 epochs ago', r.cJust);
  check(r.cNewEpoch === null && r.cOldRead === null, 'no badge right after an epoch change or for credits read in an earlier epoch', [r.cNewEpoch, r.cOldRead]);

  console.log('Versions');
  const versions = (page) => page.evaluate(() => {
    const map = (o) => Object.fromEntries(Object.entries(o).flatMap(([v, n]) => [...Array(n).keys()].map(i => [v + '#' + i, v])));
    const out = {
      rc: computeLatestVersion(map({ '4.1.3': 300, '4.2.0-rc.1': 9 })), hintRc: computeLatestVersion(map({ '4.1.3': 300 }), '4.2.0-rc.1'),
      hint: computeLatestVersion(map({ '4.1.3': 300 }), '4.2.0'), sfx: computeLatestVersion(map({ '4.1.3': 7, '4.2.1-x1.1': 300 })), few: computeLatestVersion(map({ '4.1.3': 2, '4.2.0-rc.1': 9 })) };
    window.latestValidatorVersion = '4.2.0';
    out.outdated = ['4.1.3', '4.2.0-rc.1', '4.2.0', '4.2.0-x1.1', '4.3.0-rc.1'].map(isVersionOutdated);
    const vals = [['4.2.0', 5], ['4.2.0-x1.1', 3], ['4.1.3', 1], ['4.3.0-rc.1', 1]].map(([version, s]) => ({ version, activatedStake: s }));
    const st = buildVersionStats(vals, [], '4.2.0'); out.stats = [st.latestStakePct, st.latestValidators, st.behindValidators];
    window.versionStats = st; renderVersionStrip(); out.legend = document.querySelector('#verStrip .ver-legend').innerText;
    return out;
  });
  const v = await versions(page);
  check(v.rc === '4.1.3' && v.hintRc === '4.1.3' && v.few === '4.1.3', 'a pre-release is never "latest", also not when scores.json says so', v);
  check(v.hint === '4.2.0' && v.sfx === '4.2.1', 'a final from scores.json counts; a network on 4.2.1-x1.1 is on 4.2.1', v);
  check(v.outdated.join() === 'true,true,false,false,false', 'outdated: 4.1.3 and 4.2.0-rc.1, but not 4.2.0, a build of it, or a newer rc', v.outdated);
  check(v.stats.join() === '80,2,1' && (v.legend.match(/latest/g) || []).length === 2 && /4\.3\.0-rc\.1 pre-release/.test(v.legend), 'version strip counts both builds as latest', [v.stats, v.legend]);

  console.log('Old index.html (cached), new scripts');
  oldIndex = true;
  const p2 = await open();
  check(await p2.evaluate(() => !document.querySelector('script[src="js/version.js"]') || typeof X1Version === 'object') && JSON.stringify(await versions(p2)) === JSON.stringify(v), 'core.js brings version.js along, same answers');

  check(errors.length === 0, '0 page errors', errors);
  check(warnings.length === 0, '0 [Actions] warnings', warnings);
  await browser.close(); srv.close();
  console.log(fails ? fails + ' check(s) FAILED' : 'all checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
