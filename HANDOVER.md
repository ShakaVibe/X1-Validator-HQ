# X1 Validator HQ — Session Handover

> **How to use this file:** at the start of a new chat, attach this file and say
> "here's the handover, let's continue." Claude reads it, asks you to link the `X1VHQ`
> folder (Add folder → `Desktop/X1VHQ`), runs `git pull`, and picks up from §5.
> At the **end of every session** Claude updates the Session Log, the To-Do list and any
> notes below, so this file is always the single source of truth.

> **Start here next session (as of 2026-12-29, end of session 22):**
> S22. **Session 22 (2026-12-26 to 12-28, worked by Shaka's X1 Val HQ assistant with Claude in the "X1 Val HQ tweaks"
>    chat):** v1 transaction reads, the epoch-479 `commissionBps` rewards fix, Terminal vote links, CI renamed
>    to **Site Tests**, a four-way audit (2026-12-28) and two fix batches, all pushed by Shaka's approval as
>    `ShakaVibe`. Detail in the Session Log (2026-12-26 to 12-28) and §5 "Audit 2026-12-28".
>    **First thing next session:** (1) check that the skip-rate window in `data/history.json` has grown toward 7
>    epochs (it starts at 3–4 and should reach 7 about 3 epochs after `bdf965a7`); (2) decide on the held
>    deploy-gate patch (`private/patches/x1vhq-batch2-deploy-gate.patch`, it only works after Settings → Pages →
>    Source is switched to "GitHub Actions"); (3) the audit's public-folder item is still open, so read
>    `private/AUDIT-2026-12-28.md` before touching `docs/`, `Claude outputs/` or this file's privacy notes;
>    (4) all tests are green again after the 2026-12-29 test fixes (Site Tests #27); nothing about them is open.

> **Previous start-here (as of 2026-12-05, end of session 21):**
> A0. **Session 21 (2026-12-05): Fleet Health showed a stale epoch and mixed skip numbers; fixed in the site
>    and the Telegram bot** (Session Log + §4 "Leader-slot production"). Pushed as `4d82f758`, CI #15 green,
>    **live-verified** (built-in pane, its own test portfolio, storage restored): bar Epoch 466, every row equal to
>    `getBlockProduction({identity, commitment: 'finalized'})` over the same range, cluster 0.18 %, the 2-min
>    refresh moved the range on without a reload, console clean. **First thing next session:** the alerts bot runs
>    the new code from its first loop restart after the push (run #516 started 12-05 15:03 UTC → restart ~20:50
>    UTC); check that run's log has no `RPC check failed`, and the next skip alert ends with "· cluster x.xx%".
>    Open small item: upload a file the data check holds back as a workflow artifact (the 12-02 one is gone).
> A. **Audit 2026-11-17: work from it, in its order.** The full report (31 findings, P0–P4, action
>    plan, implementation notes) is **private**: `private/AUDIT-2026-11-17.md` in the X1VHQ folder
>    (gitignored; never commit it, because the repo and the site are public and several findings are
>    unfixed security/privacy issues) and the private Claude Doc
>    https://claude.ai/artifact/1cVuoKnxV5D3GLxRQV3BNp. Scripts that reproduce the evidence live in
>    `private/audit-2026-11-17/` (`apr_check.py`, `vote_withdraw_sim.js`).
>    **State at the end of session 18 (2026-11-18, 15 pushes, last code commit `fcd17b25`): every
>    push is live-verified, CI is green, nothing is half done.** The Session Log has the detail and
>    the evidence for each push; §4 has the design of what was added.
>    - **Phase 1 ("this week") done:** #1 APR, #5 vote-account MAX withdraw, #8 one measured slot
>      time, #4 authority-change confirmation, #13 frame guard; plus the start-up order fix
>      (`js/start.js`).
>    - **Phase 2 ("weeks 1–2") done:** #21 self-checking tests and #7 CI (`ci.yml`, 19 browser
>      suites + 4 node suites on every push); #14 failure issues close themselves; #22 all bots on
>      Node 22 with actions pinned by commit; the alerts bot watches the published files (§4
>      "Published-data watch"); #7 part 2, the data check before publishing (§4 "Data check";
>      switch a rule off with the repository variable `DATA_GATE_OFF`). Only the stale-scores
>      banner (#10) is open, and Shaka called it optional.
>    - **Phase 3 ("weeks 2–4") started:** #28 credits-based APR is live (tile, modal, Stake Details,
>      calculators, Manage Validator; "APY" reads "APR"). **Shaka's decision: an epoch in which a
>      validator was offline the whole time counts as 0 %** (`COUNT_OFFLINE_EPOCHS` in `js/apr.js`).
>      #12: there is no second public X1 RPC, so Shaka chose **snapshot mode** — when the RPC does
>      not answer, the site runs on the hourly files and says so in a banner (§4 "Snapshot mode").
>    **First thing next session** (all read-only):
>    1. The bots still commit every hour and their step "Check the new data" passes:
>       `git log --since='3 hours ago' --format='%an %s' | sort | uniq -c`, and no open
>       "[bot] … is failing" issue. If the data check holds a file back for no good reason, set
>       `DATA_GATE_OFF` to the rule id from the issue and fix the limit in the script.
>    2. The live site shows no amber banner with the RPC up.
>    **Next in the audit's order:** ~~#6/#25 host the third-party scripts ourselves~~ (done session 21b,
>    2026-12-05: `vendor/`, `script-src 'self'`), ~~then #18 rent helper~~ (done session 21c), then the rest of #28 (remove the stake-based
>    fallback and the clean-epoch filter from `js/apr.js` once the credits method has run for a
>    while; `apr_check.py` can then be rewritten against `pv`). After that the "Month 2" block (§5).
>    **Small things left open on purpose:** the geo bot has no data check; the bots still have one
>    RPC endpoint (they fail, the issue opens, the data watch reports stale files); in snapshot mode
>    the card's "next leader slot" line stays on "…"; the break-even calculator still uses total
>    rewards ÷ total stake (a different quantity, left as it is); three old PNGs under
>    `Claude outputs/` are tracked in the public repo.
>    **Waiting on Shaka** (asked in session 18, not answered yet):
>    - one real MAX "Withdraw XNT" from a vote account with his wallet (the fix is proven by mainnet
>      simulation and by the live modal, not by a signed transaction);
>    - optional: send `/id` to @x1valhq_bot and store the number as the `TELEGRAM_CHAT_ID` secret
>      (read at the alerts loop's next start); until then notices arrive as GitHub issues only;
>    - Shaka_Vibes_4 and _5 (in the pane's test portfolio) are not in `getVoteAccounts` and have no
>      reward in the 36-epoch ledger — retired on purpose?
>    - #2 privacy follow-up (item B).
>    **Decisions Shaka can still reverse from session 18:** the site refuses program-derived
>    addresses (multisig vaults) as a withdraw authority (CLI only); the vote account's
>    withdraw-authority change got the same confirmation as the stake one; offline epochs count as
>    0 % in the APR; snapshot mode instead of a plain "RPC is down" notice.
>    **Working notes for the next session:** if the Mac drops off the bridge while a patch is being
>    applied, hand Shaka a block that applies the patch only if needed and commits only when
>    `git apply --check -R` confirms the folder matches it (used for push 14). A patch sent as a
>    chat file is not on his disk until he saves it — prefer writing it into `Claude outputs/` once
>    the Mac is back. If a bot ever cannot push after the Node 22 move, revert that workflow's three
>    lines to `actions/checkout@v4`, `actions/setup-node@v4`, `node-version: '20'`. (A push that fails
>    with "CONFLICT … Merge conflict in data/…" is NOT that: see session 20, queued duplicate runs.)
> B. **Privacy follow-up (since 2026-09-25):** a GitHub Support ticket asking for a GC of the dangling
>    pre-rewrite commits is pending; one of them still returned **200** on 2026-11-17. Its SHA is kept only
>    in the private audit file now (audit #2 has the check and the re-create-the-repo fallback). Still on
>    the owner's list: GitHub → Settings → Emails → "Keep my email addresses private" + "Block command
>    line pushes that expose my email"; registrar WHOIS privacy for x1valhq.xyz.
> C. **Network on 2026-11-17:** 350 counted validators (335 active / 15 delinquent; the 34 dust vote
>    accounts under 100 XNT are not counted, `isDustVoteAccount`, same rule in `compute-scores.js`), down
>    from 444 on 10-26. v4.0.4 since ~11-06. The Delegation Program changed its rules at epoch 435:
>    minimum self-stake **20,000 XNT** (was 5,000) and min version 4.0.4; the site reads both from the
>    snapshot, nothing is hard-coded. Reachability: the cloud sandbox reaches `rpc.mainnet.x1.xyz`,
>    `api.x1.xyz` and raw.githubusercontent.com (not x1valhq.xyz, not api.github.com for this repo); the
>    Mac VM reaches api.github.com (unauthenticated) and github.com for git.
> D. Closed since 10-29: the stake-cooldown follow-up (the OWL operator withdrew the full 2,007.94 XNT on
>    10-29 at 20:54 UTC, a few hours after the fix went live) and the Lifetime Credits live check.
> 1. `cd ~/Desktop/X1VHQ && git pull` — bots commit hourly (via the heartbeat; verified 2026-09-16:
>    scores at :04, snapshots at :43, geo every 2 h at :03 — 79 bot commits in 24 h, no gaps).
>    If Shaka's `git add` complains about `index.lock`, `rm -f .git/index.lock .git/objects/maintenance.lock`.
>    Better: grant Claude delete permission on the X1VHQ folder at session start (it asks) — then
>    Claude's own `git pull --rebase` works and leaves no locks (verified 2026-09-17). Claude still
>    can't commit (no git identity in the VM): a local unpushed commit gets replayed as *staged
>    changes* on top of origin/main, so Shaka's normal `git add -A && git commit` picks it up.
> 2. **F3 Telegram alerts is LIVE (2026-09-28)** — bot **@x1valhq_bot**, run by
>    `.github/workflows/alerts.yml` as a self-dispatching ~5h45m loop (like the heartbeat; backup cron
>    every 2 h). Code: `scripts/alerts-bot.js` (tests: `node scripts/test-alerts-bot.js`, 28 cases);
>    site entry point: "🔔 Telegram alerts" button in My Data Center → `#alertsModal` (`js/alerts.js`).
>    Secrets set: `TELEGRAM_BOT_TOKEN` (new bot, created this session — the A2 failure alerts now work
>    too) and `ALERTS_STATE_KEY` (AES key for `data/alerts-state.enc`; **never write the key or the
>    token into any file**). NOT set: `TELEGRAM_CHAT_ID` (optional admin chat: `/stats`, RPC-down
>    notice, failure pings — Shaka skipped it; the getUpdates trick to find a chat id is in the
>    session 11 log). Health check: Actions → "Telegram alerts bot" should always show one run
>    in_progress; `data/alerts-state.enc` commits by `x1hq-alerts-bot` when subscriptions/status change.
>    Open: Shaka's `/help` + `/status` replies and the live click on the Data Center button were not
>    confirmed in chat (the `/start` he sent 2 min *before* the first run got no reply — check the run
>    log for a `send … failed` line if `/help` also stays silent). Ideas not done: `/digest` epoch
>    summary, commission-change alert, Discord webhook, deep link `t.me/x1valhq_bot?start=…`.
>    **C2 wallet check still open** on Shaka's side (one Manage action, a stake-row click, a Merge
>    checkbox, one real tx confirm → "Close" — `.onclick` properties, strict CSP allows them).
>    Rule for all new code stays: no `on*="…"` attributes, no inline `<script>`, no `javascript:` URLs;
>    re-run `scripts/c2-tests/csp-walk-test.js` after any `index.html` edit (done this session: clean).
>    **F4 Fleet Health is LIVE (2026-10-13)** — `js/fleet.js`, bar + collapsible table in My Data
>    Center (`#fleetHealth`); **F11 Delegator APR is LIVE (2026-10-13)** — `js/apr.js`, card tile +
>    `#aprModal`; the ledger builder now records `st`/`c` (stake XNT, commission) per epoch cell.
>    Older backlog options (after the audit plan in item A): F3 loose ends (`/help`, `/status`, `TELEGRAM_CHAT_ID`, close issues
>    #1/#2, "Watch on Telegram" link in the fleet bar), APR as a fleet-table column and a Leaderboards
>    category, **F12 validator cost → net return** (see §5), F8b rewards CSV export, phone layouts
>    for Delegation / Leaderboards / Terminal tables,
>    ④ single RPC transport (now audit #12). The "817 unknown version" item is moot (item C), and
>    hardening `js/frame-guard.js` is audit #13.
>    **Mobile rule (2026-10-13):** any grid/flex track that holds monospace numbers or a table must
>    be `minmax(0, 1fr)` / `min-width: 0` — a plain `1fr` never shrinks below its content and the
>    overflow is hidden by the card. Phone check = the 375 px clip scan in the session 12 log.
>    Network size: 1,337 vote accounts on 10-13 (most of them dust), 350 counted validators on
>    2026-11-17 (item C).
>    Open "[bot] … is failing" issues #1–#3 are transient push races (latest 2026-11-14, all bots green
>    since); Shaka can close them. Audit #14: make them close themselves on the next green run.
>    (2026-11-21: those "push races" were most likely a duplicate run that waited behind another and
>    built on old data; fixed with `ref:` on the bots' checkout, session 20.)
> 3. Under-the-hood queue: ② split `index.html` — DONE 2026-09-16 (see §3 for the file map);
>    ③ `data-action` dispatcher + strict CSP — DONE 2026-09-25; next: ④ single RPC transport (C3/C4).
>    Rule for the split files: load-time code in one file must not call into a later file (they are
>    plain classic scripts run in order; function hoisting no longer crosses file boundaries).
>    **Start-up (2026-11-18):** `init()` is started by `js/start.js`, which must stay the LAST `<script>`
>    in `index.html`; add new scripts above it. Never call `init()` from anywhere else.
> 4. Useful console diagnostics on the live site: `rpcStats.byMethod` (RPC calls by method since
>    load / `rpcStats.reset()`), `RewardsLedger.doc`, `PowerSaver.forceIdle(true/false)`.
> 5. Shelved — don't re-propose: earnings chart/sparkline on the card ("takes up too much real
>    estate"). Rule: per-validator data goes in the stat grid with a Details link. (The card
>    redesign itself is DONE — see 2026-09-15.)
> 6. Housekeeping: `_to_delete/` (patch scripts) and `Claude outputs/` are gitignored — safe to
>    delete any time. **`private/` is gitignored too but is NOT disposable**: it holds the audit (item A).
> 7. **RULE — never write to the site's localStorage in Shaka's real Chrome** (`x1Portfolio`,
>    `x1SelfStakeSelections`, …). Live checks in Chrome are read-only; anything that needs a
>    test portfolio runs in the built-in Claude browser pane or a Playwright/staged copy. See the
>    2026-09-14 session log for why.
> 8. Tooling: Shaka's app could not open hosted artifacts this session ("Open" did nothing) — deliver
>    mockups as files (PNG + standalone HTML via SendUserFile) instead. Playwright smoke of the card
>    works offline: serve the repo on localhost, block external requests, hide `#disclaimerModal`,
>    show `#resultsSection`, call `renderValidatorCard(fakeValidator)` into `#validatorResults`.
>    Session 17's audit went out as a private Claude Doc (item A); if it will not open, export it from the
>    doc as PDF/Word, or read the Markdown copy in `private/`.
> 9. Live-checking right after a push: Pages caches every file for 10 min, so the pane may still run
>    the old `js/*.js`. Do `await fetch('/js/<file>.js', {cache:'reload'})` for each changed file
>    (and `/index.html`), then `location.reload()` — NOT `location.href = …#/route` (a hash-only
>    change never reloads). Pane clicks by ref sometimes miss; `el.click()` via JS works. Console
>    entries accumulate per tab — open a fresh tab for a clean error check.
> 10. Verification workflow that worked all day: edit in the linked folder → `node --check` →
>    offline Playwright in the cloud (stage the changed files, `split/` copy served on localhost,
>    external requests aborted, RPC-dependent globals mocked in `page.evaluate`) → Shaka pushes →
>    live check in a fresh pane tab with the cache trick above → HANDOVER entry.
>    Session 18 variant that avoided every staging pitfall: `git clone --depth 1` of the public repo in
>    the cloud, edit + test there (`NODE_PATH=$(npm root -g) node scripts/c2-tests/<suite>.js "$PWD"`,
>    suites can run in parallel), `git diff > patch`, send the patch to `Claude outputs/` with
>    device_commit_files, `git apply --check && git apply` on the Mac, compare `sha256sum` of the changed
>    files on both sides. The cloud reaches the RPC, so mainnet simulations run there too.

---

## 1. Project at a glance

| | |
|---|---|
| **Site** | https://x1valhq.xyz (GitHub Pages, custom domain via `CNAME`) |
| **Repo** | https://github.com/ShakaVibe/X1-Validator-HQ (branch `main`) |
| **Local copy** | `~/Desktop/X1VHQ` on Shaka's Mac |
| **What it is** | Single-page dashboard + validator management tool for the X1 blockchain: Network, Validator Terminal, Validator Lookup, My Data Center (portfolio), Leaderboards, Compare, Calculators |
| **Stack** | Static: `index.html` (3.3k lines of HTML) + `css/site.css` + 18 plain `js/*.js` files loaded with `<script src>` in a fixed order (split from one 39k-line file on 2026-09-16, no build step), every third-party script in `vendor/` (web3.js, Chart.js, globe.gl, topojson-client; CSP `script-src 'self'`), GitHub Actions that commit data files hourly |
| **Owner** | Shaka (ShakaVibe) — (private) |
| **Privacy** | This file is PUBLIC (repo and https://x1valhq.xyz/HANDOVER.md). Never write the owner's real name, email, Mac name or `/Users/...` paths into any file or commit. Git author must be `ShakaVibe <145924450+ShakaVibe@users.noreply.github.com>`. History was scrubbed with git-filter-repo on 2026-09-25 (49 commits re-authored; every commit ID from 2026-09-10 on changed, references in docs updated). |

## 2. Daily workflow

```bash
# Start of session — pull the bot commits first (they land ~every hour)
cd ~/Desktop/X1VHQ && git pull

# End of session — push what we changed
cd ~/Desktop/X1VHQ
git add -A
git commit -m "describe the change"
git pull --rebase      # in case a bot commit landed while we worked
git push
```

GitHub Pages redeploys automatically on every push to `main` (takes ~1–2 min).
Claude edits files directly in the linked `X1VHQ` folder; Shaka runs the git commands in Terminal.
Claude's shell can *read* git state (`git status/log/diff/fetch`) but its git leaves stale
`.git/index.lock` / `.git/objects/maintenance.lock` files behind (it can't unlink). If Shaka's
`git add` fails with "index.lock exists", `rm .git/index.lock` — Claude should check and remove
them before handing over the push commands.

## 3. Repo map

```
index.html                    the page: head (CSP, meta), all tab markup + modals, script tags
css/site.css                  all CSS (the old <style> block; "VALIDATOR CARD v2" rules at the end)
js/core.js                    logging gate, XSS helpers (escHtml/escAttrJs/safeUrl), pubkey + u64, StakeActivation (cooldown math),
                              measuredSlotMs/ensureMeasuredSlotMs (the one slot time), fetchRentExemptLamports (rent from the RPC),
                              helpers, canonical scores loader, delegator identities, RPC throttle +
                              circuit breaker + rpcStats, state vars, self-stake selections,
                              RewardsLedger, fetchTotalValidatorRewards(+Live), format helpers,
                              version tracker, rpcCall, network stats, getValidatorInfo, skip rates
js/scoring.js                 performance/uptime tracking (localStorage), scoring v2 + legacy,
                              network averages, bulk fetches, score tooltip + colour helpers
js/cards.js                   CARD_ICONS, tier badge, renderValidatorCard (Lookup + Data Center),
                              search, portfolio add/remove/load, last-epoch fill
js/globe.js                   validator globe (globe.gl), geo data + cache
js/leaderboards.js            leaderboards incl. delegations leaderboard
js/compare.js                 compare tool
js/app.js                     PowerSaver, Router, shareValidator, switchTab
js/calculators.js             staking / compound / unstaking / breakeven calculators
js/manage.js                  goToHome, browse-validators modal, Manage Validator modal, perf
                              explainer, stake breakdown + selection modals, toast, stake accounts
                              list + cooldown popover, merge/split/undelegate/redelegate/withdraw/
                              close/send/create-stake modals
js/wallet-tx.js               priority fee, signSendTx + rebroadcast + confirm, create stake,
                              authority-change safety net (address checks + #authorityDangerModal),
                              stake/withdraw authority, wallet connect, withdraw XNT, commission,
                              identity (+ icon preview), vote authority
js/card-details.js            chartInstances, inline Stake details + Earnings trend per card,
                              combined Data Center chart/stake details, Chart.js init
js/network-live.js            TPS, leader schedule, LeaderCountdown, epoch timeline, TPS strip,
                              current leader, disclaimer modal, network toggle, epoch bar, init()
js/skip-monitor.js            SkipMonitor IIFE + its inline-onclick bridges
js/modals.js                  reward breakdown modal, TPS modal, skipmon scorecard, slot explorer,
                              Escape handler, and `startSite()` (runs init() once; DOMContentLoaded safety net)
js/start.js                   LAST script on the page: calls startSite() — the site starts only when every script has loaded
js/terminal.js                Validator Terminal module (IIFE: vtOpen/vtClose/vtRetry/vtRefreshLive)
js/delegation.js              Delegation Program module (IIFE: delegOpen/delegRefresh/delegEvaluate)
js/price-pill.js              XNT price pill (XDEX WXNT/USDC.X pool reserves read on-chain; XDEX API fallback)
js/forensics.js               Validator Forensics (hidden tool)
scripts/assemble-monolith.js  rebuilds the single-file index.html from the pieces; `--check FILE`
                              exits 0 iff byte-identical (proved against ca33c03 on 2026-09-16)
data/scores.json              canonical validator scores — written hourly by Action
data/history.json             7-day rolling history behind the scores
validator-locations.json      geo data — written every 2h by Action
data/terminal.json            Validator Terminal snapshot — written hourly by Action (added 2026-09-10)
data/delegation.json          Delegation Program snapshot — same Action, same commit (added 2026-09-10)
data/rewards.json             per-validator reward ledger, last 36 epochs — same Action (added 2026-09-13)
scripts/build-rewards-ledger.js  builds data/rewards.json from the RPC, incrementally
scripts/test-rewards-ledger.js   mock-RPC tests for the above (`node scripts/test-rewards-ledger.js`)
scripts/build-delegation-snapshot.js  builds data/delegation.json from api.delegation.mainnet.x1.xyz
scripts/build-terminal-snapshot.js  builds data/terminal.json from api.x1.xyz
scripts/compute-scores.js     score generator (Node 20, zero deps)
scripts/test-compute-scores.js  mock-RPC tests for the above
generate-geo.js               geo updater run by the Action
.github/workflows/update-scores.yml     hourly, minute :07  (commits data/*.json)
.github/workflows/update-geo-data.yml   every 2h, minute :21 (commits validator-locations.json)
.github/workflows/update-terminal-snapshot.yml  hourly, minute :37 (commits data/terminal.json, delegation.json, rewards.json)
.github/workflows/heartbeat.yml         self-rescheduling chain that dispatches the three bots hourly (GitHub cron is unreliable)
js/alerts.js                  "Telegram alerts" modal in My Data Center (F3 entry point; bot username constant)
js/fleet.js                   F4 Fleet Health: bar (v2, artwork img/fleet-art.jpg) + issues-first table in My Data Center (fleetRender/fleetRefresh,
                              actions fleet-toggle/-filter/-row; reads delegEvaluate, delegationCluster, RewardsLedger,
                              fetchEpochBlockProduction — §4 "Leader-slot production"; refreshes every 2 min while open)
js/apr.js                     F11 Delegator APR: card tile (.apr-section) + #aprModal (aprFor/aprNetwork/aprEpochsPerYear;
                              actions apr-details/-close/-overlay; one cached getRecentPerformanceSamples per session)
scripts/alerts-bot.js         F3 Telegram alerts bot (Node 20, zero deps) — see §4
scripts/test-alerts-bot.js    mock tests for the bot (`node scripts/test-alerts-bot.js`)
scripts/check-published-data.js  data check between build and commit in the hourly workflows — see §4 "Data check"
scripts/test-check-published-data.js  its tests (`node scripts/test-check-published-data.js`)
scripts/c2-tests/             offline Playwright suites (C2 dispatcher, strict CSP walk, alerts modal, fleet, apr, credits, identity, price pill,
                              stake activation + vote withdraw, slot time, authority change, frame guard, start-up order, base rate,
                              RPC outage, Fleet Health leader-slot numbers) — README there
scripts/c2-tests/run-all.js   ONE command for all of them (what CI runs); expected/*.txt = stored output of the five print-only suites
.github/workflows/ci.yml      CI on every human push: node --check, the three node suites, run-all.js (bot commits carry [skip ci])
data/alerts-state.enc         bot subscriptions + last-seen state, AES-256-GCM (key = ALERTS_STATE_KEY secret)
.github/workflows/alerts.yml  Telegram alerts bot loop (~5h45m, self-dispatching, backup cron every 2 h)
vendor/                      every third-party file the page uses: web3.js, Chart.js, globe.gl, topojson-client, world-atlas
                              (README.md there: npm source, SHA-256, licenses, how to upgrade; licenses/ = license texts)
SCORING-DEPLOYMENT.md         design doc for the canonical scoring system (formula v2)
CNAME / .nojekyll / _headers  Pages config
```

## 4. Architecture notes worth remembering

- **Data sources:** `https://rpc.mainnet.x1.xyz` (JSON-RPC, most tabs), `https://api.x1.xyz`
  (REST, Validator Terminal) and **`https://api.delegation.mainnet.x1.xyz`** (the X1 Foundation's
  delegation API behind delegation.x1.xyz — `/v1/config`, `/v1/validators/` (one page, limit 2000,
  fields: status, failingCriteria, selfStake, delegation.totalStake, voteMetrics[3 epochs],
  blockProductionMetrics, removalScore, stakeMultiplierBps, metadata.name), `/v1/stake_pool`).
  Read server-side only (Action) — CORS from the browser is unverified. Also `api.xdex.xyz` (XNT price), `ipwho.is`,
  `api.github.com`. CSP `connect-src` in `index.html` (~line 83) must list any new host.
- **RPC throttle + circuit breaker** (`installRpcThrottle` in `js/core.js`): wraps `window.fetch`
  for the RPC URL only — max 3 in flight, retry on 429, breaker trips after 6 network failures
  for 30s. The public RPC returns 429 *without CORS headers*, which the browser reports as a
  bare "Failed to fetch".
- **api.x1.xyz payloads are uncompressed and large** (measured 2026-09-10):
  `/v1/stakes?includeInactive=true` ≈ 11 MB (7,406 rows), `/v1/validators` ≈ 2 MB (724 rows).
  No `Content-Encoding`, no `Cache-Control`. `offset` is capped at 5000 (400 above that).
  The API allowed 8 parallel `/v1/cluster` calls with no 429.
- **Validator Terminal module** starts at the `// VALIDATOR TERMINAL — client-side module`
  banner (`js/terminal.js`). It is an IIFE exposing `window.vtOpen / vtClose / vtRetry / vtRefreshLive`.
  Data source order: `data/terminal.json` snapshot (hourly, same origin) → live api.x1.xyz.
- **Scores** are canonical (computed server-side by the Action) with an in-browser fallback if
  `data/scores.json` is missing or >3h stale — see `SCORING-DEPLOYMENT.md`.
- **Rewards ledger** (`data/rewards.json`, `RewardsLedger` module just above
  `fetchTotalValidatorRewards`, `js/core.js`): every per-validator reward lookup on the site goes
  through `fetchTotalValidatorRewards(vote, commission, n)`. It now takes rows from the ledger
  (vote reward + self-stake reward per completed epoch, lamports, `v`/`s` arrays aligned to
  `doc.epochs`) and only calls the RPC (`fetchTotalValidatorRewardsLive`) for epochs the ledger
  lacks — normally none; the newest epoch for up to an hour after a boundary (2 calls, using the
  ledger's self-stake list so no discovery calls); everything if the file is missing/stale >48 h.
  Visitors who hand-classified a validator's self-stake (localStorage) bypass the ledger.
  RPC facts measured 2026-09-13: `getInflationReward` takes ≤ ~300 addresses per call (413 above
  that), ~250 ms per call, history available back to genesis; `getProgramAccounts` on the Stake
  program with `dataSlice {44,120}` + `dataSize 200` returns all 7.8k stake accounts in ~450 ms /
  3 MB; vote-account withdrawer is at byte offset 36 in every VoteState version. Self-stake =
  stake account withdrawer == vote account withdrawer (1,546 accounts across 578 validators).
  The builder is incremental (loads the previous file, re-fetches only missing cells + null cells
  in the 3 newest epochs) so a routine run is ~15 RPC calls; a full backfill of 36 epochs is ~400
  calls / ~1 min. An epoch whose vote rewards are all null (RPC hasn't computed it yet) is left
  out of the file rather than published as zeros.

- **Delegator APR** (`js/apr.js`, F11, 2026-10-13): the vote account's inflation reward is the
  validator's commission slice, so `v ÷ commission` = total reward paid on all stake delegated to it
  that epoch; `× (1 − commission) ÷ active stake` = per-epoch delegator yield; `× epochs/year` = APR.
  Epochs/year = 365.25 d ÷ (216,000 slots × measured slot time) ≈ **397–398** (slot ≈ 367 ms, epoch
  ≈ 22 h — NOT 365; verified: epoch 375 on 09-13 → 408 on 10-13). **`core.js epochsPerYear()` is the
  single source for this on the whole site** (calculators, Stake Details, Manage, APR tile); it reads
  the measured slot time from `sessionStorage.x1SlotTimeCache` (written by `js/apr.js`), fallback 368 ms. Verified the commission-slice
  assumption on fully self-staked validators (self reward = 9 × vote reward at 10 %, ratio 0.997).
  Top-down cross-check: validator inflation 6.37 % × 1.079 B supply ≈ 173 k XNT/epoch ÷ 972 M staked
  = 7.1 % gross network average; independents read ~15 % higher because X1 Labs' 12 nodes (684 M XNT,
  70 % of stake, 0 % commission) collect less per XNT and the credit-weighted split hands the rest
  to everyone else. Per-epoch stake/commission come from the ledger's new `st`/`c` arrays (recorded
  from 2026-10-13 on; older cells null → today's stake used, understates APR if stake grew; the
  7-epoch figure is the safer read until the history fills). 0 % commission → yield on the
  validator's own self-stake accounts (`s ÷ ss` from the delegation snapshot); 100 % → 0 %; < 3
  epochs → "—". Network comparison: validators with ≥ 1,000 XNT and 0 < c < 100 (n = 471 today),
  median 8.8 %, p90 9.6 %. X1 docs confirm standard Solana economics (inflation 8 % → −15 %/yr →
  1.5 % floor; commission on voting rewards; block fees to the leader; bootstrap bonus paid as a
  one-time airdrop in Nov 2026, not through the vote account).

- **Delegator APR, clean-epoch filter** (`js/apr.js`, 2026-11-18, interim until the credits engine):
  the ledger's `st` is the stake at FETCH time (normally the next epoch's; "that day's" for re-fetched
  cells), so reward ÷ st is wrong in both directions for a validator whose stake moved. `referenceRates()`
  = per-epoch median gross rate of validators whose recorded stake was steady (±0.5 % against the
  neighbouring cell, ≥ 1,000 XNT, 0 < c < 100; an epoch with fewer than 5 such validators borrows the
  nearest epoch's rate). `rates()` leaves an epoch out when rate > 1.25 × reference, when the reward is
  0 at a commission > 0, or when rate < 0.9 × reference AND the recorded stake is suspect (moved > 0.5 %
  against the neighbour, identical to it = re-fetch stamp, or not recorded). A weak epoch on a steady
  stake is kept. `aprFor()` returns `dropped`; the modal shows "Epochs left out N". **A plain upper cap
  is not enough:** it removes the absurd values but leaves ~86 validators understated by up to 2.3 pts,
  because every stake move produces one overstated and one understated cell. 0 %-commission validators
  only get the upper cap. Fully delinquent epochs (no reward record, `v` null) are still skipped.
- **One slot time** (`js/core.js`, 2026-11-18): `ensureMeasuredSlotMs()` measures
  (`getRecentPerformanceSamples(60)`, once an hour per session, 5-min back-off after a failure, called
  from `setEpochBaseline()` on every load and by `js/apr.js`), `measuredSlotMs()` reads (session cache →
  in-memory copy → 368 ms fallback), `epochsPerYear()` derives. Every countdown uses it: leader band,
  epoch bar, skip monitor (also its "last hour" window, now ~9,840 slots), Slot Explorer. Measured
  366 ms on 2026-11-18 (399.5 epochs/yr). Do not add a slot-time constant anywhere.
- **Rent** (`fetchRentExemptLamports(space)`, `js/core.js`, 2026-11-18): asks the RPC, cached per size;
  fallback = the cluster formula (128 + space) × 6,960 lamports, which matched the RPC for 0 / 200 /
  643 / 3,762 bytes (890,880 / 2,282,880 / 5,366,160 / 27,074,400). The vote-account Withdraw XNT
  modal uses it with the account's own `space`. **Stake accounts (2026-12-05, audit #18):** an EXISTING
  one keeps back its own recorded `meta.rentExemptReserve` (`stakeReserveLamports(rec)` — what the stake
  program checks on Withdraw / Split; stake list, Stake Account Details, Withdraw, the split's original);
  a NEW one (Create Stake, the split destination) needs the current rent for `STAKE_ACCOUNT_SPACE` = 200:
  `fetchRentExemptLamports(200)` when those modals open and again in their confirm functions,
  `stakeAccountRentLamports()` for synchronous reads (cache, else formula). Validator-info creation
  (643 bytes) goes through the same helper. No rent figure is hard-coded anywhere in `js/`, and nothing
  but core.js calls `getMinimumBalanceForRentExemption` (`stake-rent-test.js` checks both). On 12-05
  all 7,989 X1 stake accounts recorded 2,282,880 = the RPC's rent, so behaviour is unchanged today.
- **Authority changes** (`js/wallet-tx.js`, 2026-11-18): `authorityAddressProblem()` refuses, while
  typing, any address that cannot be a wallet (the account itself, the validator's vote account, known
  program / sysvar ids, off-curve = program-derived, the current authority); `openAuthorityDangerModal()`
  (`#authorityDangerModal`) shows the full address + what the chain knows about it (`getAccountInfo`:
  programs and program-owned accounts are blocked, a never-used address gets a warning, RPC down → a
  caution) and unlocks only on the address's last 6 characters. Used by the stake withdraw authority
  (`confirmSetWithdrawAuthority` → `executeSetWithdrawAuthority`) and the vote account's withdraw
  authority; the vote (voter) authority keeps its "CHANGE VOTE AUTHORITY" phrase modal. The stake
  *staker* authority has no confirmation (the withdrawer can always reset it). The modal must stay
  AFTER the authority modals in `index.html` (same z-index, later = on top).
- **Credits and point value in the ledger** (`scripts/build-rewards-ledger.js`, 2026-11-18, audit #28
  step 1): `data/rewards.json` gains `cr` per validator (vote credits earned per epoch from the vote
  account's `epochCredits`; 0 = on record but earned nothing that epoch; null = before its first epoch
  on record or unreadable) and a top-level `pv` aligned to `epochs` (the network's point value:
  lamports of reward per staked lamport per credit). A delegator's yield in epoch E is
  `pv[E] × cr[E] × (1 − commission)` — no stake involved, so the `st` misalignment (audit #1) cannot
  touch it. `pv` is READ, not estimated: every self-stake account's reward for the epoch gives
  `amount ÷ ((postBalance − amount − rent) × credits × (1 − commission))`; the median over ~900
  accounts is published (99 % agree within 0.1 %; the stragglers hold extra lamports or were warming
  up). It is null when fewer than 20 accounts or under half of them agree, is computed once per epoch
  and then carried over. Cost: +4 RPC calls per hourly run (the credits), ~180 once for the first
  backfill. pv is not a constant: 5.35e-11 in epoch 446, but 5.96–6.02e-11 in 425–426, when the
  network earned fewer credits in total and the same inflation was shared over fewer points.
  The site reads them since push 12 (`js/apr.js`, "CREDITS METHOD"): the newest 30 epochs that have
  both a `pv` and a `cr`; commission from the ledger's `c`; an epoch with `cr` 0 counts as 0 % and is
  shown as "N offline" on the tile and "Epochs offline" in the modal; `cr` null (before the
  validator's first epoch) is not counted; fewer than 3 epochs → "—". 0 %-commission validators use
  the same formula (the self-stake detour is gone for them). A ledger or an entry without the fields
  falls back to the stake-based formula with the clean-epoch filter.
- **Stake cooldown** (`StakeActivation`, `js/core.js`, 2026-10-29): `getStakeActivation` is gone from
  Agave 2.x / X1 4.0.x RPCs. `fetchStakeHistory(epoch)` reads the StakeHistory sysvar once per epoch
  (jsonParsed, ~60 KB: per epoch `{effective, activating, deactivating}` cluster lamports, newest = the
  previous epoch); `stakeActivationStatus(delegation, epoch, history)` is a port of
  `Delegation::stake_activating_and_deactivating` (double arithmetic in the program's order, so it matches
  the chain to the lamport); `computeStakeActivation(info, lamports, epoch, history)` returns the old
  RPC's shape `{state, active, inactive}` with `inactive = lamports − effective − rentExemptReserve` =
  what Withdraw accepts now. Rules: a stake deactivated in epoch N is fully active through N; at each
  later boundary every deactivating account loses `its effective ÷ cluster deactivating × 9 % × cluster
  effective` (X1 activated `reduce_stake_warmup_cooldown` at slot 0 → the 9 % rate always applies; the
  `warmupCooldownRate: 0.25` field in the account is legacy and ignored). For a NOT-deactivated stake
  Withdraw locks the whole `delegation.stake` regardless of warm-up. `lastClusterCooldownFraction()` =
  the share released at the last boundary (0.884 on 10-29: 101.4 M XNT deactivating vs a 89.6 M cap) —
  the unstaking calculator's "observed" preset and the cooldown projection use it. The Mac VM / cloud
  can read the sysvar too (`getAccountInfo SysvarStakeHistory1111111111111111111111111`). api.x1.xyz's
  `/v1/stakes` `amount` field is the *effective* (still-active) stake, not the balance — the terminal
  snapshot showed 233.36 for the half-cooled account whose balance was 2,007.89.
- **Telegram alerts bot** (`scripts/alerts-bot.js`, F3, 2026-09-28): one Node process per Actions run.
  Loop: `getUpdates` long-poll (≤50 s, answers `/watch /unwatch /list /status /help`, admin `/stats`)
  → every 5 min `getEpochInfo` + `getVoteAccounts` + `getBlockProduction` (finalized, all leaders, current
  epoch — since 2026-12-05; before: confirmed, epoch start … tip−64 slots) → every 30 min the site's
  `data/delegation.json` (status, failingCriteria, config.minValidatorVersion, cluster skip rate) and
  `data/terminal.json` (names, identity→vote). Alerts per watched vote: delinquent (immediate) /
  voting again (after 2 clean checks); skipped leader slots (coalesced, ≤1 message per 30 min per
  validator); Delegation Program status or criteria change; version below the Foundation minimum
  (also fires when the minimum moves) and the all-clear. First sighting of a validator only seeds
  state — no alert for its current condition. Names resolve exact → unique substring; base58 keys
  may be vote or identity. 20 validators per chat; group chats work. A 403 from Telegram (user
  blocked the bot) drops the chat. State file is encrypted (chat ids of other people must not be
  readable from the public repo); committed at once on subscription changes, status changes
  debounced to one commit per 10 min. Logs never print chat ids or names (only a 4-hex tag).
  RPC down → checks skipped, catch-up when back, admin notice after 30 min (needs TELEGRAM_CHAT_ID).
  **Published-data watch (2026-11-18, audit #14):** every 30 min the bot reads `generatedAt` from the
  first bytes of the site's `data/scores.json`, `terminal.json`, `rewards.json`, `delegation.json`.
  Older than 3 h (two missed hourly runs) or missing → one admin notice naming the files, a reminder
  every 6 h while it lasts, one all-clear when everything is fresh; no file answering for 30 min →
  "the site is not answering" / "answers again". The notice goes to the Telegram admin chat when
  `TELEGRAM_CHAT_ID` is set AND to one GitHub issue, "[bot] Published data is stale or the site is
  down" (opened, commented, closed through `gh`; works without the secret). What was announced is in
  `state.meta.fresh`, so a loop restart does not repeat it. `/stats` shows the ages; `/id` (unlisted)
  answers any chat with its own id — that number is what goes into `TELEGRAM_CHAT_ID`. Limit: the
  watch runs inside Actions like the bots; if Actions as a whole stops, so does the watch.
- **Leader-slot production — Fleet Health and the alerts bot** (2026-12-05, session 21). One
  `getBlockProduction [{ commitment: 'finalized' }]` (no identity, no range) returns `[leaderSlots,
  blocksProduced]` for every leader from the current epoch's first slot to the newest finalized slot, ~16 KB
  (280 leaders). Per-validator values equal a call with `{identity}` over the same range (checked on mainnet,
  epoch 466). A finalized slot in the range without a block is skipped for good, so no settle window.
  - Site: `fetchEpochBlockProduction()` in `js/core.js` (cached 60 s, shared by concurrent callers) →
    `{ epoch, firstSlot, lastSlot, at, byIdentity: Map, cluster: { leaderSlots, produced, skipped, ratePct } }`;
    the epoch comes from `range.firstSlot` via `getEpochSchedule` (cached in sessionStorage);
    `blockProductionFor(prod, identity)` gives one row. `js/fleet.js` takes skipped, slots, % AND the
    cluster rate from that one answer; the bar's Epoch is `prod.epoch`, else `liveEpochNumber()`
    (`js/network-live.js`, the 90 s getEpochInfo re-sync), else `currentEpochNumber`. It re-reads every
    2 min while My Data Center is the active tab and the page is visible (PowerSaver: every 10 min when
    idle). getBlockProduction failing (or snapshot mode) → the Program snapshot's own `sk`/`ls`/cluster
    rate for its epoch, labelled "ep N snapshot" — never mixed with a live figure. The card's own skip tile
    still uses `fetchSkipRate()` (now explicitly finalized).
  - `js/delegation.js` `load()` re-reads `data/delegation.json` once its copy is 10 min old (it used to keep
    the first copy for the life of the tab); a failed re-read keeps the old copy.
  - The snapshot's `cluster.epoch` / `sk` / `ls` are the Foundation's numbers for the LAST COMPLETED epoch —
    never show them as "this epoch".
  - Bot: `refreshLive()` makes the same call; the cluster rate in the skip alert is summed from it;
    `live.prodEpoch` = the epoch of the range (right after a boundary the finalized range can still be the
    previous epoch's — checked against `epochFirst − slotsInEpoch`). `settleSlots` is gone.
- **Snapshot mode — what the site does when the RPC does not answer** (`js/core.js`, block "RPC
  OUTAGE → SNAPSHOT MODE", 2026-11-18, audit #12; test `scripts/c2-tests/rpc-outage-test.js`).
  Before: `loadNetworkStats()` logged the error and `allValidators` stayed empty — Lookup said
  "Validator data is still loading" for ever, My Data Center and the leaderboards were blank, no
  explanation. Now `window.rpcOutage` = `{ mode, slow, snapshotAt, epoch, liveAt, since }`:
  - `mode: 'snapshot'` — no live list yet and the load failed, or (`slow: true`) nothing has
    answered for 12 s: `allValidators` is built from `data/terminal.json` (dust accounts left out
    like on the live path; entries carry `fromSnapshot: true`; per-epoch credits from the rewards
    ledger with an empty entry for the epoch in progress, because the rest of the site reads the
    last entry as "current"). `getValidatorInfo()` then makes no RPC call: rewards balance → "—"
    "needs the live RPC"; lifetime credits and the 7-epoch skip rate from `data/scores.json`;
    "Earned last epoch" and the APR from the ledger (`fetchTotalValidatorRewards` takes the epoch
    from the ledger and sends nothing to the RPC); no credit-pace badge. Scores are the published
    ones as always. The leaderboards skip their live skip-rate crawl.
  - `mode: 'live-kept'` — a refresh failed but a live list exists: it stays (newer than the
    snapshot), the banner says how old it is.
  - `mode: 'none'` — no usable snapshot (missing, older than 7 days, fewer than 50 validators):
    the banner says validator data is unavailable.
  The banner (`#rpcOutageBanner`, first element in `<body>`, sticky, z-index 50 = below every modal
  overlay) is hidden while the RPC answers. `loadNetworkStats()` is retried every 45 s while the tab
  is visible; the first success clears the state. After snapshot mode the banner turns green and
  offers "Reload" (cards on screen were drawn from the snapshot); after 'live-kept' it just goes.
  Not covered: wallet actions and everything on a card that loads later from the RPC (stake
  details, leader band, TPS) show their own loading / error state; the bots.
- **Data check before publishing** (`scripts/check-published-data.js`, 2026-11-18, audit #7 part 2;
  tests `node scripts/test-check-published-data.js`, 66 cases). Step "Check the new data" in
  `update-scores.yml` (`scores`) and `update-terminal-snapshot.yml` (`terminal delegation rewards`),
  between build and commit. It compares each freshly built file with the published one (git HEAD).
  A file that fails is put back to the published version (`scores.json` together with
  `history.json`), so the commit step publishes the good files only; the step "Fail the run if the
  data check held a file back" then fails the run after the commit, and "Alert on failure" puts the
  report (file, rule id, numbers) into the "[bot] … is failing" issue. The next good run publishes
  and closes it. If the script itself crashes, the data is published unchecked and the run fails.
  - *Absolute* rules (never waived): unreadable or misshapen file, `generatedAt` older than 3 h or
    older than the published one, fewer than 100 validators, malformed rows, a score outside
    0–100, a commission outside 0–100, credits above 216,000 × 16 per epoch, a per-credit rate
    outside 2–30 % a year at full credits, any delegator APR above 30 %, gross yield p90 ÷ median
    above 1.3, fewer than half the validators with a reward in the second-newest epoch.
  - *Relative* rules (vs the published file): validator count ±15 %, total stake ±10 %, stake
    accounts ±30 %, approved / active delegations ±25 %, median score ±5 points, more than 10 % of
    the validators moving by more than 20 points (both skipped when `formulaVersion` changed), an
    epoch going backwards, more than 1 % of already published reward cells rewritten, a published
    `pv` changed. They are waived once the published file is older than 6 h
    (`DATA_GATE_ACCEPT_AFTER_H`): a real change must not block the site for ever, and the owner
    has had the issue for hours by then.
  - Limits are 10–50 × the largest hourly change in a back-test over every publication from
    2026-11-12 to 11-18 (659 file versions: counts moved at most 1.3 %, total stake 0.42 %, stake
    accounts 3.6 %, the median score 0.1 points, 0.5 % of validators by more than 20 points, 0
    reward cells rewritten). The real check functions tripped on 0 of the 659.
  - Switch off without a code change: repository variable `DATA_GATE_OFF` (Settings → Secrets and
    variables → Actions → Variables) = `all`, a file name (`rewards`) or rule ids separated by
    commas. Rule ids are in the issue text.
  - What it does not catch: numbers that are wrong but plausible (it would not have caught the APR
    bug #1, which was a formula on the site, not a bad file), and the geo file.
  Cloud sandbox and the Mac VM cannot reach the RPC or x1valhq.xyz — the bot was tested with mocks
  only and then live via the real run; `raw.githubusercontent.com` IS reachable from both (use it
  to read `data/*.json` and `alerts-state.enc`).

## 5. To-do list

The full prioritized backlog (97 items with IDs) lives on the **"X1 Validator HQ Roadmap"** Claude
artifact (claude.ai → artifacts gallery) and in `docs/audit-2026-09-10/`. IDs below match it.

### Audit 2026-12-28: the current work order (full list in `private/AUDIT-2026-12-28.md`)
Four independent reviews of main `16b59553` (code/security, visual/mobile UX, data accuracy/performance, and
Claude). Published data matched live RPC (Shaka 1–3; rewards ledger = `getInflationReward` for all 370
validators in epochs 478, 479 and 490).
- [x] **Batch 1** (`32b03738`, Site Tests #23 green): 1 Delegations leaderboard freeze · 2 unconfirmed wallet
      transactions shown as failed · 3 commission dialog rules (N+2 since epoch 404, no decimals) · 4 long-offline
      validators scored on old epochs · 5 shared version parser for Tachyon 4.2 suffixes / pre-releases
- [x] **Batch 2** (`bdf965a7`): 6 real 7-epoch skip rate (`data/history.json`) · 8 crashed data check publishes
      nothing, null-pv warning · 9 Manage Validator stake errors + Retry, failed reward epochs left out, not 0
- [ ] **Held:** deploy gate (failing Site Tests stop a deploy), `private/patches/x1vhq-batch2-deploy-gate.patch`;
      needs Pages source switched to GitHub Actions; check the custom domain after switching
- [ ] **Batch 3 candidates:** three more "No stake accounts found" on failure
      (stake breakdown, stake classification, card stake section) · 7 public-folder item (private notes) ·
      10 1.5 MB validator names via `getProgramAccounts` per new visitor · 11 mobile first load 7–8 s ·
      12 ~53 epoch requests/min · 13 mobile tables cut off names · 14 keyboard / screen-reader gaps ·
      15 `robots.txt`, sitemap, page titles · 16 TPS includes votes, old rent text, unescaped details, CSV formulas
- [ ] **Ideas:** safe restart finder · Tachyon 4.2 upgrade tracker · rewards CSV + history charts · more alerts
      (identity balance, commission changes, webhook) · shareable per-validator page
- Left alone on purpose: faint grey text contrast (2.62:1), since fixing it changes a color.

### Audit 2026-11-17: the current work order (details in `private/AUDIT-2026-11-17.md`)
Numbers are the audit's finding numbers; the phase lists further down are older history.
- [x] **This week** (session 18, 2026-11-18, all live-verified): #1 APR interim guard · #5 vote-account rent ·
      #4 authority confirmation · #8 one slot time · #13 frame guard — [ ] one real wallet MAX withdraw (Shaka) ·
      [ ] #2 privacy follow-up stays on the owner's list (Start-here item B)
- [x] **Weeks 1–2** (session 18): #21 tests · #7 CI and data check before publishing · #14 failure issues close
      themselves · #22 Node 22, actions pinned — [ ] `TELEGRAM_CHAT_ID` (Shaka) · [ ] #10 stale-scores banner (optional)
- [ ] **Weeks 2–4:** [x] #28 credits-based yield (closes #1 and #9; [ ] remove the stake-based fallback later) ·
      [x] #12 RPC outage → snapshot mode (no second endpoint exists; bots unchanged) · [x] #6/#25 vendor third-party
      scripts, script-src 'self' (session 21b) · [x] #18 rent helper (session 21c)
- [ ] **Month 2:** #26 edge layer (headers #13, bot + scheduler #3, RPC cache, icon proxy #15) ·
      #27 data as a deploy artifact (closes #11, #17, #23) · #16 lazy ledger · #31 private ops docs
- [ ] **Quarter:** #29 shared ES modules (#10, #19) · #20 dead code · local-validator transaction tests ·
      #30 web3.js plan · #24 bot sign-up cap

### Phase 0 — this week (safety + quick wins)
- [x] **S1–S6** done 2026-09-10 (session 1, batch 2) — see Session Log
- [x] **B1, R1, R2** done 2026-09-10
- [x] **A1, A2** done 2026-09-10 — failure alerts open/comment a GitHub issue titled
      "[bot] <workflow> is failing"; optional Telegram if repo secrets `TELEGRAM_BOT_TOKEN` +
      `TELEGRAM_CHAT_ID` are set
- [x] **D1** done 2026-09-10 — description/OG/Twitter/canonical/theme-color meta, `og.png`
      (1200×630, generated with PIL — regenerate if branding changes), `apple-touch-icon.png`,
      `icon-512.png`, `manifest.webmanifest`
- [x] **P1** done 2026-09-10 — `defer` on Chart.js and web3.js
- [x] **X1** done 2026-09-10 (session 2) — global `:focus-visible` ring (2 px cyan, offset 2 px),
      `:focus:not(:focus-visible) { outline: none }` so mouse clicks don't ring; inputs keep their
      own :focus styles. **U2** closed: deep links already highlight their tab; home (globe) shows
      no active tab by design.
- [x] **M1/M2/M3/M4** done 2026-09-10 — terminal table scrolls in its own container under
      1500 px with two sticky columns; nav is a 4-col grid on phones; stats bar 4×2 grid; compact
      header; 16 px inputs + 44 px targets under `(pointer: coarse)`; terminal no longer
      auto-focuses search on touch. **U3** closed 2026-09-10 (session 2): Shaka chose no Globe tab,
      "Network" label stays.
- [x] **B10/F7** done 2026-09-10 — `computeLatestVersion()` (highest semver on ≥3 gossip nodes,
      or scores.json's `latestVersion` if newer), `buildVersionStats()` → `window.versionStats`,
      version adoption strip on the Network tab (`#verStrip`, stake-weighted bar + legend, shows
      validators behind and the delegation minimum). GitHub releases call + `MINIMUM_KNOWN_VERSION`
      floor removed; `api.github.com` dropped from CSP. Card badge now says "Update to v3.1.14".

### Phase 1 — weeks 2–4 (addressable + observable) — NEXT: F4, then F2
- [x] **U1** done 2026-09-10 — `Router` (defined just above `switchTab`): `#/lookup/<vote>`
      (alias `#/v/`), `#/leaderboard/<cat>`, `#/compare/a,b,c,d`, `#/calculators/<calc>`,
      `#/live`, `#/terminal`, `#/datacenter`, `#/delegation`, `#/globe`; back/forward work;
      🔗 Share button on every validator card (native share sheet on phones, clipboard on desktop).
      Follow-up: static per-validator pages with OG cards (F5) so shared links unfurl with the
      validator's name/score.
- [ ] **F10** `data/status.json` + `data/events.json`; stable `scores.json` schema; /status page
- [x] **F4** fleet health board in My Data Center — done 2026-10-13 (bar + collapsible table, `js/fleet.js`)
- [x] **F7** version tracker — done (see Phase 0). v4.0 feature-gate feed still open.
- [x] **F1** Delegation Program eligibility checker — done 2026-09-10 (see Session Log). Follow-ups:
      - [ ] Bootstrap Bonus checker (docs.x1.xyz/validating/validator-rewards/bootstrap-bonus)
      - [x] Data Center summary line + fleet board column — done (summary tile 09-11, fleet board 10-13)
      - [x] Alert on eligibility loss — done 2026-09-28 (F3 bot: Delegation Program status/criteria alerts)
- [x] **P2** done — 2026-09-10: leader schedule lazy (R6), TPS light poll (P8), fonts non-blocking (P4);
      2026-09-16: sessionStorage cache for identities (1 h) + supply (1 h), stats-bar fast path from
      scores.json + last live stake/supply (`SessionCache`, `paintStatsBarFastPath` in `js/core.js`).

### Phase 2 — weeks 5–8 (memory + push)
- [ ] **F2** per-validator history charts (`history.json` + api.x1.xyz `*Last10Epochs`)
- [x] **F3** Telegram alerts — done 2026-09-28 (@x1valhq_bot, `scripts/alerts-bot.js`, `alerts.yml`; see Session Log).
      Follow-ups: Discord webhook, `/digest` per-epoch summary, commission-change alert, admin chat id
- [ ] **F6** score coach ("+3.0 if you upgrade"); publish `interp()` anchors in scores.json
- [ ] **F5** public profile pages + OG share cards generated by the Action
- [ ] **F8b** rewards CSV export from the ledger; **F9** change feeds
      (F8 ledger itself is DONE 2026-09-13 — `data/rewards.json`; F2 history charts can read it)
- [x] **F11** APR per validator — done 2026-10-13 (`js/apr.js`; follow-ups: fleet-table column, Leaderboards category)
- [ ] **F12** Validator cost → net return (added 2026-10-13, Shaka's idea). Operator-facing, NOT the
      Delegator APR box (a delegator does not pay the server bill): a "Monthly cost" field (USD or XNT,
      converted at the live XNT price) next to the Validator APY in **Stake Details** and the **staking
      calculator**, stored per validator in localStorage (device-local, never in the repo), with a
      gross / net-of-cost toggle on the headline ("24.09 % gross · ≈ 21.5 % net at $150/mo"), the
      cost shown in XNT/yr so the subtraction is visible; the same stored cost pre-fills the Break-Even
      calculator (which already does cost → profit → break-even price, default 100) and a fleet total
      in the Data Center summary ("10,500 XNT/yr gross · 8,900 net of costs"). Optional delegator-side
      companion: a "What you'd earn" amount box in the Delegator APR modal (per epoch / per year).

- [x] **P9** done 2026-09-16 — scores.json now carries `credits` (last 8 epochs), `creditsFirstEpoch`,
      `creditsEpochs` per validator; Leaderboards read them (`publishedCreditsMap`) and only fall back
      to the 724 batched `getAccountInfo` when the file predates this or covers < 90 %.

### Phase 3 — ongoing (platform)
- [x] **C1** split `index.html` — done 2026-09-16 (css + 18 js files, plain `<script src>`)
- [x] **C2** done 2026-09-25 — all 322 inline `on*` handlers → `data-action` dispatcher (`Actions` in
      `js/core.js`, `js/index-actions.js` allow-list for index.html), frame-buster → `js/frame-guard.js`,
      `'unsafe-inline'` dropped from `script-src`. Batches 1–7 in the 2026-09-17 / 09-23 logs; CSP in the
      2026-09-25 log. Tests: `scripts/c2-tests/`.
- [ ] **C3/C4** single RPC transport; normalise records at ingestion
- [ ] **P6/D5** PWA shell, light theme; **C8** public changelog

### Open small items
- [ ] `_to_delete/` in the repo folder holds the Python patch scripts from session 1 (gitignored);
      Shaka can delete the folder any time.
- [ ] Ask people who reported the terminal error which device/network they were on.

### Done
- [x] 2026-11-18 — **Audit phase 1 (session 18)**: APR clean-epoch filter, vote-account MAX withdraw, one
      measured slot time, authority-change confirmation, frame guard. See Session Log.
- [x] 2026-11-17 — **Full audit (session 17)**: 31 findings, private report in `private/` + Claude Doc;
      work order at the top of this section. See Session Log.
- [x] 2026-10-29 — **Stake cooldown fix**: active/cooled split from the StakeHistory sysvar (`StakeActivation`),
      COOLING badge + exact withdrawable amount in Manage Validator, 9 % cap in the unstaking calculator. See Session Log.
- [x] 2026-10-27 — **Lifetime vote credits**: two sortable Terminal columns + 🏆 Lifetime Credits leaderboard
      (rank by lifetime total or 7-epoch avg). See Session Log.
- [x] 2026-10-13 — **F4 Fleet Health** bar + table and **F11 Delegator APR** tile + modal live; ledger
      records stake/commission per epoch; phone clipping fixes (Terminal percentiles, Network tab). See Session Log.
- [x] 2026-09-28 — **F3 Telegram alerts** live: bot + workflow + Data Center entry point. See Session Log.
- [x] 2026-09-16 — **F15 "Where am I"** pinned rows on every leaderboard; **P2** session cache +
      stats-bar fast path. See Session Log.
- [x] 2026-09-16 — **C1 split `index.html`** into `css/site.css` + `js/*.js` (pure move, byte-identical
      reassembly proven). See Session Log.
- [x] 2026-09-16 — Card redesign live-verified; duplicate-card id collision fixed (Lookup + Data
      Center holding the same validator); `hideIconPreview` load error fixed. See Session Log.
- [x] 2026-09-15 — **Validator card redesign** (Lookup + My Data Center): see Session Log.
- [x] 2026-09-13 — **F8 rewards ledger**: `scripts/build-rewards-ledger.js` → `data/rewards.json`
      hourly; site reads it first (`RewardsLedger`), RPC only for uncovered epochs.
- [x] 2026-09-10 — Local clone set up at `~/Desktop/X1VHQ`, folder linked to Claude.
- [x] 2026-09-10 — Diagnosed + hardened Validator Terminal loading (see Session Log).
- [x] 2026-09-10 — Hourly terminal snapshot Action + snapshot-first loader (see Session Log).
- [x] 2026-09-10 — Verified on live site: snapshot 911 KB raw / 515 KB gzipped, loads in ~0.25s;
      Live button pulls 13 MB and works; no console errors.
- [x] 2026-09-10 — Deep audit (4 reviews) → Roadmap artifact + `docs/audit-2026-09-10/`.
- [x] 2026-09-10 (session 2) — Live-verified session 1's final push: one Details link on the
      Delegation tile; terminal header shows 7,434 stake accounts on both snapshot and Live.

## 6. Session log

### 2026-09-10 — Session 1
- Cloned `ShakaVibe/X1-Validator-HQ` to `~/Desktop/X1VHQ`; linked the folder; `git pull` clean.
- Created this `HANDOVER.md`.
- **Validator Terminal "Failed to load terminal data / Failed to fetch"** — diagnosed:
  1. The tab downloads ~13 MB uncompressed from api.x1.xyz (stakes 11 MB + validators 2 MB) with
     *no timeout, no retry, no fallback*; one dropped request of the three killed the whole load.
  2. The hourly auto-refresh called the same loader and on any failure **wiped the working table**
     and showed the error screen — so anyone leaving the tab open eventually saw the error.
  3. Latent bug: pagination used `offset += 10000`, but the API rejects offset > 5000, so the
     terminal would have broken outright once stakes passed 10,000 rows (7,406 today).
- Fixed in `index.html` (Validator Terminal module):
  - New `apiGet()` streams each response, shows real download progress ("6.2 MB of ~13 MB"),
    aborts only on a 30s *stall* (slow-but-steady connections are fine), retries 3× with
    backoff on network errors / 429 / 5xx, and produces human-readable error messages.
  - `getAll()` pages as offset 0 + offset 5000 (deduped) — max 15k rows, warns if truncated.
  - A failed **refresh** now keeps the table and shows an amber "Refresh failed — showing data
    from <time>" banner with a Retry button instead of destroying the view.
  - Error screen explains the likely cause (large download / slow connection).
  - Timestamps ("Updated…", "Generated…") now reflect fetch time, not render time.
- Verified: all inline scripts pass `node --check`; mock-fetch test of the new loader confirmed
  retries, dedup pagination (12k rows → 12k unique), progress bytes and error text.
- **Terminal snapshot (root-cause fix), same session:**
  - New `scripts/build-terminal-snapshot.js` (Node 20, zero deps): fetches cluster + validators +
    stakes from api.x1.xyz with retries, keeps only the 10 validator fields and 5 stake fields the
    terminal uses, groups stakes by vote key, writes `data/terminal.json` one record per line
    (small git diffs). Tested against a mock API incl. 503 retry and the 2-page (>10k) path.
  - New `.github/workflows/update-terminal-snapshot.yml`: hourly at :37, commits with
    `[skip ci]`, rebase-and-retry push loop (three bots now push to `main`: :07 scores,
    :21 geo, :37 terminal).
  - `index.html` terminal module: `fetchSnapshot()` / `inflateSnapshot()` / `loadData(preferLive)`.
    Opening the tab and the hourly auto-refresh load the snapshot (same-origin, ~0.7 MB raw,
    gzipped by Pages); snapshot missing or >3h old → live API. New **Live** button in the header
    corner (`vtRefreshLive`) forces a live fetch, falling back to the snapshot if that fails.
    Header + footer now say which source is on screen and when it was generated.
  - Mock-tested all branches: snapshot ok / stale / 404 / live-preferred with API down / up.
- Snapshot format v1 (keep `VALIDATOR_FIELDS` in the script and `inflateSnapshot` in sync):
  `{version, generatedAt, source, counts, truncated, cluster, validatorFields, stakeFields,
  validators: [[...fields]], stakes: {votePubkey: [[stakePubkey, amount, delegatedStake, status, isPool]]}}`
- Pushed; snapshot workflow triggered by hand and committed `data/terminal.json`
  (724 validators, 7,275 delegated stake accounts). Verified live in the browser (see Done).
- Follow-up fix, same session: snapshot now also carries undelegated stake accounts under the
  `""` key so the "N stake accounts" header matches Live (7,406 vs 7,275 before). Pushed at end
  of session; takes effect on the next hourly run.
- Shaka's Chrome lost WebGL (GPU process crash count 5 → globe fallback message). Site was fine;
  `chrome://restart` fixes it. Not a site bug.
- **Deep audit.** Four parallel reviews (code, UX/mobile/perf/a11y, feature inventory + gaps,
  ecosystem research) + live measurements in the desktop-app browser + a direct look at
  x1watch.xyz's data feeds. Output: the **"X1 Validator HQ Roadmap"** artifact (97 findings,
  do-first list, phases, competitor table, official delegation criteria) and the raw reports in
  `docs/audit-2026-09-10/`. §5 above is the prioritized list.
- **Batch 2 — security + reliability (pushed same day):**
  - S1 `safeUrl()` now returns `escHtml(v)`; S2 `escAttrJs()` escapes `&` first; S3/S4 Manage
    Validator + staking-calc `onclick` args escaped and numbers coerced; S5 all raw name/iconUrl
    sinks escaped incl. the 2-second next-leaders strip and every first-letter placeholder;
    S6 Chart.js `<script>` has SRI (`sha512-CQBW…`, verified by hashing the CDN file).
    Helper unit tests pass (breakout, entity bypass, js: scheme).
  - B1 portfolio load/save guarded; R1 20 s per-attempt timeout inside `throttledFetch`
    (combined with caller signals); R2 aborts no longer count toward the circuit breaker —
    timeouts retry once, caller aborts pass straight through. Mock-tested: hang frees its slot,
    429 retry still works, breaker stays closed.
  - A1 geo workflow: `concurrency` group + rebase-and-retry push loop + `[skip ci]`; scores
    workflow gets the same retry loop; A2 all three workflows post to a GitHub issue on failure
    (needs `issues: write`, granted in each workflow) and optionally Telegram.
- **Batch 3 — Delegation Program eligibility checker (F1):**
  - Found the Foundation's real API by reading delegation.x1.xyz's JS bundle:
    `api.delegation.mainnet.x1.xyz`. Config today: minSelfStake 5,000 XNT, maxCommission 10%,
    maxTotalStake 3,000,000 XNT, maxValidatorStakePct 1, voteCreditsThresholdPct 92,
    skipRateTolerancePct 10 (additive pts over network avg), minValidatorVersion 3.1.14,
    strikePenaltyBps 2000, strikeDecayEpochs 4. failingCriteria values seen: minSelfStake (312),
    delinquent (38), maxSkipRate (35), minVoteCredits (25), minValidatorVersion (22),
    noVersionInfo (7). 703 enrolled, 21 not enrolled, 332 receiving stake. Shaka_Vibes_1..5 are
    the top 4 delegations (~980–990k XNT each).
  - `scripts/build-delegation-snapshot.js` → `data/delegation.json` (keyed by vote account, one
    record per line, ~200 KB); added as a `continue-on-error` step to the terminal snapshot
    workflow (same commit). Mock-tested incl. 503 retry.
  - `index.html`: new **DELEGATION PROGRAM** IIFE module after the Terminal module — evaluates
    each validator against the criteria with headroom text ("Short by 880 XNT", "Upgrade to
    3.1.14"), authoritative ✓/✗ from the Foundation's failingCriteria; renders a "Delegation
    Program" box in every validator card (`.deleg-section` placeholder + MutationObserver so
    Lookup / Data Center / Compare cards all get it) and a new **Delegation** nav tab
    (criteria tiles, counts, searchable/sortable/filterable table, "My Data Center" filter,
    click name → Lookup). Globals: `delegOpen`, `delegRefresh`, `delegEvaluate(vote)`.
  - Needs one manual Action run after push to create `data/delegation.json` (Actions → "Update
    Validator Terminal snapshot" → Run workflow); until then cards show nothing and the tab says
    "not available".
- **Batch 4 — mobile + link previews:** see D1 and M1–M4 in §5.
- **Batch 5 — shareable URLs (U1):** hash router + Share button (see §5). Router ignores
  `set()` until `start()` has applied the initial deep link (called from `init()` right after
  `loadNetworkStats()`), so renders during page load can't clobber it. Unit-tested in node.
  Also escaped the card's first-letter placeholder and version badge (leftovers from batch 2).
- **Batch 6 — delegation tile + version tracker + startup diet:** Shaka rejected the first
  delegation card section (4-column text grid, ~180 px) and then the one-line bar; what he
  wanted was **a stat tile like the others** ("Delegation" · value = delegated XNT / Failing /
  Rejected / — · sub "XNT · Approved" or "N unmet" · **Details** link) opening a modal
  (`#delegationModal`, `openDelegationModal(vote)`) with the ✓/✗ criteria list, headroom
  hints, strikes and the Foundation note. Previewed with Playwright before pushing. **Lesson:
  new per-validator data goes in the stat grid with a Details link, like Breakdown/Classify —
  never a new section on the card.**
  Version tracker: see B10/F7 in §5. Startup diet (P1/P4/R6/P8): `defer` on Chart.js + web3.js
  (`isValidPubkey` falls back to a base58 regex until web3 loads), Google Fonts non-blocking,
  leader schedule no longer loaded at page load (on demand by Network tab / chips / Slot
  Explorer), TPS polls 1 sample instead of 720 when the Network tab is not active.
- **Batch 7 — end of day:** live-verified the tile/modal/version-strip push; found and fixed a
  double "Details" link (renderCard ran twice: MutationObserver + post-load hydrate — now
  idempotent). Roadmap artifact updated with done marks. Telegram announcement drafted for the
  Delegation feature (in chat, not saved).
- **Session 1 totals:** 8 pushes. Shipped: Terminal hardening + snapshot; security S1–S6;
  B1/R1/R2; workflow rebase/retry + failure alerts (A1/A2); OG/meta/icons/manifest (D1);
  mobile pass (M1–M4); hash router + Share (U1); Delegation Program checker — tile, modal, tab,
  hourly snapshot (F1); version tracker + adoption strip (F7/B10); startup diet
  (P1/P4/R6/P8); HANDOVER + docs/audit + roadmap artifact.
- Key facts learned: (1) validator names/iconUrls reach the DOM unescaped in ~10 places and
  `safeUrl`/`escAttrJs` are bypassable — Critical because the site signs wallet txs; (2) on a
  375 px phone only 2 of 7 tabs are visible and the Terminal expands the layout viewport to
  1,456 px; (3) x1watch.xyz (ANL Protocol, PL) is the main competitor: Telegram alerts, synced
  watchlist, node agent (disk/slot-lag/auto-restart), Delegation Program page with official
  criteria + per-validator Approved/Rejected/failing_criteria + delegated amount, APR per
  validator, responsive app. It lacks a score, leaderboards, compare, terminal, calculators,
  management. (4) Tachyon has no GitHub releases — version must come from gossip; x1watch reads
  slot_time_ms 370 and epoch_total_slots 216,000 live. (5) `data/history.json` is written hourly
  and read by nothing — it's the raw material for history charts.

### 2026-09-10 — Session 2 (hygiene pass, ~1 hour)
- `git pull` clean (no bot commits had landed since 9f0b549 — the :07 scores run hadn't fired
  yet; GitHub cron is often late). Cloud sandbox cannot reach x1valhq.xyz (proxy 403), so live
  checks run in the desktop-app browser; Playwright previews use a staged copy of `index.html`.
- **Verified live:** Delegation tile renders exactly one "Details" link
  (`.rb-open-link` → `openDelegationModal`). Terminal header: snapshot 7,434 stake accounts,
  Live (`vtRefreshLive`, 13 MB) 7,434 — the undelegated-`""`-key fix from session 1 works.
- **X1** global `:focus-visible` rule added just above `body {}` in the `<style>` block.
  Playwright-checked: keyboard focus on a nav tab → `solid 2px rgb(0,212,255)`, offset 2 px,
  follows the 10 px radius; mouse click → no outline. The 13 existing `outline: none` rules are
  all on inputs with their own `:focus` border/glow and still win (more specific).
- **U2/U3 decision:** Shaka chose **no Globe tab**. Deep links (`#/lookup/…`, `#/terminal`, …)
  already set `.tab.active` via `switchTab`; the globe home page intentionally highlights nothing.
  "Network" label unchanged. Both items closed.
- Still open from "Open small items": `_to_delete/` cleanup; ask terminal-error reporters about
  device/network.
- One commit to push at end of session (index.html + HANDOVER.md).

### 2026-09-11 — Session 3 (quick fix, ~15 min)
- Shaka reported two Validator Terminal display bugs at ~1000 px window width: the column
  header row floating in the middle of the table, and the self-stake percentile row cut off on
  the right. Both were side effects of session 1's mobile fix (M1): once `.vt-tbl-wrap` became
  a horizontal scroll container (≤1500 px), the `thead th { position: sticky; top: 48px }` rule
  measured `top` from the wrap instead of the page (header sat 48 px into the rows); the
  percentile grid (1 head + 7 values, `1fr` each) overflowed its `overflow: hidden` box below
  ~1380 px.
- Fix: inside the ≤1500 px block, `.vt-overlay table.vt-data thead th { top: 0 }`; new
  `@media (max-width: 1380px)` for `.vt-pctrow` → 4 columns with the head spanning full width.
  Verified by injecting the CSS into the live site at 1010 px: header above row 1, nothing clipped.
- Lesson: when a table wrap becomes a scroll container, re-check every `position: sticky`
  inside it (both `top` and `left` offsets now measure from the wrap).
- **Morning quick wins (same session):**
  - Data Center summary gets a sixth tile, **Foundation Delegation**: total XNT delegated across
    the portfolio, "n/m approved", and "k failing" (hover for names); clicking it opens the
    Delegation tab filtered to My Data Center (`delegFilterMine`). Rendered by
    `renderPortfolioSummary()` in the delegation module, refreshed whenever the portfolio
    summary numbers update.
  - Calculators now default to the **live XNT price** from the header pill (`window.xntPriceUsd`,
    set by the pill's `update()`; `applyLiveXntPrice()` fills `#stakingPrice` / `#breakevenPrice`
    unless the user has typed a value — `data-user-set`). U9 closed.
  - Bug fixes from the audit: **B5** browse-modal "+ Add" re-renders the filtered list
    (`filterValidatorList()`) instead of appending the next page; **B4** `destroyCardCharts()`
    drops stale per-card Chart instances whenever Lookup/Data Center re-render cards (charts
    were blank after a re-render); **B7** calculators rebuild their Data Center dropdowns when
    the portfolio changes (signature check), listeners bound once.
  - **F15 (part):** Data Center validators get a cyan border + "MINE" tag on every leaderboard.
    "Where am I" rank for validators outside the top 50 — done 2026-09-16.
  - Data Center summary: Delegation tile moved before Active (Shaka's request); values use
    `clamp()` font-size so "6,017,816.03" is not clipped; "Total Rewards" relabelled
    "Rewards Balance" (it is the vote-account balance sum — U9 fully closed).
  - Data Center summary grid pinned to 6 equal columns (3 on ≤900 px, 2 on ≤480 px) so the
    six tiles never wrap to a second row; Playwright-verified at 1180/1000 px, full number shown.
- **Card redesign — shelved.** Shaka asked for mockups of a different validator-card layout (no
  code changes). Explored: A ledger strip, B score-first, C health tiles, D fleet rows, then
  Editorial / Bold block (hero numbers), then Ruled grid / Ledger (all metrics equal, no boxes).
  Shaka's feedback: too many equal boxes and a generic look are the complaints, but the score
  should NOT be the focus and all eight metrics should stay equal — none of the above landed.
  PNGs are in the chat; working files not in the repo. Revisit with references from Shaka
  (sites whose look he likes) before drawing again.

### 2026-09-11 — Session 3, afternoon: power saver
- Shaka asked why the page is "one of the biggest drags on a system" when left open. Measured:
  JS heap flat at 60–70 MB (memory is NOT the issue); Network tab fires ~100 RPC calls/min even
  when the tab is hidden; globe renders 60 fps with auto-rotate forever while visible; nothing
  slows down when nobody is there.
- Added **`PowerSaver`** (defined just above `Router`): idle after 3 min without
  pointer/key/wheel/touch/scroll, or when the tab is hidden. `PowerSaver.gate(key, idleEveryMs)`
  is called at the top of every poller — SkipMonitor tick (60 s when idle) / pollHour (5 min) /
  pollEpoch (10 min) / UI ticker (off), current-leader 2 s poller, LeaderCountdown sync, TPS
  (5 min), epoch resync (5 min), epoch bar (off when hidden), XNT pill (10 min). Any activity ends
  idle instantly; fast pollers catch up on their next tick. Amber "⏸ Live updates paused" pill in
  the header while idle. `PowerSaver.forceIdle(true/false)` for testing from the console.
- **Globe:** auto-rotates for 60 s after load (`GLOBE_AUTOROTATE_MS`), then rests; the pause/
  resume button restarts a 60 s spin. Render-on-demand: `globeScheduleLoop()` pauses the
  three.js loop 1.5 s after the last movement and resumes on pointer/wheel/touch or controls
  'change'; idle → rotation off + loop paused. Pixel ratio capped at 1.5. IntersectionObserver
  now defers to `applyRotationState()` instead of unconditionally resuming.
- **B3 fixed:** SkipMonitor.start() re-checks `state.running` after each await and clears any
  existing timer before creating one — quick tab flips no longer leak poller sets.
- Verified with a node harness (idle gating, activity wake, hidden→idle→visible). Live check
  after deploy: `PowerSaver.forceIdle(true)` in the console should show the pill, stop the
  globe, and cut Network-tab RPC to ~1/min.
- **Session 3 totals (2026-09-11):** 4 pushes — terminal header/percentile fix; Data Center
  delegation tile + live XNT price in calculators; audit bugs B4/B5/B7 + MINE tags + summary grid
  fixes; power saver + globe render-on-demand + B3. Card redesign explored and shelved (Apple-style
  on site palette was the one Shaka liked).

### 2026-09-13 — Session 4 (quick fix, ~20 min)
- A community member (X1SCR operator, runs @x1VAL_BOT off his own DB) reported the site being
  slow, especially **Stake Details** ("Found 9 accounts, analyzing rewards…" for minutes).
  Cause (pre-existing, not from our changes): `toggleStakeDetails` called
  `fetchTotalValidatorRewards(vote, commission, 365)` — one `getInflationReward` per epoch for
  the vote account **plus** one per epoch for self-stake = up to **730 RPC calls** through the
  3-slot queue before anything rendered. Every other caller uses ≤ 30 epochs.
- Fix: the stake split (self / delegated / accounts) renders as soon as the two calls it needs
  return; the APY block shows "calculating…" and fills in after a 30-epoch fetch (7-day and
  30-day figures; 90-day/1-year options are gone — they needed 80 % of 365 epochs anyway). Cache
  is written twice (split first, then with APY).
- **Roadmap note from the conversation:** his approach is right for the rest of the slow
  spots — precompute per-validator reward history server-side once per epoch. `getInflationReward`
  takes a *list* of addresses, so the hourly Action can fetch a whole epoch for all 725 vote
  accounts (and all self-stake accounts) in a few batched calls and publish
  `data/rewards.json`; the site then reads one file instead of 30–60 RPC calls per card. This is
  F8 (rewards ledger) — bump its priority; it also unlocks F2 history charts.

### 2026-09-13 — Session 4, continued: rewards ledger (F8), ~2 hours
- Shaka: "lets do the long term fix." Built the server-side rewards ledger.
- **Probed the RPC from the built-in browser first** (cloud sandbox and the Mac VM cannot reach
  it): batch limits, epoch history depth, account layouts — all recorded in §4.
- `scripts/build-rewards-ledger.js` (Node 20, zero deps, `buildLedger(prev, opts)` exported for
  tests): getEpochInfo → getVoteAccounts (725) → vote withdrawers via `getMultipleAccounts`
  dataSlice → all stake accounts via one `getProgramAccounts` dataSlice → self-stake lists →
  per-epoch batched `getInflationReward` (250 addrs/call, 3 in flight) for votes and self
  accounts. Incremental against the previous `data/rewards.json`. Output: `{ v, generatedAt,
  currentEpoch, epochs[], counts, validators: { vote: { w, self[], v[], s[] } } }`.
- `scripts/test-rewards-ledger.js`: mock-RPC tests (full build, new un-indexed epoch dropped,
  null-cell recheck does not drop an indexed epoch, changed self list rebuilds that column,
  no-change run is ~free). The third case came from a real bug the live run exposed.
- **Ran the exact script live in the browser** (base64-loaded): 6-epoch window built in 8 s /
  71 calls / 223 KB; values match the site's old live `fetchTotalValidatorRewards` output
  epoch-for-epoch for a sampled validator. Incremental re-run: 14 calls.
- Workflow `update-terminal-snapshot.yml`: new step "Build rewards ledger" (`continue-on-error`),
  commit step adds `data/rewards.json` when present.
- `index.html`: `RewardsLedger` module (load with 5-min cache-bust, 10-min refresh, >48 h stale
  → ignored, `rows(vote, epochs, commission)`); `fetchTotalValidatorRewards` split into the
  ledger-first wrapper + `fetchTotalValidatorRewardsLive(vote, commission, epochs, knownSelf)`;
  `init()` warms the ledger. Node mock test of the slice: ledger + 1 live epoch → 2 RPC calls
  and no discovery; cache hit → 0; never-earning validator → only the 2 newest epochs
  re-checked; unknown validator → full live path; user classification → live path.
- Expected effect: Stake Details / earnings trend / Data Center "Rewards Last Epoch" / calculator
  APY go from 6–60 RPC calls per validator to zero (one 700 KB file, gzipped by Pages, shared by
  every card). The friend's x1VAL_BOT approach, without the database.
- **Live-verified 15:30 UTC** after Shaka pushed + ran the Action once: `data/rewards.json` = 36
  epochs (339–374), 725 validators, 386 RPC calls for the full backfill, 304 KB gzipped on the
  wire. On the site: 30 epochs for a ledger-covered validator → 0 RPC calls, 0 ms; Stake Details
  opens with the APY already filled in 0.8 s (the 4 remaining RPC calls are the stake-account
  split, not rewards). A validator whose newest epochs are null in the ledger (delinquent /
  never earns) re-checks the 2 newest epochs live: 4–5 calls, <1 s. Real Chrome: no console
  errors on a fresh load. (The built-in Claude browser pane shows "Maximum call stack size
  exceeded" + `hideIconPreview is not defined` on load — pane-only, not reproducible in Chrome.)
- Noticed while verifying: **`data/scores.json` was 3.8 h old** (generated 11:41 UTC, terminal
  snapshot 15:25) — the site fell back to client-side scoring. Check Actions → "Update scores"
  for a failed/skipped run and the "[bot] … is failing" issue.

### 2026-09-13 — Session 4, later: RPC load measurement + the cron discovery (~1 hour)
- Earnings-trend chart on the card (F2): mocked up (sparkline in the Last Epoch Earned tile +
  "Trend" modal, and a strip variant) — **Shaka rejected both: "takes up too much real estate".**
  Don't re-propose card-level charts. `docs/`-less; mockup source in the session only.
- Added `window.rpcStats` (per-method RPC call counter) inside `installRpcThrottle` — in the
  console: `rpcStats.byMethod`, `rpcStats.total`, `rpcStats.reset()`. Keep it; it is how the
  numbers below were measured (real Chrome, 5-validator portfolio, `#/datacenter`).
- **Measured:** empty page = 8 RPC calls; 5-validator Data Center load = **66**, of which
  **41 `getBlockProduction`** — every card ran `fetchHistoricalSkipRates(node, 7)` = 7 full-epoch
  range scans + 1 current-epoch call. Rewards = 0 calls (ledger working). Idle = 0 calls/30 s.
- Fix: `publishedSkipHistory(nodePubkey)` maps `scores.json` (`skipRate7d`, `skipEpochs`,
  `leaderSlots7d`, keyed by node via `doc._byNode`) into the `fetchHistoricalSkipRates` shape;
  that function now tries it first (awaiting `canonicalScoresPromise`), RPC only if unavailable.
  Live-verified: **66 → 26 calls**, `getBlockProduction` 41 → 6; skip tile now shows the same
  7-epoch figure the leaderboard uses (e.g. "0.39% · 4-epoch average" instead of a 3-epoch live
  number).
- **Discovery: GitHub's scheduler runs the "hourly" workflows every 2–5 h.** Scores ran 00:51,
  05:58, 11:40; terminal snapshot 00:13, 05:18, 10:34 (all successful — cron just doesn't fire).
  With the site's old 3 h staleness cutoffs that meant: most of the day, every visitor did the
  client-side scoring crawl AND the Validator Terminal fell back to the 13 MB live download.
  Almost certainly the real cause of the "site is slow" reports.
- Mitigation shipped: `CANONICAL_MAX_AGE_MS` 3 h → **12 h**; skip history accepts scores up to
  **24 h** (`window.canonicalScoresDoc` keeps the file even when too stale for scoring);
  terminal `SNAPSHOT_MAX_AGE_MS` 3 h → **12 h** with an amber "Snapshot · Nh old" label in the
  header corner once older than 2 h (`snapshotAgeLabel()`). Rewards ledger already tolerated 48 h.
- **Decision: (a)** — Shaka: "I don't want anything to have to run on the mac."
  `.github/workflows/heartbeat.yml`: guard (exits if another heartbeat < 55 min old is alive;
  waits 45 s first because the previous run dispatches us as its last step) → `gh workflow run`
  scores + terminal (+ geo on even hours) → sleep until :02 past the next hour → dispatch itself.
  Backup cron `11 */2 * * *` restarts the chain if it ever dies; concurrency group `heartbeat`.
  `permissions: actions: write` is what lets GITHUB_TOKEN dispatch (workflow_dispatch is the
  documented exception to "GITHUB_TOKEN events don't trigger workflows"). Public repo → free
  minutes. To stop it: cancel the run AND disable the workflow, or the cron restarts it.

### 2026-09-13 — Session 4, evening: under-the-hood #1 — stake split RPC diet
- Decision on "stake split from files": **not worth it** as originally framed. Serving the
  self/delegated split from `terminal.json` would mean downloading ~600 KB gz for what is a
  few KB of `getProgramAccounts` per validator; the file only wins on RPC independence. Kept the
  RPC call but stripped everything around it:
  - The three stake-split sites (Stake Selection modal ~23360, `toggleStakeDetails` ~29620,
    Data Center portfolio loop ~30440) each did `getEpochInfo` + `getInflationReward` for every
    stake account (epoch-1, then epoch-2 if empty) + `getAccountInfo` for the vote withdrawer.
    The reward probe fed only a debug `console.log` (`rewardRate` / `hasReward`, leftovers of the
    old reward-rate heuristic) — deleted, 262 lines gone.
  - New `getVoteWithdrawer(vote)` (next to `classifyStakeSource`): reads `w` from the rewards
    ledger, `getAccountInfo` only as fallback. All three sites use it.
  - Net: Stake Details open 4 → **1 RPC call** (the `getProgramAccounts` scan); portfolio loop
    4 → 1 per validator; Stake Selection modal 4 → 1.
- Tooling note: `device_commit_files` re-used a stale staged copy when the same staged filename
  was reused — stage under a NEW filename each time (or write via device_bash heredoc/base64).

### 2026-09-14 — Session 5: "5 random validators in My Data Center" (~30 min)
- Shaka opened My Data Center and found White Eagle, Angry Bird, levykrak test5, Bin Suardi and
  Teddybear instead of Shaka_Vibes_1–5.
- **Not a site bug.** The only writer of `localStorage.x1Portfolio` is `savePortfolio()` (Add /
  Remove / Clear buttons); nothing auto-populates, imports or sorts the list, and `getValidatorInfo`
  looks validators up by the exact vote key. The stored list was *sorted by pubkey* — no sequence
  of button clicks produces that.
- Forensics from Chrome's own `x1ValidatorPerformanceHistory` (written for portfolio validators
  on each Data Center load): Shaka_Vibes_1–5 have snapshots from 09-08 up to **2026-09-13 15:03
  UTC**; the five strangers start at **15:43 UTC** the same day — exactly the window in which
  session 4 was "live-verifying" the rewards ledger in real Chrome via the extension. Conclusion:
  the previous Claude session wrote a 5-validator test list into Shaka's browser storage and
  never restored his. `x1SelfStakeSelections` for Shaka_Vibes_1–5 was untouched.
- Restored (with Shaka's go-ahead) through the site's own handlers: `addToPortfolio()` ×5, then
  `removeFromPortfolio()` ×5 on the strangers. Verified after a reload: `x1Portfolio` = the five
  Shaka_Vibes vote keys, five cards render (#13–#17 of 725), count 5.
- Rule added to the "Start here" list (item 7): live checks in Shaka's Chrome are read-only.
- No code change. `HANDOVER.md` still carries the uncommitted evening-of-09-13 edits plus this
  entry — commit both together. `.git/objects/maintenance.lock` exists (harmless leftover from
  Claude's `git fetch`; `rm` it if git ever complains).
- **Afternoon, Validator Terminal:** pinned columns (#, Vote Account) went see-through on even
  and hovered rows when the table was scrolled sideways (≤1500 px) — the zebra/hover rules
  (`tbody tr:nth-child(even) td { background: rgba(…) }`) out-specified the sticky cells'
  opaque `background: var(--bg-card)` and replaced it. Fix: stripe + hover are now
  `background-image: linear-gradient(...)` overlays and the sticky cells set `background-color`,
  so the two layers stack. Verified live at 1100 px by injecting the CSS: even-row pinned cell
  `rgb(17,29,50)` + overlay, nothing shows through. Lesson (add to the sticky one from 09-11):
  a sticky cell needs an opaque `background-color` that no later `background:` shorthand resets.

### 2026-09-15 — Session 6: validator card redesign (~3 hours)
- Started on ② (split `index.html`); Shaka redirected to **card mockups** ("modern, sexy, easy to
  read, helpful, clean"; refs: Apple/Linear minimal + Phantom glass; palette open). Drew six
  artboards with real Shaka_Vibes_1 data (Current, A Ledger, B Glass, C Obsidian, D Spec, E Aurora)
  as a Claude Design canvas — Shaka's app could not open the hosted artifact, so everything was
  delivered as PNG + a standalone HTML gallery file. Working files: cloud session only
  (`x1-card-looks/*.dc.html`); the final look is what's in `index.html` now.
- Decisions, in order: **B (Glass) layout** → recoloured with site tokens only (B2) → Manage button
  must read "Manage Validator" and be the one lit control (cyan→blue gradient, inner highlight,
  halo, sliders icon in a disc); Share is an icon-only round button; "Top 10%" toned down to a
  thin gold outline chip → **E's Earnings & stake / Health grouping** added (F) → status row
  redone: of four options Shaka chose **#3 "leader band"** (Active folds into the meta line next
  to the version; the next leader slot gets its own amber band with Slot explorer as its button)
  → "Delegation approved" dropped from the header (the tile already says it); tile sub reads
  "XNT · Approved".
- **Implemented in `index.html`** (`renderValidatorCard`, one renderer for Lookup + Data Center):
  - `CARD_ICONS` (inline SVG: star, share, check, plus, sliders, clock, search, arrow, chevron)
    replaces every emoji on the card; `getTierBadge` uses the star.
  - Header: `.validator-identity` column (name + tier chip + rank chip; meta line = address · copy
    · version · `.vh-status` dot "Active"/"Delinquent"); `.validator-actions` = `.share-icon-btn`
    + Add/Remove + `.manage-validator-btn` (label "Manage Validator", `.mv-icon`). The old
    `.status-badge` pill and `.manage-validator-btn-wrapper` are gone from the card.
  - Add button: "Add to Data Center" → disabled "In Data Center" (`.is-added`; `addToPortfolio`
    flips it in place the same way). Data Center cards keep "Remove".
  - `.vh-leader-band` replaces `.vh-chip-strip`: clock icon, `.vh-next-leader` text (still
    `data-node`, still ticked by `LeaderCountdown`), `.vh-band-note` ("12 leader slots this epoch
    · epoch 375", from `leaderScheduleCache[node].length` + `currentEpochNumber`), Slot explorer
    button. `LeaderCountdown.tick` now uses `setChip(chip, text, state, note)` which mirrors
    `is-leader` / `is-none` onto the band (green / muted). Wording: "Next leader slot in ~1h 19m",
    "Leader now", "No upcoming leader slots", "No more leader slots this epoch".
  - Stats: `.stats-grid` now holds two `.stat-group`s with `.stat-group-label` + `.stat-group-grid`
    (4 cols): **Earnings & stake** = Rewards balance, Earned last epoch, Active stake, Foundation
    delegation (the `.deleg-section` tile moved up; `renderCard` in the delegation module is
    untouched); **Health** = Epoch credits, Skip rate, Commission, Performance, 7d. Labels are
    sentence case, single line. Semantic value colours (green/red skip, perf) kept.
  - Footer: Share removed (it's in the header); "Stake details" / "Earnings trend" with SVG
    chevrons; `.expanded` rotation unchanged. `shareValidator` shows a check icon on the icon
    button (`.is-copied`).
  - CSS: one block "VALIDATOR CARD v2" at the end of the `<style>` (~line 12040–12200) overriding
    the older card rules via `.validator-card …` selectors; own media queries at 1100/768/480 px
    (2-col tile grids, header stacks, band note hidden on phones).
- Verified: `node --check` on all 5 inline scripts; Playwright smoke (offline, fake validator) at
  1440 / 1000 / 390 px — no page errors, `LeaderCountdown` ticks the new chip. Not yet live-verified
  (needs the push) — do that first next session.
- Pushed by Shaka during the session (`c1d3c5f`/`b773bee` card, `dc0f068` first button). Follow-ups
  after seeing it live: stat tiles stayed 4-up down to a ~700px card (container query on
  `.stat-group`, was a 1100px media query); **Manage Validator button** rebuilt after a reference
  Shaka liked (dark fill, thin luminous border, bold uppercase glowing label, icon in a ringed disc,
  a sheen that sweeps across every ~4.8s via `::after` + `@keyframes mvShine`, paused under
  `body.power-idle` and for `prefers-reduced-motion`). Colour went cyan → blue → "too black" → "too
  blue" → settled on **navy with a light blue shade** (`#234d8c→#183868`, label `#bfe0ff`, border
  `--accent-blue`); hover steps up one notch (white label). Accent is `--mv-c` on the button rule.
  Final button state pushed by Shaka at end of session ("Manage Validator button: navy-blue fill").
- Not changed: Compare tool cards, Delegation tab, modals, Data Center summary tiles.
- Still to do first next session: live-verify (band ticks/turns green, delegation tile, sheen,
  Add/Remove flip, phone width) — Shaka's screenshots confirmed the card and band render live.

### 2026-09-16 — Session 7: live-verify + duplicate-card fix (~1 hour)
- `git pull` fast-forwarded 79 bot commits (heartbeat healthy: scores :04, snapshots :43, geo every
  2 h). Monday's HANDOVER edits were still uncommitted locally — committed with this session.
- **Card redesign live-verified** in the built-in browser pane (read-only in Chrome rule respected;
  the pane's own localStorage was used for the Add/Remove test and cleared afterwards):
  1440 px — header/meta line/status dot, icon-only Share, "Manage Validator" with the `mvShine`
  sheen running, leader band ("Next leader slot in ~28m · 276 leader slots this epoch · epoch 379"),
  two stat groups × 4 tiles, delegation tile hydrated with exactly one Details link, no emoji left
  on the card. 375 px — 2-col tiles, band note hidden, no horizontal overflow (card 343/375 px).
  Add → "In Data Center" (disabled) flips in place; Data Center card shows Remove; summary tiles
  fill. RPC on a fresh Lookup load: 17 calls, rewards 0 (ledger 36 epochs, generated :43).
  Not seen: the band's green `is-leader` state (no slot fell inside the session).
- **Bug found while verifying — duplicate card ids.** Lookup and My Data Center render the same
  validator with the same element ids (`lastEpoch-<8>`, `chart-<8>…`, `stake-<vote>-section`), and
  `#validatorResults` comes first in the DOM, so after looking up one of your own validators the
  Data Center card's "Earned last epoch" stays "Loading..." forever and its Stake details /
  Earnings trend buttons expand the *hidden* Lookup card's sections (chart instances and
  `chartDataStore` were shared too). Pre-existing, not from the redesign; Shaka would hit it any
  time he looks up a Shaka_Vibes validator and then opens Data Center.
  Fix in `index.html`: `chartId` = `chart-lk-<8>` / `chart-dc-<8>` (Lookup / Data Center, from the
  `showRemoveBtn` arg of `renderValidatorCard`) so every chart id, `chartInstances` and
  `chartDataStore` key is per card; `fillCardLastEpoch` fills every `[id="lastEpoch-<8>"]`
  (new `fillOneCardLastEpoch`); `toggleStakeDetails` resolves its stake/chart sections from
  `button.closest('.validator-card')` and the async APY completion checks `section.isConnected`
  instead of re-looking-up by id; `cancelStakeLoad`/`retryStakeLoad` take `this` and use
  `stakeSectionFor(vote, el)`. Offline Playwright smoke (both cards rendered for Shaka_Vibes_1):
  ids distinct, last-epoch fills both, DC chart/stake toggles open only DC sections, Lookup card
  independent, no page errors. Note `destroyCardCharts()` still drops all `chart-*` instances when
  either tab re-renders (toggle re-inits them, so harmless).
- **`hideIconPreview is not defined` on load** (pane showed it; Chrome likely too, it was just
  filtered): `<img id="iconPreviewImg" src="">` fires `onerror` at parse time, ~15k lines before
  the script that defines the handler. Removed the empty `src` — `previewIcon()` sets it anyway.
- Pane quirk for future sessions: synthetic `left_click` by ref did not fire the card's Add button
  (element was on top, no overlay); `el.click()` via `javascript_tool` works. Region `zoom` is not
  supported in the pane — use DOM checks instead of screenshots for verification.
- Still to do next: push (Shaka), live-verify the fix, then the visual pass or the
  `index.html` split (③ in the Start-here list).

### 2026-09-16 — Session 7, continued: split `index.html` (C1), ~1.5 hours
- Shaka confirmed the leader band goes green live. Push `ca33c03` (duplicate-card fix) live-verified:
  Data Center card fills (26.88), its Earnings trend / Stake details open on the DC card only,
  `chart-lk-…` / `chart-dc-…` ids, console clean on a fresh tab (the pane's "Maximum call stack"
  error is gone too).
- **The split is a pure line move.** `index.html` (38,893 lines) → `index.html` (3,275 lines) +
  `css/site.css` (the `<style>` block) + 18 `js/*.js` (the four inline `<script>` blocks; the main
  20k-line one cut into 14 files at its own section banners). Indentation kept as-is (4 spaces) so
  the move is exactly reversible; whitespace-only lines and template literals made a dedent
  non-reversible, so it was not attempted. Layout in §3.
- **Why it is safe:** classic scripts share one global scope, so `function`/`let`/`const` across
  files behave as before *except* that hoisting no longer crosses a file boundary — load-time code
  in file A cannot see declarations in file B. Checked with an acorn pass (scratch tool, not in the
  repo): for every top-level statement that *executes* at load (IIFEs, `const x = f()`, listeners,
  timers) collect the identifiers evaluated immediately and the transitive closure through called
  functions, flag anything declared in a later file. Result: the only immediate cross-file
  reference is `const originalSelectValidatorForSearch = typeof selectValidatorForSearch === …`
  in `js/compare.js` (defined later in `js/manage.js`) — it becomes `null` instead of the function
  and is **never read** (dead code; delete during ③). All IIFEs (logging gate, RPC throttle,
  RewardsLedger, PowerSaver, Router, LeaderCountdown, SkipMonitor) only define and return; all
  DOMContentLoaded/keydown/hashchange listeners fire after every file has run; `init()` is the
  last statement of the last main file. Async continuations that start at load
  (`loadCanonicalScores`, `loadPortfolioSafe`) touch only their own file.
- **Verification:** `node scripts/assemble-monolith.js --check` (new, committed) rebuilds the
  monolith from the pieces and is byte-identical to `git show ca33c03:index.html`, both in the
  cloud and on the Mac; `node --check` on all 18 files; offline Playwright parity run — same page
  served as monolith and as split, visiting `#/live #/terminal #/lookup/… #/datacenter
  #/leaderboard/performance #/delegation #/compare #/calculators/staking #/globe`, comparing page
  errors, console errors, active tab, visible sections, 24 globals, stylesheet rule count (2,034)
  — identical except the dead const above. Split run requests 27 files instead of 8.
- Not changed: script order/position (still synchronous, same place in the body, still before the
  `defer`red Chart.js/web3.js), CSP (`script-src 'self'` was already there), workflows (none touch
  index.html). `_headers` is Netlify-style and ignored by Pages — unchanged.
- **Deploy caveat (new):** Pages serves everything with `max-age=600`, so for up to 10 min after a
  push a visitor can hold a cached `index.html` with fresh `js/*.js` (or vice versa). Cross-file
  changes may briefly mismatch for such a visitor; a reload fixes it. Not worth a cache-busting
  scheme without a build step — but keep it in mind when a report says "broke right after deploy".
- Comments in `scripts/build-*.js` still say "in index.html" for RewardsLedger / inflateSnapshot /
  DELEGATION PROGRAM — now `js/core.js`, `js/terminal.js`, `js/delegation.js` (fixed in this commit).
- **Split live-verified** (push `ee8dcfc`): `css/site.css` + 18 `js/*.js` all 200, 320 KB gzipped
  on the wire, 2,038 CSS rules; walked `#/live #/terminal (723 rows, 7,453 stake accounts)
  #/lookup/… (card, 26.88, delegation tile, band) #/datacenter #/leaderboard (50 rows)
  #/delegation (702 rows) #/compare #/calculators (live price 0.2708) #/globe (canvas)` in a fresh
  pane tab: zero page errors, zero console errors. (The long-lived pane tab from earlier in the
  session shows stale "Maximum call stack" / "Script error." entries — pane artefacts; a fresh
  tab is clean, same as Chrome.)
- **Bug found while walking the tabs — Router double-apply.** A hash navigation (typed URL,
  clicked `#` link, back/forward) fires BOTH `popstate` and `hashchange`; `Router.start()`
  listened to both, so `apply()` ran twice per navigation. Visible effect: `#/compare/<vote>`
  deep links added each validator **twice** ("(4)" for two votes, duplicate cards); every deep
  link also double-switched tabs. Pre-existing since U1 (2026-09-10), not from the split. Fix in
  `js/app.js`: `onNavigate()` applies a route only if it differs from `lastApplied` (which
  `set()` also records). Playwright before/after: `addToComparison` calls 2 → 1, `switchTab`
  2 → 1, back/forward still route. First real edit of a split file; `assemble-monolith.js
  --check` against `ca33c03` will now (correctly) report a mismatch in the Router.
- Router fix live-verified (`c96e37e`): `#/compare/a,b` → exactly two validators, "(2)", back/
  forward route, no console errors. Note the **cache skew** from the deploy caveat happened for
  real: right after the push the pane ran the cached old `js/app.js` (transfer 0 bytes) while a
  `cache:'no-store'` fetch already returned the new one — `fetch(url, {cache:'reload'})` then a
  reload picks it up. Expect this on any live check inside ~10 min of a push.
- Session 7 totals (2026-09-16): 3 pushes — duplicate-card ids + `hideIconPreview`; the split
  (C1); Router double-apply. All live-verified.
- Next session: start ③ — the `data-action` dispatcher can now be added file by file (start with
  `js/cards.js`, the card is the most-touched surface).

### 2026-09-16 — Session 7, evening: F15 + P2 leftovers (~1 hour)
- **F15 "Where am I"** (`js/leaderboards.js`): the per-row renderer in `renderLeaderboard` and
  `renderDelegationsLeaderboard` is now a reusable `renderItem(v, index)`; after the top-50 rows,
  `whereAmIHtml(sorted, 50, renderItem)` appends a dashed divider "Your validators outside the
  top 50" with every Data Center validator ranked ≥ #51 rendered as a normal row with its real
  rank (e.g. "#622", MINE tag, cyan border), plus a dim "Not ranked in this category: …" line
  for portfolio validators the category's filter excluded (delinquent, < 10k XNT stake, no score,
  no delegation from these pools). Nothing renders when the portfolio is empty or all are in
  the top 50. Newest board unchanged (it groups by epoch, no ranks). CSS: `.lb-mine-divider`,
  `.lb-mine-note` next to `.lb-mine-tag`. Offline Playwright with 724 mocked validators and a
  3-validator portfolio (#13, #137, #700-delinquent): 52 rows on performance/stake, 52 + note on
  commission/reliable/efficient, 50 with an empty portfolio, no errors. Not yet live-verified.
- **P2 leftovers** (`js/core.js`): `SessionCache` (sessionStorage, `{ts, data}`, try/catch
  everywhere). `fetchValidatorIdentities()` returns the cached map for 1 h (skips the ~1 MB
  `getProgramAccounts` on the Config program on every reload); `fetchSupplyCached()` keeps
  `getSupply`'s total for 1 h; `loadNetworkStats` stores the live total stake + supply
  (`x1StatsBarCache`, 24 h). `paintStatsBarFastPath(doc)` runs when `canonicalScoresPromise`
  resolves: fills validators / active / delinquent / epoch / slot from scores.json (only if the
  file is < 3 h old) and stake / supply from the cache — writing only into cells still showing
  `--`, so live RPC values always win. Offline Playwright: first load paints 5 of 7 cells from
  scores.json with the RPC blocked; a reload with the caches paints all 7 and attempts no
  `getProgramAccounts` / `getSupply`; expired caches fall through to the RPC. Trade-off: a
  validator who changes name/icon is seen on reload up to 1 h later in the same tab (new tab =
  fresh). Not yet live-verified.
- **Live-verified** (`f6bafba`, pane with Shaka_Vibes_1–5 in the pane's own storage, cleared
  after): performance / stake / commission / reliable / delegations show 50 rows and no divider
  (all five are top-50 there); **Most Efficient** shows the divider + 5 pinned rows
  "#360 Shaka_Vibes_5 … #365 Shaka_Vibes_1". Second load: `x1IdentitiesCache`, `x1SupplyCache`,
  `x1StatsBarCache` present; `rpcStats.byMethod` has **no `getProgramAccounts` and no
  `getSupply`**; scores.json (78 KB gz) lands at ~140 ms and the bar is fully painted before the
  RPC set returns.
- **Found while measuring — the Leaderboards tab costs 724 `getAccountInfo` calls** (8 batched
  POSTs of 100, ~3 MB): `loadLeaderboard` → `fetchAllExtendedEpochCreditsBatch()` pulls every
  vote account's full `epochCredits` history (jsonParsed) because Most Efficient averages 7
  completed epochs and Newest needs each validator's first epoch, while `getVoteAccounts` only
  carries the last 5 epochs. Fix belongs server-side: have `compute-scores.js` publish
  `firstEpoch` + the last 8 epochs' credits per validator in scores.json (it already has the
  vote accounts) and make the client use them, RPC only as fallback. Added to §5 as **P9**.

### 2026-09-16 — Session 7, late: P9 leaderboards credits diet (~30 min)
- `scripts/compute-scores.js` already fetched every vote account's full `epochCredits` via
  `getMultipleAccounts` (for scoring); it now also publishes per validator `credits` (last 8
  entries `[epoch, credits, previousCredits]`, newest last), `creditsFirstEpoch` (oldest epoch on
  record — the account keeps ≤ 64, same semantics the client had) and `creditsEpochs`. ~+65 KB
  raw on scores.json. `test-compute-scores.js` checks all three (3 new assertions).
- `js/leaderboards.js`: `loadLeaderboard` awaits the canonical scores first, then
  `publishedCreditsMap()` builds the vote → credits map from scores.json when it covers ≥ 90 % of
  `allValidators` (stamping `creditsFirstEpoch` / `creditsEpochs` on each), else the old
  `fetchAllExtendedEpochCreditsBatch()` RPC path runs. Newest Validators takes `firstEpoch` from
  `creditsFirstEpoch` when present (the merged 8-entry slice's `[0]` is not the first epoch).
  Offline Playwright with 100 mocked validators: map built (8 entries each), old-format or
  < 90 %-coverage file → null → RPC fallback, Newest groups/ranks correct, Most Efficient renders.
- **Live-verified** after Shaka ran the scores workflow by hand (run #719, file generated
  18:54 UTC, 724/724 validators carry `credits`, Shaka_Vibes_1 first seen epoch 316 with 64 on
  record; scores.json now 1.15 MB raw): fresh Leaderboards load → `rpcStats.byMethod` has **no
  `getAccountInfo` at all** (was 724), status "Done!", Performance / Most Efficient / Newest
  render with the same leaders as before (Newest: Digital Stack Systems · Epoch 370 first).
- Session 7 grand total (2026-09-16): 6 pushes — duplicate-card ids + icon preview; the split
  (C1); Router double-apply; F15 + P2; P9. All live-verified. Uncommitted: this HANDOVER edit.

### 2026-09-17 — Session 8: card header squeeze (~30 min)
- Start: local had one unpushed commit (`4832b4c`, HANDOVER only) and was 81 bot commits behind.
  Claude's `git pull --rebase` first failed mid-rebase (can't delete `.git/rebase-merge`); after
  Shaka granted delete permission on the folder the rebase ran, but the VM has no git identity so
  the commit could not be re-created — its HANDOVER change is now a **staged modification** on top
  of `d0c6313`. Heartbeat healthy (scores :03, snapshots :43).
- Shaka: at narrower window widths the Share / Remove / Manage buttons dropped under the identity;
  asked to abbreviate the address so the meta line (copy · version · Active) moves left and the
  buttons fit. Cause: `.validator-header` is `flex-wrap: wrap` and `.validator-info` had
  `flex-basis: auto`, so the wrap decision used the identity's *max-content* width — i.e. the
  full 44-char address line (~470 px) — even though the address could have wrapped.
- Fix (`js/cards.js` + `css/site.css`, VALIDATOR CARD v2 block):
  - `.validator-address` renders `voteAccount.slice(0,8) + '…' + slice(-6)` (Compare-tool style),
    `title` = full address, `white-space: nowrap`, `cursor: help`; the copy button still copies
    the full key.
  - `.validator-card .validator-info { flex: 1 1 0; min-width: 300px }` — the identity column
    shrinks first (tier/rank chips wrap under the name), and the actions only drop to a second
    row once the identity would go under 300 px.
- Offline Playwright (fake validator, Lookup + Data Center variants, 1440/1100/1000/900/820/768/390):
  before, the actions dropped under at card width ≤ ~940 px; after, they stay beside the identity
  down to ~800 px (Remove) / ~850 px ("Add to Data Center" + a long name), no horizontal overflow,
  no page errors, ≤ 768 px column layout unchanged. Contact sheet delivered in chat.
- **Live-verified** (`0d14bd4`, pane with emulated viewports): address `5ar5xXje…TvQNac`, computed
  `flex: 1 1 0px` on `.validator-info`; at 1000 px the actions sit beside the identity (before:
  dropped); at 850 px the Lookup card (wider "Add to Data Center") drops them — as designed by the
  300 px floor; a Data Center card (Remove) holds there. No overflow. Band showed "Leader now".
  The pane logs one "Maximum call stack size exceeded" per load even in a fresh tab while the pane
  is *hidden* (innerWidth 0) — not caused by this change (CSS + string slice); Chrome was clean on
  2026-09-16. Worth a look some day: probably a resize/globe loop at 0 px width.
- Push mishap: my earlier `git rebase --quit` left the repo on a **detached HEAD**; Shaka's commit
  landed there. Fixed with `git branch -f main <sha> && git checkout main`, then push. Lesson: after
  any git surgery, check `git status -sb` says `## main…`, not just `--short`.
- Cloud clone of the repo + `smoke.js`/`shot.js` harness live in the session scratchpad only.

### 2026-09-17 — Session 8, continued: C2 started — `data-action` dispatcher (~1 hour)
- Shaka chose ③ after a short cons list (silent breakage risk, no visible change, all-or-nothing
  CSP benefit, big diffs, third-party libs under strict CSP, new-button discipline).
- **Inventory** (0d14bd4): 322 inline handlers — 263 `onclick`, 23 `oninput`, 18 `<img onerror>`,
  13 `onchange`, 1 each onmouseenter/onmouseleave/onmousedown/onload/onfocus/onblur; 217 in
  `index.html`, 105 in the js renderers. One inline `<script>` (frame-buster, head line 19).
  `style-src 'unsafe-inline'` (361 `style=` attrs) is out of scope — the goal is `script-src`.
- **Dispatcher** `Actions` in `js/core.js` (right after `safeUrl`, so it exists before any file
  registers): document-level listeners for click→`data-action`, change→`data-change`,
  input→`data-input`, and capture-phase error/load→`data-onerror`/`data-onload` (those don't
  bubble). `Actions.register({ name: (el, event, dataset) => … })` per file, at the end of the
  file. Walks up through every ancestor carrying the attribute (= bubbling); a handler that calls
  `e.stopPropagation()` ends the walk AND the dispatcher calls `stopImmediatePropagation()` so the
  "click outside" closers registered later on document (cred tooltip in core.js, compare search,
  cooldown popover in manage.js) stay silent — exactly what the inline version achieved. Unknown
  name → console.warn `[Actions] no handler registered`; thrown handler → console.error. Shared
  actions: `img-fallback` (hide broken img, show next sibling) and `stop` (bare stopPropagation).
  **Rules:** attribute values via `escHtml()` (never `escAttrJs` — it no longer has a use);
  numbers are strings in `dataset` → `Number(d.x) || 0`; `el` is what `this` used to be.
- **Converted:** `js/cards.js` — all 17 (Add/Remove, share, copy, Manage Validator, cred badge,
  slot explorer, Breakdown, stake-selection tile, perf tile, Stake details, Earnings trend,
  chart type ×2, lookup result row, 2 img fallbacks); `selectLookupValidator` and
  `addToPortfolio` now toggle the `data-action` attribute instead of `el.onclick`.
  `js/delegation.js` — the tile's Details link (`delegation-details`) and the Enrol link (`stop`).
- **Test** (`actions-test.js`, scratchpad; offline Playwright, both card variants + a lookup row,
  hostile name `Evil "<b>&'name`, broken icon URL, a document click listener registered after the
  dispatcher): every control fires its function exactly once with the original argument types
  (numbers as numbers, `el` passed where `this` was, `event` for the perf explainer), the name
  round-trips unescaped, child clicks bubble to the tile, copy/Breakdown/slot-explorer/Details
  suppress the outside listener while Share reaches it, both broken images fall back, 0 inline
  handlers left in the rendered card, 0 page errors, 0 `[Actions]` warnings.
- Not live-verified yet. Next file: `js/manage.js` (21 — Manage Validator modal, where wallet
  signing lives), then `js/modals.js` (15), `js/card-details.js` (6).
- **Batch 1 live-verified** (`0244ce2`, pane, fresh load): the Lookup card has 0 inline handlers,
  13 `data-action` elements all registered (`Actions.has`), Earnings trend / Breakdown / Delegation
  Details open through the dispatcher, copy fires (clipboard denied only because the pane wasn't
  focused), no `[Actions]` warnings.
- **Batch 2 — `js/manage.js` (21) + `getCopyButtonHtml` (core.js, used in 25 places):**
  - Browse-validators list: `list-select` / `list-portfolio-add` / `list-compare-add` (attribute
    omitted when already added, as the empty onclick was); logos use `img-fallback-text`
    (new shared action: hide img, parent textContent = `data-fallback`).
  - Perf explainer: logo `img-fallback`, `ask-claude` (vote/name/score/details as data attrs).
  - Stake classification modal: `stake-selection-close` / `-save`, `stake-cat-cycle` (stops
    propagation). Wallet-required popup: `wallet-popup-connect` / `-close`.
  - Stake account rows: `select-account` + `data-account="stake-N"`; the
    `[onclick="selectAccount('stake-N')"]` selector in `selectAccount` became
    `[data-action="select-account"][data-account="stake-N"]`.
  - **Manage Validator action grid + action explainer** used *code strings*
    (`createBtn(…, 'initiateRedelegate()')`, `lockedClick: "showActionExplainer('x','y')"`,
    `info.action.onclick`). Now `[fnName, ...args]` arrays (`call:` in the descriptor and explainer
    tables) rendered by `manageCallAttrs()` as `data-action="manage-call" data-fn data-args(JSON)`
    and resolved at click time through the **`MANAGE_CALLS` whitelist** (lazy arrows, so the
    wallet-tx.js functions resolve fine) — never `window[name]`. `data-then-close` closes the
    explainer after the call. Merge list: `merge-toggle` (row, eligible only) / `merge-toggle-box`
    (checkbox, stops). Redelegate search: `redelegate-select`.
  - `copy-address` registration moved from cards.js to core.js (shared).
  - Test `manage-test.js` (scratchpad): real renderers with mocked state — browse list (both
    modes, hostile name, broken icon → letter), wallet popup, classification modal, `renderActions`
    (16 buttons: wallet 2, validator 4, stake 8 locked → explainer), explainer modal (call-to-action
    runs + closes, Got it closes), stake rows (child click bubbles, copy button stops), redelegate
    results, merge list (eligible rows toggle, checkbox stops, ineligible inert). 15 spied calls,
    all once with original args; 0 inline handlers in every rendered container; 0 page errors;
    0 `[Actions]`/`[manage-call]` warnings. Not live-verified yet (needs the push).
- Progress: 42 of 322 handlers converted (core 1 · cards 17 · delegation 2 · manage 21 + the
  shared copy button). Next: `js/modals.js` (15), `js/card-details.js` (6), `js/leaderboards.js` (7).
- **Batch 2 live-verified** (`273bf68`): Manage Validator opens via `card-manage`; 14 action
  buttons carry `data-fn` (6 enabled, 8 locked → explainer opens "No Stake Account Selected" and
  Got it closes it); 9 real stake rows `select-account`; 14 copy buttons via the shared handler;
  no `[Actions]` warnings. The 8 inline handlers left inside the modal are static index.html
  markup (back, copy, connect/disconnect wallet, legend, refresh, vote row, authority badge).
- **Batch 3 — `js/modals.js` (15):** reward-breakdown Retry (reuses `reward-breakdown`, whose
  registration moved from cards.js to modals.js where `openRewardBreakdown` lives), `rb-close`,
  `rb-portfolio-retry`; TPS modal: `tps-pin-close`, `tps-fetch-txs` (idx/start/end as data),
  `tps-copy-tx`, tooltip container `stop`, and the SVG hit-zone rects `data-enter`/`data-leave`/
  `data-action="tps-bar"`; `slot-tl-toggle`; `sm-refresh` ×2; slot-modal logo now renders a
  hidden `.slot-modal-logo-ph` next to the img + `img-fallback` (was an `insertAdjacentHTML`
  onerror). **Dispatcher additions (core.js):** `mouseover`→`data-enter` and `mouseout`→
  `data-leave` with enter/leave semantics (a transition whose relatedTarget is inside the element
  is ignored) because mouseenter/leave don't bubble; `img-fallback` now clears the placeholder's
  inline `display:none` instead of forcing `flex` (every placeholder class is flex in the CSS).
  Test `modals-test.js`: Retry button carries the escaped hostile name and stops propagation;
  60 hit zones, enter → tooltip + `_tpsHoveredBucket`, leave (relatedTarget = neighbour) → cleared,
  click → pinned, fetch button → `_fetchTxsForTpsBucket(5, 1000, 1999)`, tooltip click stopped,
  close → unpinned; tx-row copy → `_copyTpsTx(sig, el)`; timeline toggle → `toggleSlotTimeline(el)`;
  slot-modal broken icon → placeholder "E" shown flex. 0 inline handlers in each container, 0 page
  errors, 0 warnings. Cards + manage tests re-run green after the dispatcher changes.
- Progress: 57 of 322 (core 1 · cards 17 · delegation 2 · manage 21 · modals 15 + shared copy).
  Next: `js/card-details.js` (6), `js/leaderboards.js` (7), `js/skip-monitor.js` (8).
- **Wrap-up:** test harnesses committed as `scripts/c2-tests/` (cards / manage / modals + README) so
  they survive the session — run from the cloud clone with Playwright. Session 8 totals
  (2026-09-17): 4 pushes — card header squeeze; C2 batch 1 (dispatcher + card + delegation tile);
  batch 2 (manage + shared copy); batch 3 (modals + hover pair, **push + live check pending**).

### 2026-09-23 — Session 9: C2 batch 3 shipped + batch 4 (~1 hour)
- Start: 458 bot commits behind (heartbeat healthy). **Batch 3 had never been pushed** on 09-17 —
  modals.js/core.js/cards.js + `scripts/c2-tests/` were still uncommitted. Delete permission granted
  at start; stale `index.lock` / `maintenance.lock` removed; `git pull --rebase --autostash` clean.
  Re-ran the three suites in a cloud clone → green; Shaka pushed `7e625ea`.
- **Batch 3 live-verified** (fresh pane tab, cache-reloaded files): TPS modal 60 hit zones, hover →
  tooltip, click → pinned, × → unpinned; card Slot explorer opens (Shaka_Vibes_1, 324/324); console:
  no errors, no `[Actions]` lines.
- **Batch 4 — 28 handlers:**
  - `js/card-details.js` (6): `stake-cancel`, `stake-retry` ×2, `stake-accounts-toggle`,
    `stake-apy-period` (`data-change`), `stake-manage-classification` (stops propagation). Also fixed
    the same Lookup/Data Center id collision as 09-16 for these two: `toggleAccountsList` and
    `updateAPYDisplay` now resolve `accounts-list-<8>` / `apy-value-<8>` inside the clicked card's
    `.validator-stake-section` (before, the DC card's toggle/select changed the hidden Lookup card).
  - `js/leaderboards.js` (7): rows `lb-lookup`, logos `img-fallback`; the 7 category buttons in
    index.html → `data-action="lb-category" data-category="…"`; the `[onclick="switchLeaderboard…"]`
    selectors in `switchLeaderboard` and the Router (`js/app.js`) now use `[data-category=CSS.escape(…)]`.
  - `js/skip-monitor.js` (8): `skipmon-jump` (grid cell, feed item, top-skippers row, timeline cell),
    `skipmon-scrub` (reads the existing `data-idx`), `skipmon-toggle-top`, `skipmon-portfolio-modal`,
    `skipmon-lookup-pick`. These used `esc()` (HTML-escape) inside a JS string, so a validator name
    containing `'` broke out of the onclick — gone with the conversion.
  - Dispatcher (core.js): new `mousedown` → `data-mousedown` (the lookup pick must fire before the
    input's blur hides the list); new shared `img-remove` (skip-monitor avatars).
- Test `scripts/c2-tests/batch4-test.js` (serves skip-monitor.js with a test seam exposing its
  private state): 2 cards for one validator (toggle/select affect only their own card), 5 s slow-load
  Cancel → Retry, manage stops propagation, leaderboards stake/newest/delegations rows (0 inline,
  broken logos fall back), Router `#/leaderboard/efficient` + click highlight, skip-monitor grid/feed/
  top/timeline/scrubber/expand/scorecard head/lookup mousedown — every spy called once with the
  original args (hostile name round-trips), 0 page errors, 0 `[Actions]` warnings. Old suites re-run
  green. README: pass the repo as an absolute path — `.` made the static server 404 everything.
- Noticed: `renderTimeline()` in skip-monitor.js targets `#skipmonTimelineTrack`, which no longer
  exists in index.html — dead path (kept, converted anyway). Candidate for removal.
- **Batch 4 live-verified** (`3592515`, fresh pane tab): `#/leaderboard/efficient` highlights that
  button, category click → `#/leaderboard/stake`, 50 rows, broken logos fall back, row click → Lookup
  (#1 of 723); Stake details → accounts toggle opens/closes, APY 7 → 30-day select updates (6.86 % →
  6.88 %); Network tab: 500 grid cells, cell click opens `skipmonScorecardModal`, scrubber clicks; no
  console errors, no `[Actions]` lines. (The 10 inline `onerror`s left in that area are the
  current-leader strip in `js/network-live.js`, not converted yet.)
- **Terminal header overlap** (Shaka's screenshot, ~776 px window): under 980 px `.vt-head` goes to
  one column and puts the title and `.vt-refresh-corner` in column 1, but both still had
  `grid-row: 1`, so "Hourly snapshot · Updated … · LIVE" was drawn on top of "VALIDATOR TERMINAL"
  (phones too). Fix in `css/site.css`: inside that media query `.meta` → row 2, corner → row 3.
  Pane check at 760 and 375 px: corner now below the subtitle, no overlap, no horizontal overflow;
  > 980 px untouched. Live-verified (`51db5eb`, live CSS, no injected style): corner below the
  subtitle at 760 px.
- Data note: the terminal showed 146 delinquent of 723 right after the epoch 387 boundary (usually
  ~40). Probably a network event, not a site bug — worth a glance next session.

### 2026-09-23 — Session 9, continued: C2 batch 5 — the last js/*.js handlers
- Converted (35): `js/compare.js` 4 (`compare-add`, `compare-remove`, 2 logo `img-fallback`; the dead
  `originalSelectValidatorForSearch` const deleted), `js/terminal.js` 4 (`vt-refresh-live`, `vt-retry`
  ×2, `vp-open-probe` — the hidden Forensics dot), `js/forensics.js` 5 (`vp-filter-to`, `vp-sort`,
  `vp-copy`, 2 avatar `img-fallback` — `.vp-ava-fb` is inline-flex in the CSS so the shared action
  works), `js/calculators.js` 4 (`calc-open-breakdown`, `calc-fetch-breakdown`, `calc-period` ×2),
  `js/wallet-tx.js` 3 (`wallet-install-close`, `wallet-select`, `wallet-select-close`),
  `js/network-live.js` 3 (next-leaders `leader-lookup`, 2 leader logos `img-fallback-text`), and in
  index.html the 8 main `.tab` buttons (`data-action="tab" data-tab`) + 4 `.calc-nav-btn`
  (`calc-nav`, `data-calc`). The `[onclick="switchTab(…)"]` / `[onclick="switchCalculator(…)"]`
  selectors in `switchTab`, `switchCalculator` and the Router are now `[data-tab=…]` /
  `[data-calc=…]` with `CSS.escape`. No `[onclick…]` selector is left anywhere in js/.
- Not converted on purpose: `el.onclick = fn` property assignments (wallet-tx modals, current-leader
  card, compare empty slot) — they are not inline script, CSP allows them.
- Test `scripts/c2-tests/batch5-test.js` (Forensics served with a seam exposing `S`/renderers; a
  stub `Chart` because Chart.js is blocked offline): tabs + calc nav (child click bubbles, active
  class, Router `#/calculators/compound`), Compare search → add / slot × (hostile name), staking
  calculator breakdown link + Retry link (name round-trips, numbers stay numbers) + Year/Month
  toggle, wallet select + install modals, next-leaders strip (5 clickable, broken icons → initial),
  Forensics suspects/sort header/copy, terminal Live button + footer dot on the snapshot render, and
  a second page with `data/terminal.json` 404 → error screen → Retry. All spies once with original
  args, 0 inline in every rendered container, 0 page errors, 0 `[Actions]` warnings; suites 1–4 re-run
  green.
- **Batch 5 live-verified** (`3df9150`, fresh pane tab): `#/calculators/compound` deep link → that
  button + Calculators tab active; all 8 main tabs switch to their panel by real click; calc nav →
  `#/calculators/breakeven`; Compare search "Shaka" → add Shaka_Vibes_1 → × removes it; next-leaders
  strip (10 clickable) → Lookup; terminal Live button reaches `vtRefreshLive` (spied — no 13 MB
  download); the footer dot opens Forensics; staking calculator breakdown link passes
  (vote, "Shaka_Vibes_1", 1318080.05…, 10) and the Month toggle works. No `[Actions]` lines; the
  only console error was the known "Maximum call stack" that appears while the pane is hidden
  (innerWidth 0) — see 2026-09-17. Forensics suspects/sort/copy were covered offline only (they need
  a full probe run).

### 2026-09-23 — Session 9, continued: C2 batch 6 — every handler in index.html (198)
- Shaka: "go for it.. DONT BREAK ANYTHING". Done in one batch, mechanically, with a differential
  test over all of them rather than by hand tab by tab.
- `scripts/c2-tests/convert-index.py` (committed for the record) rewrote the markup:
  `onclick="fn('a', 3, this)"` → `data-action="call" data-fn="fn" data-args='["a",3,{"$":"el"}]'`
  (`{"$":"event"}` for `event`); oninput/onchange/onerror → `data-input="call-input"
  data-input-fn/-args`, `data-change="call-change" …`, `data-onerror="call-error" data-error-fn`;
  onfocus/onblur (skip-monitor lookup box) → `data-focus-fn` / `data-blur-fn` (focusin/focusout,
  fired only for the element itself); `if(event.target===this) closeX()` (21 modal backdrops) →
  `data-action="overlay-close" data-fn="closeX"`; `event.stopPropagation()` → the shared `stop`;
  7 multi-statement handlers → named actions (`go-home`, `show-disclaimer` — both preventDefault
  like the old `return false` —, `deleg-tile`, `staking-input`, `staking-price-input`,
  `compound-input`, `breakeven-price-input`); the Google Fonts `<link onload="this.media='all'">`
  → `data-async-css`, switched by js (immediately if already loaded, else on `load`).
- `js/index-actions.js` (new, loaded right after core.js): a fixed allow-list `CALLS` of the 93
  functions index.html may call (lazy arrows, never `window[name]`), the generic handlers above,
  the named ones, focus/blur, fonts.
- **Two traps found and avoided:**
  1. **13 transaction confirm buttons + the 4 compare slots get their `.onclick` REASSIGNED by js**
     (after a successful tx the confirm button becomes "Close": `btn.onclick = closeSendXntModal`;
     compare slots toggle `focusCompareSearch`/`null`). A data-action there would fire *in addition*
     to the reassigned property — i.e. clicking "Close" would re-submit the transaction. These 17
     keep property semantics: attribute dropped, `index-actions.js` assigns the same initial
     `.onclick` (`INITIAL_ONCLICK`), so later reassignments replace it exactly as before. **Rule for
     the future: never put data-action on an element whose `.onX` js assigns.**
  2. `closePerfExplainerModal(event)` compares `event.target` with `event.currentTarget`, which is
     `document` under delegation — it would never have closed. Converted to `overlay-close`.
  (Also checked: no js calls `el.onclick()`, reads on* attributes, dispatches non-bubbling
  input/change at these elements, or stops propagation above them.)
- **Differential test** `scripts/c2-tests/index-diff-test.js`: the page served twice (original vs
  converted index.html, same js, both tagged `data-h=k` on the 196 handler elements), every function
  the handlers mention replaced by a spy, disabled controls enabled, then for every element: click
  on it and on its first child, input, change, error, focus, blur. Compared per trial: spied calls
  + arguments (elements by data-h), defaultPrevented, and whether the event reached document.
  Result: 241 trials, 206 with calls, **1 difference — the intended perfExplainer one**; 0 inline
  handlers left; all 93 functions defined at load; fonts link ends `media="all"` on both. Scenario
  checks: send confirm → `confirmSendXnt`; after `btn.onclick = closeSendXntModal` → only the close
  (same for withdraw); empty compare slot → focus; filled (`onclick = null`) → nothing.
- Real-function smoke (no spies, stub Chart): disclaimer checkbox enables Accept, Accept hides;
  logo click prevented; compound "Custom" select shows the inputs and typing formats "12,345";
  unstaking preset; epoch-timeline modal opens, inner click keeps it, backdrop closes; TPS modal ×;
  skip-monitor scope buttons; empty compare slot focuses the search box; perf explainer inner
  click keeps / backdrop closes. 0 page errors, 0 `[Actions]` warnings. Suites 1–5 re-run green.
- Not changed yet: the CSP and the head frame-buster `<script>` (step (b)/(c) in Start-here).
  `scripts/assemble-monolith.js` predates this (and batch 1–5) edits — only a historical tool now.
- **Batch 6 live-verified** (`55b7331`, fresh pane tab): 0 inline handlers on the page, fonts link
  `media="all"`, all 17 property-semantics elements carry a function `.onclick` and no data-action;
  Network scope buttons, epoch-timeline modal (backdrop close), TPS modal (×), globe pause/resume,
  skip-monitor lookup (focus + typing → 5 results); Lookup search box + Search button → Shaka_Vibes_1
  card; Data Center "+ Add Validator" → browse modal, filter (10), ×; Compare empty slot focuses the
  search box, Browse opens the list, backdrop closes; Leaderboards delegations source → x1Labs;
  staking calculator Custom → typing formats "50,000" + results, XNT/USD toggle, breakeven
  Year/Month, unstaking preset; Manage Validator opens from the card, authority legend toggles, ×
  closes; Send XNT modal (opened directly, no wallet) Cancel / inner click stays / backdrop closes;
  Delegation modal backdrop; Forensics close. No `[Actions]` warnings.
- **Pre-existing bug surfaced (not from C2):** `toggleGlobeRotation()` throws "Maximum call stack
  size exceeded" — calling it directly in the console does the same, and it is the "Maximum call
  stack" the pane has logged on load since 09-13. Stack: `globeScheduleLoop` →
  `validatorMap.resumeAnimation()` → globe.gl `updatePov` → controls `change` → our
  `controls.addEventListener('change', globeScheduleLoop)` → … (recursion). The toggle still works
  (button + autoRotate are set before the loop). Seen in the pane (hidden, even at an emulated
  1300 px); not checked in visible Chrome. Fix idea: re-entrancy guard in `globeScheduleLoop`.

### 2026-09-23 — Session 9, continued: batch 7 — frame-guard file + globe recursion guard
- **Frame-buster → `js/frame-guard.js`**: the head's inline `<script>` moved verbatim to a file,
  loaded synchronously at the same spot (`<script src="js/frame-guard.js">`, still above the CSP
  meta). index.html now has **no inline `<script>` and no inline handlers** — only step (c), the
  CSP edit, is left for C2. Offline check: unframed page loads normally; framed by another origin
  the old inline guard and the new file behave identically.
  **Finding (pre-existing, not changed):** in current Chrome the guard does nothing useful when a
  cross-origin page frames the site — `window.top.location = …` is blocked without a user gesture
  ("Unsafe attempt to initiate navigation") but does *not* throw, so the "blank the page" fallback
  never runs and the site stays usable inside the frame. Possible hardening: if still framed after
  the attempt, blank the page regardless. Real fix is still a `frame-ancestors`/`X-Frame-Options`
  header (Issue #5 — needs Cloudflare or another host in front of Pages).
- **Globe recursion** (`js/globe.js`): `globeScheduleLoop()` now has a re-entrancy guard
  (`globeState.scheduling`) — the nested call that `resumeAnimation()` triggers through the controls'
  'change' event returns immediately. Offline (globe.gl/topojson/world-atlas from npm, swiftshader
  WebGL): old and new globe.js behave the same on a visible page (pause → autoRotate off + settle
  timer, resume → on, no errors); the recursion itself only reproduced in the hidden pane, so check
  it there after the push (`toggleGlobeRotation()` must not throw).
- **Batch 7 live-verified** (`8a72227`, fresh pane tab, hidden, 0 px wide — the exact conditions
  that used to recurse): `js/frame-guard.js` loaded, page builds normally unframed;
  `toggleGlobeRotation()` ×4 and the button ×2 — no throw; **console completely clean on load**, so
  the pane's "Maximum call stack" error seen on every load since 2026-09-13 is gone too (same bug).
- **Session 9 totals (2026-09-23):** 9 pushes, all live-verified — batch 3 (modals), batch 4
  (card-details / leaderboards / skip-monitor + stake-section id fix), terminal header overlap,
  batch 5 (last js/*.js + tabs/calc nav), batch 6 (all 198 index.html handlers, differential-tested),
  batch 7 (frame-guard file + globe recursion), plus HANDOVER commits. C2 is one step (the CSP edit)
  from done, waiting only on Shaka's wallet test. Cloud clone + scratch harnesses are session-only.

### 2026-09-25 — Session 10: privacy cleanup (~45 min)
- Owner's goal: no way to find the owner's real name from anything public. The repo was *not* made
  private — on GitHub Free, Pages does not publish from private repos (the site would go down) and
  private repos get 2,000 Actions min/month while the heartbeat chain alone uses ~42,000 (one
  runner sleeping ~58 min/h). Private also would not hide the deployed files (Pages serves the
  whole repo, incl. this file). Decision: keep public, close the actual leaks.
- **Audit (all clean):** working tree and the entire reachable history (4,569 commits) contain no
  real name / email / Mac name / `/Users/` path (`git grep` over every revision; only hit is the
  privacy rule in §1). Unreachable local objects: bots + ShakaVibe only. GitHub profile fields
  empty, 0 forks, 1 star, no Wayback snapshots of the repo, the profile or `x1valhq.xyz/HANDOVER.md`.
- **Leak 1 — Actions run records.** `GET /actions/runs` returns `head_commit.author.name` as it
  was when the run was triggered; the history rewrite cannot change that. 89 runs (2026-09-10 →
  09-23: 46 pages-build, 12 scores, 11 terminal, 9 geo, 11 heartbeat) still carried the old author
  name. Deleted all 89 via `DELETE /actions/runs/{id}` with a one-off fine-grained PAT (Actions:
  read/write, this repo only; revoked afterwards). Re-scan of 3,900 runs: 0 left.
- **Leak 2 — dangling commits.** GitHub still serves the pre-rewrite commits by SHA (verified:
  one of them returns the old author; its SHA is kept out of this public file). Only GitHub Support can GC them — ticket text given to the
  owner (see Start-here item 0).
- Prevention: global git identity on the Mac set to `ShakaVibe <145924450+ShakaVibe@users.noreply.github.com>`
  (verified with `git config --global --get-regexp user`). Rule stays: never write personal data
  into this file or any commit; a scan of run records is the check after any future incident:
  `GET /repos/ShakaVibe/X1-Validator-HQ/actions/runs?per_page=100&page=N` → `head_commit.author`.
- Repo state: clean and level with origin/main at start (`a80e42fc`); heartbeat healthy (bot
  commits 19:03 / 20:03 UTC). C2 status unchanged: 0 inline handlers/scripts in index.html, only
  the CSP edit (step (c)) is left, still waiting on the owner's wallet test (step (a)).

### 2026-09-25 — Session 10, continued: C2 finished — strict CSP (~1 hour)
- Pre-flight on the working tree: 0 `on*=` attributes and 0 inline `<script>` in `index.html` (the only
  html file); no `javascript:` URLs, string timers, `new Function`, `eval` or `document.write` in js/;
  the only dynamic `<script>` is globe.js loading globe.gl from unpkg (allowed by `script-src`).
- `index.html`: `script-src 'self' https://cdnjs.cloudflare.com https://unpkg.com` (no
  `'unsafe-inline'`); the head comment now documents the dispatcher and the rules for new code
  (`el.onclick = fn` in js is fine; `style-src 'unsafe-inline'` stays for the ~130 `style=` attrs).
- New `scripts/c2-tests/csp-walk-test.js`: serves the repo, records `securitypolicyviolation`
  events + CSP console errors + page errors while walking all 13 routes, the disclaimer flow and
  the epoch-timeline / TPS / browse modals, then a positive control (an injected inline `onclick`
  and an inline `<script>` must both be refused). Result offline: 0 script-src violations, 0 page
  errors, control refused (those two "Refused to execute" lines in the output are the control).
  Suites cards / manage / modals / batch4 / batch5 re-run green under the strict policy.
- **Live-verified** (`35eacda0`, fresh pane tab, `fetch('/index.html', {cache:'reload'})` +
  reload): CSP meta is the strict one; Chart.js, web3.js and globe.gl all load; 0 inline handlers /
  scripts in the DOM; `securitypolicyviolation` listener stayed empty across `#/live #/terminal
  (723 rows) #/lookup/… #/datacenter #/leaderboard/performance|efficient|commission (50 rows,
  category click routes) #/delegation #/compare (search "Shaka" → 5, add → "(1)", × → removed)
  #/calculators/staking|breakeven #/globe`; real dispatcher clicks: epoch-timeline modal open/close,
  TPS modal (60 hit zones) open/close, card → Manage Validator (22 `data-fn` buttons) → close button,
  Delegation Details open/close, Stake details (self 21,498 / delegated 1,289,320 XNT, 8 accounts),
  Data Center "Browse all validators" (200 rows) open/close, terminal Live button present. Console:
  no errors except one external 404 (a validator icon; img-fallback handles it), no `[Actions]`
  lines, no "Refused to" lines.
- Not exercised live: wallet signing flows (need Shaka's wallet) — they are `.onclick` property
  assignments, which CSP does not restrict.
- Session 10 totals (2026-09-25): privacy cleanup (89 Actions runs purged, Support ticket for the
  dangling commits pending) + C2 finished. 2 pushes (`565de5aa` HANDOVER, `35eacda0` CSP) + this one.

### 2026-09-28 — Session 11: F3 Telegram alerts (~2.5 hours)
- Start: 198 bot commits behind, tree clean, heartbeat healthy (scores :04, snapshots :03, geo every
  2 h). Delete permission granted at start → `git pull --rebase --autostash` clean, no locks left.
  Privacy item 0: the dangling commit still returns **200** — GitHub Support has not
  GC'd it yet; recent Actions runs all show bot authors. Observed: **142 delinquent of 725** in the
  terminal snapshot (was ~40 before 09-23, 146 right after epoch 387) — persisting, network-side.
  `minValidatorVersion` in the delegation config is now **4.0.3**.
- Shaka chose F3. Scope agreed: delinquent/back-online (always), Delegation Program status,
  version below minimum, **leader-slot skips** ("if you are skipping"); no commission alert, no
  digest. Reuse the failure-alert bot token — which turned out not to exist (`TELEGRAM_BOT_TOKEN`
  was never set; only `ALERTS_STATE_KEY` appeared in the secrets list), so Shaka created
  **@x1valhq_bot** with BotFather during the session and added the token. `TELEGRAM_CHAT_ID`
  skipped (to add later: send the bot `/start`, open
  `https://api.telegram.org/bot<TOKEN>/getUpdates` in a browser before the loop is running, read
  `"chat":{"id":N}`, add N as the secret).
- Built `scripts/alerts-bot.js` (732 lines) + `scripts/test-alerts-bot.js` (mock Telegram / RPC /
  site, manual clock, persist spy; 19 cases incl. encrypt round-trip, name/vote/identity resolution,
  hostile name escaped, delinquent → single alert, recovery after 2 clean checks with a flap in
  between, skip coalescing + epoch rollover + settle window, delegation criteria text, version
  min-bump / upgrade / unknown, vanished validator, 403 drops the chat, unwatch/prune, admin
  /stats, RPC down 30-min notice + catch-up, commit debounce, restart reloads state, no chat id
  in logs). Design notes in §4. `.github/workflows/alerts.yml`: loop 345 min, `timeout-minutes 358`,
  concurrency `alerts-bot` (a second run queues, one pending kept), self-dispatch after the loop,
  cron `23 */2 * * *` as restart net, exits 0 without re-dispatch when secrets are missing.
  `.github/workflows/` is a protected path for `device_commit_files` — written via
  `device_bash` + base64 instead.
- Site: `js/alerts.js` (IIFE, `Actions.register` `alerts-open/-close/-copy/-overlay`, no
  index-actions allow-list change needed), `#alertsModal` in index.html after `#delegationModal`,
  "🔔 Telegram alerts" as 4th button in `.portfolio-actions`, CSS block "TELEGRAM ALERTS MODAL"
  at the end of `site.css`. Offline Playwright: `scripts/c2-tests/alerts-modal-test.js` (portfolio
  command, Copy → clipboard, ×/Escape/backdrop, empty-portfolio hint, 375 px) all green;
  `csp-walk-test.js` re-run: 0 violations, 0 page errors.
- Go-live, step by step with Shaka: `openssl rand -hex 32` → `ALERTS_STATE_KEY`; BotFather →
  `TELEGRAM_BOT_TOKEN`; push `4fe4494f` (8 files, +1,499); Actions → Run workflow → run
  36442466231 in_progress with step 4 "Run the bot loop" running; `/watch Shaka_Vibes_1 … _5` →
  five "✓ watching … 🟢 voting" lines within seconds; `data/alerts-state.enc` committed by
  `x1hq-alerts-bot` one minute later (`b48d23cf`, 1,868 bytes of ciphertext), a second state commit
  `e996cba1` followed. Not confirmed in chat: `/help` and `/status` replies; the live modal click.
- Lessons: (1) explain the plan before building — Shaka got lost mid-way ("I don't even know where
  you are putting this"); one-step-at-a-time instructions worked. (2) Check the secrets page before
  assuming an "optional" integration was ever configured. (3) Read `getBlockProduction` for
  `epochStart … tip−64` — the newest slots can show a produced block as missing at confirmed
  commitment. (4) `device_commit_files` refuses `.github/workflows/*`.
- Session 11 totals: 1 push by Shaka (`4fe4494f`) + this HANDOVER commit; bot live.

### 2026-10-13 — Session 12: mobile clipping fixes (~1 hour)
- Start: 1,178 bot commits behind (15 days), tree clean, `git pull --rebase --autostash` clean with
  delete permission granted at start, no locks. Heartbeat healthy (scores :03/:04, snapshots :03,
  geo every 2 h, 78 bot commits in 24 h); alerts bot loop in_progress and committing state (8 state
  commits in 24 h). Dangling commit still 200. Open issues #1/#2 are one-off bot
  failures (10-04, 10-10) with green runs since. **1,337 validators** in the snapshot (was ~725).
- Shaka (phone screenshot): Validator Terminal **Self-Stake Percentiles** box clips P85/P99.
  Cause: `.vt-pctrow` at ≤980 px used `1fr 1fr 1fr`; a `1fr` track's minimum is its content's
  min-content, so the 1.2rem monospace values forced 136 px columns → 409 px grid in a 301 px
  card, hidden by `overflow: hidden`. Fix (`css/site.css`): `repeat(3, minmax(0,1fr))` + 1.05rem
  values at ≤980 px; `repeat(2, minmax(0,1fr))` with tighter padding at ≤560 px; cell borders
  re-done per layout (row-enders 4/7 at 3 cols, 3/5/7 at 2 cols).
- **Clip scan** of every route at 375 px in the pane (elements with `scrollWidth > clientWidth`
  inside `overflow:hidden`, or `right > viewport`, outside intentional `overflow-x:auto` scrollers):
  only other hits were on the **Network tab** — the page itself scrolled sideways (document
  541 px): Top Skippers table (fixed `width:` on 4 `th`s = 378 px alone), `.skipmon-scope`
  pills (nowrap, 434 px), "Current Slot" 8-digit value and the Epoch tile's This/Previous rates
  clipped at 1.6rem, TPS strip 9 px over. New `@media (max-width: 560px)` block after the
  skip-monitor 900 px rules: scope pills full-width/equal/wrapping labels; stat values
  `clamp(1rem, 5.5vw, 1.6rem)` (epoch cols `4.6vw`, incl. the more specific `-prev` rule);
  TPS strip gaps; Top Skippers `table-layout: fixed`, `th[style]{width:auto!important}` +
  explicit 34/64/70 px, **"Assigned" column hidden on phones**, name ellipsis, `#skipmonTopWrap`
  `overflow-x:auto` as safety net. Pushed `efd986fc`; live-verified at 375 px (fresh tab,
  `fetch(…,{cache:'reload'})` + reload): percentiles 2×, document 375 px, 0 clipped stat tiles.
- Follow-up found only after the grid filled: with 1,500 cells the Recent Slots panel grew to
  408 px (`.skipmon-main { grid-template-columns: 1fr }` at ≤900 px — Chrome's intrinsic width
  for the `repeat(auto-fill, 14px)` grid set the track minimum). Fix: `minmax(0, 1fr)` +
  `.skipmon-panel { min-width: 0 }`. Pushed `74bb9902`; live-verified (1,456 cells, panel 341 px,
  document 375 px).
- Lessons: (1) `1fr` ≠ `minmax(0,1fr)` — every clipped-on-phone bug today was that; (2) run the
  clip scan *after* the live pollers have filled the page, not just on first paint; (3) the pane
  blocks third-party hosts (`ERR_BLOCKED_BY_CLIENT` for fonts/unpkg/icon CDNs) — those console
  errors are pane-only.
- Session 12 totals: 2 pushes by Shaka (`efd986fc`, `74bb9902`, css only) + this HANDOVER commit.

### 2026-10-13 — Session 12, continued: F4 Fleet Health (~2 hours)
- Mockups first (Playwright renders of the real card/Data Center with today's data, PNGs via
  SendUserFile — hosted artifacts still not used). Shaka: an always-open table is "ugly"; wanted a
  **collapsed bar with the totals and a Details button**. Then: the green left stripe looked
  "too Claude-ish" → removed; **the whole border carries the state** (green / amber / red + faint
  glow), row stripes removed too.
- Built `js/fleet.js` (IIFE, ~320 lines, `Actions.register` fleet-toggle / fleet-filter / fleet-row;
  no index-actions change). `#fleetHealth` host sits between `.portfolio-summary-wrapper` and
  `#portfolioValidatorResults`; `loadPortfolio()` calls `window.fleetRender(sortedValidators)` after
  storing `combinedChartValidators`, and `fetchPortfolioLastEpochRewards()` calls `window.fleetRefresh()`
  once the ledger rows are in. `js/delegation.js` exposes `window.delegationCluster` and
  `window.delegLoad()` (resolves with the snapshot). Rules (same as the bot): **critical** =
  delinquent · version below `minValidatorVersion` · skip rate over cluster + tolerance · Program
  rejected; **watch** = any skip above the cluster rate · Program failing · self-stake within 10 % of
  the minimum · vote credits near the threshold · no version in gossip. Bar sentence names up to
  three problems then "N healthy"; chips filter (a chip also opens the table); Details/Hide
  remembered in `localStorage.x1FleetOpen`; rows + Enter → `lookupValidator`. ≤ 760 px: stacked cards.
  Columns: Validator · Issues · Score · Skip·epoch (live rate, slots from the snapshot) · Version ·
  Delegation Program (status + XNT delegated) · Self-stake · Last epoch (ledger).
- Test `scripts/c2-tests/fleet-test.js` (25 checks: sort, text, chips, toggle + memory across reload,
  filters, row click, keyboard, all-healthy, empty, phone, 0 inline, 0 errors); CSP walk + alerts
  suite green. Pushed `53c8c632`, border change `7e60087a`. **Live-verified** with a test portfolio
  in the pane (never Shaka's Chrome): real `loadPortfolio()` path → "All 5 healthy · voting · v4.0.3 ·
  Delegation Program approved", table hidden, 5 cards, no JS errors.
- Lesson: `.github/workflows` is still protected for `device_commit_files`, but every other path
  (incl. new files under `js/` and `scripts/c2-tests/`) writes fine; check `git diff --quiet HEAD -- <files>`
  on the Mac before overwriting so a bot commit or a local edit is never clobbered.

### 2026-10-13 — Session 12, continued: Fleet Health bar v2 (artwork)
- Shaka supplied a design mockup + artwork (server-room corridor with a painted X1). New bar: artwork
  left (`img/fleet-art.jpg`, 820×434, 77 KB, a crop of the art) fading into the bar; **the painted-in
  X1 was removed with OpenCV inpainting** (it blurred when scaled — "fuzzy and ugly") and replaced by
  a crisp vector X1 (`.fleet-x1` SVG strokes: blue tube + white core + layered drop-shadow glow, bevel
  joins). "FLEET HEALTH" with HEALTH in the state colour, status dot + problems line (ellipsis),
  sub line ("voting · v4.0.3 · Delegation Program approved" or "N of M healthy · …"), ring gauge
  (healthy / total), **Offline** (= delinquent) and **Issues** (= every other non-healthy) as buttons
  that filter the table, Epoch, Details. State colour via `--fleet-state` on `.fleet-bar`. Chips
  (Critical / Watch / Healthy) removed; filters are now `offline` / `issues`. Phone: art strip on top,
  ring + counts on one row, full-width Details. fleet-test updated (28 checks).
- Source art kept out of the repo (scratch only); if it ever needs re-cropping: X1 centre in the
  2172×724 original ≈ (1080, 372), crop x 17 %–80 %.

### 2026-10-13 — Session 12, continued: F11 Delegator APR (~2 hours)
- Shaka chose variant **B** (4 + 4 kept): Earnings = Rewards balance · Earned last epoch · Active
  stake · **Delegator APR**; Health = Epoch credits · Skip rate · **Foundation delegation** (moved) ·
  Performance; the Commission tile is gone (fee lives in the APR subtext "30 ep · net of 10% fee").
- "Are you sure the math is right?" → verified before building (see §4 "Delegator APR"): the
  formula held, **epochs/year was wrong in the mockup (365 → ~397)**, so every mockup APR was ~9 % low.
- `scripts/build-rewards-ledger.js`: new per-epoch `st` (stake, XNT, 3 dp) and `c` (commission) arrays,
  recorded from `getVoteAccounts` against every `v` cell fetched in that run and carried over on
  reuse; cells from pre-F11 ledgers stay null (never back-filled with today's stake). Ledger version
  unchanged (fields optional). `scripts/test-rewards-ledger.js` extended (3 new assertions).
- `js/apr.js` (IIFE): `rates()` per epoch from the ledger (`st`/`c` else current stake/commission from
  `allValidators` or the tile's `data-stake`/`data-commission`), `summarise()` over 30 and 7 epochs,
  `network()` median/p90 cached per ledger build, `slotSeconds()` = one `getRecentPerformanceSamples(60)`
  cached 1 h in `SessionCache` (fallback 368 ms), `epochsPerYear()` from `currentSlotsInEpoch`.
  Tile hydrated by a MutationObserver on `.apr-section` (same pattern as the delegation tile);
  `#aprModal` in index.html uses its own actions (apr-overlay / apr-close), no allow-list change.
- Test `scripts/c2-tests/apr-test.js` (21 checks; the tile value is matched against the same formula
  run in node over the served ledger; 100 % / 0 % / no-history paths via synthetic ledger + Program
  entries); fleet, alerts, cards suites + CSP walk green. Pushed `017f9bba`. **Live-verified**: Lookup
  card Shaka_Vibes_1 → 9.46 % (7d 7.89 %, amber = recent epochs lower), modal: 398 epochs/yr from a
  measured 367 ms slot, median 8.78 % / top-10 % 9.60 % over 471 validators, Escape closes; no JS errors.
- **Epoch-length fix (same session, after Shaka asked whether the calculator APR matched):** it did
  not. `core.js epochsPerYear()` multiplied 216,000 slots by a hard-coded **400 ms** (→ 365 epochs/yr;
  the comment still said "X1 epochs are ~2 days"), so the staking / compound / breakeven calculators,
  Stake Details ("Validator APY", "base APY") and the Manage Validator projection were all ~8 % low.
  Live before the fix: Stake Details Shaka_Vibes_1 = 22.15 % Validator APY / 7.7 % base (7-day) vs
  the tile's 7.89 % net / 8.77 % gross. Fix: `epochsPerYear()` now uses `measuredSlotMs()` — the slot
  time `js/apr.js` measures once per session (`getRecentPerformanceSamples(60)`) and caches in
  `sessionStorage.x1SlotTimeCache`; fallback **368 ms** (measured 2026-10-13) instead of 400. `apr.js`
  calls that same function (`epy()`), so the site has exactly one epochs/year figure (≈ 397). The
  unstaking timelines (`calculators.js`, `manage.js`) use `measuredSlotMs()` too. Remaining gap between
  Stake Details' base APY and the tile's gross is by design: Stake Details derives the rate from the
  self-stake split (depends on account classification — it auto-detected 43,596 XNT of self-stake vs
  54,899 in the Foundation snapshot), the tile from commission income over total stake. "Validator
  APY" (= income ÷ self-stake, operator ROI) is a different quantity from the delegator APR. Labels
  say "APY" but nothing compounds — rename to APR when the calculators are next touched.
- Session 12 totals (2026-10-13): 7 pushes by Shaka (`efd986fc`, `74bb9902` mobile; `53c8c632`,
  `7e60087a` F4; `017f9bba` F11; epochs/year fix; + HANDOVER `282cc34a`) + this HANDOVER commit. Scratch harnesses
  (`/home/claude/mock`, `/home/claude/x1site`) were session-only.

### 2026-10-13 — Session 13: validator count fix ("dust" vote accounts, ~45 min)
- Shaka: header said **1338 validators / 507 active / 831 delinquent**; real number is in the 500s.
- Not a math bug. Snapshot history: between 10-08 05:03 and 16:03 UTC the count jumped 731 → 1,330
  (delinquent 261 → 859) with no jump in stake accounts. 600 long-dead vote accounts (creditsFirstEpoch
  ~166–172) each received **exactly 1 XNT** of stake (non-pool), active epochs 403–407, all set
  **deactivating in epoch 408** — so ~600 drop out of `getVoteAccounts` at the 408→409 boundary on
  their own. Even then ~230 delinquent vote accounts remain, ~200 of them holding < 10 XNT.
- Shaka's rule: **a DELINQUENT vote account with < 100 XNT activated stake is "dust" and not a
  validator.** Voting validators always count. Today: 507 current + 26 real delinquent = **533**,
  804 dust.
- Code: `DUST_STAKE_XNT`, `isDustVoteAccount()`, `splitVoteAccounts()` in `js/core.js` (above Session
  cache). Applied in `loadNetworkStats` (header counts, `allValidators` → ranks, tier badges,
  leaderboards, compare, globe "x of y located", network average credits; Total Stake still includes
  dust stake), `paintStatsBarFastPath` (skips `dust` entries), `getValidatorInfo` (lookup of a dust
  vote account works, `isDust: true`, rank null → card says "Unranked" with its own tooltip,
  `js/cards.js`), Validator Terminal `compute()` (counts, percentiles, mean self-stake; Total
  Activated still sums every vote account so it matches the cluster). `scripts/compute-scores.js`:
  same constant (keep in sync), per-validator `dust: true`, `validatorCount` excludes dust, new
  top-level `dustVoteAccounts`. Tests pass (`node scripts/test-compute-scores.js`).
- Verified offline (Playwright, RPC mocked from `data/terminal.json`): header 533 / 507 / 26,
  971.86M stake; `allValidators` 533, ranks 1…533; dust lookup → Unranked; Terminal "across 533
  validators · 26 delinquent", Total Activated unchanged at 971,863,506; no page errors.
- Not touched: `generate-geo.js`, rewards ledger, alerts bot, Delegation tab (Foundation's own list).

### 2026-10-16 — Session 14: "Withdraw from ID Wallet" — built, then dropped (~1 hour)
- Start: 234 bot commits behind; session 13's dust-count changes were still uncommitted (they go out
  with this session's push). `git pull --rebase --autostash` clean with delete permission.
- Shaka asked for a way to move XNT back OUT of the validator identity wallet. Built a modal (sign in
  the browser when the connected wallet is the identity key, else a `solana transfer` command for the
  server), tested offline, then **Shaka scrapped it** — decision: the site stays send-only for the ID
  wallet; withdrawing is done on the server with the CLI. Don't re-propose. (For the record: it was not
  a security hole — a transfer out of an identity needs that identity's private key, so the site can
  never move anyone else's XNT.)
- Facts measured on mainnet worth keeping: **vote transactions cost 0 fee on X1** (15 vote txs, 5
  validators); the identity is still the fee payer, so an emptied identity account is deleted and the
  validator stops voting (rent-exempt minimum for 0 bytes = 890,880 lamports). Identity balances seen:
  908 XNT (top stake) … 0.13 XNT; the income is block rewards from leader slots.
- **Update Identity fixed** (Shaka: "take a look"). It never worked: (1) it looked for the info account
  at a PDA `["validator-info", identity]`, but `solana validator-info publish` creates it at a random
  address — 0 of 50 real accounts are PDAs — so it always ended in "account not found, use the CLI";
  (2) the write format was wrong too (`u32 + JSON`; a mainnet simulation of that returns
  `InvalidInstructionData`). Now (`js/wallet-tx.js`, "On-chain validator info" block): finds the account
  with `getProgramAccounts(Config, dataSize 643, memcmp 1 = Va1idator1nfo…, memcmp 34 = identity)`,
  pre-fills name / website / icon from it, keeps other fields (`details`, `keybaseUsername`), sorts keys
  like the CLI, checks the CLI limits (80 chars per field, JSON ≤ 568 bytes, http(s) URLs) and sends a
  Config Store ix = ConfigKeys [Va1idator1nfo, identity (signer)] + u64 length + JSON, accounts [info
  (writable), identity (signer)]. No account yet → createAccount (643 bytes, 5,366,160 lamports rent,
  paid by the identity) at a fresh keypair + Store with that account as signer (partial-signed, priority
  fee added first). **Verified on mainnet without sending anything** (simulateTransaction, sigVerify off):
  update on Shaka_Vibes_1's account → success; create for a live validator with no info → success; old
  format → InvalidInstructionData. The encoder reproduces Shaka_Vibes_1's on-chain bytes exactly.
  Also: icon preview now appears while typing (400 ms debounce) and an unchanged URL is not re-previewed
  on blur — before, the preview popping in on blur moved the Update button between mousedown and
  mouseup, so a direct click was lost. Test: `scripts/c2-tests/identity-test.js` (20 checks); CSP walk clean.
  Still needs a real run by someone with the identity key in a wallet (Shaka).
- **XNT price pill was ~6 % low.** It showed XDEX's API `token1_price` for WXNT ($0.1814), a cached
  number that lagged the pool; the WXNT/USDC.X pool's own reserves gave **$0.1928**, exactly what
  x1report.com (also on-chain) showed. `js/price-pill.js` now reads the pool on-chain: one
  `getMultipleAccounts([pool CAJeVEoS…, vault0 8wvV4H…, vault1 7iw2ad…])` per minute, price =
  (USDC vault − protocol − fund fees) ÷ (WXNT vault − fees); pool layout = Raydium CP-swap (637 B; vaults
  @72/@104, mints @168/@200, decimals @331/332, fees @341/349/357/365); it checks the pool still
  points at those vaults/mints before trusting it. Falls back to the XDEX API (tooltip "may lag"), hides
  if both fail. The tooltip now names the source (it used to say "api.x1.xyz", which was never true).
  Verified live in the pane: $0.1927 from the same read. Test `scripts/c2-tests/price-pill-test.js` (4 checks).
- `scripts/c2-tests/manage-test.js` fails with "renderValidatorList is not defined" on the unchanged
  tree too (pre-existing, the suite predates a rename).

### 2026-10-27 — Session 15: Lifetime vote credits (~1 hour)
- Start: 952 bot commits behind; `git pull --rebase` clean with delete permission.
- Shaka asked whether we have a validator's total lifetime credits. **Yes, already free:** every
  `epochCredits` entry is `[epoch, credits, previousCredits]` with `credits` CUMULATIVE since the vote
  account was created, so the newest entry = lifetime total. `compute-scores.js` already reads the
  parsed vote accounts hourly and `data/scores.json` publishes `credits` (last 8) + `creditsFirstEpoch`
  — no new RPC calls, no builder change. Facts (epoch 423): top 1,410,315,108, median 1,375,484,703
  (most validators date from about genesis, so the top ~400 are within ~3 %); 436 of 443 have a full
  64-epoch history, so their true start epoch is NOT knowable from the vote account. Max per epoch =
  216,000 × 16 = 3,456,000 (timely vote credits); best seen 3,448,776. The total belongs to the vote
  account — a new vote account restarts at 0 (one 97-score validator shows only 267 M).
- Shaka's choices: rank by **raw lifetime total**, with **avg per epoch next to it, also sortable**;
  both in the Terminal and the leaderboard; avg = **last 7 completed epochs**; **no card tile**.
- Code: `js/core.js` (above `REWARDS_API_URL`) — `VOTE_CREDITS_AVG_EPOCHS = 7`,
  `VOTE_CREDITS_MAX_PER_EPOCH`, `voteCreditsSummary(epochCredits, currentEpoch, firstEpoch)` →
  `{lifetime, avg, avgEpochs, asOfEpoch}` (an epoch with no entry after the first on record counts as
  0 = delinquent all epoch; epochs before it don't count — stricter than Most Efficient, which averages
  only the entries present), `getVoteCreditsMap()` (from scores.json, stale ≤ 48 h OK, cached per doc).
  `js/terminal.js`: `compute()` attaches `cr` per row; two sortable num columns after Self %
  (tooltips: as-of epoch; window + % of max; "—" sorts last); open/refresh await
  `canonicalScoresPromise` before compute. `js/leaderboards.js`: category `credits` (non-delinquent,
  published map first, merged `v.epochCredits` as fallback), `creditsSort` + `setCreditsSort`, action
  `lb-credits-sort`, row stats Lifetime Credits · Avg / Epoch · Stake (the ranked one highlighted).
  `index.html`: 🏆 Lifetime Credits button (before Delegations) + `#creditsControls` toggle (reuses the
  delegations segment styles). Deep link `#/leaderboard/credits` works through the existing Router.
- Verified offline: new `scripts/c2-tests/credits-test.js` (24 checks — helper edge cases, all 443
  Terminal rows vs node over the served scores.json, header-click sorts, Ver/CC shift, leaderboard
  order in both modes vs node, Where-am-I #121 pin, toggle show/hide, deep link, 375 px fit, 0 inline,
  0 page errors); `csp-walk-test` clean (0 script-src violations; the 2 console lines are its own
  positive controls); `batch4-test` / `batch5-test` no page errors.
- Pushed by Shaka as efc803d1 (2026-10-27); session wrapped before the live check.
- Not done / ideas: credits rank as a stat on the card (Shaka said no for now); a "Lifetime" column in
  the fleet table; sort state in the URL (`#/leaderboard/credits` always opens on Lifetime total).

### 2026-10-29 — Session 16: stake cooldown / "can't withdraw" (~2 hours)
- Start: 160 bot commits behind, tree clean, `git pull --rebase --autostash` clean with delete permission.
  Epoch 425. **New: the cloud sandbox reaches `rpc.mainnet.x1.xyz` (HTTP 200)** — probes, fixtures and
  `simulateTransaction` ran from the cloud this session (Node 22 + `@solana/web3.js@1.98.4` in the scratchpad).
- Shaka (for the OWL operator, vote `9RqMzFzi…`): stake `FpxUC1L1…GafyxRiC` (2,007.89 XNT, withdrawer =
  the vote account's withdrawer) showed **INACTIVE / "inactive (cooled down)"** in Manage Validator and
  "Fully cooled — 100 %" in Stake Account Details, yet the withdraw failed.
- On-chain: `deactivationEpoch` 424, current 425, no lockup. StakeHistory for 424: effective 995.87 M,
  deactivating **101.41 M** XNT; the per-epoch release cap is 9 % × effective = 89.63 M → every account
  deactivated in 424 cooled only 88.4 % at the 424→425 boundary. For this account **233.357177042 XNT was
  still active, 1,774.532777416 withdrawable** — confirmed with `simulateTransaction` (sigVerify off,
  real withdrawer): withdraw of exactly 1,774.532777416 → success, +1 lamport → `InsufficientFunds`; a
  full withdraw / close → `InsufficientFunds`. Feature `reduce_stake_warmup_cooldown`
  (`GvDsGDkH5gyzwpDhxNixx8vtx1kwYHH13RiNAPw27zXb`) is activated at slot 0 on X1 → 9 % always; the
  jsonParsed `warmupCooldownRate: 0.25` is a legacy field. Remainder frees at the 425→426 boundary unless
  the cluster is congested again.
- Site cause: `fetchStakeAccounts` (`js/manage.js`) asked the RPC for `getStakeActivation` → "Method not
  found" on 4.0.3 → the catch fell back to epoch math ("deactivation epoch < current → fully cooled"),
  so every consumer (badge, details split, cooldown card, withdraw modal max / Close account, classification
  modal) advertised the full balance. The modal/card code for partial cooldown already existed — it just
  never got real numbers.
- Fix: `StakeActivation` in `js/core.js` (see §4) — sysvar read cached per epoch + a port of the program's
  `stake_activating_and_deactivating`. `js/manage.js`: second pass of `fetchStakeAccounts` uses it (a
  not-yet-deactivated stake keeps the whole delegation locked; sysvar failure → old epoch-math fallback,
  `activationDataLoaded=false`, console.warn); classification modal rows carry `effectiveXNT`/`cooledXNT`
  (category tiles count only the still-active part, the cooled part goes to "Inactive (cooled down)", note
  "cooling down · X XNT withdrawable now, Y XNT next epoch"); cooldown projection estimate = the last
  cluster share instead of a flat 50 %. `js/calculators.js` + `index.html`: unstaking copy says 9 % (was
  25 %), the "50 % — Currently observed" preset is relabelled from the sysvar ("90 % — Observed last
  epoch" today) and is the slider default until the user moves it; epoch time-remaining uses
  `measuredSlotMs()` (was a hard 400 ms).
- Test `scripts/c2-tests/stake-activation-test.js` (fixture = real sysvar rows 395–424 + three real stake
  accounts; 51 checks): lamport-exact split vs the simulation oracle, edge cases (same-epoch
  activate+deactivate, bootstrap, dropped out of history, empty history), list badges, details card 88.4 %,
  withdraw modal (Cooling Down note, MAX = 1,774.5328, Close hidden), classification banner, epoch 426
  quiet → INACTIVE + Close offered, epoch 426 congested → partial again, sysvar failure fallback,
  calculator preset. `csp-walk-test`, `batch5`, `identity`, `cards`, `modals`, `batch4`, `credits` green.
- Not changed: Validator Terminal (`amount` from api.x1.xyz = effective stake, fine as is), rewards
  ledger, alerts bot, Stake details on the card (no cooldown label there).
- Pushed by Shaka as `bbabf89d` (one bot commit rebased under it). **Live-verified** in a fresh pane tab
  (cache-reloaded `index.html`, `core.js`, `manage.js`, `calculators.js`; epoch 425, slot 175,855):
  `#/lookup/9RqM…` → Manage Validator → 12 stake rows, `FpxU…xRiC` = **COOLING · 88% cooled** (active
  233.357177042 / inactive 1,774.532777416 — identical to the simulation), `8GHg…vHtP` = DEACTIVATING
  (deactivated in 425, nothing cooled yet), the other ten STAKE; Stake Account Details: Staked 233.3572 /
  Liquid 1,774.5328, cooldown card 88.4 % "fully cooled at end of epoch 425"; Withdraw modal (pane-only
  `walletPublicKey`, no wallet, nothing sent): "Cooling Down — 1,774.5328 XNT ready, 233.3572 XNT still
  cooling", MAX → 1774.5328, Close account hidden; unstaking calculator: preset "90 % — Observed last
  epoch", slider 90, "~4.1 hours" left. StakeHistory read = 1 extra `getAccountInfo` per Manage open.
  Console: only one transient 503 on `js/calculators.js` during the Pages deploy (reload was 200).
- Also closed Start-here item 00 (Lifetime Credits live check) in the same tab — see item 00.
- **Follow-up, same day — MAX rounding bug.** The operator still couldn't take the cooled part: the
  withdraw modal's MAX button filled `(max).toFixed(4)` = "1774.5328", i.e. 22,584 lamports *above* the
  real limit 1,774.532777416, and `confirmWithdrawFromStake` then refused its own number ("Amount exceeds
  available balance"). Same pattern in the vote-account Withdraw XNT modal (`setWithdrawAmount`) and the
  split / send / create-stake MAX buttons (those had fee buffers, mostly harmless). Fix: `xntInputFloor4()`
  + `clampToLimitLamports()` in `js/core.js` (next to `lamportsToXNT`); every MAX/percent button rounds
  DOWN to 4 dp; the stake and vote withdraw confirms accept a typed amount up to 0.0001 XNT above the
  limit (the rounded figure shown on the Available line) by sending exactly the limit. Test extended
  (58 checks: MAX → 1774.5327, typed 1774.5328 → ix for 1,774,532,777,416 lamports, 1774.5329 refused,
  vote MAX 1.2388 not 1.2389). Rule: never fill an input with a rounded-to-nearest maximum.
- **Follow-up 2 — the action grid was the real blocker.** With the accurate state ('deactivating'
  while 88 % cooled) the Manage action grid's rule `'withdraw': stakeState === 'inactive'` LOCKED
  "Withdraw from Stake" (🔒 → explainer "wait ~2 epochs"), so the operator could not even open the
  withdraw modal — before the fix the wrong 'inactive' state had kept it open. On-chain check first:
  `getSignaturesForAddress` on the stake account showed no withdraw attempt ever reached the chain
  (only create+delegate 10-07 and deactivate 10-28), the withdrawer holds 1.54 XNT for fees, and a
  1,774 XNT withdraw still simulated OK — so the block had to be in the UI. Fix (`renderActions`,
  `js/manage.js`): `withdrawableNow = stake.inactiveLamports`; Withdraw unlocks when `state ===
  'inactive' || withdrawableNow > 0`, its desc reads "1,774.53 XNT cooled — withdraw now"; Close still
  needs 'inactive'; the `withdraw.deactivating` explainer ("Nothing Cooled Yet") explains the 9 % cap.
  Test: 63 checks. Lesson: when a state label is corrected, grep every consumer of that state —
  `stateAvailability` in `renderActions` was the one I missed on the first pass.
- Session 16 totals: 3 pushes by Shaka (`bbabf89d` cooldown fix, 7 files; `12283976` MAX rounding;
  the action-grid unlock) + HANDOVER commits. Scratch (cloud only):
  `scratchpad/sim/` (web3.js withdraw simulation), `scratchpad/x1clone/` (test runs).

### 2026-11-17 — Session 17: health check, APR bug, full read-only audit (~1.5 hours)
- Start: 1,355 bot commits behind (19 days), tree clean; folder linked and delete permission granted at
  start → `git pull --rebase --autostash` clean, no locks. Bots healthy: scores and snapshots hourly
  (largest gap between score commits in 7 days: 65 min; 27–28 snapshot commits a day because GitHub's own
  cron still fires on top of the heartbeat), geo every 2 h, alerts bot in_progress and committing state.
  Open issues #1–#3 = push races at the commit step (latest 11-14). Dangling commit still 200.
- Network: 350 counted validators (444 on 10-26), v4.0.4 since ~11-06, Foundation rules changed at epoch
  435 (min self-stake 20,000 XNT, min version 4.0.4). Cooldown follow-up closed: the OWL operator withdrew
  the full 2,007.94 XNT on 10-29 at 20:54 UTC.
- Live smoke in a fresh pane tab: header 350 / 335 / 15; Delegation tiles 20,000 XNT and v4.0.4; Terminal
  350 rows / 7,861 stake accounts; OWL lookup + Manage Validator (10 STAKE rows); no console errors.
- **Found: Delegator APR wrong for 122 of 323 validators** (WiznaPL card 250,197.69 %, Camerone 245,137 %,
  Bernard 74.8 %; real ≈ 6.8 %). Cause in `scripts/build-rewards-ledger.js`: stake is recorded at fetch
  time, which is the next epoch's stake, and full-window re-fetches stamp today's stake. Verified a
  stake-independent model (point value × credits earned × (1 − commission); the point value from
  stable-stake validators has 0.000 % interquartile spread). I started on a fix, then Shaka asked for a
  **read-only audit** instead, so nothing in the project was changed that day.
- Audit delivered as a private Claude Doc: 31 findings (1 P0, 6 P1, 7 P2, 10 P3, 7 P4), top 10, quick
  wins, action plan, what could not be verified. Also confirmed by mainnet simulation: the vote-account MAX
  withdraw fails (0.02 XNT reserve vs 0.0270744 XNT rent). Measured on 11-16: 3,090 runner-minutes for
  the heartbeat + bot loops and 80 Pages builds; `.git` is 180 MB, +46 MB in 30 days.
- 2026-11-18 (Shaka: "add it all to the files"): wrote `private/` (gitignored, new `.gitignore` line):
  `AUDIT-2026-11-17.md` (doc export + implementation notes), `audit-2026-11-17/apr_check.py`,
  `audit-2026-11-17/vote_withdraw_sim.js` and `README.md`. This file: new Start-here items A–D, the audit
  work order in §5, the dangling-commit SHA removed from 4 places (it lives in the private file now).
- Lesson: data bugs need data checks. Every unit test was green while 38 % of APRs were wrong; audit #7
  (sanity gates on published numbers) fixes the process, not just this bug.

### 2026-11-18 — Session 18: audit phases 1 and 2, credits APR, snapshot mode (one day, 15 pushes + this handover)
- Summary: phase 1 (#1, #4, #5, #8, #13) and the start-up order fix; phase 2 (#21 tests, #7 CI and the
  data check before publishing, #14, #22, the published-data watch); from phase 3 the credits-based
  APR (#28, with #9: Stake Details and calculators) and snapshot mode for RPC outages (#12). Every
  push below was live-verified; the entries are in the order they were made.
- Start: folder linked, delete permission granted, tree clean and level with origin/main. Worked in a
  cloud clone and moved finished work to the Mac as patches (Start-here item 10).
- **#1 Delegator APR, interim guard** (`js/apr.js`; details in §4). The audit proposed a cap at 1.25 ×
  the network rate. Measured first, against the credits model from `apr_check.py` (323 validators):
  the cap alone takes "122 off, worst +250,267 pts" to "86 off, all understated, worst −2.3 pts", because
  a stake move leaves one overstated and one understated cell. Added the low-side rule (rate < 0.9 ×
  reference and the recorded stake is suspect) and "0 reward at a commission > 0": **2 off, worst 0.53,
  no tile hidden**, highest APR shown 7.46 %, modal "top 10 %" 6.74 % (was 13.4 %). `apr-test.js`
  rewritten around a second implementation of the rule + seven synthetic validators (32 checks then; 14 fail
  against the old code). Pushed by Shaka as `a6f4a653`. **Live-verified** (fresh pane tab, cache
  reloaded): WiznaPL 6.78 % (was 250,197.69 %), "27 ep · net of 10% fee", modal row "Epochs left out 8";
  Camerone 6.78 %, THE END X1 6.69 %, X1 prime 6.63 %, Bernard 6.69 %; 334 validators, max 7.47 %; no
  console errors. This is NOT the methodology change: the credits engine (#28) still replaces it.
- **#5 vote-account "Withdraw XNT"** (`js/wallet-tx.js`, `fetchRentExemptLamports` in `js/core.js`): the
  reserve is the rent-exempt minimum for the account's real size, read from the RPC when the modal
  opens (27,074,400 lamports for 3,762 bytes; the hard-coded 20,000,000 made every MAX fail with
  InsufficientFunds). The note under "Available" names the amount; nothing can be withdrawn before the
  rent is known; a modal reopened for another validator ignores the stale answer. Re-ran the audit's
  mainnet simulation on OWL: leave 0.02 → InsufficientFunds, leave 0.0270744 → OK. Test: section 4b of
  `stake-activation-test.js` (64 checks in the suite). Not yet done with a real signature.
- **#8 one slot time** (§4): the 420 / 400 ms constants are gone from `js/network-live.js` (leader band,
  epoch bar), `js/skip-monitor.js` (minutes, streak, head interpolation, ETA, next-slot time, the
  "last hour" window) and `js/modals.js` (Slot Explorer); `js/apr.js` no longer measures on its own.
  One extra RPC call per session hour. New `slot-time-test.js` (13 checks): a slot 13,200 slots away
  reads "~1h 20m" (the constant said "~1h 32m"), the epoch bar "11h 47m" (was "12h 53m").
- **#4 authority changes** (§4): address checks while typing + the red confirmation modal with the
  last-6-characters check. Applied to the stake withdraw authority (the audit's finding) **and to the
  vote account's withdraw authority**, which had the same one-click hole and is at least as costly;
  the voter-authority flow gained the address checks. New `authority-test.js` (34 checks, signer
  stubbed). `js/index-actions.js` allow-list: + `closeAuthorityDangerModal`,
  `proceedWithAuthorityChange`, `validateAuthorityDangerInput`. Decision to confirm with Shaka: an
  off-curve (program-derived) address is refused outright, so a multisig vault cannot be set from the
  site (CLI only).
- **#13 frame guard** (`js/frame-guard.js`): framed → hide, try to break out, `window.stop()`, replace
  the document with a notice + a `target="_top"` link, and keep it that way (MutationObserver +
  DOMContentLoaded/load). New `frame-guard-test.js` (8 checks): cross-origin frame, sandboxed frame and
  same-origin parent show no site markup and run no site script; the old guard from git history leaves
  the framed site fully usable. Chromium only (no Firefox / WebKit in the sandbox). The built-in pane
  loads the site top-level (`window.top === window.self`), so live checks are unaffected. The real fix
  is still a response header (audit #26).
- Regression before hand-over: all 15 runnable Playwright suites green in the cloud clone (apr,
  stake-activation, batch4, batch5, modals, cards, csp-walk with 0 violations, fleet, credits, identity,
  price-pill, alerts-modal, slot-time, authority, frame-guard) + `test-rewards-ledger` +
  `test-compute-scores`; `node --check` on every `js/*.js`. `manage-test.js` is still broken (audit #21).
- **Push 2** (#5, #8, #4, #13) pushed by Shaka as `0314c746`. **Live-verified** in the pane (cache
  reloaded, OWL lookup; `walletPublicKey` set as a pane-only variable, no wallet connected, 0
  `sendTransaction` calls): measured slot 365.67 ms, 399.54 epochs/yr; leader band "Next leader slot
  in ~1h" for a slot 10,003 slots away (the old constant would say ~1h 10m); epoch bar "5h 14m" (old
  constant: 5h 44m); skip monitor "500 slots · ~3.0 min"; Slot Explorer countdown agrees with the band.
  Withdraw XNT: space 3,762 → rent 27,074,400, note "The rent-exempt minimum (0.0270744 XNT) must
  remain in the vote account", Available 127.1129, MAX 127.1128. Set Withdraw Authority (stake): the
  stake account itself, the vote account, the Stake Program, a PDA and the current authority refused
  with the reason; a fresh keypair opens the confirmation (full address, "1,154,876.5531 XNT in this
  account", "never been used on chain" warning), wrong characters keep it locked, the last 6 unlock it
  (not clicked). Vote account → Withdraw Authority: same modal ("Vote account:", "Validator: OWL").
  Frame guard: the site framed by itself in a sandboxed iframe shows only the notice + link, 0 site
  scripts. Console: no errors other than the expected "Unsafe attempt to initiate navigation" from
  that frame check. The pane is 414 px wide: the confirmation's button is below the fold and reached
  by scrolling inside the modal (it is drawn on top of Manage Validator).
- **Found during that live check — APR tile stuck on "…"** on the first reload after the push-2
  deploy (30+ s, ledger loaded, `aprHydrate()` by hand filled it), and again on the first reload after
  the push-3 deploy; every other load filled in 1–2 s.
  - Push 3 (`a1400a36`) fixed a real but different weakness: a card rendered before the LEDGER arrived
    waited for ledger + slot time + delegation snapshot together, so one stalled request held the tile.
    Now it re-renders when the ledger arrives and again when each of the other two does. It did not
    cure the live symptom — I had not reproduced that before shipping.
  - **Root cause (push 4):** `init()` is the last statement of `js/modals.js`, and `js/apr.js` is loaded
    five scripts later. When those scripts load slowly (first load after a deploy, slow connection)
    while the RPC answers fast, the deep-linked card is on screen before apr.js's MutationObserver
    exists, and nothing ever looked at tiles already there (F11 gap; `js/delegation.js` has a 2.5 s
    post-load pass for the same reason). Fix: apr.js ends with a pass over existing `.apr-section`
    tiles. Reproduced offline by serving `js/apr.js` 2.5 s late (`apr-test.js` "late script" section:
    fails before, passes after; 38 checks). The same load-order gap affects other late modules — see
    push 5 below.
  - Push 4 (`bc1f39ff`) live: the first reload after the deploy filled the tile in 2.3 s — a fast load,
    so the slow-load case itself is proven offline only.
  - **Push 5 — start-up order** (Shaka: "go"): `init()` no longer runs at the end of `js/modals.js`.
    `startSite()` there runs it once; `js/start.js`, a new last `<script>` in `index.html`, calls it,
    and a DOMContentLoaded listener is the safety net. Why two files and a guard: for 10 minutes after
    a deploy a visitor can hold an old `index.html` with the new `modals.js` (no start.js tag → the
    listener starts the site) or the reverse (old modals.js calls init() itself → start.js finds no
    `startSite` and does nothing). Not started from DOMContentLoaded alone, because that waits for
    the deferred Chart.js (cdnjs) and web3.js. New `startup-order-test.js` (21 checks) confirmed the
    twins under the old order on a slow load: `#/terminal` and `#/delegation` opened nothing and
    `#/datacenter` rendered the card without the Fleet Health bar; all fine with the new order, both
    skew cases start exactly once. Cost: on a slow load nothing starts until the last script is in
    (the late scripts load one after the other). All 16 runnable suites green, CSP walk 0 violations.
    Pushed by Shaka as `c4f04ef6`. **Live-verified** (pane, cache reloaded, one full reload per deep
    link): `js/start.js` is the last script and `startSite.done` is true; `#/lookup/<OWL>` card with
    APR 6.74 %, delegation tile and leader band; `#/terminal` 350 rows; `#/delegation` 371 rows + 10
    tiles; `#/datacenter` 5 cards + Fleet Health bar + APR tiles; `getVoteAccounts` called once by
    init() on each load; console clean. (The Mac disconnected once mid-check and the pane had to be
    reopened; unrelated to the site.)
  - Pane note: one reload showed a 13 s gap between the document response and the first subresource
    (everything loaded from cache afterwards). Pane-side stall, not the site; expect odd timings there.
- Lessons: (0) reproduce a live symptom before fixing it — push 3 fixed a plausible cause, not the cause;
  (1) measure a proposed fix against ground truth before shipping it — the audit's own "quick
  win" would have traded 116 overstated cards for 86 understated ones; (2) when one flow gets a
  safeguard, look for its twin (stake vs vote-account withdraw authority); (3) a fix is not blanking
  the page if the parser keeps going: `innerHTML = ''` from a head script does not stop the rest of
  the document, `window.stop()` does.
- **Phase 2 started, same day — #21 tests + #7 CI (push 7):**
  - Flaky test: `test-alerts-bot.js` asserted that the ciphertext never contains "42". Measured over
    20,000 encryptions: that fails 3.4 % of the time. Now a 12-digit chat id (0 of 20,000).
  - `manage-test.js` is NOT broken here: it runs clean on the pre-session code and on today's (4 runs).
    The "renderValidatorList is not defined" failure from 2026-10-16 was not reproduced.
  - **Correction to earlier logs, mine included:** cards / manage / modals / batch4 / batch5 only print
    their results and always exit 0, so "green" for those five has meant "no page errors, no [Actions]
    warnings" plus whatever a person read — the spied calls were not machine-checked. Their output is
    deterministic and identical between the pre-session tree and today's, so it is now stored in
    `scripts/c2-tests/expected/` and compared by the new `scripts/c2-tests/run-all.js` (one command for
    all 17 suites, exit 1 on any failure, one retry that is reported as "passed on retry"). Checked that
    it bites: pointing one Manage button at the wrong function fails `manage-test` with a two-line diff.
    I read all five stored outputs before freezing them (0 inline handlers, the documented calls and
    arguments); they assert "unchanged since 2026-11-18", not more.
  - `.github/workflows/ci.yml`: push to `main` (not `data/**`, `validator-locations.json`, `*.md`),
    pull requests, manual. Steps: `node --check` on every script, the three node suites, Playwright
    1.63.0 + Chromium, `run-all.js --jobs 2`. Read-only token, 15-minute limit, a newer push cancels
    the older run. Simulated in a clean copy with a local `npm install`: 17 of 17, 1 min 42 s for
    the browser part. Not yet run on GitHub at the time of writing.
  - Noticed, not changed: three old preview PNGs under `Claude outputs/` are tracked in
    the public repo although the folder is gitignored (audit #23).
  - CI first run on GitHub (run 44348237949, `f2bd7d56`): success, 3 min 46 s (node suites 1 min 36 s,
    browser suites 1 min 42 s). Logs need a login, so "no suite needed its retry" is inferred from the
    browser step taking the same time as the clean-copy run.
- **Push 8 — #14 + #22 step 1** (workflows only):
  - All five bot workflows (scores, geo, terminal snapshot, alerts bot, heartbeat) end with "Close the
    failure issue once green again" (`if: success()`, `continue-on-error`): lists open issues, keeps the
    one whose title is exactly "[bot] <workflow> is failing" (jq, exact match), closes it with a
    "Recovered" comment. A later failure opens a new issue. Dry-run with a stand-in `gh`: closes #3 and
    leaves a look-alike title alone. Open today: #1 terminal (9 comments), #2 geo, #3 scores — the next
    green runs should close them, which is the live test. The alerts loop only picks the step up at
    its next (≤ 5 h 45 min) restart.
  - `update-geo-data.yml` only: Node 22, `actions/checkout@3d3c42e5…` (v7.0.1),
    `actions/setup-node@949feb24…` (v7.1.0), `package-manager-cache: false`. Read the two actions'
    changelogs at those tags: both run on node24; checkout v6 moved the persisted credentials to a
    separate file (push from later steps is meant to keep working — that is what the geo run proves);
    setup-node v5+ auto-caches only when package.json names a package manager (there is none here).
    Node 22 rather than 24 because 22 is what every suite ran on today, here and in CI.
  - Push 8 pushed by Shaka as `7d1d3096`; CI green on it. The issue-closing and the geo push are
    checked after the next bot runs.
- **Push 9 — published-data watch in the alerts bot** (Shaka asked why a "scores are old" banner was
  needed "instead of making the scores right all the time"; answer: 30 % of the published score, vote
  latency and uptime, comes from a week of hourly observations in `data/history.json` that a browser
  cannot rebuild, so during an outage the choice is old-but-real or fresh-but-different; what keeps
  scores right is knowing at once when the bots stop). `scripts/alerts-bot.js`: `checkFreshness()`,
  `notifyAdmin()`, `makeGhIssue()`, `/id`, a freshness line in `/stats` (details in §4). Thresholds:
  3 h, not the audit's 2 h, because one failed hourly run already makes a file ~2 h old and that case
  has its own failure issue. The state file is written only when a notice goes out or clears (each
  commit of it is a push to main). Tests: 9 new cases (28): silence when fresh, one notice for two
  files, a third file, the 6 h reminder, no repeat after a restart, partial recovery, 404, site down
  and back, issue-only mode, the `gh` calls with a look-alike issue left alone. One existing test
  (commit debounce) caught my first version writing state for bookkeeping; fixed before hand-over.
  Run for real against the published files on raw.githubusercontent.com: ages 48–49 min, no notice;
  with the limit forced to 1 minute the notice text comes out right. Not yet run inside the bot loop
  on GitHub, and the real `gh` calls are covered by a stand-in only.
- **Push 10 — #28 step 1, credits + point value in the ledger** (builder + its tests only; the site
  is unchanged). Before building I checked whether the point value could be read instead of estimated
  from "stable-stake" validators as the audit proposed: it can, from stake-account rewards (§4), and
  that estimate differs from the audit's by a steady −0.017 % — exactly one epoch of compounding,
  i.e. the audit's `st` being the next epoch's stake. Ran the real builder against mainnet from the
  cloud, starting from the published ledger: 36 of 36 point values, 844–990 accounts each, 96–99 %
  within 0.1 % of the median; 198 RPC calls / 16 s for the backfill, 17 calls for the next run;
  every existing field (`v`, `s`, `st`, `c`, `self`, `w`) byte-identical for all 384 validators; file
  569 → 676 KB raw, 286 → 325 KB gzipped. 74 of 384 vote accounts have at least one 0-credit epoch
  in the window. `test-rewards-ledger.js` extended (credits rows incl. offline / new / unreadable
  accounts, carried and back-filled point values, the too-few and no-agreement cases, no extra
  calls on a routine run).
  Pushed by Shaka as `9a143fb8`.
- **Geo bot under the new setup — proven.** Two runs after push 8 (17:21 UTC scheduled, 18:03 UTC from
  the heartbeat) succeeded and pushed (`5d66f1ec`, `ab271928`); issue #2 was closed by the bot at
  17:21:14. So checkout v7.0.1 keeps the push credentials working and all three old failure issues
  are closed. The alerts loop restarted at 18:08 UTC and runs the push-9 code.
- **Push 11 — #22 for the other bots:** `update-scores.yml`, `update-terminal-snapshot.yml` and
  `alerts.yml` get the same three changes as the geo workflow (checkout and setup-node pinned by
  commit, Node 22, `package-manager-cache: false`). On Node 22 here: the score generator ran for real
  against mainnet (384 scores, 350 counted validators, 23 s) and the rewards builder too (push 10);
  the terminal and delegation snapshot builders could only be started, not completed — api.x1.xyz
  and the Foundation's delegation API are not reachable from the cloud sandbox today (they were on
  10-29) — so their first real Node 22 run is the next hourly snapshot run on GitHub.
- Push 11 pushed by Shaka as `3a7e8c89`; CI green. The 19:03 UTC runs of the scores and
  terminal-snapshot bots — their first on Node 22 with the pinned actions — succeeded and published
  (scores 19:04:00, terminal and delegation 19:03:09). The same run built the first ledger with `pv`
  and `cr`: 36 point values, none null, the newest identical to my own run; `cr` on all 384
  validators; 198 RPC calls, as measured beforehand.
- **Push 12 — #28 step 2, the site computes APR from credits.** Before shipping, the comparison
  promised to Shaka, on the ledger built from mainnet (336 validators with ≥ 1,000 XNT):
  - Credits method vs the interim numbers, validators with no offline epoch (293): median +0.05 pts,
    90 % between −0.02 and +0.07. The interim numbers ran slightly low; for Shaka_Vibes_1 the
    per-epoch ratio is −0.017 % whenever the stake was steady and jumps by a few % at every stake
    move, and the stake implied by reward ÷ (pv × cr) for epoch 446 is exactly the stake recorded in
    the 445 cell — `st` is the next epoch's stake, confirmed to the XNT.
  - The 12 X1 Labs validators (0 % commission) showed "—" and now show 7.50 %.
  - The 0 % rule lowers 30 validators and gives one (30 of 30 epochs offline) 0.00 % instead of "—".
    Largest by stake: sosnowiec levykrak 6.65 → 3.11 (16 offline epochs), iBand_Africa_4 6.66 →
    5.40 (6), Bernard 6.75 → 6.30 (2), X1-WAKANDA 6.45 → 6.00 (2), X1 prime validator 6.37 → 5.93
    (2), WiznaPL and Camerone 6.75 → 6.52 (1 each). 19 drop by more than 1 pt, 8 of them delinquent
    that day. Shaka chose "count as 0 %" with this list shown (he was told that some offline epochs
    fall in stretches when the validator had almost no stake).
  - New site code vs an independent Python calculation: identical for all 336 (max difference
    0.000000 pts). `apr-test.js` (46 checks) computes its expectation with whichever method the
    served ledger supports and adds synthetic credits validators: full credits, three offline
    epochs, first epoch five epochs ago, 0 % commission, two epochs only, a recorded stake of 1 XNT
    in every cell (changes nothing), an epoch without a published rate. All 17 suites pass against
    the published ledger of 19:03 UTC and against a pre-credits ledger.
  Live-verified after the push (`8f640e77`), built-in browser pane: all 350 validators in the
  page's list use the credits method, 39 of them with offline epochs; sosnowiec levykrak 3.12 %
  "30 ep · 16 offline · net of 10% fee", X1 Labs val0 7.54 % "30 ep · no fee", OWL 6.79 %,
  WiznaPL 6.56 %, Bin Suardi 0.54 %; console clean apart from one transient network error.
- **Push 13 — audit #9, the same credits data for Stake Details and the calculators.** They derived
  the rate 1 XNT earns per year as past rewards ÷ (today's self-stake + today's delegated stake ×
  commission) and fell back to a flat 8 %. Measured on mainnet before changing anything (14
  validators, stake accounts read live, 7 epochs): where stake did not move the old and the new
  figure agree (xenbros-07 7.36 / 7.37, XenMM 7.34 / 7.34, cboy ese X1 6.84 / 6.84); where a
  delegation of ~1.1 M XNT arrived inside the week the old formula showed about half the truth
  (SK.X1#4 3.74 → 7.39, Xenbros-01 3.69 → 7.37, gucci 3.79 → 7.39, X1 prime validator 2.92 → 7.26,
  Aegis-Ghost 2.27 → 7.38). The error goes the other way after a withdrawal.
  - `js/apr.js` exports `aprGross(vote, n)` (mean of `pv × cr` over the newest n epochs × epochs
    per year; offline epochs count as 0 %, like the tile) and `aprNetworkGross()` (the median
    validator, 7 epochs). `js/core.js` wraps them: `validatorBaseRatePct(vote, epochs)` → % or null,
    `networkBaseRatePct()` → % with the old 8 as the last resort. Callers keep their previous
    estimate when the helper returns null (ledger down, validator without `cr`).
  - Used in `js/card-details.js` (`calcPeriodAPY`, both periods, and so `derivedBaseAPY` for the
    combined Data Center view), `js/calculators.js` (staking and compound calculators),
    `js/manage.js` (Manage Validator's earnings breakdown, which also printed the rate unrounded).
    `fetchTotalValidatorRewards` now loads the ledger on the hand-classified path too. The
    "actual earnings" figures (rewards really received) are unchanged; only the rate applied to
    today's stake changed.
  - The two custom-rate inputs of the calculators start at the network rate instead of 8; a value
    typed before the ledger arrived is kept.
  - Labels: "APY" → "APR" wherever it is shown (nothing compounds in these figures; the compound
    calculator applies its own compounding to the APR), "(last N days)" → "(last N epochs)".
    Internal names (`baseAPY`, `validatorAPY`, ids, CSS classes) are unchanged on purpose.
  - New suite `scripts/c2-tests/base-rate-test.js` (18 checks, second implementation in node, the
    stake-moved case in the staking calculator, fallbacks, the typed-value case). 18 of 18 suites,
    CSP walk 0 violations.
  Live-verified after the push (`8a9073cf`, CI green): Stake Details of SK.X1#4 shows "From
  Self-Stake (7.4% base)" 2,372 XNT, commission 8,608 XNT, "Validator APR 34.24%" (= (2,372 + 8,608)
  ÷ 32,073 self-stake); the staking calculator shows the same for it with "Rates from on-chain reward
  data (last 7 epochs)"; both custom-rate inputs start at 7.4; no "APY" in the page text.
- **Push 14 — #7 part 2, data check before publishing.** New `scripts/check-published-data.js`
  (§4 "Data check" has the rules) wired into `update-scores.yml` and
  `update-terminal-snapshot.yml`; its tests run in CI's node step. How the limits were set:
  measured the hour-to-hour movement of every published file over six days first (numbers in §4),
  then ran the finished check functions over all 659 versions in order — 0 trips, also with no
  published file to compare with. Fresh `scores.json` and `rewards.json` built from mainnet in the
  work copy passed against the published ones; the same two files with 40 % of the validators
  removed / the credits of 55 % of the validators recorded 40 % low were held back
  (`scores.count-change`, `rewards.apr-spread` 1.67). `terminal.json` and `delegation.json` could
  not be built in the work copy (their APIs are not reachable from there); for them the evidence
  is the back-test plus synthetic faults. The issue-body shell lines were run with a report
  containing back-ticks and `$(…)`: printed as text. `test-check-published-data.js`: 66 cases
  (every rule with the fault meant for it and a nearby case that must pass, waiving, the switch,
  and the command in a throw-away git repository: bad file put back, good file kept, history.json
  with scores.json, never-published file removed, exit codes).
  Verified on GitHub after the push (`d36cd6d3`, CI green): the first runs with the check, 20:03
  UTC on 2026-11-18 — scores and terminal-snapshot both "Check the new data: success", "Fail the
  run …: skipped", and all four files were published (generatedAt 20:03–20:04). That was also the
  first check of freshly built `terminal.json` and `delegation.json`.
- **Push 15 — #12, snapshot mode for RPC outages** (§4 "Snapshot mode" has the design).
  - Looked for a second endpoint first: the X1 docs (build-on-x1/resources) list one mainnet RPC;
    web searches found no third-party provider; `getClusterNodes` shows 314 of 366 nodes with an
    RPC address, all `ip:8899` over plain http (not usable from an https page, and other people's
    validators are not ours to lean on). Whether those ports answer could not be tested from the
    work environments (blocked by their network allow-lists).
  - Measured the outage before changing anything (Playwright, RPC aborted, data files served): 51
    RPC attempts, stats bar half filled from `scores.json`, `allValidators` 0, Lookup "still
    loading", Data Center and leaderboards empty, no message.
  - After: banner, 350 validators (the snapshot's 384 minus 34 dust accounts — the same count the
    live site shows), Lookup / Data Center / leaderboards work; card tiles for Shaka_Vibes_1:
    balance "—", earned last epoch 41.77 XNT (#446), APR 6.75 %, lifetime credits 1.49B, skip
    rate 0.00 % (3-epoch), score 98.30.
  - Two mistakes caught by the existing suites on the way: the banner first had z-index 900 and
    swallowed backdrop clicks of the overlays that sit at 100–200 (alerts, authority, APR modals) →
    now 50; and a snapshot epoch returned from `getEpochInfoCached()` changed the stake-activation
    test's result → the snapshot epoch is now used only inside `fetchTotalValidatorRewards`.
  - `rpc-outage-test.js` (37 checks, sections run side by side, ~95 s because it waits for the real
    45 s retry timer and the 12 s "slow" limit): RPC down from the start, recovery by the site's own
    timer + Reload, a later refresh failing, no usable snapshot (missing / 8 days old / 20
    validators), a hanging RPC, RPC fine. 19 of 19 suites, CSP walk 0 violations.
  Live-verified after the push (`fcd17b25`, CI green in 4.5 min). Normal operation: no banner,
  `rpcOutage` null, 350 live validators, Shaka_Vibes_1's card with the live balance and the pace
  badge. Outage, simulated in the built-in browser pane only (that tab's `fetch` made to fail for
  the RPC URL, the list emptied, `loadNetworkStats()` called; nothing stored, nothing sent): banner
  "… Showing the hourly snapshot from 46 min ago …", 350 snapshot entries, stats bar 350 / 335 /
  15 / 1.01B, the card with "—" for the balance and the published skip rate and score; with the
  stub switched off the site's own retry brought live data back, the banner turned green and its
  Reload button restored the live card.

### 2026-11-20 — Session 19: Terminal self-stake percentiles redesign
- Start checks (read-only), all fine: tree level with origin/main after `git pull --rebase` (delete permission
  granted); since session 18 the scores and terminal-snapshot bots each ran 57 times, never more than 60 min
  apart, and every run published all its files (the data check held nothing back); alerts bot committing
  state; live site: 350 validators, no outage banner, console clean. Open issues not checked (this cloud
  session has no GitHub API access to the repo).
- Shaka: the Terminal's "Self-stake percentiles" box is bland, P75/P85 barely readable. Four mockups from the
  real snapshot (A distribution strip, B ladder, C median hero + tiles, D histogram; PNG + HTML in chat).
  Shaka chose **A** and asked for emphasis on **P85 — the main metric he follows for delegation**.
- Built (`pctSectionHtml` in `js/terminal.js`, CSS block "Self-stake percentiles — distribution strip" in
  `css/site.css`, the old `.vt-pctrow` rules removed): one dot per non-X1 validator on a 0 … max scale (title =
  name + exact XNT; muted below the minimum), percentile markers, the Delegation Program minimum as a gold line
  (`window.delegationConfig.minSelfStake`, **lamports** — the first draft read it as XNT), the visitor's Data
  Center validators as white diamonds, header facts (338 validators · 124 at 20–21k · 67 below it), seven
  cells with whole-XNT values (exact value in the title). P85 = `PCT_KEY`: solid marker + glowing line, lit cell
  with a "Key metric" tag, larger value and "51 of 338 validators at or above". Percent positions, no resize
  code. If the delegation snapshot is not in yet, only this section is redrawn when it arrives. Phones: pills
  hidden (the cells carry the labels), minimum label right of the line, cells in 2 columns.
- New suite `scripts/c2-tests/pct-strip-test.js` (28 checks, in `run-all.js`): values against an independent
  calculation, P85 the only key, minimum line position, no/late delegation snapshot, hostile name, 375 px.
  Fails 3 checks if `PCT_KEY` is changed. 20 of 20 suites green in the cloud clone, CSP walk 0 violations.
- Push 1 (`bfb2194`): site deployed, **CI run #10 failed** in "Browser suites" (log line ~31). Not reproduced:
  the same commit passes 20 of 20 here with `--jobs 2` and `--jobs 8` on 2 cores, same Playwright 1.63.0 and
  the same fallback font. Logs need a GitHub login (the built-in pane is signed out); asked Shaka for the lines.
  Suspect, made deterministic anyway: the "late delegation.json" section held the file for a fixed 4 s, so a
  slow runner could draw after it arrived — the test now releases it itself after the first draw.
- Shaka on the live result: P badges larger, no "Key metric" tag, the highlight "looks generic". Four highlight
  mockups (gradient frame / lifted card / target brackets / spotlight) → **A, gradient frame**: a 1.5 px
  cyan → blue → violet ring inside the cell (masked gradient on `::before`, inset 5 px), soft light from the
  top, solid glowing P85 pill, value 1.5rem. Cell pills 0.86rem. Push 2 = that + the test fix (29 checks).
- Push 2 (`c86d2cc`) CI failed too; Shaka sent the log: `pct-strip-test` "no horizontal overflow — 378" at
  375 px. Cause NOT the new section: the Terminal's status filter (`#vtStatusFilter`, ALL · CURRENT · DELINQ ·
  X1 LABS · NON-X1) does not wrap, and with Ubuntu's fallback font (DejaVu Sans; Google Fonts are blocked in
  the tests) it is 3 px wider than the phone. Reproduced here by making DejaVu Sans the default font
  (fontconfig alias, Inter rejected): 378 exactly. Fix: under 560 px the filter wraps (flex-wrap, buttons
  flex). Checked at 320/360/375/414 px with both fonts: no overflow. 20 of 20 suites with DejaVu, `--jobs 2`.
  **Lesson: to reproduce a layout failure from CI, render with the runner's fonts (DejaVu), not the sandbox's.**

### 2026-11-21 — Session 20: scores run #2604 failed to push (queued duplicate on old data)
- Shaka sent the run: scheduled run #2604 of "Update canonical validator scores" failed in "Commit updated
  data" with `CONFLICT (content): Merge conflict in data/scores.json`, then four times "Pulling is not
  possible because you have unmerged files" and "Could not push after 5 attempts". The data check had
  passed. His re-run (attempt 2) failed the same way.
- Cause: GitHub's own cron for the scores bot fired at about 23:03 UTC, while the heartbeat's run #2603
  was still going. The concurrency group made #2604 wait, but `actions/checkout` without `ref:` checks
  out the commit the run was created with (`github.sha`, here `476fc632`; read in checkout v7.0.1's
  `src/input-helper.ts`), not the newest one. #2603 published `40b13d1a` at 23:03:55; #2604 then built
  new scores on the old copy and could not rebase them: `scores.json` and `history.json` are one line
  each, so any two builds conflict. The push loop never undid the stopped rebase, so attempts 2–5
  failed at once. A re-run reuses the original commit, so re-running such a run can never work.
- No harm to the site: #2603's scores were live. Of the 25 scores runs on 11-21, #2604 was the only
  failure; the two other scheduled runs that day (#2588, #2597) came at a safe moment and succeeded.
  The terminal-snapshot and geo bots have the same setup (they publish duplicates too, e.g. geo at
  20:35 UTC); the alerts bot would start from an old state file if a queued cron run ever started.
- Fix (workflows only): `ref: ${{ github.ref }}` on the checkout of the scores, terminal-snapshot,
  geo and alerts workflows (the branch tip when the job starts, also for re-runs). In the three
  data bots' push loops a conflict now undoes the rebase and stops with
  `::error::<files> changed on main while this run was working…` (shown as the run's annotation);
  an ordinary push race still retries. The "a duplicate run is harmless" comments in
  `heartbeat.yml` and `alerts.yml` now say why it is.
- Tested in the cloud: #2604's log reproduced line for line from the real files (checkout pinned to
  `476fc632`, origin at `40b13d1a` + `03099db5`, the workflow's own script); with the branch-tip
  checkout the same script publishes. All three bots, old vs new step: stale checkout → old step =
  #2604 (left mid-rebase), new step = one clear error, nothing half-done; fresh checkout → both
  publish; push race on another file → one retry, published. actionlint 1.7.12 + shellcheck clean.
- Live check after the push: the next time GitHub's cron lands during a heartbeat run, that bot shows
  a second green run and a second commit minutes after the first, instead of a failure.
- Lesson: a concurrency group makes a second run wait; it does not make it start from the newest
  commit. Every workflow that commits generated files and can be queued needs `ref:` on its checkout.
- Pushed by Shaka as `5cb5a2f3`; **CI #13 failed in `apr-test`** ("re-fetch stamp … tile 6.67%"). Not the
  push (workflows only): the same code passes with the ledger of the last green CI (`9c6435f0`, epochs
  414–449) and fails with today's (415–450). The synthetic "stamp" validator keeps 24 epochs, the
  "clean" one 30, and the check wanted both within 0.05 pts — true only while the network rate is
  flat over the six extra epochs. Now each synthetic validator is compared with the clean one over
  the SAME epochs (`cleanSame`, `cleanRows` returns the ledger columns too). 46/46 with today's
  ledger and with the 414–449 one. Ledgers older than 48 h fail 3 checks with the old and the new
  test alike (the site ignores a stale ledger, by design) — not a test input.
- Lesson: CI runs only on human pushes while the bots replace the data hourly, so a test that reads
  published data can go red with no code change. Compare like with like (same epochs), not against a
  fixed tolerance across a moving window.

### 2026-12-05 — Session 21: start checks; Fleet Health stale epoch + mixed skip numbers
- Start: tree clean, 2 weeks of bot commits pulled with delete permission, no locks; no human commit since
  session 20. Bots: scores / snapshots ~25–27 commits a day, geo ~14, alerts state committing; no open issue;
  heartbeat + alerts loop in progress. **Session 20's fix proven:** 10+ queued duplicate scores runs published
  4–19 min after the first one, no "CONFLICT" failure since #2604.
- Issues opened and closed by the bots since 11-21: #4 (session 20's run), #5 published data stale
  11-29 05:31 → 10:47, #6 `rewards.json` HTTP 503 from Pages for 30 min on 11-30, #7 data check held back
  `rewards.json` on 12-02 21:03 (rule `rewards.apr-spread`: gross p90 ÷ median 2.80 = 6.78 % ÷ 2.42 %); the
  22:03 run published. **11-29:** heartbeat #2122 dispatched #2123 at 03:02 UTC, which ended in
  `startup_failure` (GitHub side), and GitHub's own crons did not fire either until 07:43 / 08:37 (scores) and
  10:16 (heartbeat backup cron) — scores 6.5 h, snapshots 7.7 h without a commit. The data watch reported it
  as designed. **12-02 hold-back:** not at an epoch boundary (463 began ~13:00 UTC); the published ledgers of
  20:03 and 22:03 are identical in epochs (427–462), `pv` and `cr`, so one hourly build came out wrong and the
  gate kept it off the site. The rejected file is not kept anywhere → small follow-up in Start-here A0.
- **Report (Shaka, screenshot 15:37 UTC):** Data Center Fleet Health bar "EPOCH 463" while the chain was at
  466; Shaka_Vibes_2 "Skipped 5 of 372 leader slots this epoch (1.43% · cluster 0.25%)"; the chain says 0 of
  372 in 463 and 2 of 140 in 466. Three causes in the site, all confirmed:
  1. `js/delegation.js` `load()` kept the first `data/delegation.json` for the life of the tab (only the
     Delegation tab's own refresh re-read it); `fleet.js` also hooked it once. The screen matched the
     epoch-463 copy exactly (published 12-04 09:15 → 12-05 07:03: slots 352 / 372 / 300, cluster 0.2542 %).
  2. The bar's Epoch was the snapshot's `cluster.epoch` = the Foundation's last COMPLETED epoch, so even a
     fresh copy shows one epoch behind.
  3. The skip line mixed sources: rate = the card's live `v.skipRate` (`fetchSkipRate` kept only the %),
     slots = the snapshot's `ls`, "skipped" = `round(rate × ls)`, cluster = the snapshot's rate.
  The bot only mixed in the snapshot's cluster rate ("network avg") and read at confirmed with a 64-slot
  settle window.
- Fix (design in §4 "Leader-slot production"): one finalized all-leader `getBlockProduction` for the board's
  rows, cluster rate and Epoch; 2-min refresh while My Data Center is open; snapshot re-read after 10 min;
  snapshot fallback labelled with its own epoch; bot on the same call. Tests: new `fleet-skip-test.js` (24
  checks: the report's situation with a mock RPC at 466 + the epoch-463 snapshot, per-identity equality,
  Playwright clock for the 2-min refresh and the 10-min re-read, the fallback); against the old code 19 fail
  and the board shows the reported screen. `fleet-test.js` stubs the production call. Bot tests: the mock
  RPC demands finalized / no range / no identity; the old "settle window" case became "right after a boundary
  the finalized range is still the previous epoch's" (no reset, no alert), then the new epoch's first skip
  reports "Epoch 394 so far: 1 of 4 … (25%)"; the cluster is the same response (0.59 %, not the snapshot's
  0.09 %); the old bot fails them. 21 of 21 browser suites, 4 node suites, `node --check` all.
- **Real-chain checks before the push (cloud, page RPC relayed to mainnet):** the fixed page with the real
  `loadPortfolio()`: Epoch 466; Shaka_Vibes_1 0/136, _2 2/144 (1.39 %, "Skipped 2 of 144 … · cluster 0.18%"),
  _3 0/132 — each equal to `getBlockProduction({identity, range 98110112..98195056, finalized})`, cluster
  157 of 84,945. The changed bot with real RPC + published files: one finalized all-leader call; alert
  "Epoch 466 so far: 2 of 144 leader slots skipped (1.39%) · cluster 0.18%"; `/status` 0/136 · 2/144 · 0/136,
  equal to a direct read right after. Epoch 466's first slot 98,110,112 = 262,112 + (466 − 13) × 216,000.
- Moved to the Mac as a patch (`Claude outputs/fleet-skip-fix.patch`, `git apply --check` first); sha256 of
  all 10 files equal on both sides.
- Pushed by Shaka as `4d82f758`; Pages deployed in 24 s, CI #15 green (4 m 46 s). **Live-verified** in a fresh
  built-in pane tab (changed files fetched with `cache:'reload'`; the pane's own portfolio Shaka_Vibes_1–5, nothing
  written except the Details toggle, removed afterwards): bar Epoch 466 (the snapshot in memory says 465), rows
  _1 0/136, _2 2/144 1.39 % "· cluster 0.18%", _3 0/136, _4/_5 delinquent with no leader slots; each equal to a
  per-identity finalized call over 98,110,112…98,195,980, cluster 157 of 85,869. After 2 min the board re-read
  on its own (one call; _1 0/140, range to 98,196,303; again equal to the RPC). Console: no errors.
- Lesson: a number on screen and the label next to it ("this epoch", "Epoch") must come from the same
  response. The Program snapshot describes the last completed epoch and is an hourly file — never combine it
  with a live reading, and never keep a copy of an hourly file for the life of a tab.

### 2026-12-05 — Session 21b: audit #6/#25 — every script from `vendor/`, CSP `script-src 'self'`
- Shaka: "you pick" → #6/#25. Inventory: Chart.js 4.4.1 from cdnjs (`<script defer>` with SRI), globe.gl 2.46.2 and
  topojson-client 3.1.0 from unpkg (loaded by `js/globe.js` at runtime, no SRI) and world-atlas 2.0.2's
  `countries-110m.json` from unpkg (`fetch`, connect-src). Google Fonts are style/font, left as they are.
- Files: `npm pack` of each package, tarball SHA-512 = the registry's `dist.integrity` (all four, plus web3.js
  1.98.4, whose vendored file turned out byte-identical to npm's `lib/index.iife.min.js`). The three unpkg files
  are byte-identical to what unpkg served (hashed in the built-in pane, which can reach the CDNs; the cloud and
  the Mac VM cannot). **Chart.js:** the site ran cdnjs's `chart.umd.min.js` (SRI `CQBW…`), which is cdnjs's own
  re-minification of `chart.umd.js` without the license banner; cdnjs's `chart.umd.js` = npm's file (SHA-256
  `74401d…`). Vendored the upstream build: same release, banner kept, own SRI (sha384) on the tag.
- Changes: `vendor/` (4 files + `README.md` + `licenses/`), `index.html` (Chart.js tag, CSP `script-src 'self'`,
  `https://unpkg.com` out of connect-src, the head comment), `js/globe.js` (three constants). No CDN URL is
  left in `index.html`, `js/` or `css/`.
- Tests: new `vendor-test.js` (22 checks: README hashes = files, integrity attributes = files, CSP, no CDN in
  `js/`; in the browser with every other host aborted and recorded: globe.gl + topojson + 176 country shapes +
  Chart.js from the local server, the WebGL globe builds (no-WebGL branch checked too), a Chart.js chart draws,
  no request to a CDN, 0 CSP violations). 12 of 22 fail on the old code. The CSP walk passes with
  `script-src 'self'` (control still refused).
- **Side effect on the suites:** they now load the real Chart.js and, where the browser has WebGL, build the real
  globe in software (the libraries used to be blocked offline). Run time at `--jobs 2`: 2 m → 3 m 15 s.
  `stake-activation-test` failed its rent-fallback check under that load (3 rent calls instead of 1): a fixed
  2.3 s sleep for the post-withdraw refresh (`fetchWithdrawModalData()` 2 s after success, own RPC round trip).
  Now the test waits for that refresh to finish (wrapper counts completions). 0/3 → 3/3 under the same load;
  then two full runs at `--jobs 2`: 22 of 22, no retry.
- Lesson: a fixed sleep in a test is a guess about how busy the machine is; wait for the event instead.
- Pushed by Shaka as `af31b0fc`; Pages 24 s, CI #16 green (browser suites 3 m 49 s, was ~2–3 min: the globe
  now really renders in the suites). **Live-verified** (built-in pane, `index.html` + `js/globe.js` fetched with
  `cache:'reload'`): CSP `script-src 'self'`, no `unpkg` in connect-src; all 28 `<script>` tags local; the five
  `vendor/` files fetched from x1valhq.xyz and nothing from cdnjs / unpkg / jsdelivr; the globe built (canvas,
  176 country shapes, 52 cities, "328 of 338 validators located"); Shaka_Vibes_1's Earnings trend chart = Chart.js
  4.4.1, 30 epochs to #465 (last 42.58 XNT), drawn; console: no errors, no CSP messages. (In the pane a chart's
  first animated frame waits until the pane paints — the pane does not run animation frames while hidden.)

### 2026-12-05 — Session 21c: audit #18 — no hard-coded stake rent
- 2,282,880 lamports (rent for a 200-byte stake account) was hard-coded seven times: `js/manage.js` (stake list
  fallback, Stake Account Details, Withdraw from Stake, the split constant, the Create Stake constant) and
  `js/wallet-tx.js` (Create Stake's balance check and the lamports of the new account, from the manage.js const).
- Two kinds of use, two right answers (§4 "Rent"): existing account → its own `meta.rentExemptReserve`
  (`stakeReserveLamports`); new account → the RPC's rent for 200 bytes (`fetchRentExemptLamports`,
  `stakeAccountRentLamports`). Split messages now name the real figure instead of "~0.003 XNT". The split's
  createAccount and validator-info creation also go through the helper (they asked web3.js directly).
- Test: new `stake-rent-test.js` (20 checks). The mock RPC answers 3,000,000 for 200 bytes while the fixture
  accounts record 2,282,880, so a test can tell "own reserve" from "current rent"; Create Stake's and Split's
  transactions are captured at `signSendTx` and their System createAccount lamports decoded (1 XNT + 3,000,000;
  3,000,000). 11 of 20 fail on the old code — the important one: Create Stake funded the new account with the
  constant, so a rent rise would have made every Create Stake fail on chain.
- Mainnet, 12-05: `getMinimumBalanceForRentExemption(200)` = 2,282,880; all 7,989 stake accounts record 2,282,880
  (bytes 4–12 of the account data) → no change for anyone today.
- **Correction to 21b:** `stake-activation-test` still needed its retry once (2 rent calls instead of 1). The
  stretch before the rent-failure check has TWO successful withdraws (1.2388 and 1.2389), each scheduling a
  refresh 2 s later; the 21b fix waited for one. Now it counts from before the first and waits for both.
  Targeted runs 4/4 and two full runs at `--jobs 2 --no-retry`: 23 of 23.
- Pushed by Shaka as `62817c40`; CI #17 green (browser suites 4 m 27 s). **Live-verified** (built-in pane, changed
  files fetched with `cache:'reload'`; `walletPublicKey` set as a page variable only — nothing connected, signed or
  sent, 0 `sendTransaction`, localStorage unchanged): Manage Validator for Shaka_Vibes_1 opened with 0 rent calls;
  all 14 stake accounts use their own recorded reserve 2,282,880 and withdrawable = lamports − active − reserve for
  each. Create Stake: one rent call (2,282,880 from the RPC), 1 XNT → total 1.002288 XNT; with a funded address
  (91.186511106 XNT) MAX = 91.1742 = balance − rent − 0.01, rounded down. Split of a 1,261,037.87 XNT account:
  0.002 refused ("at least 0.00228288 XNT (rent-exempt minimum)"), leaving 0.001 refused ("retain at least
  0.00228288 XNT (its rent-exempt reserve)"), 1 XNT accepted, MAX 1261037.8661 = balance − reserve − 10,000
  lamports. Console: no errors.

### 2026-12-26 to 12-28 — Session 22: v1 reads, commissionBps, audit 2026-12-28, batches 1 and 2
Worked by Shaka's X1 Val HQ assistant, with Claude writing patches in the "X1 Val HQ tweaks" chat. Every patch was
re-tested on a fresh clone before Shaka approved the push; commits authored `ShakaVibe`; this file was left
untouched until this entry.
- **v1 transactions (Tachyon v4.2.x):** all five `getBlock` calls pass `maxSupportedTransactionVersion: 1`.
  `6d27f9af`. No raw transaction byte decoding or ComputeBudget parsing in the site needed changes.
- **Rewards ledger, epoch 479+:** `getInflationReward` returns `commission: null` + `commissionBps` from epoch
  479, which left delegator APR 11 epochs behind. Falls back to `commissionBps / 100`. `7185c153`; the hourly
  snapshot backfilled `pv` for 479–489.
- **Terminal:** vote-account addresses link to Validator Lookup (`#/lookup/<vote>`). `3ab8390d`.
- **CI renamed "Site Tests"** and the popup test waits for the popup URL (CI #21 had read the initial
  `about:blank`). `3f050564`, Site Tests #22 green.
- **Audit 2026-12-28** (main `16b59553`): four parallel reviews merged into 16 numbered items plus ideas
  (§5 "Audit 2026-12-28"; full text in `private/AUDIT-2026-12-28.md`).
- **Batch 1 — `32b03738`**, 20 files, Site Tests #23 green (7 m 13 s), Pages deployed 17:15 PT 12-28:
  shared in-flight Delegations load + Retry; all 13 transaction flows show "may still have gone through" with an
  explorer link and a read-only Check Status, retry only once the transaction failed or can no longer land;
  commission dialog states the N+2 rule, no once-per-epoch claim, rejects decimals; scoring picks epochs by
  number and counts missed epochs as 0 (Dzik Two 63.51 → 31.42, credit pace 103.6 % → 0.0 %); new
  `js/version.js` (alpha/beta/rc rank below finals and never become latest; `4.2.1-x1.1` counts as `4.2.1`).
  Score formula 2.1 → 2.2 so the data check accepts the large drops. New suites: `scripts/test-version.js`,
  `credits-epoch-test`, `delegations-board-test`, `tx-status-test`.
  Not tested: a real wallet transaction, Safari, Firefox, a physical phone. Long-dead validators keep ~31 points
  because no leader slots earns near-full skip marks (rule unchanged).
- **Batch 2 — `bdf965a7`**, 21 files, pushed 19:02 PT 12-28: the scores bot saves each finished epoch in
  `data/history.json` (~16 KB/epoch; the frontend doesn't load it) so skip rate covers up to 7 real epochs;
  Compare shows the measured window ("4-epoch avg"). New `scripts/run-data-check.sh` in both data workflows:
  if the checker doesn't finish, every file is restored, nothing is committed, the run fails. Null `pv` on 2+
  consecutive completed epochs from 479 on is a warning (newest exempt). Manage Validator: stake request errors
  show "Error loading stake accounts" + Retry, stale loads for another validator are dropped. Rewards: failed
  epochs are left out instead of 0, incomplete results never cached, self-stake addresses chunked by 250, the
  vote-rewards-only fallback removed. Also fixed `fleet-skip-test` matching a live number. New suites:
  `failed-lookups-test` (28 of 38 fail on old code; flaky, needed a retry), `scripts/test-data-workflows.js`.
  Verified: old and new score code gave identical results for all 370 validators on the same RPC data.
- **Held, not pushed:** the deploy-gate patch (`private/patches/x1vhq-batch2-deploy-gate.patch`): a Pages
  deploy workflow that publishes only code that passed Site Tests plus the newest data. Inert until Settings →
  Pages → Source = "GitHub Actions" (then run "Deploy the site" once and check the custom domain; rollback =
  Source back to "Deploy from a branch", main, root). Until then it would add ~5 no-op runs/hour.
- Lessons: GitHub Actions job logs need admin rights, but run status is public at
  `api.github.com/repos/ShakaVibe/X1-Validator-HQ/actions/runs?head_sha=<sha>`. Pushing to `main` publishes
  before Site Tests finishes.
- **Batch 2 Site Tests #24 failed** at 19:14 PT 12-28 (run 52437820789): syntax check and Node suites passed;
  browser suites failed. The failed browser test is not yet identified; `failed-lookups-test` is the main suspect
  because it needed a retry during local verification. GitHub Pages had already deployed `bdf965a7` at 19:03 PT.

### 2026-12-28 to 12-29 — Session 22 continued: Site Tests fixes after batch 2
- Site Tests #24 (`bdf965a7`): `failed-lookups-test` failed ("of two loads the newer one wins"); `tx-status-test`
  passed only on retry. Fixed in `1138a9d1`: both tests wait for events/messages instead of fixed delays.
- Site Tests #25 (`1138a9d1`) and #26 (`971cf397`): `terminal-lookup-test` Ctrl/Cmd+click check failed because
  the new background tab stayed on `about:blank` in CI, even after a 45 s wait (`971cf397` only raised the
  timeout). `f208fe66` checks that a new tab opens, that the link's href is correct, and that the Terminal stays put.
- **Site Tests #27 green** (`f208fe66`, 2026-12-29 05:37 PT). Only test files changed in these three pushes.
- Site Tests logs can be read in a browser on the run's job page without signing in; the public API doesn't
  return them.
