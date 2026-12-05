# vendor/ — third-party files the site serves itself

Every script the page runs comes from this repository, so the Content-Security-Policy in
`index.html` can say `script-src 'self'` (audit 2026-11-17 #6/#25, done 2026-12-05). Before
that, Chart.js came from cdnjs and the globe libraries from unpkg: a change on either server
would have run inside a page that signs wallet transactions.

| File | Package | Upstream file | Bytes | SHA-256 | License |
|---|---|---|---|---|---|
| `chart.js-4.4.1.umd.js` | [chart.js@4.4.1](https://www.npmjs.com/package/chart.js/v/4.4.1) | `dist/chart.umd.js` | 205,125 | `74401d738dd3e03ee5dfb3b6841210fe2c4ead8a960c4011ca4ba0b78a9fd8f3` | MIT |
| `globe.gl-2.46.2.min.js` | [globe.gl@2.46.2](https://www.npmjs.com/package/globe.gl/v/2.46.2) | `dist/globe.gl.min.js` | 1,885,160 | `2c3e445c04d121215910a89688b96091c8a72071c122a4f830081a39b636c94c` | MIT |
| `topojson-client-3.1.0.min.js` | [topojson-client@3.1.0](https://www.npmjs.com/package/topojson-client/v/3.1.0) | `dist/topojson-client.min.js` | 7,169 | `25cd02ae486cc5063e0215a4e4cfb15de83700c87ac48bac4d57dc6aaf3ebb89` | ISC |
| `world-atlas-2.0.2-countries-110m.json` | [world-atlas@2.0.2](https://www.npmjs.com/package/world-atlas/v/2.0.2) | `countries-110m.json` | 107,761 | `2516c915867c7baf18ddec727aec46c315541a07cfb3d79a6559b05d5e94eee8` | ISC (data: Natural Earth, public domain) |
| `solana-web3.js-1.98.4.iife.min.js` | @solana/web3.js@1.98.4 | `lib/index.iife.min.js` | 463,860 | `09cdbea951b2ed0e11bcbe3aeb1ee9f035f9fb51ed212aca645475ae82688cc3` | MIT |

License texts are in `licenses/`. `globe.gl.min.js` is a bundle that also
contains its npm dependencies (three.js and three-globe — MIT; d3 modules — ISC; h3-js —
Apache-2.0; and smaller ones), each under its own license as published on npm.

How the files were checked (2026-12-05):
- each npm tarball's SHA-512 equals the registry's `dist.integrity` (all five; web3.js, vendored earlier, is byte-identical to its npm file);
- the three unpkg files are byte-identical to what unpkg served that day (SHA-256 above);
- cdnjs's `Chart.js/4.4.1/chart.umd.js` is byte-identical to the npm file. The site used
  cdnjs's `chart.umd.min.js` before (SRI `sha512-CQBWl4fJ…`), which is cdnjs's own
  re-minification of that same file with the license banner removed; the upstream build is
  used here instead (same release, banner kept).

To upgrade one: `npm pack <package>@<version>`, compare the tarball's SHA-512 with
`npm view <package>@<version> dist.integrity`, copy the file in under a new versioned name,
update the reference (`index.html` for Chart.js and web3.js, the constants at the top of
`js/globe.js` for the globe files), this table and the license file, then run
`node scripts/c2-tests/run-all.js "$PWD"` (the CSP walk and the vendor test load them).
Never point the page at a CDN again: the CSP would block it.
