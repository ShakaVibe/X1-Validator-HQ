    // ═══════════════════════════════════════════════════════════════════════
    // FLEET HEALTH (F4) — My Data Center bar + issues-first table
    // One line between the summary tiles and the cards: overall state,
    // what is wrong in plain words, Critical / Watch / Healthy counts and a
    // Details button that expands the per-validator table. Checks mirror the
    // Telegram alerts bot (scripts/alerts-bot.js): delinquency, leader-slot
    // skips vs the cluster rate, version vs the Foundation minimum,
    // Delegation Program status / criteria, vote credits, self-stake.
    // Data: the validator objects loadPortfolio() already fetched, the
    // Delegation Program snapshot (delegEvaluate / window.delegationConfig /
    // window.delegationCluster), the rewards ledger (RewardsLedger) and one
    // network call of its own: fetchEpochBlockProduction() (core.js), the
    // current epoch's leader-slot production for every validator, finalized.
    // Skip count, slot count, skip rate, the cluster rate and the Epoch in the
    // bar all come from that one response, so they always agree (until
    // 2026-12-05 they mixed the card's live rate with the snapshot's slot
    // count and cluster rate from an older epoch, and the bar showed the
    // snapshot's epoch). Refreshed every LIVE_REFRESH_MS while My Data Center
    // is open; the snapshot is re-read when it is 10 min old (delegation.js).
    // Globals used: Actions, escHtml, formatNumber, lookupValidator,
    // delegEvaluate, delegLoad, RewardsLedger, fetchEpochBlockProduction,
    // blockProductionFor, isSnapshotMode, liveEpochNumber, currentEpochNumber, PowerSaver.
    // ═══════════════════════════════════════════════════════════════════════
    (function () {
      const LS_OPEN = 'x1FleetOpen';
      const DEFAULT_MIN_SELF = 5000;          // XNT, used only until the Program config has loaded
      let _validators = [];                   // from loadPortfolio (sorted by name)
      let _filter = 'all';                    // all | offline | issues
      let _open = readOpen();
      let _hooked = false;
      let _prod = null;                       // fetchEpochBlockProduction() result: this epoch, finalized
      let _prodState = 'idle';                // idle | loading | ok | failed
      let _timer = null;
      const LIVE_REFRESH_MS = 2 * 60 * 1000;  // while My Data Center is open
      const PROD_KEEP_MS = 10 * 60 * 1000;    // a failed refresh keeps the last reading this long

      function readOpen() { try { return localStorage.getItem(LS_OPEN) === '1'; } catch (e) { return false; } }
      function writeOpen(v) { try { localStorage.setItem(LS_OPEN, v ? '1' : '0'); } catch (e) {} }

      const esc = (s) => escHtml(String(s == null ? '' : s));
      const num = (n, d) => (typeof formatNumber === 'function') ? formatNumber(n, d == null ? 0 : d) : String(n);
      const pct = (n, d) => (n == null || !isFinite(n)) ? '—' : Number(n).toFixed(d == null ? 2 : d) + '%';

      function semverParts(v) {
        const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(v || ''));
        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
      }
      function semverGte(a, b) {
        const x = semverParts(a), y = semverParts(b);
        if (!x || !y) return null;
        for (let i = 0; i < 3; i++) { if (x[i] !== y[i]) return x[i] > y[i]; }
        return true;
      }

      // ── Last completed epoch's reward (vote + self-stake) from the ledger ──
      function lastEpochFromLedger(v) {
        const L = window.RewardsLedger, doc = L && L.doc;
        if (!doc || !Array.isArray(doc.epochs) || !doc.epochs.length) return null;
        const epochs = doc.epochs.slice(-3);
        const got = L.rows(v.voteAccount, epochs, v.commission || 0);
        if (!got || !got.rows) return null;
        for (let i = epochs.length - 1; i >= 0; i--) {
          const r = got.rows.get(epochs[i]);
          if (r && r.indexed) return { xnt: (r.amount || 0) / 1e9, epoch: r.epoch };
        }
        return null;
      }

      // ── Evaluate one Data Center validator ─────────────────────────
      function evaluate(v) {
        const cfg = window.delegationConfig || {};
        const cl = window.delegationCluster || {};
        const minSelf = cfg.minSelfStake ? Number(cfg.minSelfStake) / 1e9 : DEFAULT_MIN_SELF;
        const minVer = cfg.minValidatorVersion || null;
        const tolerance = cfg.skipRateTolerancePct != null ? Number(cfg.skipRateTolerancePct) : 10;

        const dg = (typeof delegEvaluate === 'function') ? delegEvaluate(v.voteAccount) : null;
        const e = dg && dg.entry ? dg.entry : null;
        const issues = [];
        const add = (sev, html) => issues.push({ sev, html });

        // 1. Delinquency (live, from getVoteAccounts)
        const delinquent = !!v.isDelinquent;
        if (delinquent) add('crit', '<b>Delinquent</b> — not voting' + (v.isZombie ? ' (outside the active set)' : ''));

        // 2. Version vs Foundation minimum (live version from gossip)
        const ver = v.version || null;
        let verState = 'ok';
        if (!ver) { verState = 'unknown'; add('warn', 'No version reported in gossip'); }
        else if (minVer) {
          const ok = semverGte(ver, minVer);
          if (ok === false) { verState = 'below'; add('crit', 'Version <b>' + esc(ver) + '</b> is below the Foundation minimum ' + esc(minVer) + ' — delegation at risk'); }
        }

        // 3. Leader-slot skips. Live: skipped, slots, rate and the cluster rate from ONE
        //    finalized getBlockProduction response for the current epoch. RPC unavailable:
        //    the Program snapshot's own figures, all for the snapshot's epoch, labelled so.
        //    The two sources are never mixed.
        let skip = null, skipped = null, slots = null, skipEpoch = null, skipSrc = null, clusterSkip = null;
        const bp = (_prod && typeof blockProductionFor === 'function') ? blockProductionFor(_prod, v.nodePubkey) : null;
        if (bp) {
          skipSrc = 'live'; skipEpoch = bp.epoch;
          slots = bp.leaderSlots; skipped = bp.skipped; skip = bp.ratePct;
          clusterSkip = _prod.cluster.ratePct;
        } else if (_prodState === 'failed') {
          if (e && e.ls != null && e.sk != null) {
            skipSrc = 'snapshot'; skipEpoch = e.ep != null ? e.ep : (cl.epoch != null ? cl.epoch : null);
            slots = Number(e.ls) || 0;
            skip = slots > 0 ? Number(e.sk) : null;
            skipped = slots > 0 ? Math.round(Number(e.sk) * slots / 100) : 0;   // the Program's rate × its own slot count
            clusterSkip = cl.skipRatePct != null ? Number(cl.skipRatePct) : null;
          }
        } else if (_prodState === 'loading' || _prodState === 'idle') skipSrc = 'loading';
        let skipState = 'ok';
        if (skip != null && skip > 0) {
          const limit = clusterSkip != null ? clusterSkip + tolerance : null;
          const when = skipSrc === 'snapshot' ? 'in epoch ' + esc(skipEpoch) + ' (Program snapshot)' : 'this epoch';
          const count = '<b>' + skipped + ' of ' + slots + '</b> leader slots';
          if (limit != null && skip > limit) {
            skipState = 'crit';
            add('crit', 'Skip rate <b>' + pct(skip) + '</b> ' + when + ' (' + skipped + ' of ' + slots + ' slots) is over the Delegation Program limit (' + pct(limit) + ')');
          } else if (clusterSkip == null || skip > clusterSkip) {
            skipState = 'warn';
            add('warn', 'Skipped ' + count + ' ' + when + ' (' + pct(skip) + (clusterSkip != null ? ' · cluster ' + pct(clusterSkip) : '') + ')');
          }
        }

        // 4. Delegation Program status + criteria (snapshot)
        let delegStatus = 'none', delegText = 'Not enrolled', delegated = 0, unmet = [];
        if (dg) {
          delegStatus = dg.status; delegated = (dg.delegated || 0) / 1e9;   // lamports → XNT
          unmet = (dg.rows || []).filter(r => r.ok === false).map(r => r.key);
          if (dg.status === 'rejected') { delegText = 'Rejected'; add('crit', 'Delegation Program <b>rejected</b>' + (unmet.length ? ' — ' + esc(unmet.join(', ')) : '')); }
          else if (dg.status === 'failing') {
            delegText = 'Failing';
            // skip / version / delinquency already have their own lines — only list the rest
            const rest = unmet.filter(k => k !== 'maxSkipRate' && k !== 'minValidatorVersion' && k !== 'delinquent');
            if (rest.length) add('warn', 'Delegation Program: not meeting <b>' + esc(rest.join(', ')) + '</b>');
            else if (!issues.length) add('warn', 'Delegation Program: flagged by the Foundation in a recent check');
          }
          else if (dg.status === 'delegated') delegText = 'Approved';
          else if (dg.status === 'approved') delegText = 'Approved';
        }

        // 5. Self-stake vs minimum (snapshot). Below the minimum is already a
        //    Program failure above; near the minimum is a heads-up.
        const self = e && e.ss != null ? Number(e.ss) / 1e9 : null;
        let selfState = 'ok';
        if (self != null) {
          if (self < minSelf) { selfState = 'below'; if (!unmet.includes('minSelfStake')) add('warn', 'Self-stake <b>' + num(self) + ' XNT</b> — short by ' + num(minSelf - self) + ' of the ' + num(minSelf) + ' minimum'); }
          else if (self < minSelf * 1.1) { selfState = 'near'; add('warn', 'Self-stake <b>' + num(self) + ' XNT</b> is within 10% of the ' + num(minSelf) + ' minimum'); }
        }

        // 6. Vote credits vs cluster average (snapshot)
        if (e && e.vc != null && cl.avgVoteCreditsPct && cfg.voteCreditsThresholdPct != null) {
          const ratio = (Number(e.vc) / Number(cl.avgVoteCreditsPct)) * 100;
          if (ratio < Number(cfg.voteCreditsThresholdPct) + 3 && !unmet.includes('minVoteCredits')) {
            add('warn', 'Vote credits at <b>' + ratio.toFixed(1) + '%</b> of the cluster average (Program threshold ' + cfg.voteCreditsThresholdPct + '%)');
          }
        }

        const sev = issues.some(i => i.sev === 'crit') ? 'crit' : issues.length ? 'warn' : 'ok';
        if (!issues.length) {
          const bits = ['No issues', delinquent ? '' : 'voting', ver ? 'v' + esc(ver) : '', delegStatus === 'approved' || delegStatus === 'delegated' ? 'Delegation Program approved' : ''].filter(Boolean);
          add('ok', bits.join(' · '));
        }

        const score = (typeof v.performanceScore === 'number') ? v.performanceScore : null;
        return {
          vote: v.voteAccount, name: v.name || v.voteAccount.slice(0, 8) + '…', iconUrl: v.iconUrl || '',
          sev, issues, delinquent,
          score, skip, skipped, slots, skipState, skipSrc, skipEpoch, clusterSkip,
          ver, verState, minVer,
          delegStatus, delegText, delegated, unmet,
          self, selfState, minSelf,
          lastEpoch: lastEpochFromLedger(v),
        };
      }

      // ── Rendering ─────────────────────────────────────────────────
      const SEV_RANK = { crit: 0, warn: 1, ok: 2 };
      function sortRows(rows) {
        return rows.slice().sort((a, b) => (SEV_RANK[a.sev] - SEV_RANK[b.sev]) || a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
      }

      // Bar text: `status` = the problems (or "All N healthy"), `sub` = the quieter second line.
      function summaryText(rows) {
        const crit = rows.filter(r => r.sev === 'crit'), warn = rows.filter(r => r.sev === 'warn'), ok = rows.filter(r => r.sev === 'ok');
        const n = rows.length;
        if (!n) return { status: 'No validators in your Data Center yet', sub: '' };
        if (!crit.length && !warn.length) {
          const vers = [...new Set(rows.map(r => r.ver).filter(Boolean))];
          const allApproved = rows.every(r => r.delegStatus === 'approved' || r.delegStatus === 'delegated');
          return { status: 'All ' + n + ' healthy', sub: 'voting' + (vers.length === 1 ? ' · <b>v' + esc(vers[0]) + '</b>' : '') + (allApproved ? ' · Delegation Program approved' : '') };
        }
        // name the worst problems first, short form
        const headline = (r) => {
          if (r.delinquent) return '<span class="c">' + esc(r.name) + ' is delinquent</span>';
          if (r.verState === 'below') return '<span class="c">' + esc(r.name) + ' is on v' + esc(r.ver) + '</span> (min ' + esc(r.minVer) + ')';
          if (r.skipState === 'crit') return '<span class="c">' + esc(r.name) + ' skip rate ' + pct(r.skip) + '</span>';
          if (r.delegStatus === 'rejected') return '<span class="c">' + esc(r.name) + ' rejected by the Program</span>';
          if (r.skipState === 'warn') return '<span class="w">' + esc(r.name) + ' skipped ' + (r.skipped != null && r.slots ? r.skipped + ' of ' + r.slots + ' slots' : 'leader slots') + '</span>';
          if (r.delegStatus === 'failing') return '<span class="w">' + esc(r.name) + ' failing ' + (r.unmet.length || 1) + ' Program criteri' + (r.unmet.length === 1 ? 'on' : 'a') + '</span>';
          if (r.selfState !== 'ok') return '<span class="w">' + esc(r.name) + ' self-stake near the minimum</span>';
          if (r.verState === 'unknown') return '<span class="w">' + esc(r.name) + ' has no version in gossip</span>';
          return '<span class="w">' + esc(r.name) + ' needs a look</span>';
        };
        const parts = crit.concat(warn).slice(0, 3).map(headline);
        const more = crit.length + warn.length - 3;
        if (more > 0) parts.push('+' + more + ' more');
        return { status: parts.join(' · '), sub: '<b>' + ok.length + '</b> of ' + n + ' healthy · Details for the per-validator list' };
      }

      // Crisp vector "X1" sign drawn over the artwork (the letters painted into
      // the image were removed so they don't blur when the photo is scaled).
      const X1_SIGN = '<svg class="fleet-x1" viewBox="0 0 112 72" aria-hidden="true" focusable="false">' +
        '<g class="tube"><path d="M10 7 L56 65 M56 7 L10 65"/><path d="M74 19 L90 7 L90 66"/></g>' +
        '<g class="core"><path d="M10 7 L56 65 M56 7 L10 65"/><path d="M74 19 L90 7 L90 66"/></g></svg>';
      const isOffline = (r) => r.delinquent;
      const isIssue = (r) => r.sev !== 'ok' && !r.delinquent;
      function renderBar(rows) {
        const n = rows.length, ok = rows.filter(r => r.sev === 'ok').length;
        const offline = rows.filter(isOffline).length, issues = rows.filter(isIssue).length;
        const cls = rows.some(r => r.sev === 'crit') ? 'has-crit' : rows.some(r => r.sev === 'warn') ? 'has-warn' : '';
        // The live epoch: the one the skip numbers belong to, else the page's own getEpochInfo
        // (re-synced every 90 s by network-live.js), else the last epoch the page knows of.
        const baseEpoch = typeof liveEpochNumber === 'function' ? liveEpochNumber() : null;
        const epochNow = (_prod && _prod.epoch != null) ? _prod.epoch
          : baseEpoch != null ? baseEpoch
          : (typeof currentEpochNumber === 'number' ? currentEpochNumber : null);
        const epochTitle = (_prod && _prod.epoch != null)
          ? ' title="Leader-slot numbers: epoch ' + esc(_prod.epoch) + ' up to slot ' + esc(_prod.lastSlot) + ' (finalized)"' : '';
        const t = summaryText(rows);
        const R = 29, C = 2 * Math.PI * R, frac = n ? ok / n : 0;
        const stat = (key, label, count) => count
          ? '<button type="button" class="fleet-stat ' + key + (_filter === key ? ' active' : '') + '" data-action="fleet-filter" data-filter="' + key + '" title="Show only these"><b>' + count + '</b><small>' + label + '</small></button>'
          : '<div class="fleet-stat ' + key + '"><b>0</b><small>' + label + '</small></div>';
        return '<div class="fleet-bar ' + cls + (_open ? ' open' : '') + '" id="fleetBar">' +
          '<div class="fleet-art">' + X1_SIGN + '</div>' +
          '<div class="fleet-main">' +
            '<div class="fleet-title">FLEET <em>HEALTH</em></div>' +
            '<div class="fleet-status"><span class="t">' + t.status + '</span></div>' +
            (t.sub ? '<div class="fleet-subline">' + t.sub + '</div>' : '') +
          '</div>' +
          '<div class="fleet-stats">' +
            '<div class="fleet-ring" role="img" aria-label="' + ok + ' of ' + n + ' healthy">' +
              '<svg viewBox="0 0 66 66"><circle class="track" cx="33" cy="33" r="' + R + '"/>' +
              '<circle class="val" cx="33" cy="33" r="' + R + '" stroke-dasharray="' + (C * frac).toFixed(1) + ' ' + C.toFixed(1) + '"/></svg>' +
              '<div class="txt"><b>' + ok + '/' + n + '</b><small>HEALTHY</small></div></div>' +
            stat('offline', 'Offline', offline) + stat('issues', 'Issues', issues) +
            (epochNow != null ? '<div class="fleet-stat ep"' + epochTitle + '><small>Epoch</small><b>' + esc(epochNow) + '</b></div>' : '') +
          '</div>' +
          '<button type="button" class="fleet-bar-btn" data-action="fleet-toggle" aria-expanded="' + (_open ? 'true' : 'false') + '" aria-controls="fleetBoard">' + (_open ? 'Hide <span class="chev">▲</span>' : 'Details <span class="chev">▼</span>') + '</button>' +
          '</div>';
      }

      const scoreCls = (s) => s == null ? 'fleet-dim' : s >= 95 ? 'fleet-good' : s >= 80 ? 'fleet-warnc' : 'fleet-bad';
      function cellSkip(r) {
        if (r.skipSrc === 'loading') return '<span class="fleet-dim">…</span>';
        if (r.skipSrc == null) return '<span class="fleet-dim">—</span><span class="fleet-sub">not available</span>';
        const snap = r.skipSrc === 'snapshot' ? ' · ep ' + esc(r.skipEpoch) + ' snapshot' : '';
        const tip = ' title="' + (r.skipSrc === 'live' ? 'Epoch ' + esc(r.skipEpoch) + ' so far, finalized' : 'Delegation Program snapshot, epoch ' + esc(r.skipEpoch)) +
          (r.clusterSkip != null ? ' · cluster ' + pct(r.clusterSkip) : '') + '"';
        if (!r.slots) return '<span class="fleet-dim"' + tip + '>—</span><span class="fleet-sub">no leader slots yet' + snap + '</span>';
        const c = r.skipState === 'crit' ? 'fleet-bad' : r.skipState === 'warn' ? 'fleet-warnc' : '';
        return '<span class="' + c + '"' + tip + '>' + pct(r.skip) + '</span><span class="fleet-sub">' + r.skipped + '/' + r.slots + ' slots' + snap + '</span>';
      }
      function cellVer(r) {
        if (!r.ver) return '<span class="fleet-warnc">unknown</span>' + (r.minVer ? '<span class="fleet-sub">min ' + esc(r.minVer) + '</span>' : '');
        if (r.verState === 'below') return '<span class="fleet-bad">v' + esc(r.ver) + '</span><span class="fleet-sub fleet-bad">min ' + esc(r.minVer) + '</span>';
        return '<span class="fleet-good">v' + esc(r.ver) + '</span>';
      }
      function cellDeleg(r) {
        if (r.delegStatus === 'none') return '<span class="fleet-pill dim">Not enrolled</span>';
        if (r.delegStatus === 'rejected') return '<span class="fleet-pill bad">Rejected</span><span class="fleet-sub">' + (r.unmet.length || 1) + ' unmet</span>';
        if (r.delegStatus === 'failing') return '<span class="fleet-pill warn">Failing</span><span class="fleet-sub">' + esc(r.unmet.join(', ') || 'see Details') + '</span>';
        return '<span class="fleet-pill ok">Approved</span><span class="fleet-sub">' + (r.delegated > 0 ? num(r.delegated) + ' XNT delegated' : 'awaiting delegation') + '</span>';
      }
      function cellSelf(r) {
        if (r.self == null) return '<span class="fleet-dim">—</span>';
        if (r.selfState === 'below') return '<span class="fleet-bad">' + num(r.self) + '</span><span class="fleet-sub fleet-bad">short by ' + num(r.minSelf - r.self) + '</span>';
        return num(r.self) + '<span class="fleet-sub' + (r.selfState === 'near' ? ' fleet-warnc' : '') + '">' + num(r.self - r.minSelf) + ' over min</span>';
      }
      function cellLast(r) {
        if (!r.lastEpoch) return '<span class="fleet-dim">…</span>';
        return '<span class="fleet-good">' + num(r.lastEpoch.xnt, 2) + '</span><span class="fleet-sub">#' + esc(r.lastEpoch.epoch) + '</span>';
      }
      function logo(r) {
        const letter = esc((r.name || '?').charAt(0).toUpperCase());
        return r.iconUrl
          ? '<span class="fleet-logo"><img src="' + safeUrl(r.iconUrl) + '" alt="" data-onerror="img-fallback-text" data-fallback="' + letter + '"></span>'
          : '<span class="fleet-logo">' + letter + '</span>';
      }
      const issuesHtml = (r) => '<div class="fleet-issues">' + r.issues.map(i => '<span class="fleet-issue ' + i.sev + '">' + i.html + '</span>').join('') + '</div>';
      const statusPill = (r) => r.delinquent ? '<span class="fleet-pill bad">DELINQUENT</span>' : '<span class="fleet-pill ok">VOTING</span>';
      const shortVote = (v) => esc(v.slice(0, 4)) + '…' + esc(v.slice(-4));

      function renderTable(rows, stateCls) {
        const shown = _filter === 'offline' ? rows.filter(isOffline) : _filter === 'issues' ? rows.filter(isIssue) : rows;
        const trs = shown.map(r =>
          '<tr class="sev-' + r.sev + '" data-action="fleet-row" data-vote="' + esc(r.vote) + '" title="Open ' + esc(r.name) + ' in Validator Lookup" tabindex="0">' +
          '<td><div class="fleet-name">' + logo(r) + '<div class="fleet-name-text">' + esc(r.name) + '<small>' + shortVote(r.vote) + ' · ' + statusPill(r) + '</small></div></div></td>' +
          '<td>' + issuesHtml(r) + '</td>' +
          '<td class="r"><span class="' + scoreCls(r.score) + '">' + (r.score == null ? '—' : num(r.score, 1)) + '</span></td>' +
          '<td class="r">' + cellSkip(r) + '</td>' +
          '<td>' + cellVer(r) + '</td>' +
          '<td>' + cellDeleg(r) + '</td>' +
          '<td class="r">' + cellSelf(r) + '</td>' +
          '<td class="r">' + cellLast(r) + '</td>' +
          '</tr>').join('');
        const cards = shown.map(r =>
          '<div class="fleet-card sev-' + r.sev + '" data-action="fleet-row" data-vote="' + esc(r.vote) + '" tabindex="0">' +
          '<div class="fleet-name">' + logo(r) + '<div class="fleet-name-text">' + esc(r.name) + '<small>' + shortVote(r.vote) + '</small></div></div>' +
          '<div>' + statusPill(r) + '</div>' +
          issuesHtml(r) +
          '<div class="fleet-kv">' +
          '<div><label>Score</label><span class="' + scoreCls(r.score) + '">' + (r.score == null ? '—' : num(r.score, 1)) + '</span></div>' +
          '<div><label>Skip · epoch</label>' + (r.skipSrc === 'loading' ? '…' : r.skip == null ? '—' : pct(r.skip) + ' <small>' + r.skipped + '/' + r.slots + (r.skipSrc === 'snapshot' ? ' · ep ' + esc(r.skipEpoch) : '') + '</small>') + '</div>' +
          '<div><label>Version</label>' + cellVer(r) + '</div>' +
          '<div><label>Delegation</label>' + (r.delegStatus === 'approved' || r.delegStatus === 'delegated' ? '<span class="fleet-good">Approved</span>' : r.delegStatus === 'none' ? '<span class="fleet-dim">—</span>' : '<span class="' + (r.delegStatus === 'rejected' ? 'fleet-bad' : 'fleet-warnc') + '">' + esc(r.delegText) + '</span>') + '</div>' +
          '<div><label>Self-stake</label>' + (r.self == null ? '—' : num(r.self)) + '</div>' +
          '<div><label>Last epoch</label>' + (r.lastEpoch ? num(r.lastEpoch.xnt, 2) : '…') + '</div>' +
          '</div></div>').join('');
        const empty = '<div class="fleet-empty">Nothing in this group.</div>';
        const cfg = window.delegationConfig || {};
        return '<div class="fleet-board ' + (stateCls || '') + '" id="fleetBoard"' + (_open ? '' : ' hidden') + '>' +
          '<div class="fleet-tbl-wrap"><table class="fleet-tbl">' +
          '<colgroup><col class="c-name"><col class="c-issues"><col class="c-score"><col class="c-skip"><col class="c-ver"><col class="c-deleg"><col class="c-self"><col class="c-earn"></colgroup>' +
          '<thead><tr><th>Validator</th><th>Issues</th><th class="r">Score</th><th class="r">Skip · epoch</th><th>Version</th><th>Delegation Program</th><th class="r">Self-stake XNT</th><th class="r">Last epoch</th></tr></thead>' +
          '<tbody>' + (trs || '<tr><td colspan="8">' + empty + '</td></tr>') + '</tbody></table></div>' +
          '<div class="fleet-cards">' + (cards || empty) + '</div>' +
          '<div class="fleet-foot"><span>Click a row → Validator Lookup</span>' +
          '<span>Checks: delinquency · leader-slot skips vs cluster · version vs Foundation minimum' + (cfg.minValidatorVersion ? ' <code>' + esc(cfg.minValidatorVersion) + '</code>' : '') +
          ' · Delegation Program criteria · self-stake vs <code>' + num(cfg.minSelfStake ? Number(cfg.minSelfStake) / 1e9 : DEFAULT_MIN_SELF) + '</code> XNT</span>' +
          '<span>Same rules as the 🔔 Telegram alerts</span></div>' +
          '</div>';
      }

      function render() {
        const host = document.getElementById('fleetHealth');
        if (!host) return;
        if (!_validators.length) { host.innerHTML = ''; return; }
        const rows = sortRows(_validators.map(evaluate));
        if ((_filter === 'offline' && !rows.some(isOffline)) || (_filter === 'issues' && !rows.some(isIssue))) _filter = 'all';
        const stateCls = rows.some(r => r.sev === 'crit') ? 'has-crit' : rows.some(r => r.sev === 'warn') ? 'has-warn' : '';
        host.innerHTML = renderBar(rows) + renderTable(rows, stateCls);
      }

      // ── Hooks: re-render when the async sources arrive ───────────
      function hookSources() {
        if (_hooked) return; _hooked = true;
        if (window.RewardsLedger && typeof window.RewardsLedger.load === 'function') { try { Promise.resolve(window.RewardsLedger.load()).then(render, () => {}); } catch (e) {} }
      }
      const snapshotMode = () => typeof isSnapshotMode === 'function' && isSnapshotMode();
      // Live leader-slot production (one call, cached 60 s in core.js) + the Program snapshot
      // (re-read by delegation.js once its copy is 10 min old). Each re-renders when it lands.
      function refreshLive() {
        if (typeof fetchEpochBlockProduction === 'function' && !snapshotMode()) {
          if (!_prod) _prodState = 'loading';
          fetchEpochBlockProduction().then((p) => { _prod = p; _prodState = 'ok'; render(); }, (err) => {
            console.warn('[fleet] leader-slot production unavailable:', err && err.message);
            if (!_prod || Date.now() - _prod.at > PROD_KEEP_MS) { _prod = null; _prodState = 'failed'; }
            render();
          });
        } else { _prod = null; _prodState = 'failed'; }
        if (typeof window.delegLoad === 'function') { try { window.delegLoad().then(render, () => {}); } catch (e) {} }
      }
      function portfolioOpen() { const t = document.getElementById('portfolioTab'); return !!(t && t.classList.contains('active')); }
      function armTimer() {
        if (_timer) return;
        _timer = setInterval(() => {
          if (!_validators.length || document.hidden || !portfolioOpen()) return;
          if (typeof PowerSaver !== 'undefined' && PowerSaver && !PowerSaver.gate('fleet-live', 10 * 60 * 1000)) return;
          refreshLive();
        }, LIVE_REFRESH_MS);
      }

      // Called by loadPortfolio() with the validators it just rendered cards for.
      window.fleetRender = function (validators) {
        _validators = Array.isArray(validators) ? validators : [];
        if (_validators.length) refreshLive();
        render();
        hookSources();
        armTimer();
      };
      // Called when the per-card rewards stream in (cards.js) so the
      // "Earned · epoch" column fills without waiting for a full reload.
      window.fleetRefresh = function () { if (_validators.length) render(); };

      Actions.register({
        'fleet-toggle': () => { _open = !_open; writeOpen(_open); render(); },
        'fleet-filter': (el, e, d) => { _filter = (_filter === d.filter) ? 'all' : d.filter; if (!_open) { _open = true; writeOpen(true); } render(); },
        'fleet-row':    (el, e, d) => { if (d.vote && typeof lookupValidator === 'function') lookupValidator(d.vote); },
      });
      // Keyboard: Enter / Space on a focused row opens it
      document.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.matches && e.target.matches('[data-action="fleet-row"]')) {
          e.preventDefault(); const v = e.target.dataset.vote; if (v && typeof lookupValidator === 'function') lookupValidator(v);
        }
      });
    })();
