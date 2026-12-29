// Transactions whose confirmation runs out of time, and the commission dialog (2026-12-28) —
// js/wallet-tx.js confirmWithFallback / signSendTx, js/manage.js.
// "No confirmation in time" is not "failed": 10 of the 13 flows said so and offered Send again, so
// a payment could go out twice. Offline, with a mocked chain and a test wallet that really signs:
//   1. not known yet → the modal says it may have gone through, links the explorer, the button is
//      "Check Status"; checking never sends anything;
//   2. it turns out: landed → the flow's normal success · failed on-chain · never processed → retry;
//   3. closing and reopening the modal does not get around it, during confirmation or after;
//   4. the RPC's answer to "send" gets lost → checked on-chain, not reported as failed; an RPC
//      refusal (preflight) is still an ordinary failure;
//   5. every flow in js/ goes through the shared state;
//   6. commission: decimals refused, whole percent sent as one byte, the N+2 rule stated.
//   node scripts/c2-tests/tx-status-test.js /path/to/repo
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || '.');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
const VOTE = '9RqMzFzi7BDWMTGfCZhiBsXvLQjXK5UacAm6nNsyAfNp', NODE = 'CkMwg4TM6jaSC5rJALQjvLc51XFY5pJ1H9f1Tmu5Qdxs';
const LAST_VALID = 1000;

let fails = 0;
const check = (ok, label, extra) => { console.log((ok ? '  ✓ ' : '  ✗ ') + label + (ok || extra === undefined ? '' : ' — ' + JSON.stringify(extra))); if (!ok) fails++; };
const b58 = (bytes) => { const A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'; let n = 0n, s = ''; for (const b of bytes) n = n * 256n + BigInt(b); while (n) { s = A[Number(n % 58n)] + s; n /= 58n; } for (const b of bytes) { if (b) break; s = '1' + s; } return s; };

(async () => {
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
  const errors = [], warnings = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { const t = m.text(); if (/\[Actions\]/.test(t)) warnings.push(t); });

  // The mocked chain. sends: signatures of FIRST sends (preflight on); status: what the chain says.
  const chain = { sends: [], status: null, height: 5000, finalized: LAST_VALID, sendMode: 'ok', down: false, wallet: '' };
  await page.route(/^(?!http:\/\/127\.0\.0\.1)/, async r => {
    if (!/rpc\.mainnet\.x1\.xyz/.test(r.request().url()) || r.request().method() !== 'POST') return r.abort();
    const q = JSON.parse(r.request().postData() || '{}'), p = q.params || [];
    const send = (o) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(Object.assign({ jsonrpc: '2.0', id: q.id }, o)) });
    const ctx = { slot: 1 };
    switch (q.method) {
      case 'sendTransaction': {
        const sig = b58(Buffer.from(p[0], 'base64').subarray(1, 65));
        if (!(p[1] && p[1].skipPreflight)) {
          if (chain.sendMode === 'refuse') return send({ error: { code: -32002, message: 'Transaction simulation failed: Blockhash not found' } });
          if (!chain.sends.some(x => x.sig === sig)) chain.sends.push({ sig, tx: p[0] });   // the same bytes again are the same transaction
          if (chain.sendMode === 'lost') return r.abort();          // sent, but the answer never arrives
        }
        return send({ result: sig });
      }
      case 'getSignatureStatuses': return chain.down ? r.abort() : send({ result: { context: ctx, value: [chain.status] } });
      case 'getBlockHeight': return chain.down ? r.abort() : send({ result: p[0] && p[0].commitment === 'finalized' ? chain.finalized : chain.height });
      case 'getLatestBlockhash': return send({ result: { context: ctx, value: { blockhash: b58(require('crypto').randomBytes(32)), lastValidBlockHeight: LAST_VALID } } });
      case 'getEpochInfo': return send({ result: { absoluteSlot: 106000000, blockHeight: 95000000, epoch: 491, slotIndex: 100000, slotsInEpoch: 216000, transactionCount: 1 } });
      case 'getSlot': return send({ result: 106000000 });
      case 'getSupply': return send({ result: { context: ctx, value: { total: 1e18, circulating: 1, nonCirculating: 1, nonCirculatingAccounts: [] } } });
      case 'getBalance': return send({ result: { context: ctx, value: 50e9 } });
      case 'getMinimumBalanceForRentExemption': return send({ result: 1666240 });
      case 'getAccountInfo': return send({ result: { context: ctx, value: p[0] === VOTE ? { lamports: 1e9, owner: 'Vote111111111111111111111111111111111111111', executable: false, rentEpoch: 0, space: 3762, data: { program: 'vote', space: 3762, parsed: { type: 'vote', info: { authorizedWithdrawer: chain.wallet, nodePubkey: NODE, commission: 10, epochCredits: [] } } } } : null } });
      case 'getVoteAccounts': return send({ result: { current: [], delinquent: [] } });
      case 'getProgramAccounts': case 'getRecentPerformanceSamples': case 'getRecentPrioritizationFees': case 'getClusterNodes': case 'getBlocks': return send({ result: [] });
      default: return send({ result: null });
    }
  });
  // The 2 s between status checks and the 2.5 s rebroadcast run 100 times faster
  await page.addInitScript(() => { const t = window.setTimeout; window.setTimeout = (f, ms, ...a) => t(f, ms === 2000 || ms === 2500 ? ms / 100 : ms, ...a); });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof solanaWeb3 !== 'undefined' && typeof initiateChangeCommission === 'function' && typeof setEpochBaseline === 'function', null, { timeout: 30000 });
  chain.wallet = await page.evaluate(({ VOTE, NODE }) => {
    document.getElementById('disclaimerModal').style.display = 'none';
    setEpochBaseline({ epoch: 491, slotIndex: 100000, slotsInEpoch: 216000 });
    const kp = solanaWeb3.Keypair.generate();
    walletPublicKey = kp.publicKey.toBase58();
    window.__prompts = 0;
    connectedWallet = { provider: { signTransaction: async (tx) => { window.__prompts++; tx.partialSign(kp); return tx; } } };
    currentManageValidator = { voteAccount: VOTE, identityPubkey: NODE, nodePubkey: NODE, name: 'OWL', commission: 10 };
    return walletPublicKey;
  }, { VOTE, NODE });

  const FLOWS = { send: ['sendConfirmBtn', 'sendMessage'], stake: ['createStakeConfirmBtn', 'createStakeMessage'], commission: ['commissionConfirmBtn', 'commissionMessage'] };
  const st = (f) => page.evaluate(([b, m]) => { const B = document.getElementById(b), M = document.getElementById(m), a = M.querySelector('a'); return { btn: B.textContent.trim(), disabled: B.disabled, msg: M.style.display === 'none' ? '' : M.textContent.trim(), cls: M.className, link: a ? a.href : null, prompts: window.__prompts }; }, FLOWS[f]);
  const click = (f) => page.evaluate((b) => document.getElementById(b).click(), FLOWS[f][0]);
  // Reaching "Check Status" takes 14 rounds of two RPC calls each, so a slow machine needs longer.
  const until = async (f, re, ms = 60000) => {
    const t = Date.now(); let s;
    do { s = await st(f); if (re.test(s.btn)) return s; await page.waitForTimeout(40); } while (Date.now() - t < ms);
    throw new Error('Timed out waiting for ' + f + ' button ' + re + ': ' + JSON.stringify(s));
  };
  const idle = /^(Send XNT|Create & Delegate Stake|Update Commission|Success!|Check Status)$/;
  // The button can already show its idle text before the click has been handled. Wait for the
  // message that this action produces, so a slow machine does not move to the next step too early.
  const untilMessage = async (f, re, ms = 30000) => {
    const t = Date.now(); let s;
    do { s = await st(f); if (re.test(s.msg) && !s.disabled) return s; await page.waitForTimeout(40); } while (Date.now() - t < ms);
    return s;
  };
  const reset = (o) => Object.assign(chain, { sends: [], status: null, height: 5000, finalized: LAST_VALID, sendMode: 'ok', down: false }, o);
  const openSend = async () => { await page.evaluate(() => { document.getElementById('sendAmountInput').value = ''; initiateSendToIdentity(); }); await page.waitForFunction(() => sendWalletBalanceLamports > 0); await page.evaluate(() => { document.getElementById('sendAmountInput').value = '1.5'; }); };
  const landed = { slot: 1, confirmations: null, err: null, confirmationStatus: 'finalized' };
  const expired = LAST_VALID + 33;

  console.log('1. Not confirmed in time');
  reset(); await openSend(); await click('send');
  let s = await until('send', /Check Status/);
  const sig = chain.sends[0] && chain.sends[0].sig;
  check(s.btn === 'Check Status' && !s.disabled && /may still have gone through/.test(s.msg) && !/fail/i.test(s.msg), 'Send XNT: "may still have gone through", button is Check Status', s);
  check(s.link === 'https://explorer.x1.xyz/tx/' + sig && / info$/.test(s.cls), 'with the explorer link of that transaction, not styled as an error', s);
  await click('send'); s = await untilMessage('send', /Still not confirmed/);
  check(/Still not confirmed/.test(s.msg) && chain.sends.length === 1 && s.prompts === 1, 'checking while it is still open sends nothing and asks the wallet nothing', [s, chain.sends.length]);
  chain.down = true; await click('send'); s = await untilMessage('send', /cannot be reached/);
  check(/cannot be reached/.test(s.msg) && /do not send it again/.test(s.msg), 'RPC unreachable: still unknown, still no retry', s);
  chain.down = false;

  console.log('2. How it ends');
  chain.status = landed; await click('send'); s = await until('send', /Success/);
  check(s.btn === 'Success!' && /confirmed/i.test(s.msg) && /success/.test(s.cls) && chain.sends.length === 1, 'landed → the normal success, one transaction in total', s);
  reset(); await openSend(); await click('send'); await until('send', /Check Status/);
  chain.status = { slot: 1, confirmations: null, err: { InstructionError: [0, { Custom: 1 }] }, confirmationStatus: 'finalized' }; await click('send'); s = await until('send', /Send XNT/);
  check(s.btn === 'Send XNT' && !s.disabled && /failed on-chain/.test(s.msg) && s.link, 'failed on-chain → says so, retry allowed', s);
  reset(); await openSend(); await click('send'); await until('send', /Check Status/);
  chain.finalized = expired - 1; await click('send'); s = await untilMessage('send', /Still not confirmed|never processed/);
  check(s.btn === 'Check Status', 'just past the last valid block: not called expired yet (safety margin)', s);
  chain.finalized = expired; await click('send'); s = await until('send', /Send XNT/);
  check(s.btn === 'Send XNT' && !s.disabled && /never processed it/.test(s.msg) && /safe to try again/.test(s.msg), 'can no longer be processed → says it is safe to try again', s);
  chain.status = landed; chain.height = LAST_VALID; await click('send'); s = await until('send', /Success/);
  check(s.btn === 'Success!' && chain.sends.length === 2, '… and the retry really sends', [s, chain.sends.length]);
  reset({ finalized: expired }); await openSend(); await click('send'); s = await until('send', idle);
  check(s.btn === 'Send XNT' && /never processed/.test(s.msg), 'usually it settles by itself, without a click', s);

  console.log('3. Closing and reopening the modal');
  reset(); await openSend(); await click('send'); await until('send', /Check Status/);
  await page.evaluate(() => closeSendXntModal()); await openSend(); let p0 = (await st('send')).prompts;
  await click('send'); s = await untilMessage('send', /not sent, because an earlier transaction is still unconfirmed/);
  check(/not sent, because an earlier transaction is still unconfirmed/.test(s.msg) && s.prompts === p0 && chain.sends.length === 1 && s.link, 'still open: a second one is refused before the wallet is asked', [s, chain.sends.length]);
  await page.evaluate(() => { document.getElementById('createStakeAmountInput').value = ''; fetchCreateStakeWalletBalance(); }); await page.waitForFunction(() => createStakeWalletBalanceLamports > 0); await page.evaluate(() => { document.getElementById('createStakeAmountInput').value = '2'; });
  await click('stake'); s = await untilMessage('stake', /Transaction failed:|Transaction cancelled|Stake created/);
  check(/not sent, because an earlier/.test(s.msg) && chain.sends.length === 1, 'the same from another modal (Create Stake)', s);
  chain.status = landed; await click('send'); s = await untilMessage('send', /did go through after all|Transaction confirmed/);
  check(/did go through after all/.test(s.msg) && chain.sends.length === 1, 'it landed meanwhile: says so once, sends nothing', s);
  chain.height = LAST_VALID; await click('send'); s = await until('send', /Success/);
  check(s.btn === 'Success!' && chain.sends.length === 2, 'pressing again after that sends a new one', chain.sends.length);
  reset({ height: LAST_VALID }); await openSend(); await click('send'); await until('send', /Confirming/);
  await page.evaluate(() => closeSendXntModal()); await openSend(); p0 = (await st('send')).prompts; await click('send'); s = await untilMessage('send', /not sent, because an earlier transaction is still unconfirmed/, 30000);
  check(chain.sends.length === 1 && s.prompts === p0 && /not sent, because an earlier/.test(s.msg), 'reopened while the first is still being confirmed: refused too', [s, chain.sends.length]);
  chain.status = landed; chain.height = 5000; await page.waitForFunction(() => _unconfirmedTx === null, null, { timeout: 30000 });   // let the first one finish
  await page.waitForTimeout(300);

  console.log('4. Lost answers and refusals');
  reset({ sendMode: 'lost' }); await openSend(); await click('send'); s = await until('send', /Check Status/);
  check(s.btn === 'Check Status' && s.link === 'https://explorer.x1.xyz/tx/' + chain.sends[0].sig, 'the answer to "send" got lost: same state, right signature', [s, chain.sends]);
  chain.status = landed; await click('send'); s = await until('send', /Success/); check(s.btn === 'Success!' && chain.sends.length === 1, '… and it is found on-chain', s);
  reset({ sendMode: 'refuse' }); await openSend(); await click('send'); s = await untilMessage('send', /^Transaction failed:/);
  check(/^Transaction failed: [\s\S]*Blockhash not found/.test(s.msg) && !s.link && chain.sends.length === 0, 'refused by the RPC before sending: an ordinary failure', s);
  reset({ height: LAST_VALID, status: landed }); await openSend(); await click('send'); s = await until('send', /Success/); check(s.btn === 'Success!' && chain.sends.length === 1, 'nothing left over: the next one goes straight through', s);

  console.log('5. Every flow');
  const src = ['js/manage.js', 'js/wallet-tx.js'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  const waits = src.match(/await confirmWithFallback\([^\n]*/g) || [], signs = src.match(/= await signSendTx\(/g) || [];
  check(signs.length === 13 && waits.length === 13 && waits.every(w => /\{ btn, show: show\w+Message \}\);/.test(w)), `all ${signs.length} flows hand their button and message to the shared state`, [signs.length, waits]);
  check((src.match(/'error', e(?: && e)?\.signature\)/g) || []).length >= 13 && !/looksExpired|once per epoch/i.test(src), 'every failure message can link the transaction; no private timeout branches left');

  console.log('6. Commission dialog');
  reset({ height: LAST_VALID, status: landed });
  await page.evaluate(() => { closeSendXntModal(); closeCreateStakeModal(); initiateChangeCommission(); });
  await page.waitForFunction(() => !document.getElementById('commissionConfirmBtn').disabled);
  const text = await page.evaluate(() => document.getElementById('commissionModal').innerText);
  check(/epoch N\+2/.test(text) && /as often as you like/.test(text) && !/once per epoch|take effect next epoch/i.test(text), 'the dialog states the N+2 rule and no once-per-epoch limit', text.slice(0, 700));
  for (const [v, re] of [['7.5', /7\.5% is not possible here: please enter a whole number/], ['.5', /whole number/], ['101', /whole number from 0 to 100/], ['-1', /whole number from 0 to 100/], ['', /whole number from 0 to 100/]]) {
    await page.evaluate((v) => { document.getElementById('commissionNewInput').value = v; }, v); await click('commission'); s = await st('commission');
    check(re.test(s.msg) && /error/.test(s.cls) && chain.sends.length === 0, `"${v}" is refused: ${s.msg}`, s);
  }
  await page.evaluate(() => { document.getElementById('commissionNewInput').value = '7'; }); await click('commission'); s = await until('commission', /Success/);
  const raw = chain.sends[0] ? Buffer.from(chain.sends[0].tx, 'base64') : Buffer.alloc(0);
  check(s.btn === 'Success!' && raw.includes(Buffer.from([5, 5, 0, 0, 0, 7])), 'a whole number is sent: UpdateCommission, one byte, 7', s);
  check(/Commission set to 7%/.test(s.msg) && /from epoch 493 on/.test(s.msg), 'the confirmation names the first epoch it counts for (set in 491 → 493)', s.msg);

  check(errors.length === 0, '0 page errors', errors);
  check(warnings.length === 0, '0 [Actions] warnings', warnings);
  await browser.close(); srv.close();
  console.log(fails ? fails + ' check(s) FAILED' : 'all checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
