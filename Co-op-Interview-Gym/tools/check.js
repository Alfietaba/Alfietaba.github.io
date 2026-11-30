// Bank and generator checks. Run: node tools/check.js  (writes tools/gen_samples.json)
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
global.window = undefined;
require(path.join(root, 'src/bank.js'));
require(path.join(root, 'src/gens.js'));
const { TRACKS, ROLES, SOURCES, STORIES, BANK, GENS } = globalThis;
let fail = 0;
const bad = (...m) => { fail++; console.log('FAIL', ...m); };
const trackIds = new Set(TRACKS.map(t => t.id));
const ids = new Set();
const codeFiles = new Set(fs.readdirSync(path.join(root, 'src/code')).map(f => f.replace(/\.c$/, '')));
const storyIds = new Set(STORIES.map(s => s.id));
for (const q of BANK.concat(GENS.map(g => ({ id: g.id, t: 'num', tr: g.track, src: g.src })))) {
  if (ids.has(q.id)) bad('duplicate id', q.id); ids.add(q.id);
  if (!trackIds.has(q.tr)) bad('bad track', q.id, q.tr);
  (q.src || []).forEach(k => { if (!SOURCES[k]) bad('unknown source', q.id, k); });
  if (q.t === 'mc') {
    if (!Array.isArray(q.opts) || q.opts.length < 3) bad('mc needs 3+ options', q.id);
    if (!(q.a >= 0 && q.a < q.opts.length)) bad('mc answer index', q.id);
    if (!q.why) bad('mc missing why', q.id);
    if (new Set(q.opts).size !== q.opts.length) bad('duplicate options', q.id);
  }
  if (q.t === 'open' && (!q.pts || !q.model)) bad('open needs pts and model', q.id);
  if (q.t === 'code' && (!q.pts || !q.sig || !codeFiles.has(q.code))) bad('code needs pts, sig, code file', q.id, q.code);
  if (q.t === 'beh') { if (!q.tips) bad('beh needs tips', q.id); (q.stories || []).forEach(s => { if (!storyIds.has(s)) bad('unknown story', q.id, s); }); }
}
ROLES.forEach(r => r.tracks.forEach(t => { if (!trackIds.has(t)) bad('role track', r.id, t); }));
// The right option shouldn't give itself away by being the longest.
const mcs = BANK.filter(q => q.t === 'mc');
const longest = mcs.filter(q => { const L = q.opts.map(o => o.length); return L[q.a] === Math.max(...L) && L.filter(x => x === L[q.a]).length === 1; });
const share = longest.length / mcs.length;
console.log(`multiple choice: ${mcs.length}; right answer is the unique longest in ${longest.length} (${Math.round(share * 100)}%; chance is about ${Math.round(100 / 4)}%)`);
if (share > 0.35) { bad('right answer is too often the longest option:', longest.map(q => q.id).join(', ')); }
// Generators: many samples, all well-formed.
let seed = 12345;
const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const samples = {};
for (const g of GENS) {
  samples[g.id] = [];
  for (let i = 0; i < 3000; i++) {
    const x = g.make(rng);
    const txt = x.q + ' ' + x.work + ' ' + x.hint;
    if (!isFinite(x.ans)) bad(g.id, 'non-finite answer', x.q);
    if (/NaN|undefined|Infinity/.test(txt)) bad(g.id, 'broken text', txt);
    if (!x.abs && x.ans === 0 && (x.kind || g.kind) !== 'int') bad(g.id, 'zero answer with relative tolerance', x.q);
    if ((x.kind || g.kind) === 'int' && !Number.isInteger(x.ans)) bad(g.id, 'int answer not integer');
    // a 3-sig-fig rounding of the answer must grade as right
    if ((x.kind || g.kind) !== 'int') { const r = Number(x.ans.toPrecision(3)); const tol = Math.max(x.abs || 0, (x.tol || 0.02) * Math.abs(x.ans)); if (Math.abs(r - x.ans) > tol) bad(g.id, '3 s.f. answer would be marked wrong', x.ans); }
    if (i < 400) samples[g.id].push({ p: x.p, ans: x.ans });
  }
}
fs.writeFileSync(path.join(__dirname, 'gen_samples.json'), JSON.stringify(samples));
console.log(`items: ${ids.size} (${BANK.length} written + ${GENS.length} generators), sampled 3000 each`);
console.log(fail ? `${fail} problem(s)` : 'all bank and generator checks pass');
process.exit(fail ? 1 : 0);
