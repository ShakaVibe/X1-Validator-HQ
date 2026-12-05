// Stake-account rent (audit 2026-11-17 #18, 2026-12-05). The site had 2,282,880 lamports hard-coded in seven
// places (js/manage.js ×5, js/wallet-tx.js ×2). Now: an EXISTING stake account keeps back its own recorded
// meta.rentExemptReserve (stakeReserveLamports, js/core.js) — what the stake program checks on Withdraw and
// Split; a NEW one (Create Stake, the split destination) gets the current rent for 200 bytes from the RPC
// (fetchRentExemptLamports / stakeAccountRentLamports), the formula only if that call fails.
// To tell the two apart the mock RPC answers a DIFFERENT rent for 200 bytes than the old constant
// (3,000,000 — as if X1 had raised rent), while the fixture accounts carry 2,282,880 as their reserve.
// The transactions are captured at signSendTx and the System createAccount instruction is decoded.
//   node scripts/c2-tests/stake-rent-test.js /path/to/repo
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || '.');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
let fails = 0;
const check = (ok, label, extra) => { console.log((ok ? '  ✓ ' : '  ✗ ') + label + (ok || extra === undefined ? '' : ' — ' + JSON.stringify(extra))); if (!ok) fails++; };

// ── static: no hard-coded stake rent left, one way to ask for rent ──
const jsFiles = fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js'));
const src = Object.fromEntries(jsFiles.map(f => [f, fs.readFileSync(path.join(ROOT, 'js', f), 'utf8')]));
const literal = jsFiles.filter(f => /\b2_?282_?880\b/.test(src[f].split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n')));
check(literal.length === 0, 'no 2,282,880 literal in js/ code (comments aside)', literal);
const direct = jsFiles.filter(f => f !== 'core.js' && /getMinimumBalanceForRentExemption/.test(src[f]));
check(direct.length === 0, 'rent is asked only through fetchRentExemptLamports (core.js)', direct);
check(/function stakeReserveLamports/.test(src['core.js']) && /function stakeAccountRentLamports/.test(src['core.js']) && /const STAKE_ACCOUNT_SPACE = 200;/.test(src['core.js']), 'core.js has stakeReserveLamports / stakeAccountRentLamports / STAKE_ACCOUNT_SPACE');

const VOTE = '9RqMzFzi7BDWMTGfCZhiBsXvLQjXK5UacAm6nNsyAfNp', NODE = '5NfpgFCwrYzcgJkda9bRJvccycLUo3dvVQsVAK2W43Um';
const W = 'Ge31BtSCzr6UDTgzv9sEFta4RpzAAfKe9rZi1RPe1v63';                  // staker + withdrawer of both accounts, and the wallet
const INACTIVE = 'FpxUC1L1LktZ6DhkhxbReMzTUxRrYLjNJZp6GafyxRiC', ACTIVE = '45zP7xJptQUgawsJt6dTMaHQhPZHkKoVUFm3CKaZyj3g';
const U64MAX = '18446744073709551615', OLD = 2282880, NEW_RENT = 3000000, SYSVAR = 'SysvarStakeHistory1111111111111111111111111';
const stakeAcc = (lamports, stake, act, deact) => ({ lamports, owner: 'Stake11111111111111111111111111111111111111', executable: false, rentEpoch: 0, space: 200,
  data: { program: 'stake', space: 200, parsed: { type: 'delegated', info: { meta: { authorized: { staker: W, withdrawer: W }, lockup: { custodian: '11111111111111111111111111111111', epoch: 0, unixTimestamp: 0 }, rentExemptReserve: String(OLD) },
    stake: { creditsObserved: 1, delegation: { activationEpoch: act, deactivationEpoch: deact, stake: String(stake), voter: VOTE, warmupCooldownRate: 0.25 } } } } } });
const ACCOUNTS = [
  { pubkey: INACTIVE, account: stakeAcc(50e9 + OLD, 50e9, '300', '400') },                 // fully cooled long ago: 50 XNT withdrawable
  { pubkey: ACTIVE, account: stakeAcc(1000e9 + 5e9 + OLD, 1000e9, '300', U64MAX) },        // active, 5 XNT outside the delegation
];
const ACTIVE_LAMPORTS = 1000e9 + 5e9 + OLD;
let rentBroken = false; const rentCalls = [];

(async () => {
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
  const pageErrors = [], warnings = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('console', m => { if (m.text().includes('[Actions]')) warnings.push(m.text()); });
  await page.route(/^(?!http:\/\/127\.0\.0\.1)/, async r => {
    const u = r.request().url();
    if (!/rpc\.mainnet\.x1\.xyz/.test(u) || r.request().method() !== 'POST') return r.abort();
    let body; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) { body = {}; }
    const one = (q) => {
      const ok = (result) => ({ jsonrpc: '2.0', id: q.id, result });
      const p = q.params || [];
      switch (q.method) {
        case 'getEpochInfo': return ok({ absoluteSlot: 89426725, blockHeight: 88920562, epoch: 425, slotIndex: 172966, slotsInEpoch: 216000, transactionCount: 1 });
        case 'getAccountInfo':
          if (p[0] === SYSVAR) return ok({ context: { slot: 1 }, value: { lamports: 1, owner: 'Sysvar1111111111111111111111111111111111111', executable: false, rentEpoch: 0, space: 16392, data: { program: 'sysvar', space: 16392, parsed: { type: 'stakeHistory', info: [{ epoch: 424, stakeHistory: { activating: 0, deactivating: 0, effective: 995868251296349863 } }] } } } });
          if (ACCOUNTS.some(a => a.pubkey === p[0])) return ok({ context: { slot: 1 }, value: ACCOUNTS.find(a => a.pubkey === p[0]).account });
          return ok({ context: { slot: 1 }, value: null });
        case 'getProgramAccounts': {
          const f = ((p[1] && p[1].filters) || []).find(x => x.memcmp && x.memcmp.offset === 124);
          return ok(f && f.memcmp.bytes === VOTE ? ACCOUNTS : []);
        }
        case 'getVoteAccounts': return ok({ current: [{ votePubkey: VOTE, nodePubkey: NODE, activatedStake: 1050e9, commission: 10, epochVoteAccount: true, epochCredits: [[424, 1393691034, 1390000000]], lastVote: 89426700, rootSlot: 89426600 }], delinquent: [] });
        case 'getBalance': return ok({ context: { slot: 1 }, value: p[0] === W ? 10e9 : 1238800000 });
        case 'getLatestBlockhash': return ok({ context: { slot: 1 }, value: { blockhash: 'EETubP5AKHgjPAhzPAFcb8BAY1hMH639CWCFTqi3hq1k', lastValidBlockHeight: 1000 } });
        case 'getRecentPrioritizationFees': return ok([]);
        case 'getRecentPerformanceSamples': return ok([]);
        case 'getMinimumBalanceForRentExemption':
          rentCalls.push(p[0]);
          if (rentBroken) return { jsonrpc: '2.0', id: q.id, error: { code: -32603, message: 'mock: rent unavailable' } };
          return ok(p[0] === 200 ? NEW_RENT : (128 + p[0]) * 6960);
        default: return ok(null);
      }
    };
    const out = Array.isArray(body) ? body.map(one) : one(body);
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(out) });
  });

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof openManageValidator === 'function' && typeof solanaWeb3 !== 'undefined', null, { timeout: 20000 });
  await page.evaluate(() => { const m = document.getElementById('disclaimerModal'); if (m) m.style.display = 'none'; });
  // capture transactions instead of signing them; decode the System createAccount instruction
  await page.evaluate(() => {
    window.__txs = [];
    window.signSendTx = async (c, tx) => { window.__txs.push(tx); return '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW'; };
    window.confirmWithFallback = async () => true;
    window.__createAccount = (tx) => {
      const ix = tx && tx.instructions.find(i => i.programId.toBase58() === '11111111111111111111111111111111' && i.data.length >= 20 && new DataView(Uint8Array.from(i.data).buffer).getUint32(0, true) === 0);
      if (!ix) return null;
      const v = new DataView(Uint8Array.from(ix.data).buffer);
      return { lamports: Number(v.getBigUint64(4, true)), space: Number(v.getBigUint64(12, true)) };
    };
  });

  // ── 1. Manage Validator: existing accounts use their own reserve; opening costs no rent call ──
  await page.evaluate(({ VOTE, NODE, W }) => { walletPublicKey = W; connectedWallet = { provider: {} }; openManageValidator(VOTE, 'RentTest', 1.2388, 10, NODE, ''); }, { VOTE, NODE, W });
  await page.waitForFunction(() => Array.isArray(stakeAccounts) && stakeAccounts.length === 2 && stakeAccounts.every(s => s.activationDataLoaded), null, { timeout: 15000 });
  const recs = await page.evaluate(() => stakeAccounts.map(s => ({ k: s.pubkey.slice(0, 4), state: s.state, active: s.activeLamports, inactive: s.inactiveLamports, reserve: typeof stakeReserveLamports === 'function' ? stakeReserveLamports(s) : null })));
  const rec = (k) => recs.find(r => r.k === k.slice(0, 4)) || {};
  check(rentCalls.length === 0, 'opening Manage Validator makes no rent call (existing accounts carry their reserve)', rentCalls);
  check(rec(INACTIVE).state === 'inactive' && rec(INACTIVE).inactive === 50e9 && rec(INACTIVE).reserve === OLD, 'cooled account: 50 XNT withdrawable = balance − its own 2,282,880 reserve', rec(INACTIVE));
  check(rec(ACTIVE).inactive === 5e9 && rec(ACTIVE).reserve === OLD, 'active account: 5 XNT outside the delegation withdrawable', rec(ACTIVE));
  const idxI = await page.evaluate((k) => stakeAccounts.findIndex(s => s.pubkey === k), INACTIVE);
  const idxA = await page.evaluate((k) => stakeAccounts.findIndex(s => s.pubkey === k), ACTIVE);
  const det = await page.evaluate((i) => { selectAccount('stake-' + i); return { liquid: selectedLiquidBalance.textContent, staked: selectedStakedBalance.textContent }; }, idxI);
  check(det.liquid === '50.0000' && det.staked === '0.0000', 'Stake Account Details: liquid 50.0000 (not 49.9993, which the new rent would give)', det);
  const wd = await page.evaluate(() => { initiateWithdrawStake(); return { avail: withdrawStakeAvailableLamports, shown: withdrawStakeModal.style.display }; });
  check(wd.avail === 50e9, 'Withdraw from Stake: available = 50,000,000,000 lamports (the account\'s own reserve kept back)', wd);
  await page.evaluate(() => closeWithdrawStakeModal());

  // ── 2. Create Stake: the new account's rent comes from the RPC ──
  await page.evaluate(() => initiateCreateStake());
  await page.waitForFunction(() => createStakeWalletBalanceLamports === 10e9 && _rentExemptCache[200] > 0, null, { timeout: 10000 }).catch(() => {});
  const cr = await page.evaluate(() => {
    createStakeAmountInput.value = '1'; updateCreateStakeSummary();
    const total = createStakeSummaryTotal.textContent;
    setCreateStakeAmount(100);
    return { total, max: createStakeAmountInput.value };
  });
  check(rentCalls.filter(s => s === 200).length === 1, 'Create Stake asks the RPC for the 200-byte rent once when it opens', rentCalls);
  check(cr.total === '1.003005 XNT', 'summary: 1 XNT + 0.003 rent (RPC) + fee = 1.003005', cr.total);
  check(cr.max === '9.9870', 'MAX keeps back the RPC\'s rent + 0.01 XNT: 9.9870 (the old constant gave 9.9877)', cr.max);
  const ctx = await page.evaluate(async () => { window.__txs.length = 0; createStakeAmountInput.value = '1'; await confirmCreateStake(); return { n: window.__txs.length, ca: window.__createAccount(window.__txs[0]), msg: createStakeMessage.textContent.slice(0, 80) }; });
  check(ctx.n === 1 && ctx.ca && ctx.ca.lamports === 1e9 + NEW_RENT && ctx.ca.space === 200, 'Create Stake transaction funds the new account with 1 XNT + 3,000,000 lamports (RPC rent), 200 bytes', ctx);
  await page.evaluate(() => closeCreateStakeModal());

  // ── 3. Split: the original keeps its own reserve, the new account gets the RPC's rent ──
  const sp = await page.evaluate(async (i) => {
    selectAccount('stake-' + i); initiateSplitStake();
    await new Promise(r => setTimeout(r, 300));
    const state = () => ({ msg: splitStakeMessage.style.display === 'none' ? '' : splitStakeMessage.textContent, disabled: splitStakeConfirmBtn.disabled });
    splitStakeAmountInput.value = '0.0025'; updateSplitStakeSummary(); const small = state();       // ≥ old constant, < the new rent
    splitStakeAmountInput.value = '1005.00028288'; updateSplitStakeSummary(); const leaves = state(); // leaves 2,000,000 < its reserve
    splitStakeAmountInput.value = '1'; updateSplitStakeSummary(); const fine = state();
    setSplitStakeAmount(100); const max = splitStakeAmountInput.value;
    return { shown: splitStakeModal.style.display, small, leaves, fine, max };
  }, idxA);
  check(sp.shown === 'flex' && sp.small.disabled && /at least 0\.003 XNT \(rent-exempt minimum\)/.test(sp.small.msg), 'split of 0.0025 XNT refused: the new account needs the RPC\'s 0.003 XNT', sp.small);
  check(sp.leaves.disabled && /retain at least 0\.00228288 XNT \(its rent-exempt reserve\)/.test(sp.leaves.msg), 'split that leaves 0.002 XNT refused: the original keeps its own 0.00228288 reserve', sp.leaves);
  check(!sp.fine.disabled && sp.fine.msg === '', 'split of 1 XNT accepted', sp.fine);
  check(sp.max === '1004.9999', 'MAX = balance − the original\'s own reserve − 10,000 lamports buffer → 1004.9999', sp.max);
  const stx = await page.evaluate(async () => { window.__txs.length = 0; splitStakeAmountInput.value = '1'; updateSplitStakeSummary(); await confirmSplitStake(); return { n: window.__txs.length, ca: window.__createAccount(window.__txs[0]), msg: splitStakeMessage.textContent.slice(0, 80) }; });
  check(stx.n === 1 && stx.ca && stx.ca.lamports === NEW_RENT && stx.ca.space === 200, 'Split transaction pre-funds the new account with 3,000,000 lamports (RPC rent)', stx);
  await page.evaluate(() => closeSplitStakeModal());

  // ── 4. The rent call fails → the formula (2,282,880), not a stale or zero figure ──
  rentBroken = true;
  const fb = await page.evaluate(async () => {
    delete _rentExemptCache[200];
    initiateCreateStake();
    await new Promise(r => setTimeout(r, 800));
    createStakeAmountInput.value = '1'; updateCreateStakeSummary();
    const total = createStakeSummaryTotal.textContent;
    window.__txs.length = 0; await confirmCreateStake();
    return { total, ca: window.__createAccount(window.__txs[0]) };
  });
  check(fb.total === '1.002288 XNT' && fb.ca && fb.ca.lamports === 1e9 + OLD, 'RPC rent unavailable → formula: summary 1.002288, transaction 1 XNT + 2,282,880', fb);
  rentBroken = false;

  check(pageErrors.length === 0, '0 page errors', pageErrors);
  check(warnings.length === 0, '0 [Actions] warnings', warnings);
  await browser.close(); srv.close();
  console.log(fails ? `\n${fails} check(s) FAILED` : '\nall checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
