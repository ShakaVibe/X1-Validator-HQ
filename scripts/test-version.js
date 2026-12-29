#!/usr/bin/env node
// Test of the shared version parser (js/version.js) used by the site, the score generator and the
// Telegram bot. Run: node scripts/test-version.js
'use strict';
const assert = require('assert');
const V = require('../js/version.js');
const { cmpVer } = require('./alerts-bot.js');
let n = 0;
const eq = (got, want, msg) => { assert.deepStrictEqual(got, want, msg); n++; };

// parse
eq(V.parse('4.1.3'), { major: 4, minor: 1, patch: 3, pre: null, base: '4.1.3' });
eq(V.parse(' v4.1.3 '), V.parse('4.1.3'), 'leading v and spaces');
eq(V.parse('4.2.0-rc.1').pre, 'rc.1');
for (const p of ['alpha.0', 'beta.2', 'rc1', 'RC.1', 'dev', 'pre.1', 'nightly.20261228']) eq(!!V.parse('4.2.0-' + p).pre, true, p + ' is a pre-release');
for (const s of ['4.2.1-x1.1', '4.2.1-tachyon', '4.2.1+build.5', 'v4.2.1-x1.1+abc']) { eq(V.parse(s).pre, null, s + ' is a build of the final'); eq(V.parse(s).base, '4.2.1'); }
eq(V.parse('4.2.0-rc.1+abc').pre, 'rc.1', 'build data after a pre-release');
for (const bad of [null, undefined, '', 'unknown', '4.1', '4.1.x', '4.1.3.4', '4.1.3-<b>']) eq(V.parse(bad), null, String(bad) + ' is not a version');

// compare: strictly ascending list, checked pairwise both ways
const order = ['unknown', '2.2.18', '4.0.4', '4.1.3', '4.1.13', '4.2.0-alpha.1', '4.2.0-beta.1', '4.2.0-rc.1', '4.2.0-rc.2', '4.2.0-rc.10', '4.2.0', '4.2.1-rc.1', '4.2.1', '5.0.0'];
order.forEach((a, i) => order.forEach((b, j) => eq(V.compare(a, b), Math.sign(i - j), `${a} vs ${b}`)));
eq(V.compare('4.2.1-x1.1', '4.2.1'), 0, 'a suffixed build equals its final');
eq(V.compare('4.2.1-x1.1', '4.2.0'), 1);
eq(V.compare('v4.1.3', '4.1.3+abc'), 0);

// latest
const nodes = (o) => Object.entries(o).flatMap(([v, k]) => Array(k).fill(v));
eq(V.latest(nodes({ '4.1.3': 307, '4.2.0-rc.1': 50 }), 3), '4.1.3', 'a pre-release is never latest');
eq(V.latest(nodes({ '4.1.3': 307, '4.2.0': 2 }), 3), '4.1.3', 'two nodes are not enough');
eq(V.latest(nodes({ '4.1.3': 307, '4.2.0': 3 }), 3), '4.2.0');
eq(V.latest(nodes({ '4.1.3': 7, '4.2.1-x1.1': 300 }), 3), '4.2.1', 'a whole network on a suffixed build');
eq(V.latest(nodes({ '4.1.3': 300, '4.2.1': 2, '4.2.1-x1.1': 1 }), 3), '4.2.1', 'builds of one version count together');
eq(V.latest(nodes({ '4.2.0-rc.1': 9, unknown: 9 }), 3), null);

// the bot's wrapper: null when either side is not a version
eq(cmpVer('4.2.0-rc.1', '4.2.0'), -1); eq(cmpVer('4.2.1-x1.1', '4.2.1'), 0); eq(cmpVer('unknown', '4.1.3'), null);
console.log(`version parser: ${n} checks passed`);
