#!/usr/bin/env node
// End-to-end test for compute-scores.js against a mocked RPC.
// Run: node scripts/test-compute-scores.js
'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

function runNode(args, env) {
  return new Promise((resolve, reject) => {
    const p = spawn('node', args, { env, stdio: 'inherit' });
    p.on('exit', code => code === 0 ? resolve() : reject(new Error(`exit ${code}`)));
    p.on('error', reject);
  });
}
const http = require('http');

const DATA_DIR = '/tmp/x1hq-test-data';
fs.rmSync(DATA_DIR, { recursive: true, force: true });

// ---- Synthetic network ----------------------------------------------------
const SLOTS_PER_EPOCH = 43200;
const CURRENT_EPOCH = 800;
let currentSlot = CURRENT_EPOCH * SLOTS_PER_EPOCH + 20000;

// v1: big healthy validator. v2: tiny validator, 1 skip out of 2 leader slots
// (must NOT be nuked thanks to confidence weighting). v3: delinquent laggard.
// v4: commission rugger (raises 5% -> 40% between runs).
const validators = [
  { vote: 'Vote111', node: 'Node111', commission: 5, delinquent: false, lagSlots: 1, version: '2.1.0', creditsPct: 1.02, leader: 2000, skipped: 4 },
  { vote: 'Vote222', node: 'Node222', commission: 0, delinquent: false, lagSlots: 2, version: '2.1.0', creditsPct: 1.00, leader: 2, skipped: 1 },
  { vote: 'Vote333', node: 'Node333', commission: 10, delinquent: true, lagSlots: 400, version: '2.0.0', creditsPct: 0.55, leader: 500, skipped: 200 },
  { vote: 'Vote444', node: 'Node444', commission: 5, delinquent: false, lagSlots: 2, version: '2.1.0', creditsPct: 0.99, leader: 800, skipped: 8 },
];
// Stopped validators: they earned full credits until `lastEpoch` and have no entry since.
// Vote555 has been offline for 74 epochs (like Dzik Two, offline since epoch 417 at epoch 491),
// Vote666 missed the last 3 completed epochs. Vote777 votes, but missed one epoch in the middle.
// Vote888 is 3 epochs old: the epochs before its first one must not count against it.
validators.push(
  { vote: 'Vote555', node: 'Node555', commission: 10, delinquent: true, lagSlots: 400, version: null, creditsPct: 1.0, leader: 0, skipped: 0, lastEpoch: CURRENT_EPOCH - 74 },
  { vote: 'Vote666', node: 'Node666', commission: 10, delinquent: true, lagSlots: 400, version: '2.1.0', creditsPct: 1.0, leader: 0, skipped: 0, lastEpoch: CURRENT_EPOCH - 4 },
  { vote: 'Vote777', node: 'Node777', commission: 10, delinquent: false, lagSlots: 2, version: '2.1.0', creditsPct: 1.0, leader: 1000, skipped: 2, missed: CURRENT_EPOCH - 3 },
  { vote: 'Vote888', node: 'Node888', commission: 10, delinquent: false, lagSlots: 2, version: '2.1.0', creditsPct: 1.0, leader: 1000, skipped: 2, firstEpoch: CURRENT_EPOCH - 3 },
);
// Pad with normal validators so network averages are sane
for (let i = 5; i <= 20; i++) {
  validators.push({ vote: `Vote${i}00`, node: `Node${i}00`, commission: 8, delinquent: false, lagSlots: 2, version: '2.1.0', creditsPct: 1.0, leader: 1000, skipped: 2 });
}

// Skip-rate window: like the real RPC, the mock serves block production only for the newest
// completed epochs and refuses the rest. `rpcEpoch` can move forward between runs.
let rpcEpoch = CURRENT_EPOCH;
let oldestServed = CURRENT_EPOCH - 7;      // runs 1-2: everything is served
let productionMode = 'legacy';             // 'full' = every slot of the epoch has a leader
let productionAsked = [];
function fullProduction(epoch) {
  // Slots of one whole epoch. NodeSkip has 1000 slots an epoch and skips (epoch - 790) of them;
  // the rest of the epoch belongs to Node111, which never skips.
  return { NodeSkip: [1000, 1000 - (epoch - 790)], Node111: [SLOTS_PER_EPOCH - 1000, SLOTS_PER_EPOCH - 1000] };
}
validators.push({ vote: 'VoteSkip', node: 'NodeSkip', commission: 8, delinquent: false, lagSlots: 2, version: '2.1.0', creditsPct: 1.0, leader: 0, skipped: 0 });

let runNumber = 0; // bumped per generator run; run 2 rugs Vote444's commission

function epochCreditsFor(v) {
  // 10 completed epochs of history + current
  const base = 400000;
  const out = [];
  let cum = 0;
  const last = v.lastEpoch || CURRENT_EPOCH;
  for (let e = v.firstEpoch || last - 10; e <= last; e++) {
    if (e === v.missed) continue;
    const prev = cum;
    cum += Math.round(base * v.creditsPct);
    out.push({ epoch: e, credits: cum, previousCredits: prev });
  }
  return out;
}

function voteAccountEntry(v) {
  const comm = (v.vote === 'Vote444' && runNumber >= 2) ? 40 : v.commission;
  return {
    votePubkey: v.vote,
    nodePubkey: v.node,
    commission: comm,
    activatedStake: 100000 * 1e9,
    lastVote: currentSlot - v.lagSlots,
    rootSlot: currentSlot - v.lagSlots - 32,
    delinquent: v.delinquent,
    epochCredits: epochCreditsFor(v).slice(-5).map(e => [e.epoch, e.credits, e.previousCredits])
  };
}

function handleRpc(body) {
  const { method, params, id } = body;
  const result = (() => {
    switch (method) {
      case 'getEpochInfo':
        return { epoch: rpcEpoch, slotsInEpoch: SLOTS_PER_EPOCH, absoluteSlot: currentSlot, slotIndex: currentSlot % SLOTS_PER_EPOCH };
      case 'getSlot':
        currentSlot += 3;
        return currentSlot;
      case 'getVoteAccounts': {
        const cur = [], del = [];
        for (const v of validators) (v.delinquent ? del : cur).push(voteAccountEntry(v));
        return { current: cur, delinquent: del };
      }
      case 'getClusterNodes':
        // Four nodes run a pre-release of the next version: never "latest". A suffixed build is.
        return validators.map(v => ({ pubkey: v.node, version: v.version }))
          .concat([1, 2, 3, 4].map(i => ({ pubkey: 'Rc' + i, version: '4.2.0-rc.1' })))
          .concat(runNumber >= 2 ? [1, 2, 3].map(i => ({ pubkey: 'Sfx' + i, version: '4.2.1-x1.1' })) : []);
      case 'getMultipleAccounts': {
        const keys = params[0];
        return {
          value: keys.map(k => {
            const v = validators.find(x => x.vote === k);
            if (!v) return null;
            return { data: { parsed: { info: { epochCredits: epochCreditsFor(v) } } } };
          })
        };
      }
      case 'getBlockProduction': {
        // Split each validator's totals evenly over the 7 requested epochs
        const askedEpoch = Math.floor(params[0].range.firstSlot / SLOTS_PER_EPOCH);
        productionAsked.push(askedEpoch);
        if (askedEpoch < oldestServed) throw new Error(`firstSlot, ${params[0].range.firstSlot}, is too small; min ${oldestServed * SLOTS_PER_EPOCH}`);
        if (productionMode === 'full') return { value: { byIdentity: fullProduction(askedEpoch) } };
        const byIdentity = {};
        for (const v of validators) {
          const leader = Math.round(v.leader / 7);
          const skipped = Math.round(v.skipped / 7 * 10) / 10 >= 0.5 ? Math.ceil(v.skipped / 7) : Math.floor(v.skipped / 7);
          // Ensure Vote222's single skip appears exactly once overall
          if (v.vote === 'Vote222') {
            const range = params[0].range;
            const epochIdx = Math.floor(range.firstSlot / SLOTS_PER_EPOCH);
            if (epochIdx === CURRENT_EPOCH - 1) byIdentity[v.node] = [2, 1];
            continue;
          }
          if (leader > 0) byIdentity[v.node] = [leader, Math.max(0, leader - skipped)];
        }
        return { value: { byIdentity } };
      }
      default:
        throw new Error(`unmocked method ${method}`);
    }
  })();
  return { jsonrpc: '2.0', id, result };
}

const server = http.createServer((req, res) => {
  let buf = '';
  req.on('data', c => buf += c);
  req.on('end', () => {
    try {
      const out = handleRpc(JSON.parse(buf));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(out));
    } catch (e) {
      res.writeHead(500); res.end(JSON.stringify({ error: { message: e.message } }));
    }
  });
});

server.listen(18990, async () => {
  const env = {
    ...process.env,
    X1_RPC_URL: 'http://127.0.0.1:18990',
    DATA_DIR
  };
  const script = path.join(__dirname, 'compute-scores.js');

  const fails = [];
  const check = (cond, msg) => {
    console.log(`${cond ? '✅' : '❌'} ${msg}`);
    if (!cond) fails.push(msg);
  };

  try {
    // ---- Run 1 ----
    runNumber = 1;
    await runNode([script], env);
    let doc = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'scores.json'), 'utf8'));

    check(doc.formulaVersion === 2.2, 'formulaVersion is 2.2');
    check(doc.validatorCount === validators.length, `all ${validators.length} validators scored`);

    const v1 = doc.validators['Vote111'];
    const v2 = doc.validators['Vote222'];
    const v3 = doc.validators['Vote333'];
    check(v1 && v1.score > 85, `healthy validator scores high (${v1 && v1.score})`);
    check(v2 && v2.breakdown.skipRate.score >= 50,
      `1-skip-of-2-slots validator NOT nuked: skip component ${v2 && v2.breakdown.skipRate.score} (raw rate 50%, conf-adj ${v2 && v2.skipRateAdj}%)`);
    check(v2 && v2.skipRate7d === 50, `raw skip rate still reported honestly (${v2 && v2.skipRate7d}%)`);
    check(v3 && v3.score < 50, `delinquent laggard scores low (${v3 && v3.score})`);
    check(v3 && v3.breakdown.uptime.score === 10, 'delinquent validator uptime component = 10');
    check(v1.breakdown.voteLatency.score >= 92, `low-lag validator latency component high (${v1.breakdown.voteLatency.score}, avg ${v1.voteLag} slots)`);
    check(v3.breakdown.voteLatency.score <= 25, `laggard latency component low (${v3.breakdown.voteLatency.score}, avg ${v3.voteLag} slots)`);
    check(v1.breakdown.commissionInfo.weight === 0 && v1.breakdown.ageInfo.weight === 0, 'commission & age are informational (weight 0)');
    const weightSum = Object.values(v1.breakdown).filter(c => c.weight > 0).reduce((a, c) => a + c.weight, 0);
    check(Math.abs(weightSum - 1.0) < 1e-9, `scored weights sum to 100% (${(weightSum * 100).toFixed(0)}%)`);
    check((doc.validators['Vote444'].flags || []).length === 0, 'no rug flag before commission change');
    const scoreBefore = doc.validators['Vote444'].score;

    // Missed epochs are 0 credits, picked by epoch number
    const eff = (k) => doc.validators[k].breakdown.voteEfficiency, cons = (k) => doc.validators[k].breakdown.consistency;
    check(/^0\.0% of network avg \(7 epochs, 7 without votes\)$/.test(eff('Vote555').details) && eff('Vote555').score === 15, `offline for 74 epochs: 0 % efficiency (${eff('Vote555').details})`);
    check(cons('Vote555').score === 15 && /No credits in the last 7 epochs/.test(cons('Vote555').details), `no credits at all is not "consistent" (${cons('Vote555').details})`);
    check(doc.validators['Vote555'].score < 35, `offline for 74 epochs scores low (${doc.validators['Vote555'].score})`);
    check(/3 without votes/.test(eff('Vote666').details) && parseFloat(eff('Vote666').details) > 55 && parseFloat(eff('Vote666').details) < 60, `3 of 7 epochs missed (${eff('Vote666').details})`);
    check(/1 without votes/.test(eff('Vote777').details) && parseFloat(eff('Vote777').details) < 87, `one missed epoch counts as 0, not skipped (${eff('Vote777').details})`);
    check(/\(3 epochs\)$/.test(eff('Vote888').details) && eff('Vote888').score > 90, `epochs before the first one on record do not count (${eff('Vote888').details})`);
    check(/^10[0-3]\.\d% of network avg \(7 epochs\)$/.test(eff('Vote500').details), `everybody else is measured as before (${eff('Vote500').details})`);
    // Versions
    check(doc.latestVersion === '2.1.0', `four nodes on 4.2.0-rc.1 do not make it "latest" (${doc.latestVersion})`);
    check(v1.breakdown.softwareVersion.score === 100 && v3.breakdown.softwareVersion.score < 100, 'current version 100, older one less');

    // ---- Run 2: Vote444 rugs commission 5% -> 40% ----
    runNumber = 2;
    await runNode([script], env);
    doc = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'scores.json'), 'utf8'));

    const v4 = doc.validators['Vote444'];
    check(doc.latestVersion === '4.2.1', `three nodes on 4.2.1-x1.1 make 4.2.1 the latest (${doc.latestVersion})`);
    check(v4.flags.includes('commission_rug'), 'commission rug flagged after 5% -> 40% raise');
    check(v4.score <= scoreBefore - 10, `rug penalty applied (${scoreBefore} -> ${v4.score})`);

    const hist = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'history.json'), 'utf8'));
    const today = new Date().toISOString().slice(0, 10);
    check(hist.uptime['Vote111'][today].o === 2, 'uptime observations accumulate across runs (2 runs = 2 obs)');
    check(hist.uptime['Vote333'][today].d === 2, 'delinquency observations recorded');
    check(hist.commission['Vote444'].length === 2, 'commission change history recorded');
    check(hist.latency['Vote111'][today].c === 10, 'latency samples accumulate (5/run × 2 runs)');
    check(doc.validators['Vote111'].uptimeObs === 2, 'uptime obs surfaced in scores.json');
    // P9: published credits slice for the Leaderboards tab
    const c1 = doc.validators['Vote111'];
    check(Array.isArray(c1.credits) && c1.credits.length === 8, 'credits: last 8 epochs published');
    check(c1.credits[7][0] === CURRENT_EPOCH && c1.credits[0][0] === CURRENT_EPOCH - 7, 'credits: newest last, [epoch, credits, prev]');
    check(c1.creditsFirstEpoch === CURRENT_EPOCH - 10 && c1.creditsEpochs === 11, 'creditsFirstEpoch / creditsEpochs cover the full account history');

    // ---- Skip-rate window: 7 REAL epochs although the RPC only serves 4 ----
    check(Object.keys(hist.production || {}).length === 0, 'block production that does not cover every slot of the epoch is used once but never stored');
    const rangeOf = (doc) => { const v = doc.validators.VoteSkip; return `${v.skipEpochs} epochs, ${v.leaderSlots7d} slots, ${v.skipRate7d}%, covered ${doc.skipEpochsCovered}`; };
    const at = async (epoch, slotIndex, served) => {
      rpcEpoch = epoch; currentSlot = epoch * SLOTS_PER_EPOCH + slotIndex; oldestServed = served; productionMode = 'full'; productionAsked = [];
      await runNode([script], { ...env, LATENCY_SAMPLE_GAP_MS: '1' });
      return { doc: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'scores.json'), 'utf8')), hist: JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'history.json'), 'utf8')) };
    };
    const E = CURRENT_EPOCH;
    const mean = (from, to) => { let s = 0, n = 0; for (let e = from; e <= to; e++) { s += e - 790; n++; } return Math.round(s / (n * 1000) * 100 * 100) / 100; };
    let r = await at(E, 20000, E - 4);
    check(r.doc.skipEpochsCovered === 4 && r.doc.validators.VoteSkip.skipEpochs === 4 && r.doc.validators.VoteSkip.leaderSlots7d === 4000, `RPC serves 4 epochs, nothing stored yet: says 4, not 7 (${rangeOf(r.doc)})`);
    check(Object.keys(r.hist.production).join() === [E - 4, E - 3, E - 2, E - 1].join(), `the 4 finished epochs are stored (${Object.keys(r.hist.production).join()})`);
    r = await at(E, 21000, E - 4);
    check(!productionAsked.some(e => e >= E - 4), `stored epochs are not asked again (asked: ${[...new Set(productionAsked)].join() || 'none'})`);
    // Next epoch, a few slots in: used, but not final yet
    r = await at(E + 1, 200, E - 3);
    check(r.doc.skipEpochsCovered === 5 && !(E in r.hist.production), `an epoch that ended ${200} slots ago counts but is not stored for good yet (${rangeOf(r.doc)})`);
    r = await at(E + 1, 5000, E - 3);
    check(E in r.hist.production, 'the same epoch is stored once it has settled');
    await at(E + 2, 5000, E - 2);
    r = await at(E + 3, 5000, E - 1);
    check(r.doc.skipEpochsCovered === 7 && r.doc.validators.VoteSkip.skipEpochs === 7 && r.doc.validators.VoteSkip.leaderSlots7d === 7000 && r.doc.validators.VoteSkip.skipRate7d === mean(E - 4, E + 2),
      `three epochs later the window is 7 real epochs, ${E - 4}..${E + 2} (${rangeOf(r.doc)}, expected ${mean(E - 4, E + 2)}%)`);
    r = await at(E + 4, 5000, E);
    check(Object.keys(r.hist.production).join() === [E - 3, E - 2, E - 1, E, E + 1, E + 2, E + 3].join() && r.doc.validators.VoteSkip.skipRate7d === mean(E - 3, E + 3), `the window slides and the oldest epoch is dropped (${Object.keys(r.hist.production).join()})`);
    // The bot was down for 6 epochs: what nobody has is left out, not guessed and not back-filled with older epochs
    r = await at(E + 10, 5000, E + 6);
    check(r.doc.skipEpochsCovered === 5 && Object.keys(r.hist.production).join() === [E + 3, E + 6, E + 7, E + 8, E + 9].join(), `after a gap only the epochs inside the window count (${Object.keys(r.hist.production).join()})`);
    // A damaged stored epoch is not trusted
    const hp = path.join(DATA_DIR, 'history.json'), damaged = JSON.parse(fs.readFileSync(hp, 'utf8'));
    damaged.production[E + 8].NodeSkip = [1000, 5000]; damaged.production[E + 3] = { NodeSkip: [10, 5] };
    fs.writeFileSync(hp, JSON.stringify(damaged));
    r = await at(E + 10, 6000, E + 6);
    check(r.doc.skipEpochsCovered === 4 && r.hist.production[E + 8].NodeSkip[1] === 1000 - (E + 8 - 790) && !((E + 3) in r.hist.production), `a damaged stored epoch is fetched again, or left out when the RPC no longer has it (${rangeOf(r.doc)})`);
  } finally {
    server.close();
  }

  console.log(fails.length ? `\n${fails.length} FAILURES` : '\nALL TESTS PASSED');
  process.exit(fails.length ? 1 : 0);
});
