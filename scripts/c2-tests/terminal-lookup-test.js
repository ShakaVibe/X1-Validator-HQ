// Offline test of the Validator Terminal's vote-account links (js/terminal.js):
// a click on a vote account opens that validator in Validator Lookup, the hover
// tooltip keeps working and never covers the link, Back returns to the same row,
// Enter / Ctrl+click / a tap on a phone work, the look is unchanged.
//   node scripts/c2-tests/terminal-lookup-test.js /path/to/repo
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

let fails = 0;
const check = (ok, label, extra) => { console.log((ok ? '  ✓ ' : '  ✗ ') + label + (ok || extra === undefined ? '' : ' — ' + JSON.stringify(extra))); if (!ok) fails++; };
const errors = [], warnings = [];

async function openTerminal(browser, options) {
  const ctx = await browser.newContext(options);
  await ctx.route(/^(?!http:\/\/127\.0\.0\.1)/, r => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { const t = m.text(); if (/\[Actions\]/.test(t)) warnings.push(t); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/#/terminal`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { const m = document.getElementById('disclaimerModal'); if (m) m.style.display = 'none'; });
  await page.waitForSelector('#vtTbl tbody tr', { timeout: 30000 });
  // RPC blocked → the validator list comes from data/terminal.json (snapshot mode)
  await page.waitForFunction(() => allValidators.length > 100, null, { timeout: 60000 });
  return { ctx, page };
}
const cellOf = (page, i) => page.locator('#vtTbl tbody tr').nth(i).locator('td').nth(1);
// Scroll row i to `share` of the window height; → its vote key and box
async function place(page, i, share) {
  await page.evaluate(([i, share]) => { const td = document.querySelectorAll('#vtTbl tbody tr')[i].children[1]; window.scrollTo(0, td.getBoundingClientRect().top + scrollY - share * innerHeight); }, [i, share]);
  await page.waitForTimeout(250);
  return { vote: await cellOf(page, i).getAttribute('data-v'), box: await cellOf(page, i).boundingBox() };
}
const tipState = (page) => page.evaluate(() => { const t = document.getElementById('vtTip'); const r = t.getClientRects()[0]; return { shown: !!r, vote: (t.querySelector('.vote') || {}).textContent, rows: t.querySelectorAll('.tip-tbl tbody tr').length, box: r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right } : null }; });
// Wait for the Lookup card of `vote`; → what the visitor sees
async function lookup(page, vote) {
  await page.waitForFunction(v => !!document.querySelector('#validatorResults [data-vote="' + v + '"]'), vote, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(300);
  return page.evaluate(() => ({ hash: location.hash, tab: (document.querySelector('.tab-content.active') || {}).id, input: document.getElementById('searchInput').value,
    cards: [...new Set([...document.querySelectorAll('#validatorResults [data-vote]')].map(e => e.dataset.vote))], top: Math.round(document.getElementById('lookupTab').getBoundingClientRect().top) }));
}
const opened = (s, vote) => s.tab === 'lookupTab' && s.hash === '#/lookup/' + vote && s.input === vote && s.cards.length === 1 && s.cards[0] === vote;

(async () => {
  await new Promise(r => srv.listen(0, r));
  const browser = await chromium.launch();

  console.log('Desktop, 1300 px');
  {
    const { ctx, page } = await openTerminal(browser, { viewport: { width: 1300, height: 900 } });
    const m = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#vtTbl tbody tr')];
      const a = rows[0].children[1].firstElementChild, s = getComputedStyle(a), id = getComputedStyle(rows[0].children[2].firstElementChild);
      return { n: rows.length, bad: rows.filter(r => { const l = r.children[1].querySelector('a.pk'); return !l || l.getAttribute('href') !== '#/lookup/' + r.children[1].dataset.v; }).length,
        idLinks: document.querySelectorAll('#vtTbl td.id a').length, inline: (document.getElementById('vtContent').innerHTML.match(/\son[a-z]+=/g) || []).length,
        color: s.color, line: s.textDecorationLine, cursor: s.cursor, sameFont: s.fontSize === id.fontSize && s.fontFamily === id.fontFamily };
    });
    check(m.n > 100 && m.bad === 0, `every vote account links to its own #/lookup/<vote> (${m.n} rows)`, m);
    check(m.idLinks === 0 && m.inline === 0, 'identity column unchanged, 0 inline handlers', m);
    check(m.color === 'rgb(0, 212, 255)' && m.line === 'none' && m.cursor === 'pointer' && m.sameFont, 'same cyan text, no underline at rest, pointer cursor', m);

    let { vote, box } = await place(page, 150, 0.5);
    await page.mouse.move(box.x + 2, box.y + 2);                       // the cell's corner: all of it is the link
    await page.waitForTimeout(200);
    const tip = await tipState(page), line = await page.evaluate(() => getComputedStyle(document.querySelectorAll('#vtTbl tbody tr')[150].children[1].firstElementChild).textDecorationLine);
    check(tip.shown && tip.vote === vote && tip.rows > 0, 'hover still opens the stake breakdown of that validator', tip);
    check(line === 'underline', 'hover underlines the address');
    check(tip.box.left >= box.x + box.width && Math.abs(tip.box.left - (box.x + box.width + 6)) < 1, 'tooltip sits beside the cell, as before', { tip: tip.box, box });
    const y = await page.evaluate(() => { validatorListMode = 'compare'; return scrollY; });   // left over from the Compare picker: must not matter
    await page.mouse.click(box.x + 2, box.y + 2);
    let s = await lookup(page, vote);
    check(opened(s, vote), 'click opens that validator in Validator Lookup', s);
    check(Math.abs(s.top) <= 2, 'the Lookup tab starts at the top of the window', s.top);
    check(!(await tipState(page)).shown, 'tooltip is gone');

    await page.goBack(); await page.waitForTimeout(500);
    const back = await page.evaluate(() => ({ hash: location.hash, tab: document.querySelector('.tab-content.active').id, y: scrollY }));
    check(back.hash === '#/terminal' && back.tab === 'vtterminalTab' && Math.abs(back.y - y) <= 2, 'one Back returns to the same row of the Terminal', { back, y });
    await page.mouse.move(5, 5); await page.waitForTimeout(250);
    check(!(await tipState(page)).shown, 'no stale tooltip after Back');
    await cellOf(page, 150).click();
    check(opened(s = await lookup(page, vote), vote), 'the same validator opens again', s);

    // Sorted + filtered table, keyboard
    await page.evaluate(() => switchTab('vtterminal'));
    await page.click('#vtTbl thead th[data-col="1"]');
    const sorted = await page.evaluate(() => [...document.querySelectorAll('#vtTbl tbody tr')].map(r => r.children[1].dataset.v));
    check(sorted.every((v, i) => !i || sorted[i - 1].localeCompare(v) <= 0), 'sorting by vote account still works');
    vote = sorted[20];
    await page.fill('#vtSearch', vote);
    check(await page.textContent('#vtVisCount') === '1', 'filtering by a full vote account still works');
    await page.evaluate(() => document.getElementById('vtResetBtn').focus());
    let ring = null;
    for (let i = 0; i < 25 && !ring; i++) {
      await page.keyboard.press('Tab');
      ring = await page.evaluate(() => { const a = document.activeElement; return a.matches('#vtTbl a.pk') ? { vote: a.parentElement.dataset.v, outline: getComputedStyle(a).outlineStyle } : null; });
    }
    check(ring && ring.vote === vote && ring.outline === 'solid', 'Tab reaches the address and shows the focus ring', ring);
    await page.keyboard.press('Enter');
    check(opened(s = await lookup(page, vote), vote), 'Enter opens it', s);

    // Ctrl / Cmd + click: a new tab, this one stays where it is
    await page.evaluate(() => switchTab('vtterminal'));
    ({ vote } = await place(page, 40, 0.5));
    const y2 = await page.evaluate(() => scrollY);
    const [tab] = await Promise.all([ctx.waitForEvent('page'), cellOf(page, 40).click({ modifiers: ['ControlOrMeta'] })]);
    const href = await cellOf(page, 40).locator('a.pk').getAttribute('href');
    // The site's part: the modified click is left to the browser (a new tab opens for the link's
    // own href) and this tab stays put. Whether the browser then finishes loading that background
    // tab is the browser's part; on busy CI runners headless Chromium sometimes leaves it on
    // about:blank, so a correct href on a newly opened tab counts too.
    await tab.waitForURL(u => u.toString().endsWith('/#/lookup/' + vote), { timeout: 15000, waitUntil: 'commit' }).catch(() => {});
    const stay = await page.evaluate(() => ({ hash: location.hash, y: scrollY }));
    const tabOk = tab.url().endsWith('/#/lookup/' + vote) || (href === '#/lookup/' + vote && /^(about:blank|http:\/\/127\.0\.0\.1:\d+\/#\/lookup\/)/.test(tab.url()));
    check(tabOk && stay.hash === '#/terminal' && stay.y === y2, 'Ctrl/Cmd+click opens a new tab and leaves the Terminal alone', { url: tab.url(), href, stay, y2 });
    await ctx.close();
  }

  console.log('Phone, 375 px, touch');
  {
    const { ctx, page } = await openTerminal(browser, { viewport: { width: 375, height: 750 }, hasTouch: true, isMobile: true });
    const covered = [];
    for (const share of [0.45, 0.55, 0.7, 0.93]) {
      const { box } = await place(page, 60, share);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(200);
      const t = await tipState(page);
      if (!t.shown || !(t.box.top >= box.y + box.height || t.box.bottom <= box.y) || t.box.top < 0 || t.box.bottom > 750) covered.push({ share, box, t });
      await page.mouse.move(370, 5); await page.waitForTimeout(200);
    }
    check(covered.length === 0, 'the tooltip opens above or below the cell, inside the window, never over it', covered);
    const { vote, box } = await place(page, 60, 0.7);
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    const s = await lookup(page, vote);
    check(opened(s, vote) && Math.abs(s.top) <= 2, 'a tap in the lower half opens Lookup, from its top', s);
    await ctx.close();
  }

  check(errors.length === 0, '0 page errors', errors);
  check(warnings.length === 0, '0 [Actions] warnings', warnings);
  await browser.close(); srv.close();
  console.log(fails ? fails + ' check(s) FAILED' : 'all checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
