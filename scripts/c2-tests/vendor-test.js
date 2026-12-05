// Self-hosted third-party files (audit 2026-11-17 #6/#25, 2026-12-05): every script the page
// runs comes from vendor/, the CSP allows scripts from 'self' only, and the libraries work.
// Static: vendor/README.md's SHA-256 column equals the files (guards a future swap), the
// Chart.js tag's integrity equals the file's SHA-384 (a wrong one = the browser refuses
// Chart.js), the CSP has no CDN, the globe constants point into vendor/.
// Browser (every request to another host is aborted AND recorded): the globe library, the
// country outlines and Chart.js load from 127.0.0.1; the globe builds (or, without WebGL,
// shows its own fallback); a Chart.js chart draws pixels; nothing asks cdnjs / unpkg; no CSP
// violation; no page error.
//   node scripts/c2-tests/vendor-test.js /path/to/repo
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(process.argv[2] || '.');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const served = [];
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  served.push(p);
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
let fails = 0;
const check = (ok, label, extra) => { console.log((ok ? '  ✓ ' : '  ✗ ') + label + (ok || extra === undefined ? '' : ' — ' + JSON.stringify(extra))); if (!ok) fails++; };
const sha = (alg, file, enc) => crypto.createHash(alg).update(fs.readFileSync(path.join(ROOT, file))).digest(enc);

// ── static ──
const readme = fs.readFileSync(path.join(ROOT, 'vendor/README.md'), 'utf8');
const rows = [...readme.matchAll(/^\| `([^`]+)` \|.*?\| ([\d,]+) \| `([0-9a-f]{64})` \|/gm)].map(m => ({ file: m[1], bytes: Number(m[2].replace(/,/g, '')), sha: m[3] }));
check(rows.length >= 5, 'vendor/README.md lists the vendored files', rows.map(r => r.file));
for (const r of rows) {
  const p = 'vendor/' + r.file, ok = fs.existsSync(path.join(ROOT, p));
  check(ok && sha('sha256', p, 'hex') === r.sha && fs.statSync(path.join(ROOT, p)).size === r.bytes, p + ': SHA-256 and size equal the README', ok ? { sha: sha('sha256', p, 'hex'), size: fs.statSync(path.join(ROOT, p)).size } : 'missing');
}
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const csp = (/http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html) || [])[1] || '';
const dir = (name) => ((new RegExp('(?:^|;)\\s*' + name + '\\s+([^;]*)').exec(csp) || [])[1] || '').trim();
check(dir('script-src') === "'self'", "CSP script-src is exactly 'self'", dir('script-src'));
check(!/unpkg|cdnjs|jsdelivr/.test(csp), 'no CDN host anywhere in the CSP', csp.match(/unpkg|cdnjs|jsdelivr/g));
const tags = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)].map(m => ({ src: m[1], tag: m[0] }));
check(tags.length > 0 && tags.every(t => !/^(https?:)?\/\//.test(t.src)), 'every <script src> in index.html is a local path', tags.filter(t => /^(https?:)?\/\//.test(t.src)).map(t => t.src));
for (const t of tags.filter(t => /integrity=/.test(t.tag) && !/^(https?:)?\/\//.test(t.src))) {   // remote ones are failed above
  const want = (/integrity="([^"]+)"/.exec(t.tag) || [])[1], alg = want.split('-')[0];
  check(want === alg + '-' + sha(alg, t.src, 'base64'), t.src + ': integrity attribute equals the file', { want, have: alg + '-' + sha(alg, t.src, 'base64') });
}
const globeJs = fs.readFileSync(path.join(ROOT, 'js/globe.js'), 'utf8');
const consts = ['GLOBE_LIB_URL', 'TOPOJSON_LIB_URL', 'WORLD_ATLAS_URL'].map(k => [k, (new RegExp(k + "\\s*=\\s*'([^']+)'").exec(globeJs) || [])[1]]);
check(consts.every(([, u]) => u && u.startsWith('vendor/') && fs.existsSync(path.join(ROOT, u))), 'js/globe.js loads the globe files from vendor/', consts);
const cdnInCode = fs.readdirSync(path.join(ROOT, 'js')).filter(f => /unpkg\.com|cdnjs\.cloudflare|cdn\.jsdelivr/.test(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8')));
check(cdnInCode.length === 0, 'no CDN URL in js/', cdnInCode);

// ── browser ──
(async () => {
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('x1_validator_hq_disclaimer_accepted', JSON.stringify({ version: '1.0', acceptedAt: new Date().toISOString() })); } catch (e) {}
    window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
  });
  const page = await ctx.newPage();
  const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route(/^(?!http:\/\/127\.0\.0\.1)/, r => { external.push(r.request().resourceType() + ' ' + r.request().url().slice(0, 90)); r.abort(); });
  await page.goto(`http://127.0.0.1:${port}/#/globe`, { waitUntil: 'domcontentloaded' });
  // the globe either builds (WebGL) or shows its fallback; both need the library to have loaded first when WebGL exists
  await page.waitForFunction(() => window.mapInitialized && (typeof Globe === 'function' || getComputedStyle(document.getElementById('globeFallback') || document.body).display !== 'none'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForFunction(() => typeof globeState === 'object' && Array.isArray(globeState.landFeatures), null, { timeout: 30000 }).catch(() => {});
  // Without WebGL the site shows a notice and never loads globe.gl: load the files through its own loaders anyway
  // (same CSP, same paths), so the check below still proves they load here.
  const noWebgl = await page.evaluate(async () => {
    const gl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
    if (!gl) { try { await loadGlobeLibrary(); } catch (e) {} try { await loadLandFeatures(); } catch (e) {} }
    return !gl;
  });
  if (noWebgl) console.log('  (no WebGL in this browser: globe files loaded through loadGlobeLibrary / loadLandFeatures)');
  const g = await page.evaluate(() => {
    const gl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
    const fb = document.getElementById('globeFallback');
    return { webgl: gl, Globe: typeof Globe, topojson: typeof topojson, land: typeof globeState === 'object' && Array.isArray(globeState.landFeatures) ? globeState.landFeatures.length : null,
             canvas: !!document.querySelector('#validatorMap canvas'), fallbackShown: !!(fb && getComputedStyle(fb).display !== 'none' && fb.textContent.trim()), fallbackText: fb ? fb.textContent.trim().slice(0, 80) : '' };
  });
  check(g.Globe === 'function', 'globe.gl loaded from vendor/ (window.Globe)', g);
  check(g.topojson === 'object' && g.land > 150, 'topojson-client + world-atlas loaded from vendor/: ' + g.land + ' country shapes', g);
  if (g.webgl) check(g.canvas && !g.fallbackShown, 'WebGL present: the globe canvas is built, no fallback notice', g);
  else check(g.fallbackShown && /WebGL/.test(g.fallbackText), 'no WebGL in this browser: the globe shows its own WebGL notice', g);
  check(served.includes('/vendor/globe.gl-2.46.2.min.js') && served.includes('/vendor/topojson-client-3.1.0.min.js') && served.includes('/vendor/world-atlas-2.0.2-countries-110m.json') && served.includes('/vendor/chart.js-4.4.1.umd.js'), 'all four files were requested from this server', served.filter(p => p.startsWith('/vendor/')));

  // Chart.js: version, and a chart really draws on a canvas
  const c = await page.evaluate(async () => {
    if (typeof Chart !== 'function') return { Chart: typeof Chart };
    const cv = document.createElement('canvas'); cv.width = 300; cv.height = 150; cv.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:150px;background:#fff'; document.body.appendChild(cv);
    const ch = new Chart(cv, { type: 'bar', data: { labels: ['a', 'b', 'c'], datasets: [{ data: [3, 7, 5], backgroundColor: '#00d4ff' }] }, options: { animation: false, responsive: false } });
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let painted = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) painted++;
    ch.destroy(); cv.remove();
    return { Chart: typeof Chart, version: Chart.version, painted };
  });
  check(c.version === '4.4.1' && c.painted > 500, 'Chart.js 4.4.1 from vendor/ draws a chart (' + c.painted + ' painted pixels)', c);

  // the walk of the main routes, with the libraries live
  for (const h of ['#/live', '#/datacenter', '#/calculators/staking', '#/compare', '#/globe']) { await page.evaluate(x => { location.hash = x; }, h); await page.waitForTimeout(400); }
  const cdn = external.filter(x => /unpkg\.com|cdnjs\.cloudflare|jsdelivr/.test(x));
  check(cdn.length === 0, 'no request to cdnjs / unpkg / jsdelivr at all', cdn);
  check(!external.some(x => /^script /.test(x)), 'no script requested from another host', external.filter(x => /^script /.test(x)));
  const csp = await page.evaluate(() => window.__csp);
  check(csp.length === 0, '0 CSP violations', csp);
  check(errors.length === 0, '0 page errors', errors);
  await browser.close(); srv.close();
  console.log(fails ? `\n${fails} check(s) FAILED` : '\nall checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
