    // ─────────────────────────────────────────────────────────────────────
    // PRODUCTION LOGGING GATE
    // The app logs operational detail — including the connected wallet address
    // and transaction metadata — to the browser console. On a live finance
    // site that is more exposure than necessary, so verbose logging is OFF by
    // default. console.error and console.warn are KEPT so real problems are
    // still diagnosable in production. To re-enable full logging for
    // troubleshooting, load the page with ?debug=1 in the URL, or run
    //   localStorage.setItem('x1hq_debug','1')
    // in the console and reload. Nothing here logs secret keys (verified).
    // ─────────────────────────────────────────────────────────────────────
    (function() {
      var debugOn = false;
      try {
        var qs = new URLSearchParams(window.location.search);
        debugOn = qs.get('debug') === '1' ||
                  (window.localStorage && localStorage.getItem('x1hq_debug') === '1');
      } catch (e) { /* storage/URL access can throw in rare contexts; stay quiet */ }
      if (!debugOn) {
        var noop = function() {};
        // Silence verbose channels only. Leave error/warn intact.
        console.log = noop;
        console.debug = noop;
        console.info = noop;
      }
    })();

    // ─────────────────────────────────────────────────────────────────────
    // SECURITY HELPERS (XSS defense)
    // Validator names, icon URLs, and websites come from on-chain config
    // accounts that ANY participant can write arbitrary data into. They must
    // never be placed into the DOM as raw HTML. Use these helpers at every
    // injection point.
    //
    //   escHtml(s)  -> safe for text content AND double-quoted attribute values
    //   escAttrJs(s)-> safe to embed inside a single-quoted JS string that is
    //                  itself inside an HTML attribute (the onclick="fn('...')"
    //                  double-context case). Prefer NOT building inline handlers
    //                  from data at all, but where unavoidable this blocks
    //                  breakout via quotes, angle brackets, and backslashes.
    //   safeUrl(u)  -> returns the URL only if it is a safe http(s) (or
    //                  protocol-relative) URL; otherwise returns '' so that
    //                  javascript:, data:, vbscript: etc. cannot execute.
    // ─────────────────────────────────────────────────────────────────────
    function escHtml(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[c]));
    }
    function escAttrJs(s) {
      // Escape for a single-quoted JS string sitting inside an HTML attribute.
      // Order matters: backslash first, then the characters that could break
      // out of either the JS string or the surrounding HTML attribute.
      // `&` FIRST: the HTML parser decodes entities (&#39; -> ') before the
      // JS engine sees the string, so an unescaped & lets a value like
      // x&#39;);alert(1);// close the JS string. Escaping & to &amp; makes
      // the parser hand JS a literal ampersand instead.
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/\\/g, '\\\\')
        .replace(/'/g, '\\&#39;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\r?\n/g, ' ');
    }
    function safeUrl(u) {
      const v = String(u == null ? '' : u).trim();
      if (v === '') return '';
      // Allow only http(s) and protocol-relative URLs. Reject anything else,
      // including javascript:, data:, vbscript:, and control-char tricks.
      // Every caller interpolates the result into an HTML attribute
      // (src="..."), so the value must also be HTML-escaped — otherwise a
      // URL containing "> breaks out of the attribute. Scheme check alone
      // was not enough.
      if (/^https?:\/\//i.test(v)) return escHtml(v);
      if (/^\/\//.test(v)) return escHtml(v);          // protocol-relative //host/...
      if (/^\//.test(v) && !/^\/\//.test(v)) return escHtml(v); // site-relative /path
      return '';
    }

    // ─────────────────────────────────────────────────────────────────────
    // ACTIONS — delegated event dispatcher (C2)
    //
    // Replaces inline on* attributes so the CSP can eventually drop
    // 'unsafe-inline' from script-src. Markup carries DATA, not code:
    //
    //   <button data-action="card-share" data-vote="…" data-name="…">
    //   <img data-onerror="img-fallback">          <select data-change="…">
    //   <input data-input="…">                      <rect data-enter="…" data-leave="…">
    //
    // Each file registers its own handlers at the end of the file:
    //
    //   Actions.register({ 'card-share': (el, e, d) => shareValidator(d.vote, d.name, el) });
    //
    // Handler signature: (el, event, dataset). `el` is the element carrying
    // the attribute (what `this` used to be); values are strings — coerce
    // numbers with Number(). Attribute values must be written with
    // escHtml() (double-quoted attribute context), never escAttrJs().
    //
    // Semantics mirror the old inline handlers: the event walks up from the
    // target through every ancestor carrying the attribute (bubbling), a
    // handler may call e.stopPropagation() to stop that walk, and when it
    // does the dispatcher also stops the document-level "click outside"
    // listeners registered later (exactly what the inline version achieved,
    // since the event never reached document). core.js loads first, so
    // these listeners are always the first ones on document.
    // ─────────────────────────────────────────────────────────────────────
    const Actions = (function () {
      const handlers = Object.create(null);
      const ATTRS = [
        ['click',  'data-action',  false],
        ['change', 'data-change',  false],
        ['input',  'data-input',   false],
        ['error',  'data-onerror', true],   // error does not bubble: capture
        ['load',   'data-onload',  true],
        // mouseenter/mouseleave don't bubble; emulate them from mouseover/out by
        // ignoring transitions that stay inside the element (4th field).
        ['mouseover', 'data-enter', false, true],
        ['mouseout',  'data-leave', false, true],
        // mousedown fires before a blur, so pick-lists that hide on blur use it.
        ['mousedown', 'data-mousedown', false],
      ];
      function register(map) {
        for (const name in map) {
          if (handlers[name]) console.warn('[Actions] duplicate handler', name);
          handlers[name] = map[name];
        }
      }
      function dispatch(evt, attr, enterLeave) {
        let el = evt.target instanceof Element ? evt.target.closest('[' + attr + ']') : null;
        while (el) {
          const name = el.getAttribute(attr);
          const fn = handlers[name];
          if (enterLeave && evt.relatedTarget instanceof Node && el.contains(evt.relatedTarget)) {
            // moved between descendants of el — not an enter/leave of el itself
          } else if (typeof fn === 'function') {
            try {
              fn.call(el, el, evt, el.dataset);
            } catch (err) {
              console.error('[Actions] ' + attr + '="' + name + '" threw', err);
            }
            if (evt.cancelBubble) { evt.stopImmediatePropagation(); return; }
          } else {
            console.warn('[Actions] no handler registered for ' + attr + '="' + name + '"');
          }
          el = el.parentElement ? el.parentElement.closest('[' + attr + ']') : null;
        }
      }
      ATTRS.forEach(([type, attr, capture, enterLeave]) => {
        document.addEventListener(type, evt => dispatch(evt, attr, enterLeave), capture);
      });
      // Shared helpers used by more than one file.
      register({
        // data-action="stop" — the element only needs event.stopPropagation()
        // (e.g. a link inside a clickable tile).
        'stop': (el, e) => e.stopPropagation(),
        // <img … data-onerror="img-fallback"> — hide the broken image, show the
        // placeholder that immediately follows it (rendered with style="display:none";
        // clearing that restores the stylesheet's display — flex for every placeholder).
        'img-fallback': (el) => {
          el.style.display = 'none';
          const next = el.nextElementSibling;
          if (next) next.style.display = '';
        },
        // <img … data-onerror="img-fallback-text" data-fallback="S"> — replace the
        // image's container content with the fallback letter.
        'img-fallback-text': (el, e, d) => {
          el.style.display = 'none';
          if (el.parentElement) el.parentElement.textContent = d.fallback || '';
        },
        // <img … data-onerror="img-remove"> — drop a broken image, revealing whatever
        // sits underneath (e.g. the initial behind a skip-monitor avatar).
        'img-remove': (el) => el.remove(),
        // getCopyButtonHtml() and the card's copy button (copyToClipboard lives here).
        'copy-address': (el, e, d) => { e.stopPropagation(); copyToClipboard(d.vote, el); },
      });
      return { register, has: (name) => typeof handlers[name] === 'function' };
    })();
    window.Actions = Actions;

    // ─────────────────────────────────────────────────────────────────────
    // ADDRESS VALIDATION
    // Length-only checks (e.g. "32–44 chars") accept non-base58 garbage and
    // typos that happen to be the right length. For irreversible actions like
    // changing a stake/vote authority or choosing a withdraw destination, that
    // is dangerous. isValidPubkey() defers to solanaWeb3's own base58 +
    // on-curve parser, which is the authoritative definition of a valid key.
    // Returns true only if the string parses to a real PublicKey.
    // ─────────────────────────────────────────────────────────────────────
    function isValidPubkey(addr) {
      const v = String(addr == null ? '' : addr).trim();
      if (v.length < 32 || v.length > 44) return false; // cheap pre-filter
      // web3.js is loaded with `defer`; until it arrives, accept the base58
      // shape (32–44 chars, no 0/O/I/l) — the on-curve check runs once it is here.
      if (typeof solanaWeb3 === 'undefined') return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v);
      try {
        // Throws on invalid base58 or wrong byte length.
        const pk = new solanaWeb3.PublicKey(v);
        // Round-trip guard: the parsed key must serialize back to the same
        // string, rejecting inputs base58 accepts but that aren't canonical.
        return pk.toBase58() === v;
      } catch (e) {
        return false;
      }
    }

    // ─────────────────────────────────────────────────────────────────────
    // SAFE u64 LAMPORTS SERIALIZATION
    // Several hand-built instructions (Stake Split, Vote Withdraw) encode a
    // lamports amount as a little-endian u64. The previous code did this with
    // bitwise/Math.floor tricks (`amount & 0xffffffff`, `Math.floor(amount /
    // 0x100000000)`). That happens to produce correct bytes up to
    // Number.MAX_SAFE_INTEGER (2^53 lamports ≈ 9,007,199 XNT), but ABOVE that
    // a JavaScript Number has already silently lost integer precision — so the
    // bytes signed would not match the amount the user intended.
    //
    // writeU64LE centralizes this and converts that silent-corruption risk
    // into a LOUD, SAFE failure: if the amount is not a clean non-negative
    // integer within the precise range, it throws BEFORE any transaction is
    // built or signed, so the user can never sign a wrong-amount transaction.
    // Within the safe range it writes the exact u64 via setBigUint64.
    // ─────────────────────────────────────────────────────────────────────
    function writeU64LE(dataView, offset, amountLamports) {
      // Reject anything that isn't a finite, non-negative, integer Number that
      // is exactly representable. This is intentionally strict.
      if (typeof amountLamports !== 'number' || !Number.isFinite(amountLamports)) {
        throw new Error('Invalid amount: not a finite number.');
      }
      if (!Number.isInteger(amountLamports)) {
        throw new Error('Invalid amount: lamports must be a whole number.');
      }
      if (amountLamports < 0) {
        throw new Error('Invalid amount: cannot be negative.');
      }
      if (amountLamports > Number.MAX_SAFE_INTEGER) {
        // ~9,007,199 XNT. Above this, JS Number precision is unreliable, so we
        // refuse rather than risk signing a transaction for the wrong amount.
        throw new Error('Amount too large to process safely in this interface. Please use a smaller amount or a dedicated CLI tool.');
      }
      dataView.setBigUint64(offset, BigInt(amountLamports), true); // little-endian
    }

    const RPC_URL = 'https://rpc.mainnet.x1.xyz';

    // =========================================================================
    // CANONICAL SCORES (formula v2)
    //
    // Scores are computed hourly by a GitHub Action (scripts/compute-scores.js)
    // and published to data/scores.json on this same origin. Every visitor
    // reads the same file, so every visitor sees the same score — this replaces
    // the old per-browser client-side scoring, which drifted between viewers
    // because it depended on localStorage uptime history, session caches, and
    // fetch timing.
    //
    // If the file is missing or stale (Action broken / local dev), the site
    // falls back to computing scores in the browser like before.
    // =========================================================================
    const CANONICAL_SCORES_URL = 'data/scores.json';
    // GitHub's cron scheduler has been firing the "hourly" bots only every
    // 2–5 h (measured 2026-09-13), so a 3 h cutoff made the site fall back to
    // the heavy client-side crawl most of the day. 7-epoch scores barely move
    // hour to hour; a 12 h-old file beats 50 extra RPC calls per visitor.
    const CANONICAL_MAX_AGE_MS = 12 * 3600000; // treat >12h-old scores as stale
    const CANONICAL_SKIP_MAX_AGE_MS = 24 * 3600000; // skip history stays usable a day

    window.canonicalScores = null;
    window.canonicalScoresDoc = null;   // last fetched file, even if stale (+ _ageMs)

    async function loadCanonicalScores() {
      try {
        // Cache-bust so an hourly update is picked up without a hard refresh
        const res = await fetch(`${CANONICAL_SCORES_URL}?t=${Math.floor(Date.now() / 300000)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const doc = await res.json();
        const age = Date.now() - new Date(doc.generatedAt).getTime();
        if (doc && doc.validators) { doc._ageMs = age; window.canonicalScoresDoc = doc; }
        if (!doc.validators || age > CANONICAL_MAX_AGE_MS) {
          console.warn(`Canonical scores stale (${(age / 3600000).toFixed(1)}h old) — falling back to client-side scoring`);
          return null;
        }
        window.canonicalScores = doc;
        console.log(`Canonical scores loaded: ${doc.validatorCount} validators, generated ${doc.generatedAt}`);
        return doc;
      } catch (e) {
        console.warn('Canonical scores unavailable — falling back to client-side scoring:', e.message);
        return null;
      }
    }

    // Kick the fetch off immediately at page load; scoring paths await this.
    window.canonicalScoresPromise = loadCanonicalScores();

    // ---------------------------------------------------------------
    // Dust vote accounts (2026-10-13). getVoteAccounts lists every vote account
    // that has any activated stake. On 2026-10-08 someone delegated exactly
    // 1 XNT to 600 long-dead vote accounts, and the network "validator" count
    // jumped from ~731 to 1,338 (830 delinquent, median stake 1 XNT) while only
    // ~507 were voting. Rule used everywhere on the site (header, ranks, tier
    // badges, leaderboards, globe, Validator Terminal) and by
    // scripts/compute-scores.js: a DELINQUENT vote account with less than
    // DUST_STAKE_XNT activated stake is not counted as a validator. Voting
    // validators always count, whatever their stake. Lookups of a dust vote
    // account still work — the card just shows it unranked.
    // ---------------------------------------------------------------
    const DUST_STAKE_XNT = 100;
    function isDustVoteAccount(activatedStakeLamports, delinquent) {
      return !!delinquent && Number(activatedStakeLamports || 0) < DUST_STAKE_XNT * 1e9;
    }
    // Split a getVoteAccounts result into { current, delinquent, dust }.
    function splitVoteAccounts(va) {
      const current = (va && va.current) || [];
      const delinquent = [], dust = [];
      for (const v of ((va && va.delinquent) || [])) {
        (isDustVoteAccount(v.activatedStake, true) ? dust : delinquent).push(v);
      }
      return { current, delinquent, dust };
    }

    // ---------------------------------------------------------------
    // Session cache (P2): sessionStorage-backed, per-tab, survives reloads.
    // Used for the two slow, rarely-changing startup fetches — the validator
    // identity accounts (a ~1 MB getProgramAccounts) and the token supply —
    // and for the last live stats-bar numbers so a reload paints them at once.
    // Everything degrades to a normal fetch when storage is unavailable.
    // ---------------------------------------------------------------
    const SessionCache = {
      get(key, maxAgeMs) {
        try {
          const raw = sessionStorage.getItem(key);
          if (!raw) return null;
          const { ts, data } = JSON.parse(raw);
          if (!ts || Date.now() - ts > maxAgeMs) return null;
          return data;
        } catch (e) { return null; }
      },
      set(key, data) {
        try { sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), data })); } catch (e) { /* quota / private mode */ }
      }
    };
    const IDENTITIES_CACHE_KEY = 'x1IdentitiesCache';   // 1 h — names/icons change rarely
    const SUPPLY_CACHE_KEY     = 'x1SupplyCache';       // 1 h — moves by inflation only
    const STATS_BAR_CACHE_KEY  = 'x1StatsBarCache';     // 24 h — last live stake/supply, fast path only
    const IDENTITIES_CACHE_MS  = 3600000;
    const SUPPLY_CACHE_MS      = 3600000;
    const STATS_BAR_CACHE_MS   = 24 * 3600000;

    // Stats-bar fast path (P2): the header numbers used to wait for the whole
    // loadNetworkStats() Promise.all (getVoteAccounts + identities + …, 1–3 s
    // on the public RPC). scores.json is already in flight and carries the
    // validator count, epoch, slot and per-validator delinquency; stake and
    // supply come from the previous load's cache. Only placeholders ('--')
    // are written, so live RPC data is never overwritten by this.
    function paintStatsBarFastPath(doc) {
      const put = (id, text) => {
        const el = document.getElementById(id);
        if (el && el.textContent.trim() === '--' && text !== null && text !== undefined) el.textContent = text;
      };
      try {
        if (doc && doc.validators && typeof doc._ageMs === 'number' && doc._ageMs < 3 * 3600000) {
          // `dust` (delinquent + < DUST_STAKE_XNT) is set by compute-scores.js;
          // older files lack it, so derive the count from the flags here too.
          const vals = Object.values(doc.validators).filter(v => !v.dust);
          const delinquent = vals.filter(v => v.delinquent).length;
          put('totalValidators', vals.length);
          put('activeValidators', vals.length - delinquent);
          put('delinquentValidators', delinquent);
          if (doc.epoch) put('currentEpoch', doc.epoch);
          if (doc.slot) put('currentSlot', formatCompact(doc.slot));
        }
        const bar = SessionCache.get(STATS_BAR_CACHE_KEY, STATS_BAR_CACHE_MS);
        if (bar) {
          if (bar.totalStakeLamports) put('totalStake', formatCompact(lamportsToXNT(bar.totalStakeLamports)));
          if (bar.supplyTotalLamports) put('totalSupply', formatCompact(lamportsToXNT(bar.supplyTotalLamports)));
        }
      } catch (e) { /* cosmetic only */ }
    }
    window.canonicalScoresPromise.then(() => paintStatsBarFastPath(window.canonicalScoresDoc));

    // Look up a validator's canonical breakdown (or null if unavailable)
    function getCanonicalBreakdown(validator) {
      if (!window.canonicalScores) return null;
      const key = validator.voteAccount || validator.votePubkey;
      const entry = key ? window.canonicalScores.validators[key] : null;
      if (!entry) return null;
      // Return in the same shape calculatePerformanceBreakdown produces, with
      // the component map spread at the top level plus totalScore/meta.
      return {
        ...entry.breakdown,
        totalScore: entry.score,
        canonical: true,
        flags: entry.flags || [],
        generatedAt: window.canonicalScores.generatedAt
      };
    }
    // ---------------------------------------------------------------
    // Lifetime vote credits (2026-10-27). Every epochCredits entry is
    // [epoch, credits, previousCredits] where `credits` is the vote account's
    // CUMULATIVE count since it was created, so the newest entry is the
    // lifetime total. It belongs to the vote account: an operator who made a
    // new vote account started again from 0. Avg per epoch = the last
    // VOTE_CREDITS_AVG_EPOCHS completed epochs (current one excluded); an epoch
    // with no entry after the account's first epoch on record counts as 0
    // (the account was delinquent all epoch), epochs before it don't count.
    // Max per epoch = 216,000 slots x 16 (timely vote credits).
    const VOTE_CREDITS_AVG_EPOCHS = 7;
    const VOTE_CREDITS_MAX_PER_EPOCH = 216000 * 16;
    function voteCreditsSummary(epochCredits, currentEpoch, firstEpoch) {
      if (!Array.isArray(epochCredits) || epochCredits.length === 0) return null;
      const last = epochCredits[epochCredits.length - 1];
      const lifetime = Number(last[1]);
      if (!Number.isFinite(lifetime)) return null;
      const cur = Number.isFinite(currentEpoch) ? currentEpoch : Number(last[0]);
      const first = Number.isFinite(firstEpoch) ? firstEpoch : Number(epochCredits[0][0]);
      const byEpoch = new Map(epochCredits.map(e => [Number(e[0]), Number(e[1]) - Number(e[2])]));
      let sum = 0, n = 0;
      for (let ep = cur - VOTE_CREDITS_AVG_EPOCHS; ep < cur; ep++) {
        if (ep < first) continue;
        sum += byEpoch.get(ep) || 0;
        n++;
      }
      return {
        lifetime,
        avg: n > 0 ? sum / n : null,
        avgEpochs: n,
        asOfEpoch: Number(last[0])
      };
    }
    // Vote credits earned in each of the last n COMPLETED epochs, picked by epoch NUMBER (newest
    // first). A delinquent validator's newest entry is the epoch it stopped in, not the current one,
    // so counting back from the end of the list scored it on its last good week for ever. An epoch
    // without an entry after the first one on record is 0 credits; epochs before that are left out.
    // Same rule: compute-scores.js, creditsRow in build-rewards-ledger.js. Without a current epoch
    // the newest entry is taken as the current one.
    function completedEpochCredits(epochCredits, currentEpoch, n = 7) {
      const list = (epochCredits || []).filter(e => e && e.length >= 3);
      if (!list.length) return [];
      const cur = Number.isFinite(currentEpoch) ? currentEpoch : Number(list[list.length - 1][0]);
      const first = Number(list[0][0]);
      const byEpoch = new Map(list.map(e => [Number(e[0]), Number(e[1]) - Number(e[2])]));
      const out = [];
      for (let ep = cur - 1; ep >= cur - n && ep >= first; ep--) out.push({ epoch: ep, earned: byEpoch.get(ep) || 0 });
      return out;
    }
    // The network's current epoch, or null before the first getEpochInfo.
    function networkEpochNow() { return typeof liveEpochNumber === 'function' ? liveEpochNumber() : null; }

    // vote pubkey -> voteCreditsSummary, from the published scores file (stale
    // up to 48 h is fine: lifetime totals only grow). Null if unavailable.
    let _voteCreditsMapCache = null;
    function getVoteCreditsMap() {
      const doc = window.canonicalScores || window.canonicalScoresDoc;
      if (!doc || !doc.validators) return null;
      if (doc._ageMs !== undefined && doc._ageMs > 48 * 3600000) return null;
      if (_voteCreditsMapCache && _voteCreditsMapCache.doc === doc) return _voteCreditsMapCache.map;
      const map = new Map();
      for (const [vote, e] of Object.entries(doc.validators)) {
        const s = voteCreditsSummary(e.credits, doc.epoch, e.creditsFirstEpoch);
        if (s) map.set(vote, s);
      }
      _voteCreditsMapCache = { doc, map };
      return map;
    }

    const REWARDS_API_URL = null; // Set to your API URL when rewards tracker is running

    // ─────────────────────────────────────────────────────────────────────
    // DELEGATION POOL IDENTITIES
    // Used by the Delegations leaderboard to surface which validators are
    // backed by X1 Labs (Foundation) and which are members of the Ripper
    // liquid-staking pool. These are the staker authorities on the
    // respective stake accounts — used as a memcmp filter at offset 12
    // of stake-program accounts.
    // ─────────────────────────────────────────────────────────────────────
    const X1_LABS_DELEGATOR    = 'uXgzYh1XhJbeoxNYf55t9E9NhpjC1kWe1mMvpp8vM31';
    const RIPPER_POOL_DELEGATOR = 'AZhRy4DQJ9TsMiWA6NuZzFa1MWDmmgKQn6L5St7tPWBk';
    const STAKE_PROGRAM_ID      = 'Stake11111111111111111111111111111111111111';

    // Classify a stake account's source by its withdrawer authority. The X1
    // Labs / Foundation pool and the Ripper Pool each control their stakes
    // through known authorities; everything else is a direct stake (the
    // validator's own self-stake or a third-party stakers). Returns
    // 'foundation' | 'ripper' | null.
    function classifyStakeSource(withdrawer) {
      if (!withdrawer) return null;
      if (withdrawer === X1_LABS_DELEGATOR) return 'foundation';
      if (withdrawer === RIPPER_POOL_DELEGATOR) return 'ripper';
      return null;
    }

    // Vote account's authorized withdrawer — the key to self-stake detection.
    // The hourly rewards ledger (data/rewards.json) carries it for every
    // validator (`w`), so this normally costs 0 RPC calls; getAccountInfo is
    // the fallback for a validator the ledger doesn't know yet.
    async function getVoteWithdrawer(voteAccount) {
      try {
        if (typeof RewardsLedger !== 'undefined') {
          const doc = await RewardsLedger.load();
          const e = doc && doc.validators && doc.validators[voteAccount];
          if (e && e.w) return e.w;
        }
      } catch (e) { /* fall through */ }
      try {
        const info = await rpcCall('getAccountInfo', [voteAccount, { encoding: 'jsonParsed' }]);
        return info?.value?.data?.parsed?.info?.authorizedWithdrawer || null;
      } catch (e) {
        console.warn('Could not fetch vote account withdrawer:', e);
        return null;
      }
    }

    // Resolve a single stake account into exactly one of four buckets:
    //   'foundation' | 'ripper' | 'self' | 'community'
    // Foundation and Ripper are hard-coded by withdrawer (locked — never
    // overridable). For the rest, a user override wins; otherwise self is
    // auto-detected when the stake withdrawer matches the vote account's
    // withdrawer (same logic the Terminal uses), else community.
    // Economically only 'self' is self-stake (100%); the other three are
    // delegated (the validator earns commission only).
    //   overrides: optional Map<pubkey, 'self'|'community'>
    function classifyStakeAccount(pubkey, withdrawer, voteWithdrawer, overrides) {
      const src = classifyStakeSource(withdrawer);
      if (src === 'foundation') return 'foundation';
      if (src === 'ripper') return 'ripper';
      if (overrides && overrides.has(pubkey)) return overrides.get(pubkey);
      if (withdrawer && voteWithdrawer && withdrawer === voteWithdrawer) return 'self';
      return 'community';
    }

    // ─────────────────────────────────────────────────────────────────────
    // Global RPC fetch throttle + retry layer
    //
    // Problem: this app fires many RPC requests in parallel (5 validators ×
    // multiple endpoints × multiple epochs = 50+ concurrent calls on load).
    // The public RPC responds with HTTP 429 (Too Many Requests). When a 429
    // comes back, the RPC also strips CORS headers, so the browser cancels
    // the response before JS can see the status — from JS it looks like a
    // generic "Failed to fetch" error, which cascades and breaks the whole
    // portfolio load.
    //
    // Solution: wrap the global fetch so that any call to RPC_URL is:
    //   (a) throttled to at most MAX_CONCURRENT in-flight requests, and
    //   (b) retried with exponential backoff + jitter on 429 or network errors.
    //
    // This is applied at the fetch layer, so every RPC call path benefits
    // (both rpcCall() and the many direct fetch(RPC_URL, ...) sites).
    // ─────────────────────────────────────────────────────────────────────
    (function installRpcThrottle() {
      const MAX_CONCURRENT    = 3;   // max simultaneous in-flight RPC requests
                                     // (lowered from 4 — the public X1 RPC
                                     // rate-limits aggressively; fewer in flight
                                     // means fewer 429s and less retry churn)
      const MAX_RETRIES_429   = 5;   // rate-limited: be patient, the server is
                                     // alive and just asking us to slow down
      const MAX_RETRIES_NET   = 1;   // network / CORS: fail fast, don't hammer
      const BASE_BACKOFF      = 500; // ms
      const MAX_BACKOFF       = 8000;
      const REQUEST_TIMEOUT_MS = 20000; // a request that never returns used to
                                        // hold one of the 3 throttle slots
                                        // forever; three of those froze the app

      // ── Circuit breaker ───────────────────────────────────────
      // When the RPC is unreachable (CORS blocked, DNS failing, server
      // down, etc.) the app's many pollers all fail near-simultaneously
      // and each one was retrying 4× — a cascade of useless requests
      // that gets the app rate-limited for real, even after the RPC
      // comes back. The breaker tracks consecutive failures globally;
      // when it trips, every RPC fetch rejects instantly for a cooldown
      // window, giving the server breathing room and the browser a
      // chance to stop logging hundreds of errors per second.
      const CB_FAIL_THRESHOLD = 6;     // trip after N back-to-back failures
      const CB_COOLDOWN_MS    = 30000; // pause duration
      let cbFailures     = 0;
      let cbOpenUntil    = 0;          // epoch ms while the breaker is open
      let cbWarnedThisTrip = false;

      function cbIsOpen()     { return Date.now() < cbOpenUntil; }
      function cbRecordFail() {
        cbFailures++;
        if (cbFailures >= CB_FAIL_THRESHOLD && !cbIsOpen()) {
          cbOpenUntil = Date.now() + CB_COOLDOWN_MS;
          if (!cbWarnedThisTrip) {
            console.warn(`[RPC] Circuit breaker tripped after ${cbFailures} failures — pausing all RPC for ${CB_COOLDOWN_MS / 1000}s`);
            cbWarnedThisTrip = true;
          }
        }
      }
      function cbRecordSuccess() {
        if (cbFailures > 0 || cbOpenUntil > 0) {
          console.info('[RPC] Circuit breaker reset — RPC responding normally');
        }
        cbFailures = 0;
        cbOpenUntil = 0;
        cbWarnedThisTrip = false;
      }

      const originalFetch = window.fetch.bind(window);
      let active = 0;
      const waiters = [];

      function acquire() {
        if (active < MAX_CONCURRENT) {
          active++;
          return Promise.resolve();
        }
        return new Promise(resolve => waiters.push(resolve));
      }

      function release() {
        const next = waiters.shift();
        if (next) next();           // hand the slot straight to the next waiter
        else active--;
      }

      function backoffDelay(attempt) {
        const base = Math.min(MAX_BACKOFF, BASE_BACKOFF * Math.pow(2, attempt));
        const jitter = Math.random() * base * 0.3;
        return base + jitter;
      }

      function isRpcUrl(url) {
        if (typeof url === 'string') return url.startsWith(RPC_URL);
        if (url && typeof url.url === 'string') return url.url.startsWith(RPC_URL);
        return false;
      }

      // Per-method call counter for diagnosing RPC load: in the console,
      // `rpcStats.byMethod` / `rpcStats.total` / `rpcStats.reset()`.
      const rpcStats = { total: 0, byMethod: {}, since: Date.now(),
        reset() { this.total = 0; this.byMethod = {}; this.since = Date.now(); } };
      window.rpcStats = rpcStats;
      function countRpc(options) {
        rpcStats.total++;
        try {
          const b = options && typeof options.body === 'string' ? JSON.parse(options.body) : null;
          for (const x of (Array.isArray(b) ? b : [b])) {
            const m = (x && x.method) || '?';
            rpcStats.byMethod[m] = (rpcStats.byMethod[m] || 0) + 1;
          }
        } catch (e) { rpcStats.byMethod['?'] = (rpcStats.byMethod['?'] || 0) + 1; }
      }

      window.fetch = async function throttledFetch(url, options) {
        if (!isRpcUrl(url)) {
          return originalFetch(url, options);
        }
        countRpc(options);

        // Short-circuit immediately if the breaker is open. No fetch, no
        // queue slot, no console spam — just a fast reject so callers can
        // fail cleanly. Cooldown auto-expires based on wall-clock time.
        if (cbIsOpen()) {
          const waitSec = Math.ceil((cbOpenUntil - Date.now()) / 1000);
          throw new Error(`RPC paused by circuit breaker (${waitSec}s remaining)`);
        }

        await acquire();
        try {
          let lastErr;
          for (let attempt = 0; attempt <= MAX_RETRIES_429; attempt++) {
            // Per-attempt timeout, combined with any signal the caller passed.
            const ctrl = new AbortController();
            const callerSignal = options && options.signal;
            let callerAborted = false;
            const onCallerAbort = () => { callerAborted = true; ctrl.abort(); };
            if (callerSignal) {
              if (callerSignal.aborted) onCallerAbort();
              else callerSignal.addEventListener('abort', onCallerAbort, { once: true });
            }
            const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
            const attemptOptions = Object.assign({}, options || {}, { signal: ctrl.signal });
            try {
              const response = await originalFetch(url, attemptOptions);

              // 429 = server is alive and asking us to slow down. Back off
              // and retry — but do NOT count this toward the circuit breaker.
              // The breaker is for genuine outages (CORS, DNS, server down),
              // not for rate-limit pushback, which bursts of parallel calls
              // will trigger harmlessly.
              if (response.status === 429) {
                if (attempt < MAX_RETRIES_429) {
                  // Honor the server's Retry-After hint if it sends one
                  // (seconds, or an HTTP date). Otherwise fall back to our
                  // own exponential backoff. We cap the honored delay so a
                  // misbehaving header can't stall the UI indefinitely.
                  let delay = backoffDelay(attempt);
                  const ra = response.headers.get('Retry-After');
                  if (ra) {
                    let raMs = 0;
                    if (/^\d+$/.test(ra.trim())) {
                      raMs = parseInt(ra.trim(), 10) * 1000;
                    } else {
                      const when = Date.parse(ra);
                      if (!isNaN(when)) raMs = when - Date.now();
                    }
                    if (raMs > 0) delay = Math.min(raMs, 15000); // cap at 15s
                  }
                  await new Promise(r => setTimeout(r, delay));
                  continue;
                }
                return response; // give up this request, let caller see 429
              }

              // Any non-429 response (2xx, 4xx, 5xx) is treated as the
              // server actually responding — reset the breaker.
              cbRecordSuccess();
              return response;
            } catch (e) {
              lastErr = e;
              // R2: an abort is NOT an outage. If the caller aborted, hand
              // the error straight back (retrying with a dead signal is
              // pointless). If OUR timeout fired, treat it as a slow server:
              // one retry, no breaker penalty.
              if (e && e.name === 'AbortError') {
                if (callerAborted) throw e;
                lastErr = new Error('RPC request timed out after ' + (REQUEST_TIMEOUT_MS / 1000) + 's');
                lastErr.name = 'TimeoutError';
                if (attempt < MAX_RETRIES_NET) {
                  await new Promise(r => setTimeout(r, backoffDelay(attempt)));
                  continue;
                }
                throw lastErr;
              }
              // Network error / CORS block / DNS failure land here — these
              // are the genuine outages the circuit breaker is meant for.
              // (A 429 with stripped CORS headers also lands here as a bare
              // TypeError; the retry below covers that case too.)
              cbRecordFail();
              if (attempt < MAX_RETRIES_NET && !cbIsOpen()) {
                await new Promise(r => setTimeout(r, backoffDelay(attempt)));
                continue;
              }
              throw lastErr;
            } finally {
              clearTimeout(timer);
              if (callerSignal) callerSignal.removeEventListener('abort', onCallerAbort);
            }
          }
          throw lastErr || new Error('RPC request failed after retries');
        } finally {
          release();
        }
      };
    })();

    
    let allValidators = [];
    let allValidatorsFetchedAt = 0;   // ms timestamp; 0 = never fetched. Used by
                                       // the lookup tab to decide whether to do a
                                       // silent refresh before / after a search.
    let _searchRequestId = 0;          // monotonic counter; stale searches abort
    let _searchDebounce = null;        // debounce timer for the lookup input
    let validatorInfoCache = {};
    // Guarded: this is a top-level statement in the main script block, so an
    // unparseable value (partial write, extension, manual edit) used to throw
    // at script-eval time and leave the whole site as a dead shell.
    let myPortfolio = (function loadPortfolioSafe() {
      try {
        const raw = localStorage.getItem('x1Portfolio');
        const parsed = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(v => typeof v === 'string' && v.length > 0);
      } catch (e) {
        console.warn('[portfolio] localStorage x1Portfolio unreadable — starting empty', e);
        return [];
      }
    })();
    let rewardsHistory = {};
    let inflationRewardsCache = {}; // Cache for inflation rewards by vote account
    let currentEpochNumber = null;

    // Live epoch length (slots), refreshed whenever getEpochInfo is fetched.
    // Annualisation factor for per-epoch rewards (calculators, Stake Details,
    // Manage Validator, Delegator APR). An X1 epoch is 216,000 slots at a
    // MEASURED ~367 ms ≈ 22 h → ~397 epochs a year. It is not 365: the old
    // 400 ms "target slot" assumption under-stated every APY and annual
    // figure by ~8 % (fixed 2026-10-13; verified against the chain — epoch
    // 375 on 09-13, 408 on 10-13). The slot time is measured once an hour per
    // session by ensureMeasuredSlotMs() below (getRecentPerformanceSamples, 60
    // one-minute samples = the last hour) and cached in sessionStorage under
    // SLOT_TIME_CACHE_KEY; until then the last measured value below is the
    // fallback. One function, one number, site-wide: since 2026-11-18 (audit
    // #8) every countdown reads measuredSlotMs() too — the leader band, the
    // epoch bar, the skip monitor and the Slot Explorer used 420 / 400 ms
    // constants, which overstated "next leader slot in…" by ~15 %.
    let currentSlotsInEpoch = null;
    const EPOCH_CALC_SLOT_MS = 368;                 // fallback: measured 2026-10-13 (366 on 2026-11-18)
    const SLOT_TIME_CACHE_KEY = 'x1SlotTimeCache';  // { ts, data: seconds }
    const SLOT_TIME_MAX_AGE_MS = 3600000;
    let _slotMsMem = null, _slotMsMemAt = 0;        // in-memory copy, for browsers without sessionStorage
    let _slotMeasurePromise = null, _slotMeasureFailedAt = 0;
    function measuredSlotMs() {
      const s = SessionCache.get(SLOT_TIME_CACHE_KEY, SLOT_TIME_MAX_AGE_MS);
      if (typeof s === 'number' && s > 0.1 && s < 2) return s * 1000;
      if (_slotMsMem && Date.now() - _slotMsMemAt < SLOT_TIME_MAX_AGE_MS) return _slotMsMem;
      return EPOCH_CALC_SLOT_MS;
    }
    // Resolves with the slot time in ms, measuring it first when no fresh value
    // is cached. Cheap to call often: one RPC call per hour per session, a
    // failed call is not repeated for 5 minutes, and concurrent callers share
    // one request. Called from setEpochBaseline() (every page load + the 90 s
    // epoch re-sync) and by js/apr.js.
    function ensureMeasuredSlotMs() {
      const s = SessionCache.get(SLOT_TIME_CACHE_KEY, SLOT_TIME_MAX_AGE_MS);
      if (typeof s === 'number' && s > 0.1 && s < 2) return Promise.resolve(s * 1000);
      if (_slotMsMem && Date.now() - _slotMsMemAt < SLOT_TIME_MAX_AGE_MS) return Promise.resolve(_slotMsMem);
      if (_slotMeasurePromise) return _slotMeasurePromise;
      if (Date.now() - _slotMeasureFailedAt < 300000) return Promise.resolve(measuredSlotMs());
      _slotMeasurePromise = (async () => {
        let ok = false;
        try {
          const samples = await rpcCall('getRecentPerformanceSamples', [60]);
          let secs = 0, slots = 0;
          for (const x of (samples || [])) { secs += x.samplePeriodSecs || 0; slots += x.numSlots || 0; }
          const sec = slots > 0 ? secs / slots : 0;
          if (sec > 0.1 && sec < 2) {
            SessionCache.set(SLOT_TIME_CACHE_KEY, sec);
            _slotMsMem = sec * 1000; _slotMsMemAt = Date.now();
            ok = true;
          }
        } catch (e) { /* keep the fallback */ }
        if (!ok) _slotMeasureFailedAt = Date.now();
        _slotMeasurePromise = null;
        return measuredSlotMs();
      })();
      return _slotMeasurePromise;
    }
    function epochsPerYear() {
      const slots = (currentSlotsInEpoch > 0) ? currentSlotsInEpoch : 216000;
      const yearMs = 365.25 * 24 * 60 * 60 * 1000;
      return yearMs / (slots * measuredSlotMs());
    }

    // BASE RATE (audit 2026-11-17 #9, 2026-11-18): what 1 XNT staked with a validator earns per
    // year before commission, in %. Stake Details, the staking / compound calculators and Manage
    // Validator used to derive it as  past rewards ÷ (today's self-stake + today's delegated stake ×
    // commission)  — wrong whenever the stake had moved inside the window, the same mistake the
    // Delegator APR had. It now comes from the credits data in the rewards ledger (js/apr.js:
    // network rate per vote credit × the credits the validator earned), which needs no stake.
    //   validatorBaseRatePct(vote, epochs) → % or null (no credits data: the caller keeps its own estimate)
    //   networkBaseRatePct()               → the median validator's rate; the old flat 8 % only as a last resort
    function validatorBaseRatePct(vote, epochs) {
      try {
        const r = typeof window.aprGross === 'function' ? window.aprGross(vote, epochs) : null;
        return (r != null && isFinite(r)) ? r : null;
      } catch (e) { return null; }
    }
    function networkBaseRatePct() {
      try {
        const r = typeof window.aprNetworkGross === 'function' ? window.aprNetworkGross() : null;
        return (r != null && isFinite(r) && r > 0) ? r : 8;
      } catch (e) { return 8; }
    }

    // Persistent cache for self-stake account pubkeys (survives page reloads and epoch transitions)
    const SELF_STAKE_SELECTIONS_KEY = 'x1SelfStakeSelections';
    
    function loadSelfStakeSelections() {
      try {
        return JSON.parse(localStorage.getItem(SELF_STAKE_SELECTIONS_KEY) || '{}');
      } catch (e) {
        return {};
      }
    }
    
    function saveSelfStakeSelections(selections) {
      try {
        localStorage.setItem(SELF_STAKE_SELECTIONS_KEY, JSON.stringify(selections));
      } catch (e) {
        console.warn('Could not save self-stake selections:', e);
      }
    }
    
    // Get user-selected self-stake pubkeys for a validator
    function getSelfStakeSelections(voteAccount) {
      const selections = loadSelfStakeSelections();
      return selections[voteAccount] || null;
    }
    
    // Save user-selected self-stake pubkeys for a validator.
    // explicit=true (default) records that the user has deliberately
    // classified — so an empty self set is honored as "no self-stake"
    // rather than falling back to auto-detection.
    function setSelfStakeSelections(voteAccount, pubkeys, explicit) {
      const selections = loadSelfStakeSelections();
      selections[voteAccount] = {
        pubkeys: pubkeys,
        explicit: explicit !== false,
        timestamp: Date.now()
      };
      saveSelfStakeSelections(selections);
    }

    // True when the user has deliberately classified this validator —
    // either they have self-stake accounts selected, or they explicitly
    // saved a classification (possibly with zero self-stake).
    function hasUserClassification(sel) {
      return !!(sel && sel.pubkeys && (sel.explicit || sel.pubkeys.length > 0));
    }

    // Tap-to-toggle for the Credit Pace tooltip on touch devices (where hover
    // doesn't fire). Only one stays open at a time; tapping outside closes it.
    function toggleCredTooltip(id) {
      const el = document.getElementById(id);
      if (!el) return;
      const wasOpen = el.classList.contains('show');
      document.querySelectorAll('.cred-tooltip.show').forEach(t => t.classList.remove('show'));
      if (wasOpen) return;

      el.classList.add('show');
      // Position as a fixed popover anchored above the badge (or below if there
      // isn't room above), clamped to the viewport — so the box is always fully
      // on-screen and self-contained, never spilling outside the card layout.
      const badge = el.parentElement;
      if (!badge) return;
      const r = badge.getBoundingClientRect();
      const tw = el.offsetWidth || 230;
      const th = el.offsetHeight || 0;
      let left = r.right - tw;                 // right-align to the badge
      left = Math.max(8, Math.min(left, window.innerWidth - tw - 8));
      let top = r.top - th - 8;                // above the badge by default
      if (top < 8) top = r.bottom + 8;         // not enough room above → below
      el.style.left = left + 'px';
      el.style.top = top + 'px';
    }
    if (!window._credTooltipOutsideBound) {
      window._credTooltipOutsideBound = true;
      document.addEventListener('click', function(e) {
        if (e.target.closest && e.target.closest('.cred-pct-badge')) return;
        document.querySelectorAll('.cred-tooltip.show').forEach(t => t.classList.remove('show'));
      });
    }

    // Legacy cache functions (for backwards compatibility)
    const SELF_STAKE_CACHE_KEY = 'x1SelfStakeAccounts';
    
    function loadSelfStakeCache() {
      try {
        return JSON.parse(localStorage.getItem(SELF_STAKE_CACHE_KEY) || '{}');
      } catch (e) {
        return {};
      }
    }
    
    function saveSelfStakeCache(cache) {
      try {
        localStorage.setItem(SELF_STAKE_CACHE_KEY, JSON.stringify(cache));
      } catch (e) {
        console.warn('Could not save self-stake cache:', e);
      }
    }
    
    // Save detected self-stake pubkeys for a validator
    function cacheSelfStakePubkeys(voteAccount, selfStakePubkeys, detectionMethod) {
      const cache = loadSelfStakeCache();
      cache[voteAccount] = {
        pubkeys: selfStakePubkeys,
        detectionMethod: detectionMethod,
        timestamp: Date.now(),
        epoch: currentEpochNumber
      };
      saveSelfStakeCache(cache);
    }
    
    // Get cached self-stake pubkeys for a validator
    function getCachedSelfStakePubkeys(voteAccount) {
      const cache = loadSelfStakeCache();
      const entry = cache[voteAccount];
      // Cache is valid for 7 days (stake relationships rarely change)
      if (entry && entry.timestamp > Date.now() - (7 * 24 * 60 * 60 * 1000)) {
        return entry;
      }
      return null;
    }

    // Fetch inflation rewards for a vote account across recent epochs
    // Short-lived getEpochInfo cache. Per-validator reward fetches each called
    // getEpochInfo independently — on a portfolio open that was N identical
    // round-trips. This dedupes them (and coalesces concurrent callers) so a
    // burst of reward fetches shares a single getEpochInfo round-trip.
    let _epochInfoData = null, _epochInfoTs = 0, _epochInfoPromise = null;
    async function getEpochInfoCached(maxAgeMs = 10000) {
      if (_epochInfoData && Date.now() - _epochInfoTs < maxAgeMs) return _epochInfoData;
      if (_epochInfoPromise) return _epochInfoPromise;
      _epochInfoPromise = rpcCall('getEpochInfo')
        .then(d => { _epochInfoData = d; _epochInfoTs = Date.now(); _epochInfoPromise = null; return d; })
        .catch(e => { _epochInfoPromise = null; throw e; });
      return _epochInfoPromise;
    }

    // ── STAKE ACTIVATION — client-side replacement for the removed getStakeActivation RPC ──
    // Agave 2.x (X1 4.0.x) no longer serves getStakeActivation, so the active / cooled split
    // of a stake account is computed here exactly like the stake program does it:
    // Delegation::stake_activating_and_deactivating over the StakeHistory sysvar. Only
    // rate × cluster effective stake may warm up or cool down per epoch, shared pro-rata by
    // everything (de)activating — so a stake deactivated in epoch N is often only PARTLY
    // withdrawable in N+1 (2026-10-29: 101 M XNT deactivating vs an 89.6 M cap → 88.4 %
    // cooled, the rest one epoch later). The old RPC's `inactive` = lamports − effective −
    // rent reserve, i.e. what Withdraw will actually accept today; mirrored by compute().
    const STAKE_HISTORY_SYSVAR = 'SysvarStakeHistory1111111111111111111111111';
    const STAKE_RATE_OLD = 0.25;   // before feature reduce_stake_warmup_cooldown
    const STAKE_RATE_NEW = 0.09;   // after it
    // Epoch the 9 % rate took effect. X1 mainnet activated the feature
    // (GvDsGDkH5gyzwpDhxNixx8vtx1kwYHH13RiNAPw27zXb) at slot 0 — verified 2026-10-29.
    const STAKE_NEW_RATE_ACTIVATION_EPOCH = 0;
    const STAKE_U64_MAX_STR = '18446744073709551615';
    function stakeWarmupCooldownRate(epoch) {
      return epoch < STAKE_NEW_RATE_ACTIVATION_EPOCH ? STAKE_RATE_OLD : STAKE_RATE_NEW;
    }

    // StakeHistory sysvar → Map(epoch → {effective, activating, deactivating}) in lamports.
    // One getAccountInfo (~60 KB), cached for the epoch it was read in (the sysvar only
    // changes at epoch boundaries); concurrent callers share the request.
    let _stakeHistory = null, _stakeHistoryEpoch = null, _stakeHistoryPromise = null;
    async function fetchStakeHistory(epoch) {
      if (_stakeHistory && _stakeHistoryEpoch === epoch) return _stakeHistory;
      if (_stakeHistoryPromise) return _stakeHistoryPromise;
      _stakeHistoryPromise = rpcCall('getAccountInfo', [STAKE_HISTORY_SYSVAR, { encoding: 'jsonParsed' }])
        .then(res => {
          const rows = res && res.value && res.value.data && res.value.data.parsed && res.value.data.parsed.info;
          if (!Array.isArray(rows)) throw new Error('stake history sysvar: unexpected shape');
          const map = new Map();
          rows.forEach(r => {
            const h = r.stakeHistory || {};
            map.set(Number(r.epoch), {
              effective: Number(h.effective) || 0,
              activating: Number(h.activating) || 0,
              deactivating: Number(h.deactivating) || 0
            });
          });
          _stakeHistory = map; _stakeHistoryEpoch = epoch; _stakeHistoryPromise = null;
          return map;
        })
        .catch(e => { _stakeHistoryPromise = null; throw e; });
      return _stakeHistoryPromise;
    }

    // Port of Delegation::stake_activating_and_deactivating (agave sdk/program/src/stake/state.rs).
    // `delegation` = the jsonParsed object {stake, activationEpoch, deactivationEpoch} (epochs are
    // strings; u64::MAX = never). Arithmetic is done in doubles exactly as the program does it
    // (u64 → f64, truncating back to u64), so the result matches the chain to the lamport.
    function stakeActivationStatus(delegation, targetEpoch, history) {
      const stake = Number(delegation.stake) || 0;
      const isBootstrap = String(delegation.activationEpoch) === STAKE_U64_MAX_STR;
      const actEpoch = isBootstrap ? Infinity : Number(delegation.activationEpoch);
      const deactRaw = delegation.deactivationEpoch;
      const deactEpoch = (deactRaw == null || String(deactRaw) === STAKE_U64_MAX_STR) ? Infinity : Number(deactRaw);
      const get = e => (history && history.get(e)) || null;
      const newly = (weight, prev, epoch) => Math.max(Math.floor(weight * (prev.effective * stakeWarmupCooldownRate(epoch))), 1);

      // 1. effective + activating (stake_and_activating)
      let effective, activating;
      if (isBootstrap) { effective = stake; activating = 0; }
      else if (actEpoch === deactEpoch) { effective = 0; activating = 0; }
      else if (targetEpoch === actEpoch) { effective = 0; activating = stake; }
      else if (targetEpoch < actEpoch) { effective = 0; activating = 0; }
      else {
        let prev = get(actEpoch);
        if (!prev) { effective = stake; activating = 0; }      // dropped out of history → fully effective
        else {
          let prevEpoch = actEpoch, cur = 0;
          for (;;) {
            const epoch = prevEpoch + 1;
            if (prev.activating === 0) break;
            cur += newly((stake - cur) / prev.activating, prev, epoch);
            if (cur >= stake) { cur = stake; break; }
            if (epoch >= targetEpoch || epoch >= deactEpoch) break;
            const next = get(epoch); if (!next) break;
            prevEpoch = epoch; prev = next;
          }
          effective = cur; activating = stake - cur;
        }
      }
      // 2. then deactivate
      if (targetEpoch < deactEpoch) return { effective, activating, deactivating: 0 };
      if (targetEpoch === deactEpoch) return { effective, activating: 0, deactivating: effective };
      let prev = get(deactEpoch);
      if (!prev) return { effective: 0, activating: 0, deactivating: 0 };   // dropped out of history → fully deactivated
      let prevEpoch = deactEpoch, cur = effective;
      for (;;) {
        const epoch = prevEpoch + 1;
        if (prev.deactivating === 0) break;
        cur = Math.max(cur - newly(cur / prev.deactivating, prev, epoch), 0);
        if (cur === 0 || epoch >= targetEpoch) break;
        const next = get(epoch); if (!next) break;
        prevEpoch = epoch; prev = next;
      }
      return { effective: cur, activating: 0, deactivating: cur };
    }

    // Same shape the old RPC returned: { state, active, inactive } (+ the raw status).
    // `parsedInfo` = account.data.parsed.info of a stake account, `lamports` its balance.
    function computeStakeActivation(parsedInfo, lamports, targetEpoch, history) {
      const delegation = parsedInfo && parsedInfo.stake && parsedInfo.stake.delegation;
      const reserve = Number(parsedInfo && parsedInfo.meta && parsedInfo.meta.rentExemptReserve) || 0;
      if (!delegation) return { state: 'inactive', active: 0, inactive: Math.max(0, lamports - reserve), effective: 0, activating: 0, deactivating: 0 };
      const s = stakeActivationStatus(delegation, targetEpoch, history);
      const state = s.deactivating > 0 ? 'deactivating' : s.activating > 0 ? 'activating' : s.effective > 0 ? 'active' : 'inactive';
      return { state, active: s.effective, inactive: Math.max(0, lamports - s.effective - reserve), effective: s.effective, activating: s.activating, deactivating: s.deactivating };
    }

    // Share of the cluster's deactivating stake that was released at the most recent epoch
    // boundary (1 = everything, 0.884 on 2026-10-29). The best single-number guess for the next
    // boundary — used by the cooldown projection when there is no observation yet.
    function lastClusterCooldownFraction(history) {
      const h = history || _stakeHistory;
      if (!h || h.size === 0) return null;
      const newest = Math.max(...h.keys());
      const row = h.get(newest);
      if (!row || row.deactivating <= 0) return 1;
      return Math.min(1, row.effective * stakeWarmupCooldownRate(newest + 1) / row.deactivating);
    }
    window.StakeActivation = {
      fetchHistory: fetchStakeHistory,
      status: stakeActivationStatus,
      compute: computeStakeActivation,
      rate: stakeWarmupCooldownRate,
      lastCooldownFraction: lastClusterCooldownFraction
    };

    async function fetchInflationRewards(voteAccount, numEpochs = 30) {
      // Check cache first - include numEpochs in cache key
      const cacheKey = `${voteAccount}-${numEpochs}`;
      const cached = inflationRewardsCache[cacheKey];
      if (cached && cached.timestamp > Date.now() - 300000) { // 5 min cache
        return cached.data;
      }
      
      try {
        // Epoch info — deduped/coalesced across concurrent reward fetches
        const epochInfo = await getEpochInfoCached();
        currentEpochNumber = epochInfo.epoch; currentSlotsInEpoch = epochInfo.slotsInEpoch;
        
        // Fetch all epochs (starting from currentEpoch - 1)
        const epochsToFetch = [];
        for (let i = 1; i <= Math.min(numEpochs, currentEpochNumber); i++) {
          epochsToFetch.push(currentEpochNumber - i);
        }
        
        // Batch requests to avoid overwhelming RPC (50 at a time)
        const batchSize = 50;
        const allRewards = [];
        
        for (let i = 0; i < epochsToFetch.length; i += batchSize) {
          const batch = epochsToFetch.slice(i, i + batchSize);
          
          const epochPromises = batch.map(async (epoch) => {
            try {
              const response = await fetch(RPC_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  jsonrpc: '2.0',
                  id: 1,
                  method: 'getInflationReward',
                  params: [[voteAccount], { epoch: epoch }]
                })
              });
              
              const data = await response.json();
              if (data.result && data.result[0]) {
                return {
                  epoch: epoch,
                  amount: data.result[0].amount,
                  postBalance: data.result[0].postBalance,
                  commission: data.result[0].commission
                };
              }
              return null;
            } catch (e) {
              console.warn(`Failed to fetch reward for epoch ${epoch}:`, e);
              return null;
            }
          });
          
          const batchResults = await Promise.all(epochPromises);
          allRewards.push(...batchResults.filter(r => r !== null));
        }
        
        // Sort by epoch descending (most recent first)
        allRewards.sort((a, b) => b.epoch - a.epoch);
        
        // Cache the results
        inflationRewardsCache[cacheKey] = {
          timestamp: Date.now(),
          data: allRewards
        };
        
        return allRewards;
      } catch (e) {
        console.error('Error fetching inflation rewards:', e);
        return [];
      }
    }

    // Get cached inflation rewards or empty array
    function getCachedInflationRewards(voteAccount) {
      const cached = inflationRewardsCache[voteAccount];
      return cached ? cached.data : [];
    }

    // ===========================================================
    // REWARDS LEDGER — data/rewards.json, written hourly by
    // scripts/build-rewards-ledger.js (see HANDOVER.md). Per vote
    // account: vote reward + self-stake reward for each of the last
    // ~36 completed epochs, lamports, aligned to doc.epochs.
    // fetchTotalValidatorRewards() reads this first and only asks the
    // RPC for epochs the ledger does not cover (normally none — at most
    // the newest epoch right after a boundary), which turns 60 RPC
    // round-trips per card into zero.
    // ===========================================================
    const RewardsLedger = (function () {
      const URL_ = 'data/rewards.json';
      const MAX_AGE_MS = 48 * 3600 * 1000;   // older → bot is broken, ignore it
      const REFRESH_MS = 10 * 60 * 1000;
      let doc = null, loadedAt = 0, promise = null, failedAt = 0;

      async function load() {
        if (doc && Date.now() - loadedAt < REFRESH_MS) return doc;
        if (promise) return promise;
        if (!doc && failedAt && Date.now() - failedAt < REFRESH_MS) return null; // don't hammer a 404
        promise = (async () => {
          try {
            // 5-minute cache-bust key, same convention as data/scores.json
            const r = await fetch(URL_ + '?t=' + Math.floor(Date.now() / 300000), { cache: 'no-cache' });
            if (!r.ok) throw new Error('HTTP ' + r.status);
            const d = await r.json();
            if (!d || d.v !== 1 || !Array.isArray(d.epochs) || !d.validators) throw new Error('unexpected shape');
            const gen = Date.parse(d.generatedAt);
            if (!gen || Date.now() - gen > MAX_AGE_MS) throw new Error('stale (' + d.generatedAt + ')');
            d._index = new Map(d.epochs.map((e, i) => [e, i]));
            doc = d; loadedAt = Date.now(); failedAt = 0;
            console.info('[ledger] rewards.json: epochs ' + d.epochs[0] + '..' + d.epochs[d.epochs.length - 1] +
              ', ' + Object.keys(d.validators).length + ' validators, generated ' + d.generatedAt);
          } catch (e) {
            console.warn('[ledger] unavailable (' + e.message + ') — rewards will come from live RPC');
            failedAt = Date.now();
          } finally { promise = null; }
          return doc; // previous copy (if any) survives a failed refresh
        })();
        return promise;
      }

      // Reward rows for the requested epochs, in the shape
      // fetchTotalValidatorRewards() returns. `self` is the ledger's
      // self-stake account list for the validator (null if unknown).
      function rows(voteAccount, epochs, commission) {
        const out = new Map();
        const e = doc && doc.validators[voteAccount];
        if (!e) return { rows: out, self: null };
        for (const ep of epochs) {
          const i = doc._index.get(ep);
          if (i === undefined) continue;
          const v = e.v ? e.v[i] : null;
          const sv = e.s ? e.s[i] : null;
          out.set(ep, { epoch: ep, amount: (v || 0) + (sv || 0), indexed: v != null, postBalance: 0, commission });
        }
        return { rows: out, self: Array.isArray(e.self) ? e.self : [] };
      }

      return { load, rows, get doc() { return doc; }, get generatedAt() { return doc ? doc.generatedAt : null; } };
    })();
    window.RewardsLedger = RewardsLedger;

    // Cache for total validator rewards (vote + self-stake)
    let totalRewardsCache = {};

    // Fetch TOTAL validator rewards (vote account commission + self-stake rewards)
    // for the last `numEpochs` completed epochs, newest first. Rows come from
    // the hourly rewards ledger (data/rewards.json) whenever it covers the
    // epoch; only uncovered epochs go to the RPC (fetchTotalValidatorRewardsLive).
    async function fetchTotalValidatorRewards(voteAccount, commission, numEpochs = 30) {
      // Check cache first
      const cacheKey = `${voteAccount}_total_${numEpochs}`;
      const cached = totalRewardsCache[cacheKey];
      if (cached && cached.timestamp > Date.now() - 300000) { // 5 min cache
        return cached.data;
      }

      try {
        // Epoch info — deduped/coalesced across concurrent reward fetches. In snapshot mode
        // (RPC outage, see "RPC OUTAGE") it is the epoch the hourly files were built in: this
        // function then reads the ledger only.
        const epochInfo = (isSnapshotMode() && window.rpcOutage.epoch != null)
          ? { epoch: window.rpcOutage.epoch, slotsInEpoch: currentSlotsInEpoch || 216000 }
          : await getEpochInfoCached();
        currentEpochNumber = epochInfo.epoch; currentSlotsInEpoch = epochInfo.slotsInEpoch;

        // Start from currentEpoch - 1 to exclude the current incomplete epoch
        const epochsToFetch = [];
        for (let i = 1; i <= Math.min(numEpochs, currentEpochNumber); i++) {
          epochsToFetch.push(currentEpochNumber - i);
        }

        // Ledger first — unless this visitor hand-classified the validator's
        // self-stake accounts (the ledger only knows withdrawer matching).
        let ledgerRows = new Map(), knownSelf = null;
        const userSel = typeof getSelfStakeSelections === 'function' ? getSelfStakeSelections(voteAccount) : null;
        await RewardsLedger.load();   // always: its credits data also feeds the base rate (validatorBaseRatePct)
        if (!hasUserClassification(userSel)) {
          const got = RewardsLedger.rows(voteAccount, epochsToFetch, commission);
          ledgerRows = got.rows; knownSelf = got.self;
        }

        // Whatever the ledger lacks goes to the RPC: normally nothing, the
        // newest epoch right after a boundary, or everything when the ledger
        // is unavailable. A cell the bot saw as un-indexed in one of the two
        // newest epochs is re-checked live too (RPC may have caught up since).
        // In snapshot mode (RPC outage) nothing goes to the RPC: the ledger rows are all there is.
        const missing = isSnapshotMode() ? [] : epochsToFetch.filter(ep => {
          const r = ledgerRows.get(ep);
          return !r || (!r.indexed && ep >= currentEpochNumber - 2);
        });
        const liveRows = missing.length
          ? await fetchTotalValidatorRewardsLive(voteAccount, commission, missing, knownSelf)
          : [];

        const byEpoch = new Map(ledgerRows);
        for (const r of liveRows) byEpoch.set(r.epoch, r);
        const rewards = Array.from(byEpoch.values()).sort((a, b) => b.epoch - a.epoch);

        // Cache only if the most recent epoch has real indexed data.
        // Caching a not-yet-indexed result would poison the cache for 5 minutes
        // and force users to see stale zeros.
        if (rewards.length > 0 && rewards[0].indexed) {
          totalRewardsCache[cacheKey] = { timestamp: Date.now(), data: rewards };
        }
        if (ledgerRows.size) {
          console.log(`[ledger] ${voteAccount.slice(0,8)}...: ${ledgerRows.size} epochs from ledger, ${missing.length} live`);
        }
        return rewards;
      } catch (e) {
        console.error('Error fetching total validator rewards:', e);
        // Fallback to just vote account rewards
        return fetchInflationRewards(voteAccount, numEpochs);
      }
    }

    // Live RPC path: one getInflationReward per epoch for the vote account,
    // plus one per epoch for its self-stake accounts. `knownSelfAccounts`
    // (from the ledger) skips the getAccountInfo + getProgramAccounts
    // discovery. Returns rows for `epochsToFetch` only; never caches.
    async function fetchTotalValidatorRewardsLive(voteAccount, commission, epochsToFetch, knownSelfAccounts) {
      try {
        let selfStakeAccounts = [];

        // Step 1: Fetch vote account rewards (commission) in parallel
        const voteRewardsPromises = epochsToFetch.map(async (epoch) => {
          try {
            const response = await fetch(RPC_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                jsonrpc: '2.0',
                id: 1,
                method: 'getInflationReward',
                params: [[voteAccount], { epoch: epoch }]
              })
            });
            const data = await response.json();
            // Distinguish "indexed with real value" vs "not indexed yet by RPC".
            // A non-null amount (including 0) means the epoch is indexed.
            if (data.result && data.result[0] && data.result[0].amount != null) {
              return { epoch, amount: data.result[0].amount, indexed: true };
            }
            // null result, missing entry, or null amount = RPC hasn't indexed this epoch yet
            return { epoch, amount: 0, indexed: false };
          } catch (e) {
            return { epoch, amount: 0, indexed: false };
          }
        });

        // Step 2: Fetch vote account info to get authorizedWithdrawer
        // (steps 2–4 are skipped when the ledger already knows the self-stake list)
        let voteAccountWithdrawer = null;
        let stakeData = { result: [] };
        if (Array.isArray(knownSelfAccounts)) {
          selfStakeAccounts = knownSelfAccounts;
        } else try {
          const voteAcctResponse = await fetch(RPC_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: 1,
              method: 'getAccountInfo',
              params: [voteAccount, { encoding: 'jsonParsed' }]
            })
          });
          const voteAcctData = await voteAcctResponse.json();
          if (voteAcctData.result?.value?.data?.parsed?.info) {
            voteAccountWithdrawer = voteAcctData.result.value.data.parsed.info.authorizedWithdrawer;
          }
        } catch (e) {
          console.warn('Could not fetch vote account withdrawer:', e);
        }

        // Step 3: Fetch stake accounts delegated to this validator
        if (!Array.isArray(knownSelfAccounts)) {
        const stakeResponse = await fetch(RPC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getProgramAccounts',
            params: [
              'Stake11111111111111111111111111111111111111',
              {
                encoding: 'jsonParsed',
                filters: [{ memcmp: { offset: 124, bytes: voteAccount } }]
              }
            ]
          })
        });
        stakeData = await stakeResponse.json();
        }

        // Wait for vote rewards
        const voteRewardsResults = await Promise.all(voteRewardsPromises);
        
        // Build vote rewards map by epoch, preserving indexed status
        const rewardsByEpoch = {};
        voteRewardsResults.forEach(r => {
          rewardsByEpoch[r.epoch] = { amount: r.amount, indexed: r.indexed };
        });

        // Step 4: Identify self-stake accounts using WITHDRAWER MATCHING
        // (same method as stake breakdown - much more accurate than reward rate analysis)
        if (Array.isArray(knownSelfAccounts)) {
          // already set from the ledger
        } else if (stakeData.result && stakeData.result.length > 0 && voteAccountWithdrawer) {
          // Check for user selections first
          const userSelections = typeof getSelfStakeSelections === 'function' ? getSelfStakeSelections(voteAccount) : null;
          
          if (hasUserClassification(userSelections)) {
            // Use user-selected self-stake accounts
            selfStakeAccounts = userSelections.pubkeys;
            console.log(`[${voteAccount.slice(0,8)}] Using ${selfStakeAccounts.length} user-selected self-stake accounts`);
          } else {
            // Match stake account withdrawers against vote account withdrawer
            for (const acc of stakeData.result) {
              const stakeInfo = acc.account.data.parsed?.info;
              const stakeWithdrawer = stakeInfo?.meta?.authorized?.withdrawer;
              
              if (stakeWithdrawer === voteAccountWithdrawer) {
                selfStakeAccounts.push(acc.pubkey);
              }
            }
            console.log(`[${voteAccount.slice(0,8)}] Found ${selfStakeAccounts.length} self-stake accounts out of ${stakeData.result.length} total delegated (vote withdrawer: ${voteAccountWithdrawer?.slice(0,8)})`);
          }
        } else {
          console.log(`[${voteAccount.slice(0,8)}] No stake accounts or no withdrawer - stakeData: ${stakeData.result?.length || 0}, withdrawer: ${voteAccountWithdrawer?.slice(0,8) || 'null'}`);
        }

        // Step 5: If we have self-stake accounts, fetch their rewards for all epochs
        if (selfStakeAccounts.length > 0) {
          // Batch epochs to avoid too many parallel requests
          const batchSize = 50;
          
          for (let i = 0; i < epochsToFetch.length; i += batchSize) {
            const batchEpochs = epochsToFetch.slice(i, i + batchSize);
            
            const selfStakePromises = batchEpochs.map(async (epoch) => {
              try {
                const response = await fetch(RPC_URL, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: 1,
                    method: 'getInflationReward',
                    params: [selfStakeAccounts, { epoch: epoch }]
                  })
                });
                const data = await response.json();
                if (data.result) {
                  // Sum up all self-stake rewards for this epoch
                  let totalSelfStakeReward = 0;
                  data.result.forEach(r => {
                    if (r && r.amount) totalSelfStakeReward += r.amount;
                  });
                  return { epoch, amount: totalSelfStakeReward };
                }
                return { epoch, amount: 0 };
              } catch (e) {
                return { epoch, amount: 0 };
              }
            });

            const selfStakeResults = await Promise.all(selfStakePromises);
            
            // Add self-stake rewards to vote rewards
            selfStakeResults.forEach(r => {
              if (rewardsByEpoch[r.epoch] !== undefined) {
                rewardsByEpoch[r.epoch].amount += r.amount;
              } else {
                // Shouldn't normally happen (vote rewards populated all epochs first),
                // but handle gracefully
                rewardsByEpoch[r.epoch] = { amount: r.amount, indexed: true };
              }
            });
          }
        }

        // Step 6: Build final rewards array (sorted descending - most recent first)
        const rewards = Object.entries(rewardsByEpoch)
          .map(([epoch, v]) => ({
            epoch: parseInt(epoch),
            amount: v.amount,
            indexed: v.indexed,
            postBalance: 0,
            commission: commission
          }))
          .sort((a, b) => b.epoch - a.epoch);

        console.log(`Live rewards for ${voteAccount.slice(0,8)}...: vote + ${selfStakeAccounts.length} self-stake accounts, ${rewards.length} epochs`);
        return rewards;
      } catch (e) {
        console.error('Error fetching live validator rewards:', e);
        return [];
      }
    }

    function formatNumber(num, decimals = 2) {
      if (num === null || num === undefined || isNaN(num)) return '0.00';
      return parseFloat(num).toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      });
    }

    function copyToClipboard(text, buttonEl) {
      navigator.clipboard.writeText(text).then(() => {
        // Visual feedback
        if (buttonEl) {
          buttonEl.classList.add('copied');
          const originalTitle = buttonEl.title;
          buttonEl.title = 'Copied!';
          
          // Change icon to checkmark temporarily
          const originalSvg = buttonEl.innerHTML;
          buttonEl.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>`;
          
          setTimeout(() => {
            buttonEl.classList.remove('copied');
            buttonEl.title = originalTitle;
            buttonEl.innerHTML = originalSvg;
          }, 1500);
        }
      }).catch(err => {
        console.error('Failed to copy:', err);
      });
    }

    // Generate a copy button HTML
    function getCopyButtonHtml(address) {
      return `<button class="copy-address-btn" data-action="copy-address" data-vote="${escHtml(address)}" title="Copy address">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
        </svg>
      </button>`;
    }

    function formatCompact(num) {
      if (num >= 1e9) return (num / 1e9).toFixed(2) + 'B';
      if (num >= 1e6) return (num / 1e6).toFixed(2) + 'M';
      if (num >= 1e3) return (num / 1e3).toFixed(1) + 'K';
      return num.toFixed(0);
    }

    function formatStake(lamports) {
      const xnt = lamports / 1e9;
      if (xnt >= 1e6) return (xnt / 1e6).toFixed(2) + 'M';
      if (xnt >= 1e3) return (xnt / 1e3).toFixed(1) + 'K';
      return xnt.toFixed(0);
    }
    
    // Format XNT values compactly for display (input is already in XNT, not lamports)
    function formatXntCompact(xnt) {
      if (xnt === null || xnt === undefined || isNaN(xnt)) return '0';
      if (xnt >= 1e6) return (xnt / 1e6).toFixed(2) + 'M';
      if (xnt >= 1e3) return formatNumber(xnt, 1);
      return formatNumber(xnt, 2);
    }

    // Amount-input helpers. A MAX button must never fill a number the chain will refuse:
    // toFixed(4) rounds to nearest, so a limit like 1,774.532777416 became "1774.5328" — 22,584
    // lamports over the real limit — and the site's own "exceeds available" check (or the stake
    // program) then rejected it (2026-10-29, OWL). xntInputFloor4 rounds DOWN to 4 dp;
    // clampToLimitLamports forgives a typed amount that is within one display unit (0.0001 XNT)
    // above the limit — e.g. the 4-dp figure shown on the "Available" line — by using the limit.
    function xntInputFloor4(lamports) {
      return (Math.floor(Math.max(0, lamports) / 1e5) / 1e4).toFixed(4);
    }
    function clampToLimitLamports(amountLamports, limitLamports) {
      if (amountLamports > limitLamports && amountLamports - limitLamports < 100000) return limitLamports;
      return amountLamports;
    }

    // Rent-exempt minimum for an account of `space` bytes, in lamports (audit
    // 2026-11-17 #5 / #18). Asked from the RPC once per size per page load. If
    // that call fails: the cluster's standard rent formula, (128 + space) bytes
    // × 3,480 lamports per byte-year × 2 years, which matched the RPC for every
    // size checked on 2026-11-18 (0 → 890,880 · 200 → 2,282,880 · 643 →
    // 5,366,160 · 3,762 → 27,074,400). Use this instead of a hard-coded amount.
    const _rentExemptCache = {};
    function rentExemptFormulaLamports(space) { return (128 + Number(space)) * 6960; }
    async function fetchRentExemptLamports(space) {
      space = Number(space);
      if (!Number.isInteger(space) || space < 0) throw new Error('fetchRentExemptLamports: bad account size');
      if (_rentExemptCache[space]) return _rentExemptCache[space];
      try {
        const r = await rpcCall('getMinimumBalanceForRentExemption', [space]);
        if (Number.isFinite(r) && r > 0) { _rentExemptCache[space] = r; return r; }
      } catch (e) {
        console.warn('getMinimumBalanceForRentExemption(' + space + ') failed, using the rent formula:', e);
      }
      return rentExemptFormulaLamports(space);   // not cached, so the next call asks the RPC again
    }

    // Stake accounts (2026-12-05, audit #18 — they had 2,282,880 hard-coded in seven places).
    // A NEW stake account (Create Stake, the split destination) needs the current rent for its
    // 200 bytes. An EXISTING one keeps back what was recorded in it when it was initialised,
    // meta.rentExemptReserve — that is the figure the stake program checks on Withdraw and Split,
    // so the site uses it for anything about an existing account.
    const STAKE_ACCOUNT_SPACE = 200;
    // Synchronous read for MAX buttons and summaries: the RPC's answer once
    // fetchRentExemptLamports(STAKE_ACCOUNT_SPACE) has run (the Create Stake and Split modals ask
    // when they open, the confirm functions ask again), else the formula above (equal today).
    function stakeAccountRentLamports() {
      return _rentExemptCache[STAKE_ACCOUNT_SPACE] || rentExemptFormulaLamports(STAKE_ACCOUNT_SPACE);
    }
    // `stake` = a record from fetchStakeAccounts (js/manage.js): its parsed info is in `.data`.
    function stakeReserveLamports(stake) {
      const meta = stake && stake.data && stake.data.meta;
      const r = Number(meta && meta.rentExemptReserve);
      return Number.isFinite(r) && r > 0 ? r : stakeAccountRentLamports();
    }

    function lamportsToXNT(lamports) {
      return lamports / 1e9;
    }

    // Version strings: js/version.js (shared with the bots). A page whose index.html is still the
    // cached one from before that file existed (GitHub Pages: 10 minutes) gets it from here.
    if (typeof X1Version === 'undefined') document.write('<script src="js/version.js"><\/script>');
    function compareVersions(a, b) { return X1Version.compare(a, b); }

    // Check if a version is outdated compared to the latest
    function isVersionOutdated(version) {
      if (!version || !window.latestValidatorVersion) return false;
      return compareVersions(version, window.latestValidatorVersion) < 0;
    }

    // Highest final version run by >= MIN_NODES gossip nodes (ignores one-off test
    // builds and pre-releases such as 4.2.0-rc.1). `serverHint` is scores.json's latestVersion, computed the same
    // way an hour ago on the Action — use it if it is newer than what this
    // browser can see (e.g. a partial getClusterNodes response).
    function computeLatestVersion(versionMap, serverHint) {
      const MIN_NODES = 3;
      const versions = Object.values(versionMap || {});
      let latest = X1Version.latest(versions, MIN_NODES);
      const hint = X1Version.parse(serverHint);
      if (hint && !hint.pre && (!latest || compareVersions(hint.base, latest) > 0)) latest = hint.base;
      // Last resort: the most common (final) version among peers.
      if (!latest) {
        const counts = {};
        versions.forEach(v => { const p = X1Version.parse(v); if (p && !p.pre) counts[p.base] = (counts[p.base] || 0) + 1; });
        const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
        latest = top ? top[0] : null;
      }
      return latest;
    }

    // { latest, totalNodes, totalStake, rows: [{version, nodes, validators, stake, stakePct, behind}] }
    function buildVersionStats(validators, clusterNodes, latest) {
      const byVer = {};
      let totalStake = 0;
      (validators || []).forEach(v => {
        const ver = v.version || 'unknown';
        const row = byVer[ver] || (byVer[ver] = { version: ver, nodes: 0, validators: 0, stake: 0, delinquent: 0 });
        row.validators++;
        row.stake += Number(v.activatedStake) || 0;
        if (v.delinquent) row.delinquent++;
        totalStake += Number(v.activatedStake) || 0;
      });
      // gossip nodes (includes RPC/non-voting nodes) — informational count
      (clusterNodes || []).forEach(n => {
        const ver = n.version || 'unknown';
        const row = byVer[ver] || (byVer[ver] = { version: ver, nodes: 0, validators: 0, stake: 0, delinquent: 0 });
        row.nodes++;
      });
      const rows = Object.values(byVer).map(r => ({
        ...r,
        stakePct: totalStake ? (r.stake / totalStake) * 100 : 0,
        behind: r.version !== 'unknown' && latest ? compareVersions(r.version, latest) < 0 : null,
        ahead:  r.version !== 'unknown' && latest ? compareVersions(r.version, latest) > 0 : null,
        isLatest: r.version !== 'unknown' && !!latest && compareVersions(r.version, latest) === 0,
      })).sort((a, b) => b.stake - a.stake || b.validators - a.validators);
      // Several rows can be on the latest version (4.2.1 and a suffixed build of it).
      const onLatest = rows.filter(r => r.isLatest);
      return {
        latest,
        generatedAt: Date.now(),
        totalStake,
        totalValidators: (validators || []).length,
        totalNodes: (clusterNodes || []).length,
        latestStakePct: onLatest.reduce((s, r) => s + r.stakePct, 0),
        latestValidators: onLatest.reduce((s, r) => s + r.validators, 0),
        behindValidators: rows.filter(r => r.behind).reduce((s, r) => s + r.validators, 0),
        behindStakePct: rows.filter(r => r.behind).reduce((s, r) => s + r.stakePct, 0),
        rows,
      };
    }

    // Network tab strip: stake-weighted adoption bar + legend.
    function renderVersionStrip() {
      const el = document.getElementById('verStrip');
      const vs = window.versionStats;
      if (!el || !vs || !vs.rows.length) return;
      const palette = ['var(--success)', 'var(--accent-cyan)', 'var(--warning)', 'var(--danger)', '#a78bfa', '#f472b6', '#94a3b8'];
      const shown = vs.rows.filter(r => r.stakePct >= 0.05 || r.validators >= 3).slice(0, 7);
      const other = vs.rows.filter(r => !shown.includes(r));
      const otherStake = other.reduce((s, r) => s + r.stakePct, 0), otherVals = other.reduce((s, r) => s + r.validators, 0);
      const colorFor = (r, i) => r.isLatest ? 'var(--success)' : (r.ahead ? '#a78bfa' : (r.version === 'unknown' ? '#94a3b8' : palette[Math.min(i + 2, palette.length - 1)]));
      const segs = shown.map((r, i) => `<div class="ver-seg" style="width:${Math.max(r.stakePct, 0.4)}%;background:${colorFor(r, i)}" title="v${escHtml(r.version)} · ${r.validators} validators · ${r.stakePct.toFixed(1)}% of stake"></div>`).join('')
        + (otherVals ? `<div class="ver-seg" style="width:${Math.max(otherStake, 0.4)}%;background:#475569" title="${otherVals} others · ${otherStake.toFixed(1)}% of stake"></div>` : '');
      const legend = shown.map((r, i) => `<span class="ver-leg"><i style="background:${colorFor(r, i)}"></i>v${escHtml(r.version)}${r.isLatest ? ' <b>latest</b>' : (r.ahead ? ' <em>pre-release</em>' : '')} <span class="ver-leg-n">${r.validators} · ${r.stakePct.toFixed(1)}%</span></span>`).join('')
        + (otherVals ? `<span class="ver-leg"><i style="background:#475569"></i>${other.length} other${other.length === 1 ? '' : 's'} <span class="ver-leg-n">${otherVals} · ${otherStake.toFixed(1)}%</span></span>` : '');
      const minDeleg = (window.delegationConfig && window.delegationConfig.minValidatorVersion) || null;
      el.innerHTML = `
        <div class="ver-strip-head">
          <span class="ver-strip-label">Client versions · Tachyon</span>
          <span class="ver-strip-summary">
            <b>v${escHtml(vs.latest || '?')}</b> latest in use ·
            <span class="${vs.behindValidators ? 'ver-behind' : ''}">${vs.behindValidators} validator${vs.behindValidators === 1 ? '' : 's'} behind (${vs.behindStakePct.toFixed(1)}% of stake)</span>
            ${minDeleg ? ` · delegation minimum <b>v${escHtml(minDeleg)}</b>` : ''}
          </span>
        </div>
        <div class="ver-bar" role="img" aria-label="Share of stake by client version">${segs}</div>
        <div class="ver-legend">${legend}</div>`;
      el.hidden = false;
    }
    
    // Get version status with gradient scoring
    function getVersionStatus(version) {
      if (!version) {
        return { score: 50, details: 'Unknown version' };
      }
      
      if (!window.latestValidatorVersion) {
        return { score: 75, details: `v${version}` };
      }
      
      const comparison = compareVersions(version, window.latestValidatorVersion);
      
      if (comparison >= 0) {
        // Latest or newer
        return { score: 100, details: `v${version} ✓` };
      }
      
      // Calculate how many minor versions behind
      const cur = X1Version.parse(version), top = X1Version.parse(window.latestValidatorVersion);
      const currentParts = cur ? [cur.major, cur.minor] : [0, 0];
      const latestParts = top ? [top.major, top.minor] : [0, 0];
      
      // Major version difference is critical
      if (currentParts[0] < latestParts[0]) {
        const majorDiff = latestParts[0] - currentParts[0];
        if (majorDiff >= 2) {
          return { score: 20, details: `v${version} (very outdated)` };
        }
        return { score: 40, details: `v${version} (major behind)` };
      }
      
      // Minor version difference
      const minorDiff = (latestParts[1] || 0) - (currentParts[1] || 0);
      
      if (minorDiff <= 1) {
        return { score: 85, details: `v${version} (1 behind)` };
      } else if (minorDiff <= 2) {
        return { score: 60, details: `v${version} (2 behind)` };
      } else {
        return { score: 30, details: `v${version} (3+ behind)` };
      }
    }

    async function rpcCall(method, params = []) {
      const response = await fetch(RPC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: method,
          params: params
        })
      });
      const data = await response.json();
      if (data.error) throw new Error(data.error.message);
      return data.result;
    }

    // Fetch which of the given ABSOLUTE leader slots actually had blocks
    // produced. Used by both the Slot Explorer modal and the Network Live
    // "My Validators" timeline so they show identical chronological data.
    // Returns a Promise<Set<absoluteSlot>> of slots where getBlock returned
    // a result, or null if every chunk failed (caller should fall back to
    // a non-chronological display).
    async function fetchProducedSlots(absoluteLeaderSlots) {
      if (!absoluteLeaderSlots || absoluteLeaderSlots.length === 0) return new Set();
      const CHUNK = 50;
      const producedSet = new Set();
      let anyChunkOk = false;
      for (let off = 0; off < absoluteLeaderSlots.length; off += CHUNK) {
        const chunk = absoluteLeaderSlots.slice(off, off + CHUNK);
        const batchBody = chunk.map((absSlot, i) => ({
          jsonrpc: '2.0', id: i,
          method: 'getBlock',
          params: [absSlot, { transactionDetails: 'none', rewards: false, maxSupportedTransactionVersion: 1 }]
        }));
        try {
          const batchResp = await fetch(RPC_URL, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(batchBody)
          }).then(r => r.json());
          if (!Array.isArray(batchResp)) continue;
          anyChunkOk = true;
          for (const resp of batchResp) {
            if (typeof resp.id !== 'number') continue;
            const absSlot = chunk[resp.id];
            if (absSlot === undefined) continue;
            if (resp.result) producedSet.add(absSlot);
          }
        } catch (e) {
          console.warn('[fetchProducedSlots] chunk failed', { off, len: chunk.length, err: e });
        }
      }
      return anyChunkOk ? producedSet : null;
    }

    // Fetch rewards history from tracker API
    async function fetchRewardsHistory() {
      if (!REWARDS_API_URL) return null;
      
      try {
        const response = await fetch(`${REWARDS_API_URL}/api/validators`);
        const data = await response.json();
        if (data.success) {
          rewardsHistory = data.validators;
          return data;
        }
      } catch (err) {
        console.warn('Could not fetch rewards history:', err.message);
      }
      return null;
    }

    // Get rewards history for a specific validator
    function getValidatorRewardsHistory(voteAccount) {
      if (rewardsHistory[voteAccount]) {
        return rewardsHistory[voteAccount].history || [];
      }
      return [];
    }

    // Fetch validator identity name from config account
    async function fetchValidatorIdentities() {
      const cached = SessionCache.get(IDENTITIES_CACHE_KEY, IDENTITIES_CACHE_MS);
      if (cached) return cached;
      try {
        // Fetch validator info accounts from config program
        const configProgramId = 'Config1111111111111111111111111111111111111';
        const accounts = await rpcCall('getProgramAccounts', [
          configProgramId,
          {
            encoding: 'jsonParsed',
            filters: [{ dataSize: 643 }] // Validator info account size
          }
        ]);

        const identities = {};
        
        for (const account of accounts) {
          try {
            const data = account.account.data;
            if (data.parsed && data.parsed.info) {
              const info = data.parsed.info;
              if (info.configData && info.keys) {
                const identityKey = info.keys.find(k => k.signer);
                if (identityKey && info.configData.name) {
                  const cfg = info.configData;
                  
                  // Try direct icon URL fields first
                  let iconUrl = cfg.iconUrl || 
                                cfg.icon_url || 
                                cfg.iconURL ||
                                cfg.icon ||
                                cfg.image ||
                                cfg.logo || '';
                  
                  // Check for keybase username
                  const keybase = cfg.keybaseUsername || 
                                  cfg.keybase || '';
                  if (!iconUrl && keybase) {
                    iconUrl = `https://keybase.io/${keybase}/picture`;
                  }
                  
                  // Parse details field - it may contain JSON with image URL
                  if (!iconUrl && cfg.details) {
                    try {
                      // Details might be a JSON string
                      const detailsObj = typeof cfg.details === 'string' 
                        ? JSON.parse(cfg.details) 
                        : cfg.details;
                      iconUrl = detailsObj.image || 
                                detailsObj.icon || 
                                detailsObj.logo || 
                                detailsObj.iconUrl || 
                                detailsObj.avatar || '';
                    } catch (e) {
                      // Details is not valid JSON, ignore
                    }
                  }
                  
                  identities[identityKey.pubkey] = {
                    name: cfg.name,
                    website: cfg.website || '',
                    details: cfg.details || '',
                    iconUrl: iconUrl
                  };
                }
              }
            }
          } catch (e) {
            // Skip malformed accounts
          }
        }
        
        if (Object.keys(identities).length) SessionCache.set(IDENTITIES_CACHE_KEY, identities);
        return identities;
      } catch (err) {
        console.error('Failed to fetch validator identities:', err);
        return {};
      }
    }

    // getSupply is slow on the public RPC and only moves by inflation; keep
    // the total for an hour per tab. Only the field the site reads is stored.
    async function fetchSupplyCached() {
      const cached = SessionCache.get(SUPPLY_CACHE_KEY, SUPPLY_CACHE_MS);
      if (cached && cached.value && cached.value.total) return cached;
      const supply = await rpcCall('getSupply');
      if (supply && supply.value && supply.value.total) SessionCache.set(SUPPLY_CACHE_KEY, { value: { total: supply.value.total } });
      return supply;
    }

    // ───────────────────────────────────────────────────────────────────
    // RPC OUTAGE → SNAPSHOT MODE (audit 2026-11-17 #12, 2026-11-18)
    //
    // The site has one live source, rpc.mainnet.x1.xyz (the X1 docs list no other mainnet endpoint,
    // and validators' own RPC ports are plain http, which a browser refuses on an https page). When
    // it did not answer, allValidators stayed empty: Lookup said "still loading" for ever, My Data
    // Center and the leaderboards were blank, and nothing told the visitor why.
    //
    // Now, when loadNetworkStats() fails:
    //   • no validator list yet  → the list is built from the hourly snapshot the site publishes
    //     anyway (data/terminal.json: vote / identity key, name, version, commission, stake,
    //     delinquent; per-epoch vote credits from data/rewards.json when it is loaded). Scores come
    //     from data/scores.json as always. Fields only the RPC knows (vote-account balance, current
    //     skip rate, icon, website, lifetime credits) are shown as "—", never as 0.
    //   • a live list is already there (a refresh failed) → it stays; it is newer than the snapshot.
    // Either way a banner says what the visitor is looking at, loadNetworkStats() is retried every
    // RPC_OUTAGE_RETRY_MS, and the first success clears the state (snapshot case: the banner offers
    // a reload, because cards already on screen were drawn from the snapshot).
    //   window.rpcOutage = null | { since, mode: 'snapshot' | 'live-kept' | 'none', slow, snapshotAt, epoch, liveAt }
    // The same happens when the RPC hangs: no list at all after SNAPSHOT_AFTER_MS → the snapshot,
    // with "has not answered yet" in the banner, while the request keeps running.
    // In snapshot mode getValidatorInfo() makes no RPC call at all.
    // ───────────────────────────────────────────────────────────────────
    const RPC_OUTAGE_RETRY_MS = 45 * 1000;                 // the circuit breaker pauses for 30 s
    // The RPC can also hang instead of failing (a request times out after 20 s and is retried once):
    // with no validator list at all after this long, the snapshot is shown for the time being.
    const SNAPSHOT_AFTER_MS = 12 * 1000;
    const SNAPSHOT_FALLBACK_URL = 'data/terminal.json';
    const SNAPSHOT_FALLBACK_MAX_AGE_MS = 7 * 24 * 3600000; // older than a week: better nothing than this
    const SNAPSHOT_MIN_VALIDATORS = 50;
    window.rpcOutage = null;
    let _rpcOutageTimer = null, _liveListAt = 0, _rpcRecoveredFromSnapshot = false;

    function isSnapshotMode() { return !!(window.rpcOutage && window.rpcOutage.mode === 'snapshot'); }

    // allValidators from the hourly snapshot. Returns { at: the snapshot's generatedAt, epoch }, or null
    // when a live list arrived in the meantime; throws if the snapshot is unusable.
    async function loadValidatorsFromSnapshot() {
      const res = await fetch(`${SNAPSHOT_FALLBACK_URL}?t=${Math.floor(Date.now() / 300000)}`);
      if (!res.ok) throw new Error('snapshot HTTP ' + res.status);
      const doc = await res.json();
      const at = Date.parse(doc && doc.generatedAt);
      if (!doc || doc.version !== 1 || !Array.isArray(doc.validatorFields) || !Array.isArray(doc.validators) || !at) throw new Error('snapshot has an unexpected format');
      if (Date.now() - at > SNAPSHOT_FALLBACK_MAX_AGE_MS) throw new Error('snapshot is older than a week');
      const col = Object.fromEntries(doc.validatorFields.map((f, i) => [f, i]));
      for (const f of ['votePubkey', 'nodePubkey', 'name', 'commission', 'activatedStake', 'delinquent']) if (col[f] === undefined) throw new Error('snapshot lacks ' + f);
      // Per-epoch vote credits from the rewards ledger, in getVoteAccounts' shape
      // [epoch, cumulative, previous cumulative]; the cumulative base is unknown, so only the
      // differences mean anything (that is all the scoring and the credit tiles' history use).
      let ledger = null;
      try { ledger = (typeof RewardsLedger !== 'undefined') ? await RewardsLedger.load() : null; } catch (e) { ledger = null; }
      const creditsFor = (vote) => {
        const e = ledger && ledger.validators && ledger.validators[vote];
        if (!e || !Array.isArray(e.cr)) return [];
        const out = []; let cum = 0;
        for (let i = 0; i < ledger.epochs.length; i++) { const c = e.cr[i]; if (c == null) continue; out.push([ledger.epochs[i], cum + c, cum]); cum += c; }
        // The rest of the site reads the LAST entry as the epoch in progress (getVoteAccounts
        // always has one) and skips it when it wants completed epochs: add it, with nothing earned.
        const cur = Number(ledger.currentEpoch);
        if (out.length && Number.isFinite(cur) && cur > out[out.length - 1][0]) out.push([cur, cum, cum]);
        return out;
      };
      const list = []; let dust = 0, totalStake = 0;
      for (const row of doc.validators) {
        const vote = row[col.votePubkey], node = row[col.nodePubkey], stake = Number(row[col.activatedStake]), delinquent = !!row[col.delinquent];
        if (typeof vote !== 'string' || typeof node !== 'string' || !isFinite(stake)) continue;
        totalStake += stake;
        if (isDustVoteAccount(stake, delinquent)) { dust++; continue; }
        const name = row[col.name];
        list.push({
          votePubkey: vote, nodePubkey: node,
          name: (typeof name === 'string' && name) ? name : node.slice(0, 16) + '...',
          website: '', iconUrl: '',
          activatedStake: stake, commission: row[col.commission],
          epochCredits: creditsFor(vote), delinquent,
          version: (col.version !== undefined && row[col.version]) || null,
          fromSnapshot: true
        });
      }
      if (list.length < SNAPSHOT_MIN_VALIDATORS) throw new Error('snapshot lists only ' + list.length + ' validators');
      // The RPC may have answered while the files were loading: never replace a live list.
      if (allValidators.length && !allValidators[0].fromSnapshot) return null;
      list.sort((a, b) => b.activatedStake - a.activatedStake);
      list.forEach((v, i) => { v.rank = i + 1; v.totalValidators = list.length; });
      allValidators = list;
      allValidatorsFetchedAt = Date.now();
      window.dustVoteAccountCount = dust;
      const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
      const delinquentCount = list.filter(v => v.delinquent).length;
      set('totalValidators', list.length);
      set('activeValidators', list.length - delinquentCount);
      set('delinquentValidators', delinquentCount);
      set('totalStake', formatCompact(lamportsToXNT(totalStake)));
      if (typeof calculateNetworkAverageCredits === 'function') { try { calculateNetworkAverageCredits(); } catch (e) { /* scores come from scores.json anyway */ } }
      if (typeof updatePortfolioCount === 'function') updatePortfolioCount();
      // The epoch the files were built in, for the reward lookups (fetchTotalValidatorRewards)
      const scoresDoc = window.canonicalScores || window.canonicalScoresDoc;
      const epoch = [ledger && ledger.currentEpoch, scoresDoc && scoresDoc.epoch].map(Number).find(Number.isFinite);
      return { at: doc.generatedAt, epoch: epoch === undefined ? null : epoch };
    }

    function rpcOutageAgeText(ms) {
      const min = Math.max(0, Math.round((Date.now() - ms) / 60000));
      if (min < 2) return 'a moment ago';
      if (min < 90) return min + ' min ago';
      const h = Math.round(min / 60);
      return h < 48 ? h + ' h ago' : Math.round(h / 24) + ' days ago';
    }
    function renderRpcOutageBanner() {
      const banner = document.getElementById('rpcOutageBanner'), text = document.getElementById('rpcOutageText'), btn = document.getElementById('rpcOutageReload');
      if (!banner || !text) return;
      const o = window.rpcOutage;
      if (!o && !_rpcRecoveredFromSnapshot) { banner.hidden = true; document.body.classList.remove('rpc-outage'); return; }
      banner.hidden = false;
      document.body.classList.toggle('rpc-outage', !!o);
      banner.classList.toggle('rpc-outage-ok', !o);
      if (!o) {
        text.textContent = 'The X1 RPC is answering again. Reload to replace the snapshot figures with live data.';
        if (btn) btn.hidden = false;
        return;
      }
      if (btn) btn.hidden = true;
      if (o.mode === 'snapshot') {
        text.textContent = (o.slow ? 'The X1 RPC has not answered yet.' : 'The X1 RPC is not answering.') + ' Showing the hourly snapshot from ' + rpcOutageAgeText(Date.parse(o.snapshotAt)) +
          '; live figures, balances and wallet actions are unavailable. Retrying automatically.';
      } else if (o.mode === 'live-kept') {
        text.textContent = 'The X1 RPC is not answering. Figures are from the last successful update, ' + rpcOutageAgeText(o.liveAt) + '. Retrying automatically.';
      } else {
        text.textContent = 'The X1 RPC is not answering and no snapshot could be loaded, so validator data is unavailable right now. Retrying automatically.';
      }
    }
    function scheduleRpcOutageRetry() {
      if (_rpcOutageTimer) return;
      _rpcOutageTimer = setInterval(() => {
        if (!window.rpcOutage) { clearInterval(_rpcOutageTimer); _rpcOutageTimer = null; return; }
        renderRpcOutageBanner();                              // keeps the "… min ago" current
        if (!document.hidden) loadNetworkStats().catch(() => {});
      }, RPC_OUTAGE_RETRY_MS);
    }
    // loadNetworkStats() failed before it had a live validator list — or (slow = true) it has
    // had no answer for SNAPSHOT_AFTER_MS and there is no list at all.
    async function enterRpcOutage(err, slow) {
      const since = (window.rpcOutage && window.rpcOutage.since) || Date.now();
      if (allValidators.length && !allValidators[0].fromSnapshot) {
        if (slow) return;
        window.rpcOutage = { since, mode: 'live-kept', snapshotAt: null, liveAt: _liveListAt || since };
      } else if (allValidators.length && window.rpcOutage && window.rpcOutage.mode === 'snapshot') {
        // already on the snapshot: keep it (a newer hourly file is picked up by a reload)
        if (!slow) window.rpcOutage.slow = false;
      } else {
        let snap = null;
        try { snap = await loadValidatorsFromSnapshot(); }
        catch (e) { console.warn('[snapshot] fallback unavailable: ' + (e && e.message)); }
        // the RPC may have answered a parallel call while the snapshot was loading
        if (allValidators.length && !allValidators[0].fromSnapshot) return;
        if (!snap && slow) return;                            // nothing to show yet; the real failure reports it
        window.rpcOutage = snap ? { since, mode: 'snapshot', slow: !!slow, snapshotAt: snap.at, epoch: snap.epoch, liveAt: null } : { since, mode: 'none', snapshotAt: null, epoch: null, liveAt: null };
        if (snap) {
          if (currentEpochNumber == null && snap.epoch != null) currentEpochNumber = snap.epoch;
          console.warn('[snapshot] RPC unreachable (' + (err && err.message) + ') — validator list from data/terminal.json, generated ' + snap.at);
        }
      }
      renderRpcOutageBanner();
      scheduleRpcOutageRetry();
    }
    function leaveRpcOutage() {
      _liveListAt = Date.now();
      if (!window.rpcOutage) return;
      if (window.rpcOutage.mode === 'snapshot') _rpcRecoveredFromSnapshot = true;
      window.rpcOutage = null;
      if (_rpcOutageTimer) { clearInterval(_rpcOutageTimer); _rpcOutageTimer = null; }
      renderRpcOutageBanner();
    }
    Actions.register({ 'rpc-outage-reload': () => location.reload() });

    // Fetch network stats and all validators
    async function loadNetworkStats() {
      let liveListBuilt = false;
      const slowTimer = allValidators.length ? null : setTimeout(() => {
        if (!liveListBuilt && !allValidators.length) enterRpcOutage(new Error('no answer after ' + SNAPSHOT_AFTER_MS / 1000 + ' s'), true).catch(() => {});
      }, SNAPSHOT_AFTER_MS);
      try {
        const [voteAccounts, epochInfo, slot, identities, clusterNodes, supply] = await Promise.all([
          rpcCall('getVoteAccounts'),
          rpcCall('getEpochInfo'),
          rpcCall('getSlot'),
          fetchValidatorIdentities(),
          rpcCall('getClusterNodes').catch(() => []),
          fetchSupplyCached().catch(() => null)
        ]);

        // Build version map from cluster nodes
        const versionMap = {};
        clusterNodes.forEach(node => {
          if (node.pubkey && node.version) {
            versionMap[node.pubkey] = node.version;
          }
        });

        // Latest validator version — from the network itself, not GitHub.
        // Tachyon (x1-labs/tachyon) publishes no GitHub releases, so the old
        // releases call always failed and a hard-coded floor (2.2.20) became
        // "latest" while the cluster ran 3.1.14 — nobody was ever flagged as
        // outdated. Rule (same as scripts/compute-scores.js): the highest
        // semver run by at least 3 gossip nodes. The hourly scores.json
        // carries the server's answer too; prefer whichever is newer.
        window.latestValidatorVersion = computeLatestVersion(versionMap, window.canonicalScores && window.canonicalScores.latestVersion);

        // Dust vote accounts (delinquent, < DUST_STAKE_XNT) are left out of
        // every count and of allValidators; their stake still counts in Total Stake.
        const { current: currentValidators, delinquent: delinquentValidators, dust: dustVoteAccounts } = splitVoteAccounts(voteAccounts);
        const totalValidatorsCount = currentValidators.length + delinquentValidators.length;
        window.dustVoteAccountCount = dustVoteAccounts.length;

        let totalStake = 0;
        [...currentValidators, ...delinquentValidators, ...dustVoteAccounts].forEach(v => {
          totalStake += v.activatedStake;
        });

        document.getElementById('totalValidators').textContent = totalValidatorsCount;
        // Keep the globe's "X of Y validators located" chip in sync with the header.
        if (typeof renderGlobeStats === 'function' && typeof globeState !== 'undefined' && globeState.points.length) {
          renderGlobeStats(globeState.points, globeState.countries);
        }
        document.getElementById('totalStake').textContent = formatCompact(lamportsToXNT(totalStake));
        document.getElementById('currentEpoch').textContent = epochInfo.epoch;
        document.getElementById('currentSlot').textContent = formatCompact(slot);
        document.getElementById('activeValidators').textContent = currentValidators.length;
        document.getElementById('delinquentValidators').textContent = delinquentValidators.length;
        
        // Total supply
        if (supply && supply.value) {
          document.getElementById('totalSupply').textContent = formatCompact(lamportsToXNT(supply.value.total));
        }
        // Remember the live stake/supply so the next reload can paint them
        // before the RPC answers (paintStatsBarFastPath).
        SessionCache.set(STATS_BAR_CACHE_KEY, { totalStakeLamports: totalStake, supplyTotalLamports: supply && supply.value ? supply.value.total : null });

        // Hand the freshly-fetched epoch info to the live updater (single
        // source of truth for the bar — handles rendering and drift correction).
        setEpochBaseline(epochInfo);

        // Expose identities map globally so fallback paths (e.g., zombie validator
        // lookup) can reuse published name/icon data without re-fetching.
        window.validatorIdentities = identities;

        // Build all validators list with names
        const delinquentKeys = new Set(delinquentValidators.map(d => d.votePubkey));
        allValidators = [...currentValidators, ...delinquentValidators].map(v => {
          const identity = identities[v.nodePubkey];
          return {
            votePubkey: v.votePubkey,
            nodePubkey: v.nodePubkey,
            name: identity ? identity.name : v.nodePubkey.slice(0, 16) + '...',
            website: identity ? identity.website : '',
            iconUrl: identity ? identity.iconUrl : '',
            activatedStake: v.activatedStake,
            commission: v.commission,
            epochCredits: v.epochCredits,
            delinquent: delinquentKeys.has(v.votePubkey),
            version: versionMap[v.nodePubkey] || null
          };
        });
        liveListBuilt = true;
        leaveRpcOutage();

        // Version adoption (nodes + stake per version) for the tracker strip
        // and the "Update available" badge.
        window.versionStats = buildVersionStats(allValidators, clusterNodes, window.latestValidatorVersion);
        renderVersionStrip();

        // Sort by stake descending to get ranks
        allValidators.sort((a, b) => b.activatedStake - a.activatedStake);
        allValidators.forEach((v, i) => {
          v.rank = i + 1;
          v.totalValidators = totalValidatorsCount;
        });

        // Mark when this list was last refreshed so the lookup tab can
        // decide whether to re-fetch when the user comes looking for a
        // recently-joined validator.
        allValidatorsFetchedAt = Date.now();

        // Calculate network average credits for performance scoring
        calculateNetworkAverageCredits();
        
        // Update uptime tracking for all validators
        updateUptimeTracking(allValidators);
        
        // Fetch skip rates for all validators
        await fetchAllSkipRates();
        
        updatePortfolioCount();

      } catch (err) {
        console.error('Failed to load network stats:', err);
        // A failure after the live list was built (skip rates, …) is not an outage of the list.
        if (!liveListBuilt) await enterRpcOutage(err);
      } finally {
        if (slowTimer) clearTimeout(slowTimer);
      }
    }

    async function getValidatorInfo(voteAccount, forceRefresh = false) {
      // Check cache
      if (!forceRefresh && validatorInfoCache[voteAccount]) {
        return validatorInfoCache[voteAccount];
      }

      // Check if we have it in allValidators
      let validator = allValidators.find(v => v.votePubkey === voteAccount);
      let rank, totalValidators;
      
      if (validator) {
        // Get fresh rank from allValidators (already sorted by stake)
        rank = allValidators.findIndex(v => v.votePubkey === voteAccount) + 1;
        totalValidators = allValidators.length;
      } else {
        // Fetch fresh
        const voteAccounts = await rpcCall('getVoteAccounts');
        const split = splitVoteAccounts(voteAccounts);
        const all = [...split.current, ...split.delinquent];   // ranked set (no dust)
        validator = all.find(v => v.votePubkey === voteAccount);
        const dustHit = validator ? null : split.dust.find(v => v.votePubkey === voteAccount);

        if (!validator && dustHit) {
          // Dust vote account (delinquent, < DUST_STAKE_XNT): real, but outside
          // the counted set — shown unranked.
          validator = Object.assign({}, dustHit, { delinquent: true, isDust: true });
          rank = null;
          totalValidators = all.length;
        } else if (!validator) {
          // Not in the active validator set — try zombie fallback (stake-drained
          // delinquent or similar). Returns null if the vote account is actually
          // closed or invalid, in which case we honor the original "not found".
          const zombie = await fetchZombieValidator(voteAccount);
          if (!zombie) return null;
          validator = zombie;
          // Zombies sit outside the ranked set; mark as unranked.
          rank = null;
          totalValidators = all.length;
        } else {
          validator.delinquent = voteAccounts.delinquent.some(v => v.votePubkey === voteAccount);

          // Calculate rank
          all.sort((a, b) => b.activatedStake - a.activatedStake);
          rank = all.findIndex(v => v.votePubkey === voteAccount) + 1;
          totalValidators = all.length;
        }
      }

      // Fan out the four independent RPC groups in parallel. Previously these
      // ran one-after-another despite having no data dependencies on each
      // other — each call just needs `voteAccount` or `validator.nodePubkey`,
      // both of which are known by this point. Sequential awaits meant every
      // per-validator fetch stacked ~4 round-trips of latency. Promise.all
      // collapses them into ~1 round-trip of latency (queue-limited).
      // Snapshot mode (RPC outage): no RPC call at all; what only the RPC knows stays null and the
      // card shows "—" for it.
      const snapshot = isSnapshotMode() && validator.fromSnapshot === true;
      const [balance, extendedEpochCredits, skipRate, skipRateHistory] = snapshot ? [null, null, null, null] : await Promise.all([
        rpcCall('getBalance', [voteAccount]),
        fetchExtendedEpochCredits(voteAccount),
        fetchSkipRate(validator.nodePubkey),
        fetchHistoricalSkipRates(validator.nodePubkey, 7)
      ]);
      const epochCreditsHistory = extendedEpochCredits || validator.epochCredits || [];
      
      const info = {
        name: validator.name || validator.nodePubkey.slice(0, 8) + '...',
        voteAccount: voteAccount,
        nodePubkey: validator.nodePubkey,
        iconUrl: validator.iconUrl || '',
        activatedStake: lamportsToXNT(validator.activatedStake),
        rewardsBalance: snapshot ? null : lamportsToXNT(balance.value),
        commission: validator.commission,
        isDelinquent: validator.delinquent,
        isZombie: validator.isZombie === true,
        isDust: validator.isDust === true,
        fromSnapshot: snapshot,
        // Lifetime credits in snapshot mode: the published scores file has the real counter
        // (the ledger only has per-epoch credits); null → the card shows "—".
        epochCredits: snapshot
          ? (() => { const m = typeof getVoteCreditsMap === 'function' ? getVoteCreditsMap() : null; const s = m && m.get(voteAccount); return s ? s.lifetime : null; })()
          : (epochCreditsHistory.length > 0 ? epochCreditsHistory[epochCreditsHistory.length - 1][1] : 0),
        epochCreditsHistory: epochCreditsHistory,
        creditsAsOfEpoch: networkEpochNow(),   // the epoch the credits were read in (pace badge)
        skipRate: skipRate,
        // snapshot mode: the published 7-epoch skip history (data/scores.json), or null
        skipRateHistory: snapshot ? publishedSkipHistory(validator.nodePubkey) : skipRateHistory,
        rank: rank,
        totalValidators: totalValidators,
        version: validator.version || null
      };
      
      // Calculate and cache performance score for consistency.
      // Await the published-scores fetch first so the lookup card uses the
      // canonical number whenever it's available (same score for everyone).
      await window.canonicalScoresPromise;
      info.performanceScore = calculatePerformanceScore(info);

      // Cache it
      validatorInfoCache[voteAccount] = info;
      return info;
    }

    // Fetch extended epoch credits history using getAccountInfo (returns more epochs than getVoteAccounts)
    async function fetchExtendedEpochCredits(voteAccount) {
      try {
        const response = await fetch(RPC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getAccountInfo',
            params: [voteAccount, { encoding: 'jsonParsed' }]
          })
        });
        
        const data = await response.json();
        if (data.result && data.result.value && data.result.value.data && data.result.value.data.parsed) {
          const parsed = data.result.value.data.parsed;
          if (parsed.info && parsed.info.epochCredits) {
            // epochCredits format: array of { credits, epoch, previousCredits }
            // Convert to our format: [epoch, credits, previousCredits]
            return parsed.info.epochCredits.map(entry => [
              entry.epoch,
              entry.credits,
              entry.previousCredits
            ]);
          }
        }
        return null;
      } catch (e) {
        console.error('Error fetching extended epoch credits:', e);
        return null;
      }
    }

    // Fallback lookup for validators that have fallen out of getVoteAccounts.
    // This happens when a validator is delinquent AND its activated stake has
    // dropped to zero — the RPC hides these by default (keepUnstakedDelinquents
    // defaults to false). Reconstructs a minimal validator record directly from
    // the on-chain vote account so the owner can still find it via Lookup and
    // open the Manage modal. Returns null if the account is closed or not a
    // vote account. The returned record is flagged with isZombie:true so the
    // UI can annotate it, and it is NOT added to the global allValidators list
    // — keeping leaderboards, averages, and the map unaffected.
    async function fetchZombieValidator(voteAccount) {
      try {
        const response = await fetch(RPC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getAccountInfo',
            params: [voteAccount, { encoding: 'jsonParsed' }]
          })
        });
        const data = await response.json();
        const value = data?.result?.value;
        if (!value) return null; // Account does not exist (closed)

        // Must be owned by the Vote program to be a valid vote account
        const VOTE_PROGRAM = 'Vote111111111111111111111111111111111111111';
        if (value.owner !== VOTE_PROGRAM) return null;

        const parsed = value.data?.parsed;
        if (!parsed || !parsed.info) return null;
        const info = parsed.info;

        const nodePubkey = info.nodePubkey || info.node || '';
        if (!nodePubkey) return null;

        // Prefer published identity (name + icon) if we have it cached
        const identity = (window.validatorIdentities || {})[nodePubkey] || null;

        return {
          votePubkey: voteAccount,
          nodePubkey: nodePubkey,
          name: identity ? identity.name : nodePubkey.slice(0, 16) + '...',
          website: identity ? identity.website : '',
          iconUrl: identity ? identity.iconUrl : '',
          activatedStake: 0,             // Zombie: no active stake
          commission: typeof info.commission === 'number' ? info.commission : 0,
          epochCredits: Array.isArray(info.epochCredits)
            ? info.epochCredits.map(e => [e.epoch, e.credits, e.previousCredits])
            : [],
          delinquent: true,              // Offline by definition
          version: null,
          isZombie: true                 // Flag for UI / downstream code
        };
      } catch (e) {
        console.error('fetchZombieValidator failed:', e);
        return null;
      }
    }

    // Fetch skip rate from block production data
    async function fetchSkipRate(nodePubkey) {
      try {
        const response = await fetch(RPC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getBlockProduction',
            params: [{ identity: nodePubkey, commitment: 'finalized' }]
          })
        });
        
        const data = await response.json();
        if (data.result && data.result.value && data.result.value.byIdentity) {
          const production = data.result.value.byIdentity[nodePubkey];
          if (production && production.length >= 2) {
            const leaderSlots = production[0];
            const blocksProduced = production[1];
            if (leaderSlots > 0) {
              return ((leaderSlots - blocksProduced) / leaderSlots) * 100;
            } else {
              return null; // No leader slots assigned yet
            }
          }
        }
        return null;
      } catch (e) {
        console.error('Error fetching skip rate:', e);
        return null;
      }
    }

    // ── Leader-slot production this epoch, every validator at once (finalized) ──
    // One getBlockProduction call without an identity returns [leaderSlots, blocksProduced]
    // for every leader from the epoch's first slot up to the newest FINALIZED slot. The Fleet
    // Health board takes each validator's numbers AND the cluster total from this one
    // response, so a row's skipped count, slot count, rate and the cluster rate it is
    // compared with always describe the same epoch and the same moment. (Until 2026-12-05 the
    // board mixed the card's live rate with slot counts and a cluster rate from the Delegation
    // Program snapshot, i.e. from an older epoch.) Finalized: a slot inside the range without
    // a block is skipped for good; at confirmed commitment the newest slots can still show a
    // produced block as missing. Per-validator values equal a call with {identity} over the
    // same range (checked on mainnet, epoch 466). ~16 KB per call (280 leaders); cached
    // EPOCH_PRODUCTION_MAX_AGE_MS, concurrent callers share one request.
    const EPOCH_PRODUCTION_MAX_AGE_MS = 60 * 1000;
    const EPOCH_SCHEDULE_CACHE_KEY = 'x1EpochScheduleCache';
    let _epochSchedule = null, _epochProd = null, _epochProdPromise = null;

    async function getEpochScheduleCached() {
      if (_epochSchedule) return _epochSchedule;
      const c = SessionCache.get(EPOCH_SCHEDULE_CACHE_KEY, 24 * 3600000);
      if (c && c.slotsPerEpoch) return (_epochSchedule = c);
      const s = await rpcCall('getEpochSchedule');
      if (!s || !(s.slotsPerEpoch > 0) || s.firstNormalSlot == null || s.firstNormalEpoch == null) throw new Error('getEpochSchedule: unexpected answer');
      _epochSchedule = s; SessionCache.set(EPOCH_SCHEDULE_CACHE_KEY, s);
      return s;
    }
    // Epoch of an absolute slot (normal epochs only, which is every epoch since 13).
    function epochOfSlot(slot, s) {
      if (!s || !(slot >= s.firstNormalSlot)) return null;
      return s.firstNormalEpoch + Math.floor((slot - s.firstNormalSlot) / s.slotsPerEpoch);
    }
    // → { epoch, firstSlot, lastSlot, at, byIdentity: Map(identity → [leaderSlots, produced]),
    //     cluster: { leaderSlots, produced, skipped, ratePct } }. Throws when the RPC fails.
    function fetchEpochBlockProduction(maxAgeMs = EPOCH_PRODUCTION_MAX_AGE_MS) {
      if (_epochProd && Date.now() - _epochProd.at < maxAgeMs) return Promise.resolve(_epochProd);
      if (_epochProdPromise) return _epochProdPromise;
      _epochProdPromise = (async () => {
        try {
          const [res, sched] = await Promise.all([
            rpcCall('getBlockProduction', [{ commitment: 'finalized' }]),
            getEpochScheduleCached().catch(() => null),
          ]);
          const value = res && res.value;
          if (!value || !value.range || !value.byIdentity) throw new Error('getBlockProduction: unexpected answer');
          const byIdentity = new Map();
          let leaderSlots = 0, produced = 0;
          for (const [id, a] of Object.entries(value.byIdentity)) {
            if (!Array.isArray(a) || a.length < 2) continue;
            const l = Number(a[0]) || 0, p = Number(a[1]) || 0;
            byIdentity.set(id, [l, p]); leaderSlots += l; produced += p;
          }
          const skipped = Math.max(0, leaderSlots - produced);
          _epochProd = {
            epoch: epochOfSlot(value.range.firstSlot, sched),
            firstSlot: value.range.firstSlot, lastSlot: value.range.lastSlot, at: Date.now(), byIdentity,
            cluster: { leaderSlots, produced, skipped, ratePct: leaderSlots ? skipped / leaderSlots * 100 : null },
          };
          return _epochProd;
        } finally { _epochProdPromise = null; }
      })();
      return _epochProdPromise;
    }
    // One validator's numbers from that response: same epoch, same last slot. A validator
    // that is not in byIdentity has had no leader slot yet this epoch.
    function blockProductionFor(prod, identity) {
      if (!prod) return null;
      const a = prod.byIdentity.get(identity);
      const leaderSlots = a ? a[0] : 0, produced = a ? a[1] : 0, skipped = Math.max(0, leaderSlots - produced);
      return { epoch: prod.epoch, lastSlot: prod.lastSlot, leaderSlots, produced, skipped,
               ratePct: leaderSlots ? skipped / leaderSlots * 100 : null };
    }

    // Cache for historical skip rates per validator
    let skipRateHistoryCache = {};

    // Fetch skip rate for a specific slot range
    async function fetchSkipRateForSlotRange(nodePubkey, firstSlot, lastSlot) {
      try {
        const response = await fetch(RPC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getBlockProduction',
            params: [{ 
              identity: nodePubkey,
              range: { firstSlot, lastSlot }
            }]
          })
        });
        
        const data = await response.json();
        if (data.result && data.result.value && data.result.value.byIdentity) {
          const production = data.result.value.byIdentity[nodePubkey];
          if (production && production.length >= 2) {
            const leaderSlots = production[0];
            const blocksProduced = production[1];
            if (leaderSlots > 0) {
              return {
                skipRate: ((leaderSlots - blocksProduced) / leaderSlots) * 100,
                leaderSlots,
                blocksProduced
              };
            }
          }
        }
        return null;
      } catch (e) {
        return null;
      }
    }

    // Published 7-epoch skip history (data/scores.json, computed hourly by the
    // scores Action) mapped into the shape fetchHistoricalSkipRates() returns.
    // Same mapping the leaderboard pipeline uses. Returns null when the
    // canonical file is missing/stale or doesn't know this node.
    function publishedSkipHistory(nodePubkey) {
      let doc = window.canonicalScores;
      if (!doc) {
        const d = window.canonicalScoresDoc;
        if (d && d._ageMs <= CANONICAL_SKIP_MAX_AGE_MS) doc = d;   // stale for scoring, fine for skip history
      }
      if (!doc || !doc.validators) return null;
      if (!doc._byNode) {
        doc._byNode = new Map();
        for (const k in doc.validators) { const c = doc.validators[k]; if (c && c.nodePubkey) doc._byNode.set(c.nodePubkey, c); }
      }
      const c = doc._byNode.get(nodePubkey);
      if (!c || typeof c.skipEpochs !== 'number') return null;
      return {
        epochs: [],
        avgSkipRate: c.skipRate7d,
        simpleAvgSkipRate: c.skipRate7d,
        totalLeaderSlots: c.leaderSlots7d,
        epochCount: c.skipEpochs,
        requestedEpochs: 7,
        lastEpochSkipRate: null,
        currentEpoch: doc.epoch,
        source: 'published'
      };
    }

    // Fetch historical skip rates for past epochs
    async function fetchHistoricalSkipRates(nodePubkey, numEpochs = 5) {
      // Check cache
      const cacheKey = nodePubkey;
      const cached = skipRateHistoryCache[cacheKey];
      if (cached && cached.timestamp > Date.now() - 300000) { // 5 min cache
        return cached.data;
      }

      // Published scores first: the Action already crawled 7 epochs of block
      // production for every validator, so a card costs 0 getBlockProduction
      // range calls instead of 7 (each one a full-epoch scan on the RPC).
      try {
        await window.canonicalScoresPromise;
        const pub = publishedSkipHistory(nodePubkey);
        if (pub) {
          skipRateHistoryCache[cacheKey] = { timestamp: Date.now(), data: pub };
          return pub;
        }
      } catch (e) { /* fall through to live RPC */ }

      try {
        // Get epoch info
        const epochInfo = await rpcCall('getEpochInfo');
        const currentEpoch = epochInfo.epoch;
        const slotsPerEpoch = epochInfo.slotsInEpoch;
        const currentSlot = epochInfo.absoluteSlot;
        const slotIndex = epochInfo.slotIndex; // How far into current epoch
        
        // Calculate first slot of current epoch
        const firstSlotOfCurrentEpoch = currentSlot - slotIndex;
        
        // Fetch skip rates for past completed epochs in parallel
        const epochPromises = [];
        for (let i = 1; i <= numEpochs; i++) {
          const epochNum = currentEpoch - i;
          if (epochNum < 0) continue;
          
          const epochFirstSlot = firstSlotOfCurrentEpoch - (i * slotsPerEpoch);
          const epochLastSlot = epochFirstSlot + slotsPerEpoch - 1;
          
          epochPromises.push(
            fetchSkipRateForSlotRange(nodePubkey, epochFirstSlot, epochLastSlot)
              .then(result => ({ epoch: epochNum, ...result }))
          );
        }
        
        const results = await Promise.all(epochPromises);
        const validResults = results.filter(r => r && r.skipRate !== undefined);

        // Compute both: slot-weighted (authoritative) and simple mean (kept for compat).
        // Slot-weighted is the industry-standard approach — it treats one skipped slot the
        // same regardless of which epoch it happened in, so a bad epoch with a small number
        // of leader slots (e.g. 4/32 = 12.5%) doesn't disproportionately lift the average
        // the way a simple-mean-of-percentages does. This matches what the Solana CLI and
        // most other dashboards report.
        let avgSkipRate = null;
        let simpleAvgSkipRate = null;
        const epochCount = validResults.length;
        let totalLeaderSlots = 0;
        let totalSkippedSlots = 0;
        if (epochCount > 0) {
          // Simple mean (legacy)
          simpleAvgSkipRate = validResults.reduce((sum, r) => sum + r.skipRate, 0) / epochCount;

          // Slot-weighted (authoritative)
          for (const r of validResults) {
            if (typeof r.leaderSlots === 'number' && typeof r.blocksProduced === 'number') {
              totalLeaderSlots  += r.leaderSlots;
              totalSkippedSlots += (r.leaderSlots - r.blocksProduced);
            }
          }
          if (totalLeaderSlots > 0) {
            avgSkipRate = (totalSkippedSlots / totalLeaderSlots) * 100;
          } else {
            // Defensive fallback if leaderSlots wasn't present on any result
            avgSkipRate = simpleAvgSkipRate;
          }
        }
        
        // Get last completed epoch's skip rate
        const lastEpochData = validResults.find(r => r.epoch === currentEpoch - 1);
        
        const historyData = {
          epochs: validResults,
          avgSkipRate,               // Slot-weighted — authoritative, used for display
          simpleAvgSkipRate,         // Simple mean of per-epoch %'s — legacy/debug only
          totalLeaderSlots,          // Denominator for slot-weighted
          totalSkippedSlots,         // Numerator for slot-weighted
          epochCount,                // Number of epochs actually in the average
          requestedEpochs: numEpochs,
          lastEpochSkipRate: lastEpochData ? lastEpochData.skipRate : null,
          currentEpoch
        };
        
        // Cache the result
        skipRateHistoryCache[cacheKey] = {
          timestamp: Date.now(),
          data: historyData
        };
        
        return historyData;
      } catch (e) {
        console.error('Error fetching historical skip rates:', e);
        return null;
      }
    }

