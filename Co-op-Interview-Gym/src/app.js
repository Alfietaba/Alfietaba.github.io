{
/* ============ helpers ============ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmtDate = d => MON[d.getMonth()] + ' ' + d.getDate();
const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + pad(s % 60); };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pickOne = a => a[Math.floor(Math.random() * a.length)];
const HOUR = 3600e3, DAY = 24 * HOUR;
const INTERVALS = [8 * HOUR, DAY, 2 * DAY, 4 * DAY];
const DAILY_GOAL = 10;
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }

/* ============ data ============ */
const TRACK = Object.fromEntries(TRACKS.map(t => [t.id, t]));
const TYPE_NAME = { mc: 'Multiple choice', num: 'Calculate', open: 'Explain out loud', code: 'Write the code', beh: 'Behavioural' };
const TYPE_SECS = { mc: 45, num: 90, open: 120, code: 600, beh: 120 };
const ITEMS = BANK.concat(GENS.map(g => ({ id: g.id, t: 'num', tr: g.track, title: g.title, src: g.src, gen: g })));
const BY_ID = Object.fromEntries(ITEMS.map(i => [i.id, i]));
const STORY_BY_ID = () => Object.fromEntries(allStories().map(s => [s.id, s]));

/* ============ state ============ */
const KEY = 'cig.v1';
const defaults = () => ({ v: 1, role: 'gen', off: [], popOnly: false, qs: {}, log: {}, snap: {}, mocks: [], stories: {}, extra: [], ai: { model: 'claude-sonnet-5-5', preferKey: false } });
function load() {
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && j.v === 1) { const d = defaults(); return Object.assign(d, j, { ai: Object.assign(d.ai, j.ai || {}) }); } } catch (e) { /* storage blocked */ }
  return defaults();
}
let S = load();
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage blocked */ } }
const qst = id => S.qs[id] || { s: 0, n: 0, c: 0, due: 0, last: 0 };
const isMastered = id => qst(id).s >= 4;
const masteredCount = () => ITEMS.filter(i => isMastered(i.id)).length;
const allStories = () => STORIES.concat(S.extra || []);

const session = { count: 0, requeue: [], right: 0, done: 0, lastId: null, lastWasRequeue: false };

function record(item, result, hinted) {
  const now = Date.now();
  const q = S.qs[item.id] || (S.qs[item.id] = { s: 0, n: 0, c: 0, due: 0, last: 0 });
  q.n++; q.last = now;
  if (result === 'ok') {
    q.c++;
    if (!hinted) q.s++;
    q.due = now + INTERVALS[Math.min(Math.max(q.s, 1), 4) - 1];
  } else {
    q.s = 0; q.due = now + 20 * 60e3; /* back within this session via the requeue, then on the schedule */
    session.requeue.push({ id: item.id, at: session.count + (result === 'shaky' ? 5 : 3) });
  }
  const d = dayKey();
  const L = S.log[d] || (S.log[d] = { n: 0, c: 0, tr: {} });
  L.n++; if (result === 'ok') L.c++;
  const t = L.tr[item.tr] || (L.tr[item.tr] = [0, 0]);
  t[0]++; if (result === 'ok') t[1]++;
  S.snap[d] = masteredCount();
  session.done++; if (result === 'ok') session.right++;
  save();
}

/* ============ selection ============ */
const activeTracks = () => { const r = ROLES.find(x => x.id === S.role) || ROLES[0]; return r.tracks.filter(t => !S.off.includes(t)); };
function pool() {
  const tr = activeTracks();
  return ITEMS.filter(i => tr.includes(i.tr) && (!S.popOnly || (i.src && i.src.length)));
}
function pickNext() {
  session.count++;
  const P = pool();
  if (!P.length) return null;
  const ok = i => P.length < 2 || i.id !== session.lastId;
  /* Misses come back a few questions later, but never two in a row, so new material keeps flowing. */
  const rq = session.lastWasRequeue ? -1 : session.requeue.findIndex(r => r.at <= session.count && BY_ID[r.id] && P.includes(BY_ID[r.id]) && r.id !== session.lastId);
  session.lastWasRequeue = rq >= 0;
  if (rq >= 0) return BY_ID[session.requeue.splice(rq, 1)[0].id];
  const now = Date.now();
  const due = P.filter(i => { const q = qst(i.id); return q.n > 0 && q.s < 4 && q.due <= now && ok(i); }).sort((a, b) => qst(a.id).due - qst(b.id).due);
  if (due.length) return due[0];
  const fresh = P.filter(i => qst(i.id).n === 0 && ok(i));
  if (fresh.length) return pickOne(fresh);
  const learning = P.filter(i => qst(i.id).s < 4 && ok(i)).sort((a, b) => qst(a.id).s - qst(b.id).s || qst(a.id).last - qst(b.id).last);
  if (learning.length) return learning[0];
  return P.filter(ok).sort((a, b) => qst(a.id).last - qst(b.id).last)[0] || P[0];
}

/* ============ numbers ============ */
function parseAnswer(str, kind) {
  let s = String(str).trim().replace(/[\s,]/g, '').replace(/−/g, '-');
  if (!s) return NaN;
  if (/^[-+]?0x[0-9a-f]+$/i.test(s)) { const neg = s[0] === '-'; return (neg ? -1 : 1) * parseInt(s.replace(/^[-+]?0x/i, ''), 16); }
  if (/^[-+]?0b[01]+$/i.test(s)) { const neg = s[0] === '-'; return (neg ? -1 : 1) * parseInt(s.replace(/^[-+]?0b/i, ''), 2); }
  const m = s.match(/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i);
  if (!m) return NaN;
  const v = Number(m[0]);
  return kind === 'int' && !Number.isInteger(v) ? NaN : v;
}
function gradeNum(inst, val) {
  if (inst.kind === 'int') return val === inst.ans;
  const tol = Math.max(inst.abs || 0, (inst.tol || 0.02) * Math.abs(inst.ans));
  return Math.abs(val - inst.ans) <= tol;
}

/* ============ AI review ============ */
const AI = { sample: null, checked: false };
const KEYSTORE = 'cig.key';
let memKey = '';
function getKey() { try { return memKey || sessionStorage.getItem(KEYSTORE) || localStorage.getItem(KEYSTORE) || ''; } catch (e) { return memKey; } }
function setKey(k, remember) {
  memKey = k;
  try { localStorage.removeItem(KEYSTORE); sessionStorage.removeItem(KEYSTORE); if (k) (remember ? localStorage : sessionStorage).setItem(KEYSTORE, k); } catch (e) { /* storage blocked */ }
}
const aiMode = () => (AI.sample && !(S.ai.preferKey && getKey())) ? 'claude' : getKey() ? 'key' : 'off';
function updatePill() {
  const m = aiMode(), p = $('#aipill');
  p.classList.toggle('on', m !== 'off');
  p.querySelector('span').textContent = m === 'claude' ? 'AI review: your Claude' : m === 'key' ? 'AI review: your API key' : 'AI review: set up';
}
async function initAI() {
  for (let i = 0; i < 12 && !(window.claude && window.claude.use); i++) await new Promise(r => setTimeout(r, 250));
  try { if (window.claude && window.claude.use) AI.sample = await window.claude.use('sample'); } catch (e) { AI.sample = null; }
  AI.checked = true;
  updatePill();
}
async function callAI(prompt) {
  const m = aiMode();
  if (m === 'claude') {
    const r = await AI.sample(prompt, { modelTier: 'default' });
    return r.text;
  }
  if (m === 'key') {
    let res;
    try {
      res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': getKey(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: S.ai.model, max_tokens: 4000, messages: [{ role: 'user', content: prompt }] })
      });
    } catch (e) { throw { code: 'network', message: 'Could not reach api.anthropic.com. If this page is open inside Claude, outside requests are blocked there; open the GitHub Pages version instead.' }; }
    let j = {};
    try { j = await res.json(); } catch (e) { /* not JSON */ }
    if (!res.ok) throw { code: 'api', message: (j.error && j.error.message) || ('HTTP ' + res.status) };
    return (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  }
  throw { code: 'off', message: 'AI review is not set up.' };
}
function reviewPrompt(item, answer, kind) {
  const role = (ROLES.find(r => r.id === S.role) || ROLES[0]).name;
  const lines = [
    'You are an engineer interviewing a first-year University of Waterloo Mechatronics Engineering student for a first co-op (internship) in ' + role + '.',
    'Review the candidate\'s answer to one interview question. Be honest and specific, like a fair interviewer giving feedback afterwards. Do not flatter. Judge what they said, not how polished the wording is: notes may be bullet points.',
    kind === 'code' ? 'This is a coding question in C. Check correctness, edge cases and complexity. Do NOT write out a full corrected program: point to the specific lines or ideas to fix.' :
    kind === 'beh' ? 'This is a behavioural question. Check STAR structure (situation, task, action, result), whether actions are clearly theirs ("I" not just "we"), specificity, and whether the result is concrete or measured.' :
    'This is a technical question. Check whether the explanation is correct, complete and well reasoned for a first-year co-op candidate.',
    '', 'QUESTION:', item.q
  ];
  if (item.pts) lines.push('', 'WHAT A STRONG ANSWER COVERS (rubric):', ...item.pts.map((p, i) => (i + 1) + '. ' + p));
  if (item.tips) lines.push('', 'WHAT INTERVIEWERS LISTEN FOR:', ...item.tips.map(t => '- ' + t));
  if (item.model) lines.push('', 'REFERENCE ANSWER (for you, not to copy into feedback):', item.model);
  lines.push('', 'CANDIDATE\'S ANSWER:', answer.trim(), '',
    'Reply with ONLY a JSON object, no markdown fences, in this shape:',
    '{"score": <integer 0-10>, "points": [{"point": "<short rubric item>", "status": "got" | "part" | "miss", "note": "<one short sentence>"}], "strengths": ["<short>"], "fix_first": "<the single most important thing to fix, one or two sentences>", "sharper": "<one sentence they could say instead, in their own voice and words>", "follow_up": "<the follow-up question you would ask next>"}',
    'Keep every string short. Use 3 to 6 points.');
  return lines.join('\n');
}
function parseAIJSON(text) {
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(text.slice(a, b + 1)); } catch (e) { return null; }
}
function renderAI(box, data, rawText) {
  if (!data) { box.innerHTML = '<h4>AI feedback</h4><p class="explain"></p>'; box.querySelector('p').textContent = rawText; return; }
  const tag = { got: ['got', 'Got it'], part: ['part', 'Partly'], miss: ['miss', 'Missing'] };
  box.innerHTML = `<h4>AI feedback <span class="score">${esc(data.score)}/10</span></h4>
    ${Array.isArray(data.points) && data.points.length ? `<ul>${data.points.map(p => { const t = tag[p.status] || tag.part; return `<li><span class="tag ${t[0]}">${t[1]}</span><b>${esc(p.point)}</b>${p.note ? ' · <span class="soft">' + esc(p.note) + '</span>' : ''}</li>`; }).join('')}</ul>` : ''}
    ${Array.isArray(data.strengths) && data.strengths.length ? `<div><h4 style="margin-bottom:6px">What worked</h4><ul>${data.strengths.map(s => `<li class="soft">${esc(s)}</li>`).join('')}</ul></div>` : ''}
    ${data.fix_first ? `<div><h4 style="margin-bottom:6px">Fix this first</h4><p>${esc(data.fix_first)}</p></div>` : ''}
    ${data.sharper ? `<div><h4 style="margin-bottom:6px">Try saying</h4><p class="better">${esc(data.sharper)}</p></div>` : ''}
    ${data.follow_up ? `<div><h4 style="margin-bottom:6px">They'd likely ask next</h4><p class="soft">${esc(data.follow_up)}</p></div>` : ''}`;
}
function aiButton(getAnswer, item, kind) {
  const wrap = document.createElement('div');
  wrap.className = 'aiwrap';
  const draw = () => {
    const m = aiMode();
    if (m === 'off') { wrap.innerHTML = `<div class="row"><button class="btn sm ghost" type="button" data-setup>Set up AI feedback</button><span class="dim">Uses your own Claude account or API key.</span></div>`; return; }
    wrap.innerHTML = `<div class="row"><button class="btn sm" type="button" data-go>Get AI feedback</button><span class="dim">${m === 'claude' ? 'Runs on your Claude account' : 'Runs on your API key (' + esc(S.ai.model) + ')'}</span></div>`;
  };
  draw();
  wrap.addEventListener('redraw', () => { if (!wrap.querySelector('.ai')) draw(); });
  wrap.addEventListener('click', async e => {
    if (e.target.closest('[data-setup]')) { openAIDialog(draw); return; }
    if (!e.target.closest('[data-go]')) return;
    const ans = getAnswer();
    if (!ans || ans.trim().length < 15) { toast('Write your answer (or notes) first, then ask for feedback'); return; }
    wrap.innerHTML = '<div class="ai"><h4><span class="spin"></span>Reading your answer…</h4></div>';
    const box = wrap.firstChild;
    try {
      const text = await callAI(reviewPrompt(item, ans, kind));
      renderAI(box, parseAIJSON(text), text);
      const again = document.createElement('div'); again.className = 'row'; again.innerHTML = '<button class="btn sm ghost" type="button" data-go>Review again</button>';
      wrap.appendChild(again);
    } catch (err) {
      const msg = err && err.code === 'not_granted' ? 'Claude access was not granted for this page.' : err && err.code === 'rate_limited' ? 'Rate limited. Wait a minute and try again.' : (err && err.message) || 'Something went wrong.';
      box.innerHTML = '<h4>AI feedback unavailable</h4><p class="soft"></p><div class="row"><button class="btn sm ghost" type="button" data-go>Try again</button><button class="btn sm ghost" type="button" data-setup>AI settings</button></div>';
      box.querySelector('p').textContent = msg;
    }
  });
  return wrap;
}

function openAIDialog(after) {
  const dlg = $('#dlg'), m = aiMode(), inClaude = !!AI.sample;
  dlg.innerHTML = `
    <div class="row"><h2 id="dlg-title">AI feedback</h2><button class="btn sm ghost x" type="button" data-close>Close</button></div>
    <p class="soft">After you answer, AI can mark you against the rubric, point to the first thing to fix and ask the follow-up an interviewer would. It never runs on anyone else's account: you bring your own.</p>
    ${inClaude ? `<div class="note"><b>You're inside Claude.</b> Reviews run on your own Claude account, so there's nothing to set up. The first review asks for permission.</div>` : ''}
    <div>
      <label class="lbl" for="k-in">${inClaude ? 'Or use an Anthropic API key instead' : 'Your Anthropic API key'}</label>
      <input class="input" id="k-in" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" value="${getKey() ? '••••••••••••' : ''}">
    </div>
    <div>
      <label class="lbl" for="k-model">Model</label>
      <select class="input" id="k-model">
        <option value="claude-sonnet-5-5">Claude Sonnet 5.5 (balanced)</option>
        <option value="claude-haiku-5-5">Claude Haiku 5.5 (fastest, cheapest)</option>
        <option value="claude-opus-5-5">Claude Opus 5.5 (most thorough)</option>
      </select>
    </div>
    <label class="switch"><span>Remember the key on this device</span><input type="checkbox" id="k-rem" ${(() => { try { return localStorage.getItem(KEYSTORE) ? 'checked' : ''; } catch (e) { return ''; } })()}></label>
    ${inClaude ? `<label class="switch"><span>Use the API key even inside Claude</span><input type="checkbox" id="k-pref" ${S.ai.preferKey ? 'checked' : ''}></label>` : ''}
    <div class="note">Your key goes from your browser straight to api.anthropic.com. This site is static (GitHub Pages) and never sees it. Anyone with access to this browser could read a remembered key, so use one with a spending limit. Get a key at <a href="https://platform.claude.com/" target="_blank" rel="noopener">platform.claude.com</a>.</div>
    <div class="row"><button class="btn primary" type="button" data-save>Save</button>${getKey() ? '<button class="btn danger" type="button" data-del>Remove key</button>' : ''}<span class="dim" id="k-status">${m === 'off' ? 'Not set up' : m === 'claude' ? 'Using your Claude account' : 'Using your API key'}</span></div>`;
  $('#k-model', dlg).value = S.ai.model;
  $('#scrim').hidden = false;
  $('#k-in', dlg).focus();
  dlg.onclick = e => {
    if (e.target.closest('[data-close]')) closeDialog();
    if (e.target.closest('[data-del]')) { setKey('', false); updatePill(); after && after(); closeDialog(); toast('Key removed'); }
    if (e.target.closest('[data-save]')) {
      const v = $('#k-in', dlg).value.trim();
      S.ai.model = $('#k-model', dlg).value;
      const pref = $('#k-pref', dlg); if (pref) S.ai.preferKey = pref.checked;
      if (v && !/^•+$/.test(v)) setKey(v, $('#k-rem', dlg).checked);
      else if (getKey()) setKey(getKey(), $('#k-rem', dlg).checked);
      save(); updatePill(); after && after(); closeDialog();
      toast(aiMode() === 'off' ? 'AI feedback is off' : 'AI feedback is on');
    }
  };
}
function closeDialog() { $('#scrim').hidden = true; }
$('#scrim').addEventListener('click', e => { if (e.target.id === 'scrim') closeDialog(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#scrim').hidden) closeDialog(); });
$('#aipill').addEventListener('click', () => openAIDialog(refreshAIBoxes));
function refreshAIBoxes() { $$('.aiwrap').forEach(w => w.dispatchEvent(new Event('redraw'))); const st = $('#ai-state'); if (st) st.textContent = { off: 'Not set up', claude: 'Using your Claude account', key: 'Using your API key' }[aiMode()]; }

/* ============ shared bits ============ */
const ICON_MIC = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const srcChip = item => item.src && item.src.length ? `<a class="chip pop" href="#about" title="${esc(item.src.map(k => SOURCES[k] ? SOURCES[k].name : k).join(' · '))}">Reported in interviews</a>` : '';
function sbar(n, l, m) {
  const t = n + l + m || 1;
  return `<div class="sbar" aria-hidden="true">${m ? `<i style="flex:${m / t};background:var(--s-done)"></i>` : ''}${l ? `<i style="flex:${l / t};background:var(--s-learn)"></i>` : ''}${n ? `<i style="flex:${n / t};background:var(--s-new)"></i>` : ''}</div>`;
}
function countStates(items) {
  let n = 0, l = 0, m = 0;
  items.forEach(i => { const q = qst(i.id); if (q.s >= 4) m++; else if (q.n > 0) l++; else n++; });
  return { n, l, m };
}
function instanceFor(item) {
  if (item.t === 'num') { const x = item.gen.make(Math.random); x.kind = x.kind || item.gen.kind || 'num'; return x; }
  if (item.t === 'mc') return { order: shuffle(item.opts.map((o, i) => i)) };
  return {};
}
function pointsHTML(item, prefix) {
  return `<ul class="pts">${item.pts.map((p, i) => `<li><label><input type="checkbox" data-pt="${i}" aria-label="Covered: ${esc(p)}"><span>${esc(p)}</span></label></li>`).join('')}</ul>`;
}
function rateHTML(sel) {
  return `<div class="rate" role="group" aria-label="How did it go?">
    <button type="button" data-rate="ok" class="${sel === 'ok' ? 'sel' : ''}">Got it<small>Said it clearly</small></button>
    <button type="button" data-rate="shaky" class="${sel === 'shaky' ? 'sel' : ''}">Shaky<small>Some of it</small></button>
    <button type="button" data-rate="miss" class="${sel === 'miss' ? 'sel' : ''}">Missed<small>Need to learn it</small></button></div>`;
}
function codeBlock(src) {
  return `<div class="copyrow"><h4>Model solution (compiled and tested)</h4><button class="btn sm ghost" type="button" data-copy>Copy</button></div><pre class="code"><code>${esc(src)}</code></pre>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  const code = b.closest('.block, .review-part, .qbody').querySelector('pre.code');
  if (!code) return;
  navigator.clipboard.writeText(code.textContent).then(() => toast('Copied'), () => toast('Copy blocked here; select the code instead'));
});

/* ============ practice ============ */
let cur = null;
const T = { p: null, m: null };
function renderPracticeShell() {
  const v = $('#v-practice');
  v.innerHTML = `<div class="practice"><div><article class="card qcard" id="qcard" aria-live="polite"></article></div><aside class="rail" id="rail"></aside></div>`;
  renderRail();
}
function renderRail() {
  const rail = $('#rail'); if (!rail) return;
  const today = (S.log[dayKey()] || { n: 0, c: 0 });
  const pct = Math.min(1, today.n / DAILY_GOAL), C = 2 * Math.PI * 34;
  const due = pool().filter(i => { const q = qst(i.id); return q.n > 0 && q.s < 4 && q.due <= Date.now(); }).length;
  const role = ROLES.find(r => r.id === S.role) || ROLES[0];
  rail.innerHTML = `
    <div class="card panel today">
      <svg class="ring" viewBox="0 0 84 84" role="img" aria-label="${today.n} of ${DAILY_GOAL} questions today">
        <circle cx="42" cy="42" r="34" fill="none" stroke="#2a2a2d" stroke-width="9"/>
        ${pct > 0 ? `<circle cx="42" cy="42" r="34" fill="none" stroke="#c6f432" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C * pct} ${C}" transform="rotate(-90 42 42)"/>` : ''}
        <text x="42" y="47" text-anchor="middle" fill="#f1f1ec" font-family="Syne,sans-serif" font-weight="800" font-size="18">${today.n}</text>
      </svg>
      <div><div class="big">${today.n >= DAILY_GOAL ? 'Goal done' : (DAILY_GOAL - today.n) + ' to go'}</div><p class="dim" style="margin-top:6px">Today's goal is ${DAILY_GOAL} questions. ${today.n ? Math.round(today.c / today.n * 100) + '% right so far.' : ''} ${due ? due + ' due for review.' : ''}</p></div>
    </div>
    <div class="card panel">
      <h3>The co-op I'm aiming for</h3>
      <div class="roles" role="radiogroup" aria-label="Target role">
        ${ROLES.map(r => `<button class="role" type="button" role="radio" aria-checked="${r.id === S.role}" data-role="${r.id}"><span class="dot"></span>${esc(r.name)}</button>`).join('')}
      </div>
    </div>
    <div class="card panel">
      <h3>Topics</h3>
      <div class="tracks">
        ${role.tracks.map(t => { const items = ITEMS.filter(i => i.tr === t), c = countStates(items); return `<button class="trow" type="button" data-track="${t}" aria-pressed="${!S.off.includes(t)}"><span class="nm">${esc(TRACK[t].name)}</span><span class="ct">${c.m}/${items.length}</span>${sbar(c.n, c.l, c.m)}</button>`; }).join('')}
      </div>
      <div class="legend" style="margin-top:12px"><span><i style="background:var(--s-done)"></i>Mastered</span><span><i style="background:var(--s-learn)"></i>Learning</span><span><i style="background:var(--s-new)"></i>Not tried</span></div>
      <label class="switch" style="margin-top:8px"><span>Only questions reported in real interviews</span><input type="checkbox" id="poponly" ${S.popOnly ? 'checked' : ''}></label>
      <p class="dim">Tap a topic to leave it out. Mastered means 4 right in a row; one miss resets it.</p>
    </div>`;
}
document.addEventListener('click', e => {
  const r = e.target.closest('[data-role]');
  if (r) { S.role = r.dataset.role; S.off = []; save(); renderRail(); if (cur && !cur.answered && !pool().includes(cur.item)) nextQuestion(); return; }
  const t = e.target.closest('[data-track]');
  if (t) {
    const id = t.dataset.track;
    if (S.off.includes(id)) S.off = S.off.filter(x => x !== id);
    else if (activeTracks().length > 1) S.off.push(id);
    else { toast('Keep at least one topic on'); return; }
    save(); renderRail(); if (cur && !cur.answered && !pool().includes(cur.item)) nextQuestion();
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'poponly') { S.popOnly = e.target.checked; save(); renderRail(); if (cur && !cur.answered && !pool().includes(cur.item)) nextQuestion(); }
});

function startTimer(slot, target, onTick) {
  clearInterval(T[slot]);
  const t0 = Date.now();
  const f = () => onTick((Date.now() - t0) / 1000, target);
  f(); T[slot] = setInterval(f, 1000);
  return t0;
}
function cardTimer(card) {
  return (el, target) => {
    const tm = $('.timer', card), bar = $('.tbar', card);
    if (!tm) return;
    tm.textContent = mmss(el) + ' / ' + mmss(target);
    const over = el > target;
    tm.classList.toggle('over', over); bar.classList.toggle('over', over);
    bar.firstChild.style.width = Math.min(100, el / target * 100) + '%';
  };
}

function nextQuestion(forceItem) {
  const item = forceItem || pickNext();
  const card = $('#qcard');
  if (!item) { card.innerHTML = '<div class="qbody"><p class="qtext">No questions match these filters.</p><p class="soft">Turn a topic back on, or switch off "Only questions reported in real interviews".</p></div>'; return; }
  session.lastId = item.id;
  cur = { item, inst: instanceFor(item), answered: false, hinted: false, rating: null };
  showCard(card, cur, false);
}
function showCard(card, c, mock) {
  const { item, inst } = c;
  const target = item.secs || TYPE_SECS[item.t];
  const qtext = item.t === 'num' ? inst.q : item.q;
  const st = qst(item.id);
  const streak = st.s >= 4 ? 'Mastered' : st.n ? 'Streak ' + st.s + '/4' : 'New';
  card.classList.remove('enter'); void card.offsetWidth; card.classList.add('enter');
  card.innerHTML = `
    <div class="tbar"><i></i></div>
    <div class="qhead"><span class="qtype">${TYPE_NAME[item.t]}${item.t === 'num' ? ' · ' + esc(item.title) : ''}</span><span class="qtrack">${esc(TRACK[item.tr].name)}</span>${mock ? '' : `<span class="chip">${streak}</span>`}${srcChip(item)}<span class="timer" aria-label="Time"></span></div>
    <div class="qbody"><p class="qtext">${esc(qtext)}</p><div class="qin"></div><div class="qafter"></div></div>
    <div class="qfoot"></div>`;
  const qin = $('.qin', card), foot = $('.qfoot', card);
  if (!mock) c.t0 = startTimer('p', target, cardTimer(card));

  if (item.t === 'mc') {
    qin.innerHTML = `<div class="opts">${inst.order.map((oi, k) => `<button class="opt" type="button" data-oi="${oi}"><span class="k">${k + 1}</span><span>${esc(item.opts[oi])}</span></button>`).join('')}</div>`;
    foot.innerHTML = `<span class="dim">Pick one. Keys 1 to ${item.opts.length} work too.</span><span class="spacer"></span>${mock ? '' : '<button class="btn ghost" type="button" data-skip>Skip</button>'}`;
  } else if (item.t === 'num') {
    qin.innerHTML = `<div class="numrow"><input class="input" id="numin" inputmode="decimal" autocomplete="off" aria-label="Your answer${inst.unit ? ' in ' + esc(inst.unit) : ''}" placeholder="${inst.kind === 'int' ? '0x00' : '0.00'}">${inst.unit ? `<span class="unit">${esc(inst.unit)}</span>` : ''}</div><p class="dim">${inst.kind === 'int' ? 'Exact answer.' : 'Within 2% counts. Write 5E6 for 5 × 10⁶.'}</p>`;
    foot.innerHTML = mock ? '' : `<button class="btn primary" type="button" data-check>Check<span class="kbd">Enter</span></button><button class="btn ghost" type="button" data-hint>Show the formula</button><span class="spacer"></span><button class="btn ghost" type="button" data-skip>Skip</button>`;
    setTimeout(() => { const i = $('#numin'); i && i.focus({ preventScroll: true }); }, 50);
  } else if (item.t === 'open') {
    qin.innerHTML = `<div class="say">${ICON_MIC}<span>Answer out loud, as if the interviewer is across the table. Jot notes here if it helps; AI feedback reads them.</span></div><textarea class="input" id="notes" placeholder="Your answer or notes"></textarea>`;
    foot.innerHTML = mock ? '' : `<button class="btn primary" type="button" data-reveal>Show what a strong answer covers</button><button class="btn ghost" type="button" data-nudge>Nudge</button><span class="spacer"></span><button class="btn ghost" type="button" data-skip>Skip</button>`;
  } else if (item.t === 'code') {
    qin.innerHTML = `<div class="say">${ICON_MIC}<span>Talk through your approach before you write, the way you would on a whiteboard. Then write it in C.</span></div><textarea class="input code" id="notes" spellcheck="false" aria-label="Your code">${esc(item.sig)}</textarea>`;
    foot.innerHTML = mock ? '' : `<button class="btn primary" type="button" data-reveal>Mark it</button><span class="spacer"></span><button class="btn ghost" type="button" data-skip>Skip</button>`;
  } else if (item.t === 'beh') {
    const sb = STORY_BY_ID();
    const fits = (item.stories || []).filter(id => sb[id]);
    qin.innerHTML = `<div class="say">${ICON_MIC}<span>Say it out loud in about ${mmss(target)}. Situation, task, what <em>you</em> did, result.</span></div>
      ${fits.length ? `<div><label class="lbl">Stories that fit</label><div class="fits">${fits.map(id => `<button class="chip" type="button" data-story="${id}" aria-pressed="false">${esc(sb[id].title)}</button>`).join('')}</div><div class="storypeek"></div></div>` : ''}
      <textarea class="input" id="notes" placeholder="STAR notes (optional)"></textarea>`;
    foot.innerHTML = mock ? '' : `<button class="btn primary" type="button" data-reveal>Show what they listen for</button><span class="spacer"></span><button class="btn ghost" type="button" data-skip>Skip</button>`;
  }
}

function revealSelfGraded(card, c, mock) {
  const { item } = c;
  const after = $('.qafter', card);
  const notesEl = $('#notes', card);
  let html = '<div class="block">';
  if (item.t === 'open') {
    html += `<h4>Tick what you covered</h4>${pointsHTML(item)}<details><summary class="dim" style="cursor:pointer;min-height:36px;display:flex;align-items:center">Example answer</summary><p class="explain" style="margin-top:8px">${esc(item.model)}</p></details>${item.fu ? `<h4>Likely follow-up</h4><p class="fu">${esc(item.fu)}</p>` : ''}`;
  } else if (item.t === 'code') {
    html += `<h4>Rubric: tick what your code does</h4>${pointsHTML(item)}${codeBlock(CODE[item.code] || '')}`;
  } else if (item.t === 'beh') {
    html += `<h4>What interviewers listen for</h4><ul class="pts">${item.tips.map(t => `<li><label style="cursor:default"><span>${esc(t)}</span></label></li>`).join('')}</ul>`;
  }
  html += '</div>';
  after.innerHTML = html;
  const kind = item.t === 'code' ? 'code' : item.t === 'beh' ? 'beh' : 'open';
  after.firstChild.appendChild(aiButton(() => notesEl ? notesEl.value : '', item, kind));
  if (!mock) {
    const rateWrap = document.createElement('div');
    rateWrap.innerHTML = `<h4 style="margin:6px 0 10px">How did it go?</h4>${rateHTML()}`;
    after.firstChild.appendChild(rateWrap);
    $('.qfoot', card).innerHTML = `<span class="dim">Rate yourself honestly: "Shaky" brings it back sooner.</span><span class="spacer"></span><button class="btn primary" type="button" data-next disabled>Next question<span class="kbd">N</span></button>`;
  }
}

document.addEventListener('click', e => {
  const card = e.target.closest('#qcard');
  if (!card || !cur) return;
  const { item, inst } = cur;
  const foot = $('.qfoot', card), after = $('.qafter', card);
  if (e.target.closest('[data-skip]')) { session.requeue.push({ id: item.id, at: session.count + 6 }); nextQuestion(); return; }
  if (e.target.closest('[data-next]')) { nextQuestion(); renderRail(); return; }
  const opt = e.target.closest('[data-oi]');
  if (opt && item.t === 'mc' && !cur.answered) {
    cur.answered = true; clearInterval(T.p);
    const oi = Number(opt.dataset.oi), ok = oi === item.a;
    $$('.opt', card).forEach(b => { b.disabled = true; const i = Number(b.dataset.oi); if (i === item.a) b.classList.add('right'); else if (i === oi) b.classList.add('wrong'); });
    after.innerHTML = `<div class="verdict ${ok ? 'ok' : 'no'}"><span class="ic">${ok ? '✓' : '!'}</span><div><b>${ok ? 'Right.' : 'Not this time.'}</b><span class="explain">${esc(item.why)}</span></div></div>`;
    record(item, ok ? 'ok' : 'miss');
    foot.innerHTML = `<span class="dim">${ok ? '' : 'It comes back in a few questions.'}</span><span class="spacer"></span><button class="btn primary" type="button" data-next>Next question<span class="kbd">N</span></button>`;
    $('[data-next]', foot).focus({ preventScroll: true });
    return;
  }
  if (e.target.closest('[data-hint]') && item.t === 'num') {
    cur.hinted = true;
    const h = document.createElement('p'); h.className = 'dim'; h.textContent = 'Formula: ' + inst.hint + '. (Using the hint means a right answer won\'t count toward mastery.)';
    $('.qin', card).appendChild(h); e.target.closest('[data-hint]').remove();
    return;
  }
  if (e.target.closest('[data-check]') && item.t === 'num' && !cur.answered) { checkNum(card); return; }
  if (e.target.closest('[data-nudge]')) {
    const n = document.createElement('p'); n.className = 'fu'; n.textContent = 'Start with: ' + item.pts[0];
    $('.qin', card).appendChild(n); e.target.closest('[data-nudge]').remove();
    return;
  }
  if (e.target.closest('[data-reveal]') && !cur.answered) { cur.answered = true; clearInterval(T.p); revealSelfGraded(card, cur, false); return; }
  const rb = e.target.closest('[data-rate]');
  if (rb && cur.answered && !cur.rated) {
    cur.rated = true;
    $$('[data-rate]', card).forEach(b => b.classList.toggle('sel', b === rb));
    $$('[data-rate]', card).forEach(b => { b.disabled = true; });
    record(item, rb.dataset.rate);
    const nb = $('[data-next]', card); if (nb) { nb.disabled = false; nb.focus({ preventScroll: true }); }
    return;
  }
});
document.addEventListener('click', e => {
  const sp = e.target.closest('[data-story]');
  const card = sp && sp.closest('.qcard');
  if (sp && card) {
    const sb = STORY_BY_ID()[sp.dataset.story], on = sp.getAttribute('aria-pressed') !== 'true';
    $$('[data-story]', card).forEach(b => b.setAttribute('aria-pressed', 'false'));
    const peek = $('.storypeek', card);
    if (on) {
      sp.setAttribute('aria-pressed', 'true');
      const w = S.stories[sb.id] || {};
      const star = ['s', 't', 'a', 'r'].filter(k => w[k]).map(k => `<p><b>${{ s: 'Situation', t: 'Task', a: 'Action', r: 'Result' }[k]}:</b> ${esc(w[k])}</p>`).join('');
      peek.innerHTML = `<div class="notes" style="margin-top:10px;font-size:14px;color:var(--muted);background:var(--panel2);border-radius:12px;padding:12px 14px">${star || esc(sb.notes) + '<p class="dim" style="margin-top:8px">Write this one up in your own words under My stories.</p>'}</div>`;
    } else peek.innerHTML = '';
  }
});
function checkNum(card) {
  const { item, inst } = cur;
  const inp = $('#numin', card), val = parseAnswer(inp.value, inst.kind);
  if (Number.isNaN(val)) { toast(inst.kind === 'int' ? 'Enter a whole number (hex like 0x2A is fine)' : 'Enter a number, like 4.7 or 5E6'); inp.focus(); return; }
  cur.answered = true; clearInterval(T.p); inp.disabled = true;
  const ok = gradeNum(inst, val);
  const shown = inst.kind === 'int' ? (inst.ans < 0 ? String(inst.ans) : `0x${inst.ans.toString(16).toUpperCase().padStart(2, '0')} (${inst.ans})`) : fmtSig(inst.ans, 4) + (inst.unit ? ' ' + inst.unit : '');
  $('.qafter', card).innerHTML = `<div class="verdict ${ok ? 'ok' : 'no'}"><span class="ic">${ok ? '✓' : '!'}</span><div><b>${ok ? 'Right.' : 'The answer is ' + esc(shown) + '.'}</b><span class="explain">${esc(inst.work)}</span></div></div>`;
  record(item, ok ? 'ok' : 'miss', cur.hinted);
  $('.qfoot', card).innerHTML = `<span class="dim">${ok ? (cur.hinted ? 'Right, with the hint. Try the next one without it.' : 'New numbers next time.') : 'You\'ll get a fresh version of this in a few questions.'}</span><span class="spacer"></span><button class="btn primary" type="button" data-next>Next question<span class="kbd">N</span></button>`;
  $('[data-next]', card).focus({ preventScroll: true });
}
document.addEventListener('keydown', e => {
  if (!$('#scrim').hidden) return;
  if (location.hash && location.hash !== '#practice') return;
  const card = $('#qcard'); if (!card || !cur) return;
  const inField = /^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement.tagName);
  if (e.key === 'Enter' && document.activeElement.id === 'numin' && !cur.answered) { e.preventDefault(); checkNum(card); return; }
  if (inField) return;
  if (cur.item.t === 'mc' && !cur.answered && /^[1-9]$/.test(e.key)) { const b = $$('.opt', card)[Number(e.key) - 1]; if (b) b.click(); return; }
  if ((e.key === 'n' || e.key === 'N') && cur.answered) { const nb = $('[data-next]', card); if (nb && !nb.disabled) nb.click(); }
});

/* ============ mock interview ============ */
let mock = null;
function buildMock() {
  const role = ROLES.find(r => r.id === S.role) || ROLES[0];
  const techTracks = role.tracks.filter(t => t !== 'beh' && t !== 'code');
  const from = (t, trs) => shuffle(BANK.filter(i => i.t === t && trs.includes(i.tr)));
  const gens = shuffle(ITEMS.filter(i => i.t === 'num' && techTracks.includes(i.tr)));
  const hasCode = role.tracks.includes('code');
  const designIds = ['me-hinge', 'me-mechanism', 'me-strut', 'me-enclosure', 'hw-powertree', 'hw-review', 'me-material'];
  const design = shuffle(BANK.filter(i => designIds.includes(i.id) && techTracks.includes(i.tr)));
  const behs = shuffle(BANK.filter(i => i.t === 'beh' && !['beh-tmay', 'beh-project', 'beh-askus'].includes(i.id)));
  const parts = [
    { label: 'Tell me about yourself', item: BY_ID['beh-tmay'], secs: 120 },
    { label: 'Project deep dive', item: BY_ID['beh-project'], secs: 300 },
    { label: 'Technical concept', item: from('open', techTracks)[0] || BY_ID['ctl-pid'], secs: 240 },
    { label: 'Quick calculation', item: gens[0] || BY_ID['g-ohm'], secs: 180 },
    { label: 'Fundamentals check', item: from('mc', techTracks)[0] || BY_ID['hw-flyback'], secs: 90 },
    hasCode ? { label: 'Coding problem', item: shuffle(BANK.filter(i => i.t === 'code' && (i.secs || 600) <= 900))[0], secs: 600 }
            : { label: 'Design question', item: design[0] || BY_ID['me-hinge'], secs: 300 },
    { label: 'Behavioural', item: behs[0], secs: 180 },
    { label: 'Your questions for them', item: BY_ID['beh-askus'], secs: 120 }
  ];
  return parts.map(p => ({ ...p, inst: instanceFor(p.item), answer: '', choice: null, rating: null, ticks: [] }));
}
function renderMock() {
  const v = $('#v-mock');
  if (mock && mock.phase === 'run') return renderMockRun();
  if (mock && mock.phase === 'review') return renderMockReview();
  const preview = buildMock();
  const total = preview.reduce((a, p) => a + p.secs, 0);
  const past = S.mocks.slice(-5).reverse();
  v.innerHTML = `
    <div class="hero">
      <div style="display:flex;flex-direction:column;gap:16px">
        <h1>A 30-minute mock interview</h1>
        <p class="soft" style="font-size:18px;max-width:52ch">The same shape candidates describe for co-op interviews: introductions, a walk through a project, a few technical questions, then behavioural. No feedback until the end, like the real thing.</p>
        <div class="row"><button class="btn primary" type="button" data-mstart>Start the interview</button><span class="dim">Role: ${esc((ROLES.find(r => r.id === S.role) || ROLES[0]).name)} · change it on Practice</span></div>
        ${past.length ? `<div><h3 style="margin:10px 0 8px">Recent scores</h3><div class="row">${past.map(m => `<span class="chip">${fmtDate(new Date(m.ts))} · ${m.pct}%</span>`).join('')}</div></div>` : ''}
      </div>
      <ol class="steps">${preview.map(p => `<li>${esc(p.label)}<span>${mmss(p.secs)}</span></li>`).join('')}<li style="background:transparent;border-style:dashed">Total<span>${mmss(total)}</span></li></ol>
    </div>`;
}
function renderMockRun() {
  const v = $('#v-mock'), p = mock.parts[mock.i];
  const left = mock.total - (Date.now() - mock.t0) / 1000;
  v.innerHTML = `
    <div class="mockbar"><div class="clock ${left < 120 ? 'low' : ''}" id="mclock">${mmss(left)}</div><span class="dim">left in the interview · Part ${mock.i + 1} of ${mock.parts.length}: ${esc(p.label)}</span><span style="flex:1"></span><button class="btn ghost sm" type="button" data-mfinish>Finish early</button></div>
    <div class="stepper">${mock.parts.map((x, k) => `<i class="${k < mock.i ? 'done' : k === mock.i ? 'cur' : ''}"></i>`).join('')}</div>
    <article class="card qcard" id="mcard"></article>`;
  const card = $('#mcard');
  showCard(card, { item: p.item, inst: p.inst }, true);
  const t0 = Date.now(), tgt = p.secs;
  const ct = cardTimer(card);
  const f = () => {
    ct((Date.now() - t0) / 1000, tgt);
    const l = mock.total - (Date.now() - mock.t0) / 1000;
    const c = $('#mclock'); if (c) { c.textContent = mmss(l); c.classList.toggle('low', l < 120); }
    if (l <= 0) { saveMockPart(card); mock.phase = 'review'; clearInterval(T.m); toast('Time\'s up'); renderMock(); }
  };
  clearInterval(T.m); f(); T.m = setInterval(f, 1000);
  if (p.item.t === 'mc') {
    $$('.opt', card).forEach(b => b.addEventListener('click', () => { p.choice = Number(b.dataset.oi); $$('.opt', card).forEach(x => x.classList.toggle('picked', x === b)); }));
    if (p.choice != null) { const b = $(`.opt[data-oi="${p.choice}"]`, card); b && b.classList.add('picked'); }
  }
  const n = $('#notes', card), ni = $('#numin', card);
  if (n && p.answer) n.value = p.answer;
  if (ni && p.answer) ni.value = p.answer;
  $('.qfoot', card).innerHTML = `${mock.i ? '<button class="btn ghost" type="button" data-mprev>Back</button>' : ''}<span class="spacer"></span><button class="btn primary" type="button" data-mnext>${mock.i === mock.parts.length - 1 ? 'Finish and review' : 'Next part'}</button>`;
}
function saveMockPart(card) {
  const p = mock.parts[mock.i]; if (!card) return;
  const n = $('#notes', card), ni = $('#numin', card);
  if (n) p.answer = n.value; if (ni) p.answer = ni.value;
}
function renderMockReview() {
  const v = $('#v-mock'); clearInterval(T.m);
  const parts = mock.parts;
  parts.forEach(p => {
    if (p.item.t === 'mc') p.rating = p.choice === p.item.a ? 'ok' : 'miss';
    if (p.item.t === 'num') { const val = parseAnswer(p.answer, p.inst.kind); p.rating = !Number.isNaN(val) && gradeNum(p.inst, val) ? 'ok' : 'miss'; }
  });
  v.innerHTML = `
    <div class="mockbar"><h1 style="flex:1">Your interview, reviewed</h1></div>
    <p class="soft" style="margin-bottom:20px;max-width:60ch">Multiple choice and calculations are marked for you. For the rest, compare what you said with the rubric and rate yourself. AI feedback is there if you set it up.</p>
    <div class="review" id="mreview">${parts.map((p, k) => reviewPartHTML(p, k)).join('')}</div>
    <div class="card panel" style="margin-top:20px" id="mscore"></div>`;
  parts.forEach((p, k) => {
    const el = $(`#rp-${k}`);
    if (['open', 'code', 'beh'].includes(p.item.t)) {
      const kind = p.item.t === 'code' ? 'code' : p.item.t === 'beh' ? 'beh' : 'open';
      const slot = $('.aislot', el);
      slot.appendChild(aiButton(() => p.answer, p.item, kind));
    }
  });
  updateMockScore();
}
function reviewPartHTML(p, k) {
  const it = p.item, q = it.t === 'num' ? p.inst.q : it.q;
  let body = '';
  if (it.t === 'mc') {
    const ok = p.rating === 'ok';
    body = `<p class="soft">You chose: <b>${p.choice == null ? 'nothing' : esc(it.opts[p.choice])}</b></p><div class="verdict ${ok ? 'ok' : 'no'}"><span class="ic">${ok ? '✓' : '!'}</span><div><b>${ok ? 'Right.' : 'Answer: ' + esc(it.opts[it.a])}</b><span class="explain">${esc(it.why)}</span></div></div>`;
  } else if (it.t === 'num') {
    const ok = p.rating === 'ok';
    body = `<p class="soft">You answered: <b>${esc(p.answer || 'nothing')} ${esc(p.inst.unit || '')}</b></p><div class="verdict ${ok ? 'ok' : 'no'}"><span class="ic">${ok ? '✓' : '!'}</span><div><b>${ok ? 'Right.' : 'Answer: ' + esc(fmtSig(p.inst.ans, 4)) + ' ' + esc(p.inst.unit || '')}</b><span class="explain">${esc(p.inst.work)}</span></div></div>`;
  } else {
    body = `${p.answer ? `<div><h4>Your notes</h4>${it.t === 'code' ? `<pre class="code"><code>${esc(p.answer)}</code></pre>` : `<p class="explain" style="white-space:pre-wrap">${esc(p.answer)}</p>`}</div>` : '<p class="dim">No notes written: rate what you said out loud.</p>'}
      ${it.pts ? `<h4>${it.t === 'code' ? 'Rubric' : 'A strong answer covers'}</h4>${pointsHTML(it)}` : ''}
      ${it.tips ? `<h4>What interviewers listen for</h4><ul class="pts">${it.tips.map(t => `<li><label style="cursor:default"><span>${esc(t)}</span></label></li>`).join('')}</ul>` : ''}
      ${it.model ? `<details><summary class="dim" style="cursor:pointer;min-height:36px;display:flex;align-items:center">Example answer</summary><p class="explain" style="margin-top:8px">${esc(it.model)}</p></details>` : ''}
      ${it.t === 'code' ? codeBlock(CODE[it.code] || '') : ''}
      <div class="aislot"></div>
      <div><h4 style="margin-bottom:10px">How did it go?</h4>${rateHTML(p.rating)}</div>`;
  }
  return `<article class="card review-part" id="rp-${k}" data-part="${k}"><div class="qhead"><span class="qtype">${k + 1}. ${esc(p.label)}</span><span class="qtrack">${esc(TRACK[it.tr].name)}</span></div><div class="qbody"><p class="qtext" style="font-size:20px">${esc(q)}</p><div class="block">${body}</div></div></article>`;
}
function updateMockScore() {
  const box = $('#mscore'); if (!box) return;
  const parts = mock.parts, rated = parts.filter(p => p.rating).length;
  const pts = parts.reduce((a, p) => a + (p.rating === 'ok' ? 2 : p.rating === 'shaky' ? 1 : 0), 0);
  const pct = Math.round(pts / (parts.length * 2) * 100);
  if (mock.saved) {
    box.innerHTML = `<div class="score-hero"><span class="n">${mock.saved.pct}%</span><div><h2>Saved to your progress</h2><p class="soft">Every part also counts toward mastery. See the trend on Progress.</p></div></div><div class="row" style="margin-top:16px"><button class="btn primary" type="button" data-mnew>Another mock</button><a class="btn" href="#progress">See progress</a></div>`;
    return;
  }
  box.innerHTML = `<div class="row" style="justify-content:space-between"><div><h3>${rated} of ${parts.length} parts rated</h3><p class="dim" style="margin-top:4px">Got it = 2 points, shaky = 1, missed = 0.</p></div><button class="btn primary" type="button" data-msave ${rated < parts.length ? 'disabled' : ''}>Save score${rated === parts.length ? ': ' + pct + '%' : ''}</button></div>`;
}
document.addEventListener('click', e => {
  if (!e.target.closest('#v-mock')) return;
  if (e.target.closest('[data-mstart]')) {
    const parts = buildMock();
    mock = { phase: 'run', parts, i: 0, t0: Date.now(), total: parts.reduce((a, p) => a + p.secs, 0) };
    renderMockRun(); window.scrollTo({ top: 0 }); return;
  }
  const card = $('#mcard');
  if (e.target.closest('[data-mnext]')) {
    saveMockPart(card);
    if (mock.i < mock.parts.length - 1) { mock.i++; renderMockRun(); } else { mock.phase = 'review'; renderMock(); }
    window.scrollTo({ top: 0 }); return;
  }
  if (e.target.closest('[data-mprev]')) { saveMockPart(card); mock.i--; renderMockRun(); return; }
  if (e.target.closest('[data-mfinish]')) { saveMockPart(card); mock.phase = 'review'; renderMock(); window.scrollTo({ top: 0 }); return; }
  if (e.target.closest('[data-mnew]')) { mock = null; renderMock(); window.scrollTo({ top: 0 }); return; }
  const rb = e.target.closest('[data-rate]');
  if (rb && mock && mock.phase === 'review' && !mock.saved) {
    const k = Number(rb.closest('[data-part]').dataset.part);
    mock.parts[k].rating = rb.dataset.rate;
    $$('[data-rate]', rb.parentNode).forEach(b => b.classList.toggle('sel', b === rb));
    updateMockScore(); return;
  }
  if (e.target.closest('[data-msave]') && !mock.saved) {
    const parts = mock.parts;
    const pts = parts.reduce((a, p) => a + (p.rating === 'ok' ? 2 : p.rating === 'shaky' ? 1 : 0), 0);
    const pct = Math.round(pts / (parts.length * 2) * 100);
    parts.forEach(p => record(p.item, p.rating));
    mock.saved = { ts: Date.now(), pct, role: S.role, parts: parts.map(p => ({ id: p.item.id, r: p.rating })) };
    S.mocks.push(mock.saved); save();
    updateMockScore(); toast('Mock interview saved');
  }
});

/* ============ progress ============ */
const ro = [];
function observe(fig, draw) { const o = new ResizeObserver(() => draw()); o.observe(fig); ro.push(o); }
function clearObservers() { while (ro.length) ro.pop().disconnect(); }
function niceMax(v) { if (v <= 5) return 5; const p = 10 ** Math.floor(Math.log10(v)), m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; }
function series() {
  const keys = Object.keys(S.log).sort();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  let start = keys.length ? parseDay(keys[0]) : addDays(today, -13);
  if ((today - start) / DAY < 13) start = addDays(today, -13);
  const days = [];
  for (let d = new Date(start); d <= today; d = addDays(d, 1)) days.push(new Date(d));
  let last = 0;
  const snapKeys = Object.keys(S.snap).sort();
  return days.map(d => {
    const k = dayKey(d);
    const prior = snapKeys.filter(x => x <= k);
    last = prior.length ? S.snap[prior[prior.length - 1]] : 0;
    const L = S.log[k] || { n: 0, c: 0 };
    return { d, k, m: last, n: L.n, c: L.c };
  });
}
function streakDays() {
  let d = new Date(); d.setHours(0, 0, 0, 0);
  if (!(S.log[dayKey(d)] && S.log[dayKey(d)].n)) d = addDays(d, -1);
  let s = 0;
  while (S.log[dayKey(d)] && S.log[dayKey(d)].n) { s++; d = addDays(d, -1); }
  return s;
}
function sparkSVG(vals) {
  const W = 200, H = 28, max = Math.max(1, ...vals);
  const pts = vals.map((v, i) => [i / (vals.length - 1) * W, H - 3 - v / max * (H - 6)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
  const lp = pts[pts.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none" stroke="#6a6a66" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/><circle cx="${lp[0]}" cy="${lp[1]}" r="3" fill="#c6f432"/></svg>`;
}
function renderProgress() {
  clearObservers();
  const v = $('#v-progress');
  const total = ITEMS.length, st = countStates(ITEMS);
  const ser = series(), last7 = ser.slice(-7), last14 = ser.slice(-14);
  const n7 = last7.reduce((a, x) => a + x.n, 0), c7 = last7.reduce((a, x) => a + x.c, 0);
  const mocks = S.mocks.slice();
  const mockAvg = mocks.length ? Math.round(mocks.slice(-5).reduce((a, m) => a + m.pct, 0) / Math.min(5, mocks.length)) : null;
  const shares = [['done', st.m, 'Mastered'], ['learn', st.l, 'Learning'], ['new', st.n, 'Not tried']].filter(x => x[1]);
  const allTime = Object.values(S.log).reduce((a, L) => a + L.n, 0);
  v.innerHTML = `
    <div class="ph">
      <div>
        <p class="soft" style="margin-bottom:10px">Questions mastered</p>
        <div class="herofig">${st.m}<small> of ${total}</small></div>
        <div class="tbar-big" role="img" aria-label="${st.m} mastered, ${st.l} learning, ${st.n} not tried">${shares.map(([k, n, nm]) => { const pc = Math.round(n / total * 100); return `<i class="${k === 'new' ? 'n' : ''}" style="flex:${n};background:var(--s-${k})" title="${nm}: ${n}">${pc >= 9 ? pc + '%' : ''}</i>`; }).join('')}</div>
        <div class="legend" style="margin-top:10px"><span><i style="background:var(--s-done)"></i>Mastered (4 right in a row)</span><span><i style="background:var(--s-learn)"></i>Learning</span><span><i style="background:var(--s-new)"></i>Not tried</span></div>
      </div>
      <div class="tiles">
        <div class="tile"><span class="l">Day streak</span><span class="v">${streakDays()}</span><span class="l">${allTime} answered all time</span></div>
        <div class="tile"><span class="l">Answered, last 7 days</span><span class="v">${n7}</span>${sparkSVG(last14.map(x => x.n))}</div>
        <div class="tile"><span class="l">Accuracy, last 7 days</span><span class="v">${n7 ? Math.round(c7 / n7 * 100) + '%' : '–'}</span><span class="l">${c7} right of ${n7}</span></div>
        <div class="tile"><span class="l">Mock interview average</span><span class="v">${mockAvg == null ? '–' : mockAvg + '%'}</span><span class="l">${mocks.length ? 'Last ' + Math.min(5, mocks.length) + ' of ' + mocks.length : 'None yet'}</span></div>
      </div>
    </div>
    <div class="grid2">
      <section class="card chart wide"><header><h2>Mastery over time</h2><p>Questions at 4 right in a row, end of each day</p></header><div class="fig" id="f-mastery"></div>
        <details class="tbl"><summary>Show as a table</summary><table><thead><tr><th>Day</th><th>Mastered</th><th>Answered</th><th>Right</th></tr></thead><tbody>${ser.slice(-21).reverse().map(x => `<tr><td>${fmtDate(x.d)}</td><td>${x.m}</td><td>${x.n}</td><td>${x.c}</td></tr>`).join('')}</tbody></table></details></section>
      <section class="card chart"><header><h2>Practice calendar</h2><p>Questions answered per day, last 20 weeks</p></header><div class="fig short" id="f-cal"></div>
        <div class="legend" style="margin-top:10px;justify-content:flex-end"><span>Less</span>${['--h0', '--h1', '--h2', '--h3', '--h4', '--h5'].map(c => `<i style="background:var(${c})"></i>`).join('')}<span>More</span></div></section>
      <section class="card chart"><header><h2>Mock interviews</h2><p>Score per mock</p></header><div class="fig short" id="f-mock"></div>
        <details class="tbl"><summary>Show as a table</summary><table><thead><tr><th>Date</th><th>Role</th><th>Score</th></tr></thead><tbody>${mocks.slice().reverse().map(m => `<tr><td>${fmtDate(new Date(m.ts))}</td><td>${esc((ROLES.find(r => r.id === m.role) || {}).name || '')}</td><td>${m.pct}%</td></tr>`).join('') || '<tr><td colspan="3">None yet</td></tr>'}</tbody></table></details></section>
      <section class="card chart wide"><header><h2>By topic</h2><p>Mastery and accuracy for every topic</p></header>
        <div class="trk">${TRACKS.map(t => { const items = ITEMS.filter(i => i.tr === t.id), c = countStates(items); let n = 0, k = 0; items.forEach(i => { const q = qst(i.id); n += q.n; k += q.c; }); return `<div class="r"><span class="nm">${esc(t.name)}</span>${sbar(c.n, c.l, c.m)}<span class="ct">${c.m}/${items.length}${n ? ' · ' + Math.round(k / n * 100) + '%' : ''}</span></div>`; }).join('')}</div>
        <div class="legend" style="margin-top:14px"><span><i style="background:var(--s-done)"></i>Mastered</span><span><i style="background:var(--s-learn)"></i>Learning</span><span><i style="background:var(--s-new)"></i>Not tried</span><span>· % is accuracy across every attempt</span></div></section>
    </div>`;
  drawMastery($('#f-mastery'), ser);
  drawCalendar($('#f-cal'));
  drawMocks($('#f-mock'), mocks);
}
function tipEl(fig) { let t = $('.tip', fig); if (!t) { t = document.createElement('div'); t.className = 'tip'; fig.appendChild(t); } return t; }
function drawMastery(fig, ser) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); fig.appendChild(svg);
  const any = ser.some(x => x.m > 0 || x.n > 0);
  if (!any) { const e = document.createElement('div'); e.className = 'empty'; e.innerHTML = '<div><b style="color:var(--ink)">Nothing plotted yet.</b><br>Get a question right four times in a row and this line starts climbing.</div>'; fig.appendChild(e); }
  const tip = tipEl(fig);
  const draw = () => {
    const W = fig.clientWidth, H = fig.clientHeight, narrow = W < 520;
    if (W < 120) return;
    const L = 40, R = 46, T = 14, B = 28, iw = W - L - R, ih = H - T - B;
    const max = niceMax(Math.max(4, ...ser.map(x => x.m)));
    const X = i => L + (ser.length < 2 ? iw / 2 : i / (ser.length - 1) * iw), Y = v => T + ih - v / max * ih;
    const ticks = [0, max / 2, max];
    const xt = narrow ? [0, ser.length - 1] : [0, Math.floor((ser.length - 1) / 3), Math.floor(2 * (ser.length - 1) / 3), ser.length - 1];
    const line = ser.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x.m).toFixed(1)).join('');
    const area = line + `L${X(ser.length - 1)} ${Y(0)}L${X(0)} ${Y(0)}Z`;
    const lastI = ser.length - 1, lx = X(lastI), ly = Y(ser[lastI].m);
    svg.innerHTML = `
      ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="${t ? '#262629' : '#3a3a3e'}"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end" fill="#8f8f89" font-size="12">${t}</text>`).join('')}
      ${[...new Set(xt)].map(i => `<text x="${X(i)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === lastI ? 'end' : 'middle'}" fill="#8f8f89" font-size="12">${fmtDate(ser[i].d)}</text>`).join('')}
      ${ser.map((x, i) => x.n ? `<rect x="${X(i) - 1.5}" y="${Y(0) - 6}" width="3" height="6" rx="1" fill="#4f6714"/>` : '').join('')}
      ${any ? `<path d="${area}" fill="rgba(198,244,50,.10)"/><path d="${line}" fill="none" stroke="#c6f432" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${lx}" cy="${ly}" r="5" fill="#c6f432" stroke="#141416" stroke-width="2"/><text x="${lx + 10}" y="${ly + 5}" fill="#f1f1ec" font-size="14" font-weight="600" font-family="Syne,sans-serif">${ser[lastI].m}</text>` : ''}
      <g id="xh" style="display:none"><line y1="${T}" y2="${T + ih}" stroke="#5a5a5e"/><circle r="5" fill="#c6f432" stroke="#141416" stroke-width="2"/></g>
      <rect x="${L}" y="${T}" width="${iw}" height="${ih}" fill="transparent" id="hit"/>`;
    const hit = svg.querySelector('#hit'), xh = svg.querySelector('#xh');
    const move = ev => {
      const r = svg.getBoundingClientRect(), px = ev.clientX - r.left;
      const i = Math.max(0, Math.min(lastI, Math.round((px - L) / iw * lastI)));
      const x = ser[i];
      xh.style.display = ''; xh.querySelector('line').setAttribute('x1', X(i)); xh.querySelector('line').setAttribute('x2', X(i));
      xh.querySelector('circle').setAttribute('cx', X(i)); xh.querySelector('circle').setAttribute('cy', Y(x.m));
      tip.innerHTML = `<b>${WD[x.d.getDay()]}, ${fmtDate(x.d)}</b><br>${x.m} mastered<br><span>${x.n} answered · ${x.c} right</span>`;
      tip.style.left = Math.max(70, Math.min(W - 70, X(i))) + 'px'; tip.style.top = Y(x.m) + 'px'; tip.classList.add('on');
    };
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', () => { xh.style.display = 'none'; tip.classList.remove('on'); });
  };
  observe(fig, draw);
}
function drawCalendar(fig) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); fig.appendChild(svg);
  const tip = tipEl(fig);
  const draw = () => {
    const W = fig.clientWidth, weeks = W < 420 ? 14 : 20;
    if (W < 120) return;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const dow = (today.getDay() + 6) % 7;
    const start = addDays(today, -dow - (weeks - 1) * 7);
    const L = 30, T = 18, gap = 3;
    const cell = Math.max(8, Math.min(24, Math.floor((W - L) / weeks) - gap));
    const H = T + 7 * (cell + gap);
    fig.style.minHeight = (H + 6) + 'px';
    const lvl = n => n === 0 ? 0 : n < 5 ? 1 : n < 10 ? 2 : n < 20 ? 3 : n < 35 ? 4 : 5;
    const cols = ['#222225', '#4f6714', '#6f9019', '#93bd21', '#b6e22c', '#d8ff5c'];
    let s = '', lastM = -1;
    for (let w = 0; w < weeks; w++) {
      const wd0 = addDays(start, w * 7);
      if (wd0.getMonth() !== lastM) { if ((w > 0 || wd0.getDate() <= 20) && w < weeks - 1) s += `<text x="${L + w * (cell + gap)}" y="11" fill="#8f8f89" font-size="11">${MON[wd0.getMonth()]}</text>`; lastM = wd0.getMonth(); }
      for (let d = 0; d < 7; d++) {
        const dt = addDays(start, w * 7 + d);
        if (dt > today) continue;
        const k = dayKey(dt), Ld = S.log[k] || { n: 0, c: 0 };
        const isT = +dt === +today;
        s += `<rect data-k="${k}" x="${L + w * (cell + gap)}" y="${T + d * (cell + gap)}" width="${cell}" height="${cell}" rx="3" fill="${cols[lvl(Ld.n)]}" ${isT ? 'stroke="#f1f1ec" stroke-width="1.5"' : ''}/>`;
      }
    }
    ['Mon', '', 'Wed', '', 'Fri', '', ''].forEach((t, d) => { if (t) s += `<text x="0" y="${T + d * (cell + gap) + cell - 2}" fill="#8f8f89" font-size="11">${t}</text>`; });
    svg.innerHTML = s;
    svg.onpointermove = ev => {
      const r = ev.target.closest('rect[data-k]');
      if (!r) { tip.classList.remove('on'); return; }
      const k = r.dataset.k, Ld = S.log[k] || { n: 0, c: 0 }, dt = parseDay(k);
      tip.innerHTML = `<b>${WD[dt.getDay()]}, ${fmtDate(dt)}</b><br>${Ld.n ? Ld.n + ' answered · ' + Ld.c + ' right' : '<span>No practice</span>'}`;
      tip.style.left = (+r.getAttribute('x') + cell / 2) + 'px'; tip.style.top = (+r.getAttribute('y')) + 'px'; tip.classList.add('on');
    };
    svg.onpointerleave = () => tip.classList.remove('on');
  };
  observe(fig, draw);
}
function drawMocks(fig, mocks) {
  if (!mocks.length) { fig.innerHTML = '<div class="empty"><div><b style="color:var(--ink)">No mock interviews yet.</b><br>Do one from the Mock interview tab and your score lands here.</div></div>'; return; }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); fig.appendChild(svg);
  const tip = tipEl(fig);
  const draw = () => {
    const W = fig.clientWidth, H = fig.clientHeight;
    if (W < 120) return;
    const L = 40, R = 40, T = 14, B = 26, iw = W - L - R, ih = H - T - B;
    const X = i => L + (mocks.length < 2 ? iw / 2 : i / (mocks.length - 1) * iw), Y = v => T + ih - v / 100 * ih;
    const line = mocks.map((m, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(m.pct).toFixed(1)).join('');
    const li = mocks.length - 1;
    svg.innerHTML = `${[0, 50, 100].map(t => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="${t ? '#262629' : '#3a3a3e'}"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end" fill="#8f8f89" font-size="12">${t}%</text>`).join('')}
      <text x="${X(0)}" y="${H - 6}" text-anchor="${mocks.length < 2 ? 'middle' : 'start'}" fill="#8f8f89" font-size="12">${fmtDate(new Date(mocks[0].ts))}</text>
      ${mocks.length > 1 ? `<text x="${X(li)}" y="${H - 6}" text-anchor="end" fill="#8f8f89" font-size="12">${fmtDate(new Date(mocks[li].ts))}</text>` : ''}
      ${mocks.length > 1 ? `<path d="${line}" fill="none" stroke="#c6f432" stroke-width="2" stroke-linejoin="round"/>` : ''}
      ${mocks.map((m, i) => `<circle data-i="${i}" cx="${X(i)}" cy="${Y(m.pct)}" r="${i === li ? 5 : 4}" fill="#c6f432" stroke="#141416" stroke-width="2"/><circle data-i="${i}" cx="${X(i)}" cy="${Y(m.pct)}" r="14" fill="transparent"/>`).join('')}
      <text x="${X(li) + 10}" y="${Y(mocks[li].pct) + 5}" fill="#f1f1ec" font-size="14" font-weight="600" font-family="Syne,sans-serif">${mocks[li].pct}%</text>`;
    svg.onpointermove = ev => {
      const c = ev.target.closest('circle[data-i]');
      if (!c) { tip.classList.remove('on'); return; }
      const m = mocks[+c.dataset.i];
      tip.innerHTML = `<b>${fmtDate(new Date(m.ts))}</b><br>${m.pct}%<br><span>${esc((ROLES.find(r => r.id === m.role) || {}).name || '')}</span>`;
      tip.style.left = c.getAttribute('cx') + 'px'; tip.style.top = c.getAttribute('cy') + 'px'; tip.classList.add('on');
    };
    svg.onpointerleave = () => tip.classList.remove('on');
  };
  observe(fig, draw);
}

/* ============ stories ============ */
let storyTimer = null;
function renderStories() {
  const v = $('#v-stories');
  const fitsFor = id => BANK.filter(q => q.t === 'beh' && (q.stories || []).includes(id));
  v.innerHTML = `
    <div class="hero" style="grid-template-columns:minmax(0,1fr)">
      <div style="display:flex;flex-direction:column;gap:12px;max-width:70ch">
        <h1>My stories</h1>
        <p class="soft" style="font-size:18px">Behavioural questions are easier with five or six stories you can tell well. The grey notes are facts from your résumé; write each story in your own words below them, then practise saying it in two minutes.</p>
      </div>
    </div>
    <div class="stories">${allStories().map(s => { const w = S.stories[s.id] || {}; const f = fitsFor(s.id); return `
      <article class="card story" data-sid="${s.id}">
        <div class="row" style="justify-content:space-between"><h2 style="font-size:22px">${esc(s.title)}</h2><button class="btn sm ghost" type="button" data-stime>Practise · 2:00</button></div>
        ${s.notes ? `<p class="notes">${esc(s.notes)}</p>` : ''}
        <div class="star">${[['s', 'Situation'], ['t', 'Task'], ['a', 'Action (what I did)'], ['r', 'Result']].map(([k, nm]) => `<div><label class="lbl" for="st-${s.id}-${k}">${nm}</label><textarea class="input" id="st-${s.id}-${k}" data-sk="${k}">${esc(w[k] || '')}</textarea></div>`).join('')}</div>
        ${f.length ? `<div><label class="lbl">Good for</label><div class="fits">${f.map(q => `<button class="chip" type="button" data-goq="${q.id}">${esc(q.q.length > 52 ? q.q.slice(0, 50) + '…' : q.q)}</button>`).join('')}</div></div>` : ''}
        <div class="aislot"></div>
      </article>`; }).join('')}
      <article class="card story" style="border-style:dashed">
        <h2 style="font-size:22px">Add a story</h2>
        <div><label class="lbl" for="ns-title">Title</label><input class="input" id="ns-title" placeholder="e.g. First co-op project"></div>
        <div><label class="lbl" for="ns-notes">Notes (optional)</label><textarea class="input" id="ns-notes" style="min-height:80px"></textarea></div>
        <div class="row"><button class="btn" type="button" data-addstory>Add story</button></div>
      </article>
    </div>`;
  $$('.story[data-sid]', v).forEach(card => {
    const s = STORY_BY_ID()[card.dataset.sid];
    const getText = () => { const w = S.stories[s.id] || {}; return ['s', 't', 'a', 'r'].map(k => w[k] ? ({ s: 'Situation', t: 'Task', a: 'Action', r: 'Result' }[k]) + ': ' + w[k] : '').filter(Boolean).join('\n'); };
    const item = { q: 'Tell me about a time from this experience: ' + s.title + '. (General behavioural story: judge it as an answer to "Tell me about a project or challenge you\'re proud of.")', tips: ['STAR structure with a clear result', 'Actions owned with "I"', 'Specific numbers and details', 'Under two minutes when spoken'] };
    $('.aislot', card).appendChild(aiButton(getText, item, 'beh'));
  });
}
let storySaveT;
document.addEventListener('input', e => {
  const ta = e.target.closest('[data-sk]'); if (!ta) return;
  const id = ta.closest('[data-sid]').dataset.sid;
  S.stories[id] = S.stories[id] || {};
  S.stories[id][ta.dataset.sk] = ta.value;
  clearTimeout(storySaveT); storySaveT = setTimeout(save, 400);
});
document.addEventListener('click', e => {
  if (!e.target.closest('#v-stories')) return;
  const g = e.target.closest('[data-goq]');
  if (g) { location.hash = '#practice'; setTimeout(() => nextQuestion(BY_ID[g.dataset.goq]), 0); return; }
  const tb = e.target.closest('[data-stime]');
  if (tb) {
    if (storyTimer && storyTimer.btn === tb) { clearInterval(storyTimer.id); tb.textContent = 'Practise · 2:00'; storyTimer = null; return; }
    if (storyTimer) { clearInterval(storyTimer.id); storyTimer.btn.textContent = 'Practise · 2:00'; }
    const t0 = Date.now();
    storyTimer = { btn: tb, id: setInterval(() => { const el = (Date.now() - t0) / 1000; tb.textContent = (el > 120 ? 'Over · ' : 'Stop · ') + mmss(el); }, 500) };
    tb.textContent = 'Stop · 0:00';
    return;
  }
  if (e.target.closest('[data-addstory]')) {
    const t = $('#ns-title').value.trim(); if (!t) { toast('Give it a title'); return; }
    S.extra = S.extra || [];
    S.extra.push({ id: 'x' + Date.now().toString(36), title: t, notes: $('#ns-notes').value.trim() });
    save(); renderStories(); toast('Story added');
  }
});

/* ============ about ============ */
function renderAbout() {
  const v = $('#v-about');
  const reported = ITEMS.filter(i => i.src && i.src.length);
  const byTrack = TRACKS.map(t => ({ t, n: reported.filter(i => i.tr === t.id).length, of: ITEMS.filter(i => i.tr === t.id).length }));
  const maxN = Math.max(...byTrack.map(x => x.n));
  const used = [...new Set(reported.flatMap(i => i.src))];
  v.innerHTML = `
    <div class="about">
      <div class="prose">
        <h1>Where these questions come from</h1>
        <p class="soft" style="font-size:18px">The questions are built around the co-ops I'm going for: hardware, embedded, robotics and autonomy, mechanical and vehicle design, and EV batteries. ${reported.length} of the ${ITEMS.length} are marked "Reported in interviews" because a candidate or interviewer wrote about being asked them, or something very close.</p>
        <h2 style="margin-top:12px">What a co-op interview tends to look like</h2>
        <ul>
          <li>Waterloo EngSoc's advice is to expect both behavioural and technical questions, to review the technical requirements in the posting, and to be ready to talk about one or two technical projects in detail.</li>
          <li>Candidate reports for first-term roles describe short rounds, often around 30 minutes, that mix a walk through the résumé with a few fundamentals: Ohm's law and dividers, SPI vs I2C, interrupts, PID, beams and gears, and an easy coding problem.</li>
          <li>WARG's released EE co-op questions are a good benchmark for electrical roles: power trees, buck converters, current sensing, protocol choice and a schematic review.</li>
          <li>Embedded interviews lean on C: volatile, pointers, struct padding, bit manipulation and short array problems.</li>
        </ul>
        <h2 style="margin-top:12px">How practice works</h2>
        <ul>
          <li>Answer first, then see the explanation. Explain-it questions are meant to be said out loud.</li>
          <li>A question is mastered after 4 right in a row; one miss resets it. Misses come back a few questions later, then at 8 hours, 1, 2 and 4 days.</li>
          <li>${GENS.length} calculation types write fresh numbers every time, and their answers are checked by an independent script. Every C model solution is compiled and run against tests.</li>
        </ul>
      </div>
      <div style="display:flex;flex-direction:column;gap:20px">
        <section class="card panel"><h3>Reported questions by topic</h3><div class="freq">${byTrack.map(x => `<div class="r"><span>${esc(x.t.name)}</span><span class="b"><i style="width:${x.n / maxN * 100}%"></i></span><span class="n">${x.n}</span></div>`).join('')}</div><p class="dim" style="margin-top:10px">Count of questions in each topic with at least one source below.</p></section>
        <section class="card panel"><h3>Settings</h3>
          <div style="display:grid;gap:12px">
            <div class="row"><button class="btn" type="button" data-aiset>AI feedback settings</button><span class="dim" id="ai-state"></span></div>
            <div class="row"><button class="btn" type="button" data-backup>Copy a backup</button><button class="btn" type="button" data-restore-open>Restore</button></div>
            <div id="restore" hidden><label class="lbl" for="restore-in">Paste a backup</label><textarea class="input" id="restore-in" style="min-height:80px"></textarea><div class="row" style="margin-top:8px"><button class="btn primary sm" type="button" data-restore>Restore this backup</button></div></div>
            <div class="row" id="resetrow"><button class="btn danger" type="button" data-reset>Reset all progress</button></div>
          </div></section>
      </div>
    </div>
    <h2 style="margin:36px 0 14px">Sources</h2>
    <ul class="srcs">${used.map(k => SOURCES[k]).filter(Boolean).map(s => `<li><b>${esc(s.name)}</b><br>${s.urls.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\//, '').slice(0, 90))}</a>`).join('<br>')}</li>`).join('')}</ul>`;
  $('#ai-state').textContent = { off: 'Not set up', claude: 'Using your Claude account', key: 'Using your API key' }[aiMode()];
}
document.addEventListener('click', e => {
  if (!e.target.closest('#v-about')) return;
  if (e.target.closest('[data-aiset]')) { openAIDialog(refreshAIBoxes); return; }
  if (e.target.closest('[data-backup]')) {
    const blob = JSON.stringify(S);
    navigator.clipboard.writeText(blob).then(() => toast('Backup copied. Paste it somewhere safe.'), () => toast('Copy was blocked here'));
    return;
  }
  if (e.target.closest('[data-restore-open]')) { $('#restore').hidden = false; $('#restore-in').focus(); return; }
  if (e.target.closest('[data-restore]')) {
    try { const j = JSON.parse($('#restore-in').value); if (!j || j.v !== 1) throw 0; S = Object.assign(defaults(), j); save(); toast('Progress restored'); renderAbout(); renderRail(); } catch (err) { toast('That doesn\'t look like a backup from this app'); }
    return;
  }
  if (e.target.closest('[data-reset]')) {
    $('#resetrow').innerHTML = '<span class="soft">Delete every answer, score and story note?</span><button class="btn danger" type="button" data-reset-yes>Yes, reset</button><button class="btn ghost" type="button" data-reset-no>Cancel</button>';
    return;
  }
  if (e.target.closest('[data-reset-no]')) { renderAbout(); return; }
  if (e.target.closest('[data-reset-yes]')) { const ai = S.ai; S = defaults(); S.ai = ai; save(); session.requeue = []; toast('Progress reset'); renderAbout(); renderRail(); nextQuestion(); }
});

/* ============ routing ============ */
const VIEWS = ['practice', 'mock', 'progress', 'stories', 'about'];
function route() {
  const h = (location.hash || '#practice').slice(1);
  const v = VIEWS.includes(h) ? h : 'practice';
  VIEWS.forEach(x => { $('#v-' + x).hidden = x !== v; });
  $$('.tabs a').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + v ? 'page' : 'false'));
  if (v !== 'mock' && mock && mock.phase === 'run') { saveMockPart($('#mcard')); }
  if (v === 'practice') { renderRail(); if (!cur) nextQuestion(); }
  if (v === 'mock') renderMock();
  if (v === 'progress') renderProgress();
  if (v === 'stories') renderStories();
  if (v === 'about') renderAbout();
}
window.addEventListener('hashchange', route);

renderPracticeShell();
route();
updatePill();
initAI();
}
