// Client version strings — the ONE parser, shared by the site (window.X1Version; index.html loads
// this file before core.js) and by the bots (require('../js/version.js') in scripts/).
//
//   "v4.1.3"        leading v ignored
//   "4.2.0-rc.1"    alpha / beta / rc (also dev, pre, preview, nightly, canary, test): a pre-release,
//                   ranks below 4.2.0 and is never "latest"
//   "4.2.1-x1.1"    any other suffix, and everything after "+", is a build of the final 4.2.1
//   "unknown", ""   no version: parse() is null, ranks below everything
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.X1Version = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const RE = /^\s*v?(\d+)\.(\d+)\.(\d+)(?:-([0-9a-z.-]+))?(?:\+[0-9a-z.-]+)?(?=$|[\s(])/i;
  const PRE = /^(?:alpha|beta|rc|dev|pre|preview|nightly|canary|test)(?=$|[\d.-])/i;

  // → { major, minor, patch, pre, base } or null. `pre` is the pre-release tag or null, `base` "4.2.0".
  function parse(v) {
    const m = RE.exec(v == null ? '' : String(v));
    if (!m) return null;
    const major = +m[1], minor = +m[2], patch = +m[3];
    return { major, minor, patch, pre: m[4] && PRE.test(m[4]) ? m[4].toLowerCase() : null, base: major + '.' + minor + '.' + patch };
  }

  // "rc.2" vs "rc.10": numbers as numbers, words as words, the shorter one first (semver rule 11).
  function comparePre(a, b) {
    const x = a.match(/\d+|[a-z]+/g) || [], y = b.match(/\d+|[a-z]+/g) || [];
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if (x[i] === undefined) return -1;
      if (y[i] === undefined) return 1;
      const nx = /^\d/.test(x[i]), ny = /^\d/.test(y[i]);
      if (nx && ny) { if (+x[i] !== +y[i]) return +x[i] < +y[i] ? -1 : 1; }
      else if (nx !== ny) return nx ? -1 : 1;
      else if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
    }
    return 0;
  }

  // -1 / 0 / 1; something that is not a version ranks lowest.
  function compare(a, b) {
    const x = parse(a), y = parse(b);
    if (!x || !y) return x ? 1 : (y ? -1 : 0);
    for (const k of ['major', 'minor', 'patch']) if (x[k] !== y[k]) return x[k] < y[k] ? -1 : 1;
    if (x.pre === y.pre) return 0;
    if (!x.pre || !y.pre) return x.pre ? -1 : 1;
    return comparePre(x.pre, y.pre);
  }

  // Highest FINAL version run by at least minNodes of the given nodes, as "4.2.0"; null if none is.
  // Builds of one version ("4.2.1", "4.2.1-x1.1") are counted together.
  function latest(versions, minNodes) {
    const counts = {};
    for (const v of versions) { const p = parse(v); if (p && !p.pre) counts[p.base] = (counts[p.base] || 0) + 1; }
    return Object.keys(counts).filter(b => counts[b] >= minNodes).sort(compare).pop() || null;
  }

  return { parse, compare, latest };
});
