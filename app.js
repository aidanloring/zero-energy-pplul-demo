'use strict';
/* ZERO ENERGY — demo workout log. Plain JS, localStorage only. */
const KEY = 'zero-energy-pplul.v1';   /* PPLUL demo: own storage key, never collides with the live app */
const APP_VERSION = 'pplul-demo-1';
const PHOTO_KEY = 'zero-energy-pplul.heroPhoto';
const getPhoto = () => { try { return localStorage.getItem(PHOTO_KEY) || ''; } catch (e) { return ''; } };
const setPhoto = v => { try { if (v) localStorage.setItem(PHOTO_KEY, v); else localStorage.removeItem(PHOTO_KEY); } catch (e) { toast('Could not save the photo'); } };
const GOAL_P = 180, GOAL_KCAL = 2300, START_BW = 188;   /* PPLUL demo: base 2,300 kcal; protein target 180–190 g (low end = goal) */
const PROT_SPAN = 10;
const parseGoal = v => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '').replace(/\s/g, '')); return isFinite(n) ? Math.round(n) : null; };
/* ---------- calorie limit = base + earned (75% of estimated workout burn) ---------- */
const WK_PCT = 0.75;
const WK_TYPES = [
  { id: 'lift', name: 'Lifting', sub: '~60 min', burn: [200, 300, 400] },
  { id: 'prac', name: 'Basketball practice', sub: '70 min', burn: [400, 600, 800] },
  { id: 'game', name: 'Basketball game', sub: 'game day', burn: [500, 700, 900] },
  { id: 'cardio', name: 'Cardio / conditioning', sub: '~30 min', burn: [150, 250, 400] },
  { id: 'pbw', name: 'Personal basketball workout', sub: 'custom minutes', perMin: [5, 8, 11] }
];
const WK_INTS = ['light', 'moderate', 'intense'];
const wkType = id => WK_TYPES.find(t => t.id === id);
const wkBurn = (type, int, min) => { const t = wkType(type), i = WK_INTS.indexOf(int); if (!t || i < 0) return 0; return t.perMin ? Math.round(t.perMin[i] * (+min || 0)) : t.burn[i]; };
const wkEarn = burn => Math.round(burn * WK_PCT);
const wkOf = d => (S && S.wk && Array.isArray(S.wk[d])) ? S.wk[d] : [];
const earnedOf = d => wkOf(d).reduce((a, w) => a + wkEarn(w.burn || 0), 0);
const kcalBase = () => (S && S.kcalGoal > 0) ? S.kcalGoal : GOAL_KCAL;
const kcalGoal = d => kcalBase() + earnedOf(d || today());   /* the day's limit: base + earned */
const cycEnsure = () => { if (!S) return; if (!S.cyc || !Number.isInteger(S.cyc.pos)) S.cyc = { pos: 0, rests: [] }; if (!Array.isArray(S.cyc.rests)) S.cyc.rests = []; if (!S.wk || typeof S.wk !== 'object') S.wk = {}; };
const proteinGoal = () => (S && S.proteinGoal > 0) ? S.proteinGoal : GOAL_P;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOWL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const pad = n => String(n).padStart(2, '0');
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (k, n) => { const d = parse(k); d.setDate(d.getDate() + n); return key(d); };
const dow = k => parse(k).getDay();
const diff = (a, b) => Math.round((parse(a) - parse(b)) / 864e5);
const fmt = (k, o) => parse(k).toLocaleDateString('en-US', o || { month: 'short', day: 'numeric' });
const fmtL = k => parse(k).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const OVERRIDE = new URLSearchParams(location.search).get('date');
const today = () => /^\d{4}-\d\d-\d\d$/.test(OVERRIDE || '') ? OVERRIDE : key(new Date());
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : null; };
const r1 = n => Math.round(n * 10) / 10;
const fmtN = n => (Math.round(n * 10) / 10).toString();

/* ---------- plan ---------- */
const rep = (n, lo, hi, t) => Array.from({ length: n }, () => ({ lo, hi, t: t || (lo === hi ? `${lo}` : `${lo}–${hi}`) }));
const X = (id, name, sets, o = {}) => ({ id, name, kind: 'wr', wl: 'LB', unit: 'lb', sets, ...o });
const SESSIONS = {
  upperStrength: {
    id: 'upperStrength', name: 'Upper A', when: 'Evening', tod: 'Tonight', time: '~55 min',
    focus: 'Press, pull, and raise. Learn the pattern.',
    motto: 'Show up. Move well. Add a little next time.',
    ex: [
      X('bench', 'Bench Press', rep(3, 6, 8), { target: '3×6–8', main: 1, prs: 1 }),
      X('latpd', 'Lat Pulldown', rep(3, 8, 10), { target: '3×8–10', prs: 1 }),
      X('sdp', 'DB Shoulder Press', rep(3, 10, 10), { target: '3×10', wl: 'LB / DB' }),
      X('cablerow', 'Seated Cable Row', rep(3, 10, 10), { target: '3×10' }),
      X('lateral', 'Lateral Raise', rep(3, 12, 12), { target: '3×12', wl: 'LB / DB' }),
      X('crunch', 'Crunch', rep(3, 15, 15), { target: '3×15', kind: 'r' })
    ]
  },
  lowerCore: {
    id: 'lowerCore', name: 'Lower A', when: 'Evening', tod: 'Tonight', time: '~55 min',
    focus: 'Squat, hinge, and leave something in the tank.',
    motto: 'The body is the weapon. Sharpen it.',
    ex: [
      X('squat', 'Back Squat', rep(3, 6, 8), { target: '3×6–8', main: 1, prs: 1 }),
      X('rdl', 'Romanian Deadlift', rep(3, 8, 8), { target: '3×8', prs: 1 }),
      X('legpress', 'Leg Press', rep(3, 10, 10), { target: '3×10' }),
      X('legcurl', 'Leg Curl', rep(3, 12, 12), { target: '3×12' }),
      X('calf', 'Calf Raise', rep(3, 8, 8), { target: '3×8' }),
      X('plank', 'Plank', rep(3, 30, 30, '30 s'), { target: '3×30 s', kind: 't' })
    ]
  },
  upperSize: {
    id: 'upperSize', name: 'Upper B', when: 'Morning', tod: 'This morning', time: '~50 min',
    focus: 'Pull-ups and volume. Build the armor.',
    motto: 'Quiet work. Loud numbers.',
    ex: [
      X('incline', 'Incline DB Press', rep(3, 10, 10), { target: '3×10', wl: 'LB / DB', prs: 1 }),
      X('pullup', 'Pull-up or Assisted Pull-up', rep(3, 8, 8), { target: '3×8', variants: [{ id: 'pullup', name: 'Pull-up' }, { id: 'apullup', name: 'Assisted Pull-up' }] }),
      X('dbrow', 'DB Row', rep(3, 10, 10), { target: '3×10', wl: 'LB / DB' }),
      X('lateral', 'Cable lateral raise (1-arm)', rep(3, 15, 15), { target: '3×15 / arm', wl: 'LB / DB' }),
      X('curl', 'Incline DB curls', rep(3, 12, 12), { target: '3×12', wl: 'LB / DB' }),
      X('pushdown', 'Triceps Pushdown', rep(3, 12, 12), { target: '3×12' })
    ]
  },
  lowerAthletic: {
    id: 'lowerAthletic', name: 'Lower B', when: 'Morning', tod: 'This morning', time: '~50 min',
    focus: 'Single-leg work and a stable core.',
    motto: 'Speed is a stat. Train it.',
    ex: [
      X('goblet', 'Goblet Squat', rep(3, 10, 10), { target: '3×10', wl: 'LB / DB', prs: 1 }),
      X('lunge', 'Walking Lunge', rep(3, 10, 10, '10 / leg'), { target: '3×10 per leg', wl: 'LB / DB' }),
      X('hipthrust', 'Hip Thrust', rep(3, 10, 10), { target: '3×10', prs: 1 }),
      X('legext', 'Leg Extension', rep(3, 12, 12), { target: '3×12' }),
      X('hkr', 'Hanging Knee Raise', rep(3, 12, 12), { target: '3×12', kind: 'r' }),
      X('sideplank', 'Side Plank', rep(3, 30, 30, '30 s / side'), { target: '3×30 s per side', kind: 't' })
    ]
  }
};
const BASE = { 2: 'upperStrength', 4: 'lowerCore', 6: 'upperSize', 0: 'lowerAthletic' };

/* ---------- monthly exercise blocks (A -> B -> C -> A ...) ----------
   Anchor: Dec 2026 = Block A. Block changes on the 1st of each month, by calendar date.
   SESSIONS above is Block A. Blocks B and C reuse each slot's sets/reps/kind/main flag from Block A's slot of the same position.
   Exercises that appear in more than one block share ONE id, so they share ONE PR history. */
const BLOCK_IDS = ['A', 'B', 'C'];
const blockIdx = k => { const d = parse(k), n = (d.getFullYear() - 2026) * 12 + d.getMonth() - 11; return ((n % 3) + 3) % 3; };
const blockOf = k => BLOCK_IDS[blockIdx(k)];
const monthStart = k => { const d = parse(k); return key(new Date(d.getFullYear(), d.getMonth(), 1, 12)); };
const nextMonthStart = k => { const d = parse(k); return key(new Date(d.getFullYear(), d.getMonth() + 1, 1, 12)); };
const monthName = (k, f) => parse(k).toLocaleDateString('en-US', { month: f || 'long' });
const PULL_V = [{ id: 'pullup', name: 'Pull-up', bw: 1 }, { id: 'apullup', name: 'Assisted Pull-up', assist: 1 }];
const DIP_V = [{ id: 'dip', name: 'Dip', bw: 1 }, { id: 'adip', name: 'Assisted Dip', assist: 1 }];
/* [id, display name, extra opts]. Slot order matches Block A. */
const BLOCK_DEF = {
  B: {
    upperStrength: [['dbbench', 'DB Bench Press'], ['pullup', 'Pull-up or Assisted Pull-up', { variants: PULL_V }], ['smp', 'Seated Barbell / Machine Shoulder Press'], ['csrow', 'Chest-Supported Row'], ['clat', 'Cable Lateral Raise'], ['cablecrunch', 'Cable Crunch']],
    lowerCore: [['frontsq', 'Front Squat / Hack Squat'], ['trapbar', 'Trap Bar Deadlift'], ['bulg', 'Bulgarian Split Squat'], ['slegcurl', 'Seated Leg Curl'], ['scalf', 'Seated Calf Raise'], ['deadbug', 'Dead Bug']],
    upperSize: [['inclbb', 'Incline Barbell Bench'], ['cgpd', 'Close-Grip Lat Pulldown'], ['tbar', 'T-Bar Row'], ['dblat', 'DB Lateral Raise'], ['hammer', 'Hammer Curl'], ['ohtri', 'Overhead Triceps Extension']],
    lowerAthletic: [['legpress', 'Leg Press (feet high)'], ['revlunge', 'Reverse Lunge'], ['glutebr', 'Glute Bridge'], ['legext', 'Leg Extension'], ['abwheel', 'Ab Wheel'], ['pallof', 'Pallof Press']]
  },
  C: {
    upperStrength: [['incline', 'Incline DB Press'], ['ngpd', 'Neutral-Grip Pulldown'], ['arnold', 'Arnold Press'], ['widerow', 'Cable Row (wide grip)'], ['mlat', 'Machine Lateral Raise'], ['declsit', 'Decline Sit-up']],
    lowerCore: [['squat', 'Back Squat (pause reps)'], ['slrdl', 'Single-Leg RDL'], ['stepup', 'Step-up'], ['lyleg', 'Lying Leg Curl'], ['stcalf', 'Standing Calf Raise'], ['plank', 'Plank with Shoulder Taps']],
    upperSize: [['machpress', 'Machine Chest Press'], ['pullup', 'Pull-up or Assisted Pull-up', { variants: PULL_V }], ['sarow', 'Single-Arm Cable Row'], ['reardelt', 'Rear Delt Fly'], ['ezcurl', 'EZ-Bar Curl'], ['dip', 'Dip or Assisted Dip', { variants: DIP_V }]],
    lowerAthletic: [['goblet', 'Goblet Squat'], ['latlunge', 'Lateral Lunge'], ['hipthrust', 'Hip Thrust'], ['legext', 'Leg Extension'], ['hlr', 'Hanging Leg Raise'], ['woodchop', 'Cable Woodchop']]
  }
};
const BLOCKS = { A: {}, B: {}, C: {} };
Object.keys(SESSIONS).forEach(sid => {
  BLOCKS.A[sid] = SESSIONS[sid].ex;
  ['B', 'C'].forEach(b => {
    BLOCKS[b][sid] = BLOCK_DEF[b][sid].map(([id, name, o], i) => {
      const slot = SESSIONS[sid].ex[i];
      const e = { ...slot, id, name, slot: i + 1, variants: undefined, ...(o || {}) };
      if (!e.variants) delete e.variants;
      return e;
    });
  });
});
/* B/C inherit this slot's target; keep their Saturday raise/fly at 3×15 (not per-arm). */
['B', 'C'].forEach(b => {
  const i = SESSIONS.upperSize.ex.findIndex(e => e.id === 'lateral');
  if (i >= 0) BLOCKS[b].upperSize[i].target = '3×15';
});

/* ---------- PPLUL rolling cycle (demo) ----------
   Push, Pull, Legs, Rest, Upper, Lower, Rest, then repeat. Not tied to weekdays: the cycle advances when a day is completed.
   Every exercise reuses an existing lift id (same PR history / XP / muscle-group mapping). Old Upper A/B + Lower A/B stay only for sample history. */
const CYCLE = ['pplulPush', 'pplulPull', 'pplulLegs', 'rest', 'pplulUpper', 'pplulLower', 'rest'];
const exById = id => { for (const b of BLOCK_IDS) for (const sid of Object.keys(BLOCKS[b])) { const e = BLOCKS[b][sid].find(x => x.id === id); if (e) return e; } return null; };
const PPLUL = {
  pplulPush: { name: 'Push', time: '~55 min', focus: 'Chest, shoulders, triceps. Press heavy first.', motto: 'Push the floor away.',
    pick: [['bench', { main: 1 }], ['incline'], ['sdp'], ['lateral'], ['pushdown'], ['ohtri']] },
  pplulPull: { name: 'Pull', time: '~55 min', focus: 'Back, rear delts, biceps. Chest to the bar.', motto: 'Pull yourself up. Nobody else will.',
    pick: [['pullup', { main: 1 }], ['cablerow'], ['latpd'], ['dbrow'], ['reardelt'], ['curl']] },
  pplulLegs: { name: 'Legs', time: '~55 min', focus: 'Squat, press, and curl. Quads, hams, calves.', motto: 'Legs are the engine.',
    pick: [['squat', { main: 1 }], ['legpress'], ['rdl'], ['legcurl'], ['legext'], ['calf']] },
  pplulUpper: { name: 'Upper', time: '~50 min', focus: 'Volume for the whole upper body. Build the armor.', motto: 'Quiet work. Loud numbers.',
    pick: [['dbbench', { main: 1 }], ['csrow'], ['smp'], ['cgpd'], ['dblat'], ['hammer']] },
  pplulLower: { name: 'Lower', time: '~50 min', focus: 'Hinge, single-leg work, and a stable core.', motto: 'Speed is a stat. Train it.',
    pick: [['trapbar', { main: 1 }], ['bulg'], ['hipthrust'], ['slegcurl'], ['scalf'], ['hkr']] }
};
Object.keys(PPLUL).forEach(sid => {
  const m = PPLUL[sid];
  const list = m.pick.map(([id, o]) => { const e = exById(id); if (!e) throw new Error('PPLUL: unknown exercise ' + id); return { ...e, ...(o || {}) }; });
  SESSIONS[sid] = { id: sid, name: m.name, when: 'Any time', tod: 'Next up', time: m.time, focus: m.focus, motto: m.motto, ex: list, cyc: 1 };
  BLOCK_IDS.forEach(b => { BLOCKS[b][sid] = list; });
});
const cycPos = () => (S && S.cyc && Number.isInteger(S.cyc.pos)) ? ((S.cyc.pos % 7) + 7) % 7 : 0;
const cycName = id => id === 'rest' ? 'Rest day' : SESSIONS[id].name;
function cycFinish(log) {   /* a finished cycle lift moves the cycle to the day after it */
  if (!log || !SESSIONS[log.w] || !SESSIONS[log.w].cyc) return;
  cycEnsure(); const from = cycPos();
  for (let i = 0; i < 7; i++) { const idx = (from + i) % 7; if (CYCLE[idx] === log.w) { S.cyc.pos = (idx + 1) % 7; log.cyc = { from, to: S.cyc.pos }; return; } }
}
function cycUnfinish(log) {
  if (log && log.cyc && cycPos() === log.cyc.to) S.cyc.pos = log.cyc.from;
  if (log) delete log.cyc;
}
function cycCompleteRest() {
  cycEnsure(); const T = today(), from = cycPos();
  if (CYCLE[from] !== 'rest') return false;
  S.cyc.pos = (from + 1) % 7; S.cyc.rests.push({ d: T, from, to: S.cyc.pos }); return true;
}
function cycStripHtml() {
  const pos = cycPos();
  return `<div class="cyc" role="group" aria-label="Training cycle. Day ${pos + 1} of 7 is next: ${cycName(CYCLE[pos])}">${CYCLE.map((id, i) => {
    const rest = id === 'rest', lab = rest ? 'REST' : SESSIONS[id].name.toUpperCase(), st = i < pos ? 'done' : i === pos ? 'now' : '';
    return `<div class="cd ${st} ${rest ? 'rest' : ''}"${i === pos ? ' aria-current="step"' : ''}><small>${i + 1}</small><b>${lab}</b><i>${i < pos ? svgIcon.check : ''}</i></div>`;
  }).join('')}</div><p class="cyc-note">Rolling 7-day cycle · not tied to weekdays</p>`;
}

/* a session = base session + the exercise list of the block it was trained in */
const sessFor = (sid, blk) => sid ? { ...SESSIONS[sid], ex: BLOCKS[blk || 'A'][sid], blk: blk || 'A' } : null;
const sessOf = log => sessFor(log.w, log.blk || 'A');                 /* logs saved before blocks existed are Block A */
const blkOn = k => S.logs[k] ? (S.logs[k].blk || 'A') : blockOf(k);   /* a saved log keeps the block it was trained in; old logs = A */
const sessOn = (k, sid) => sessFor(sid, blkOn(k));
const LIFTS = {};
const asst = v => v.assist || v.id === 'apullup', bwv = v => v.bw || v.id === 'pullup';   /* Block A's variants predate the flags */
BLOCK_IDS.forEach(b => Object.values(BLOCKS[b]).forEach(list => list.forEach(e => {
  if (e.variants) e.variants.forEach(v => { if (!LIFTS[v.id]) LIFTS[v.id] = { ...e, id: v.id, name: v.name, variants: undefined, assist: asst(v) ? 1 : 0, wl: asst(v) ? 'ASSIST LB' : (bwv(v) ? 'LB' : e.wl), bwBased: bwv(v) ? 1 : 0, prs: bwv(v) ? 1 : 0 }; });
  else if (!LIFTS[e.id]) LIFTS[e.id] = e;      /* first block wins, so shared lifts keep their Block A name in charts */
})));
/* rough "same movement pattern" groups for SYSTEM stats; scale converts to a back-squat/barbell-bench-like e1RM */
const STAT_GROUPS = {
  bench: { bench: 1, dbbench: 1.8, machpress: 1, inclbb: 1 },
  squat: { squat: 1, frontsq: 1.25, bulg: 1.6 },
  rdl: { rdl: 1, trapbar: 1, slrdl: 2.5 },
  hipthrust: { hipthrust: 1, glutebr: 1 },
  goblet: { goblet: 1 },
  lunge: { lunge: 1, revlunge: 1, latlunge: 1, stepup: 1 }
};
const isTracked = l => LIFTS[l] && LIFTS[l].kind === 'wr' && LIFTS[l].unit === 'lb' && !LIFTS[l].assist;
const MOTTOS = ['No technique. No shortcuts. Just output.', 'Zero cursed energy. Infinite will.', 'Nobody is coming to lift it for you.', 'Weight does not care how you feel. Lift anyway.', 'Quiet work. Loud numbers.', 'Pain is data. Convert it to reps.'];

/* ---------- state ---------- */
let S;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Storage full or blocked'); } };
function emptyState() {
  return { v: 1, logs: {}, bw: [], protein: {}, games: [], moves: [], dismissed: [], lastVariant: {}, kcalGoal: GOAL_KCAL, proteinGoal: GOAL_P, quickAdds: [], qaDismissed: [], cyc: { pos: 0, rests: [] }, wk: {} };
}
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) { S = JSON.parse(raw); if (S && S.v === 1) { qaEnsure(); cycEnsure(); return; } } } catch (e) { }
  S = /[?&]seed=1/.test(location.search) ? seed() : emptyState(); cycEnsure(); save();
}
const UI = { tab: 'train', view: null, lift: 'bench', swapSel: {}, confirm: null, pickStart: false, qaForm: null, qaMenu: null, qaDel: null, qaHold: false, wk: { type: 'lift', int: 'moderate', min: 45 } };

/* ---------- seed ---------- */
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const PROG = { dbbench: [30, 50, 5], smp: [45, 85, 5], csrow: [60, 100, 5], clat: [5, 12.5, 2.5], frontsq: [75, 125, 5], trapbar: [115, 185, 10], bulg: [15, 35, 5], slegcurl: [45, 80, 5], scalf: [60, 110, 5], inclbb: [75, 115, 5], cgpd: [65, 100, 5], tbar: [50, 90, 5], dblat: [8, 17.5, 2.5], hammer: [15, 30, 2.5], ohtri: [30, 55, 5], revlunge: [15, 35, 5], glutebr: [95, 165, 5], ngpd: [65, 105, 5], arnold: [20, 40, 5], widerow: [65, 105, 5], mlat: [20, 40, 5], slrdl: [15, 35, 5], stepup: [15, 35, 5], lyleg: [45, 80, 5], stcalf: [70, 120, 5], machpress: [70, 120, 5], sarow: [20, 40, 5], reardelt: [30, 60, 5], ezcurl: [25, 50, 5], dip: [0, 0, 5], adip: [70, 30, 5], latlunge: [15, 30, 5], bench: [95, 135, 5], latpd: [70, 110, 5], sdp: [25, 45, 5], cablerow: [70, 110, 5], lateral: [8, 17.5, 2.5], squat: [95, 155, 5], rdl: [75, 135, 5], legpress: [180, 270, 10], legcurl: [50, 90, 5], calf: [80, 140, 5], incline: [30, 50, 5], pullup: [0, 0, 5], apullup: [80, 35, 5], dbrow: [25, 50, 5], curl: [15, 30, 2.5], pushdown: [25, 50, 5], goblet: [30, 55, 5], lunge: [15, 35, 5], hipthrust: [95, 185, 5], legext: [50, 90, 5] };
function seed() {
  const rnd = mulberry(1737), T = today(), N = 72;
  const st = { v: 1, logs: {}, bw: [], protein: {}, games: [], moves: [], dismissed: [], lastVariant: {}, kcalGoal: kcalBase(), proteinGoal: proteinGoal(), quickAdds: [], qaDismissed: [], cyc: { pos: 0, rests: [] }, wk: {} };
  let n = 0;
  for (let ago = N; ago >= 1; ago--) {
    const k = addDays(T, -ago), sid = BASE[dow(k)];
    if (!sid) continue;
    if (dow(k) === 6 && ago >= 21 && ago <= 27) continue; // one missed Saturday ~3 weeks back
    const f = (N - ago) / N, wk = Math.floor((N - ago) / 7), deload = (wk === 5) ? 0.9 : 1;
    const log = { w: sid, blk: blockOf(k), sets: {}, variants: {}, done: true, t: k + 'T19:00' };
    const blk = blockOf(k);
    BLOCKS[blk][sid].forEach(ex => {
      let lid = ex.id;
      if (ex.variants) { lid = f < 0.7 ? ex.variants[1].id : ex.variants[0].id; log.variants[ex.id] = lid; }
      const p = PROG[lid], step = p ? p[2] : 5;
      let base = p ? p[0] + (p[1] - p[0]) * f : 0;
      if (p && !(LIFTS[lid] && LIFTS[lid].bwBased)) base *= deload;
      base = p ? Math.round(base / step) * step : 0;
      log.sets[ex.id] = ex.sets.map((sp, i) => {
        let w = base;
        let r = sp.lo + Math.floor(rnd() * (sp.hi - sp.lo + 1));
        if (ex.kind === 'r') r = Math.max(sp.lo, Math.min(sp.hi, sp.lo + Math.floor(f * (sp.hi - sp.lo) + rnd() * 2) - (i === 2 ? 1 : 0)));
        if (ex.kind === 't') r = Math.max(15, Math.round(sp.hi - 8 + f * 10 + rnd() * 3) - i * 2);
        return { w: ex.kind === 'wr' ? w : '', r, done: true };
      });
    });
    st.logs[k] = log; n++;
  }
  st.lastVariant.pullup = 'apullup'; st.lastVariant.dip = 'adip';
  // bodyweight
  for (let ago = 84; ago >= 1; ago--) {
    if (rnd() < 0.3 && ago !== 84) continue;
    const lb = ago === 84 ? START_BW : START_BW + (84 - ago) * 0.016 + (rnd() - 0.5) * 1.0;
    st.bw.push({ d: addDays(T, -ago), lb: r1(lb) });
  }
  // nutrition (protein + calories only)
  const mealKcal = (g, i) => Math.round(g * (i === 2 ? 5.5 : 11) + (i === 0 ? 80 : i === 1 ? 120 : i === 3 ? 200 : 20));
  for (let ago = 20; ago >= 1; ago--) {
    const goalDay = rnd() < 0.4, tot = goalDay ? 188 + Math.floor(rnd() * 14) : 135 + Math.floor(rnd() * 52);
    const parts = [['Breakfast', 0.22], ['Lunch', 0.28], ['Shake', 0.16], ['Dinner', 0.34]];
    let left = tot;
    const kMul = 0.92 + rnd() * 0.2;
    st.protein[addDays(T, -ago)] = parts.map(([l, p], i) => {
      const g = i === 3 ? left : Math.round(tot * p / 5) * 5 || 5; left -= g;
      return { g, kcal: Math.round(mealKcal(g, i) * kMul), l };
    });
  }
  st.protein[T] = [{ g: 38, kcal: 420, l: 'Eggs + oats' }, { g: 30, kcal: 170, l: 'Shake' }, { g: 45, kcal: 560, l: 'Chicken bowl' }];
  /* PPLUL demo: sample workouts for earned calories, history scaled to base 2,300 + earned (own rng, so training data is unchanged) */
  const r2 = mulberry(4242); st.wk = {};
  for (let ago = 21; ago >= 1; ago--) {
    const k = addDays(T, -ago), arr = [];
    if (st.logs[k]) arr.push({ id: 'w' + k + 'a', type: 'lift', int: r2() < 0.6 ? 'moderate' : 'intense', min: null, burn: 0 });
    else if (r2() < 0.3) arr.push({ id: 'w' + k + 'b', type: 'prac', int: 'moderate', min: null, burn: 0 });
    arr.forEach(w => { w.burn = wkBurn(w.type, w.int, 0); });
    if (arr.length) st.wk[k] = arr;
    if (st.protein[k]) {
      const lim = GOAL_KCAL + arr.reduce((a, w) => a + wkEarn(w.burn), 0), tgt = Math.round(lim * (0.86 + r2() * 0.14)), cur = st.protein[k].reduce((a, e) => a + e.kcal, 0) || 1;
      st.protein[k].forEach(e => { e.kcal = Math.round(e.kcal * tgt / cur); });
    }
  }
  st.cyc = { pos: 0, rests: [] };
  return st;
}

/* ---------- schedule + games ---------- */
const hasMove = k => S.moves.find(m => m.to === k);
function schedFor(k) {   /* PPLUL demo: only today has a scheduled day, and it is whatever is next in the rolling cycle */
  if (S.games.includes(k)) return null; /* game day: no lift, cycle does not advance */
  if (k !== today()) return null;
  const id = CYCLE[cycPos()];
  return id === 'rest' ? null : id;
}
const sessionFor = k => (S.logs[k] && S.logs[k].w) || schedFor(k);
const isGame = k => S.games.includes(k);
function swapOptions(from) {
  const T = today(), out = [];
  for (let o = -4; o <= 4; o++) {
    const k = addDays(from, o);
    if (k < T || o === 0 || schedFor(k) || S.logs[k] || isGame(k) || isGame(addDays(k, 1))) continue;
    out.push(k);
  }
  return out.sort((a, b) => Math.abs(diff(a, from)) - Math.abs(diff(b, from)) || (a < b ? 1 : -1));
}
function suggestions() {
  return [];   /* PPLUL demo: no weekday swaps; the cycle just waits */
  const T = today();
  return S.games.filter(g => !S.dismissed.includes(g)).map(g => {
    const from = addDays(g, -1), w = schedFor(from);
    if (from < T || !w || (S.logs[from] && S.logs[from].done)) return null;
    return { game: g, from, w, opts: swapOptions(from) };
  }).filter(Boolean);
}
function applyMove(from, to, w, game) {
  const chain = S.moves.find(m => m.to === from);
  if (chain) { chain.to = to; chain.game = game; } else S.moves.push({ w, from, to, game });
}

/* ---------- stats ---------- */
const bwOn = d => { let v = (S && S.bwDefault > 0) ? S.bwDefault : START_BW; for (const e of S.bw) { if (e.d <= d) v = e.lb; else break; } return v; };
const e1 = (lid, w, r, d) => {
  const ex = LIFTS[lid]; if (!ex || w == null || !r) return 0;
  const load = (ex.bwBased ? bwOn(d) : 0) + w; if (load <= 0) return 0;
  return r === 1 ? load : load * (1 + r / 30);
};
const liftId = (log, ex) => ex.variants ? ((log.variants && log.variants[ex.id]) || S.lastVariant[ex.id] || ex.variants[0].id) : ex.id;
function computeStats() {
  const by = {}; const dates = Object.keys(S.logs).sort();
  dates.forEach(d => {
    const log = S.logs[d], sess = sessOf(log); if (!sess) return;
    sess.ex.forEach(ex => {
      const sets = (log.sets[ex.id] || []).filter(s => s.done); if (!sets.length) return;
      const lid = liftId(log, ex); if (!isTracked(lid)) return;
      let best = null;
      sets.forEach(s => { const e = e1(lid, num(s.w), num(s.r), d); if (!best || e > best.e) best = { e, w: num(s.w), r: num(s.r) }; });
      if (best) (by[lid] = by[lid] || []).push({ d, ...best, pr: false });
    });
  });
  const prs = [];
  Object.keys(by).forEach(lid => { let mx = 0; by[lid].forEach((s, i) => { if (LIFTS[lid].prs && i > 0 && s.e > mx + 0.01) { s.pr = true; prs.push({ lid, ...s }); } mx = Math.max(mx, s.e); }); });
  prs.sort((a, b) => a.d < b.d ? 1 : -1);
  return { by, prs };
}
function volumeOf(log) {
  let v = 0, sets = 0; const sess = sessOf(log); if (!sess) return { v, sets };
  sess.ex.forEach(ex => (log.sets[ex.id] || []).forEach(s => { if (s.done) { sets++; if (ex.kind === 'wr' && ex.unit === 'lb') v += (num(s.w) || 0) * (num(s.r) || 0); } }));
  return { v, sets };
}
function streakInfo() {
  const T = today(); let cur = 0, best = 0, run = 0;
  const first = Object.keys(S.logs).sort()[0]; if (!first) return { cur: 0, best: 0 };
  for (let d = first; d <= T; d = addDays(d, 1)) {
    const l = S.logs[d], sched = sessionFor(d);
    if (l && l.done) run++;
    else if (sched && d < T) run = 0;
    best = Math.max(best, run);
  }
  cur = run; return { cur, best };
}
const lastSession = (lid, before) => {
  const ds = Object.keys(S.logs).filter(d => d < before).sort().reverse();
  for (const d of ds) {
    const log = S.logs[d], sess = sessOf(log); if (!sess) continue;
    for (const ex of sess.ex) if (liftId(log, ex) === lid) { const sets = (log.sets[ex.id] || []).filter(s => s.done); if (sets.length) return { d, sets }; }
  }
  return null;
};

/* ---------- ui helpers ---------- */
let toastT;
function toast(msg, kind) {
  const t = $('#toast'); t.textContent = msg; t.className = 'show ' + (kind || ''); clearTimeout(toastT);
  toastT = setTimeout(() => t.className = '', 3200);
}
const svgIcon = {
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.500 4.500L19 7.500" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  ball: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 3v18M3 12h18M5.600 5.600c3 3 3 9 0 12.800M18.400 5.600c-3 3-3 9 0 12.800" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" fill="currentColor"/></svg>'
};
function ring(pct, size, label, sub, cls) {
  const R = 44, C = 2 * Math.PI * R, p = Math.max(0, Math.min(1, pct));
  return `<div class="ring ${cls || ''}" style="width:${size}px;height:${size}px"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="rg${size}${cls || ''}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7C3AED"/><stop offset="1" stop-color="#5B21B6"/></linearGradient></defs><circle cx="50" cy="50" r="${R}" class="rt"/><circle cx="50" cy="50" r="${R}" class="rv" stroke="url(#rg${size}${cls || ''})" stroke-dasharray="${C * p} ${C}" transform="rotate(-90 50 50)"/></svg><div class="rl"><b>${label}</b><small>${sub}</small></div></div>`;
}

/* ---------- charts ---------- */
const CH = {};
function lineChart(id, pts, o) {
  // pts: [{t:dayNumber, y, label, pr}]
  const W = 340, H = o.h || 190, L = 36, R = 12, Tp = 14, B = 24;
  if (!pts.length) return '<p class="mute">Nothing logged yet.</p>';
  let lo = Math.min(...pts.map(p => p.y), ...(o.avg || []).map(p => p.y)), hi = Math.max(...pts.map(p => p.y), ...(o.avg || []).map(p => p.y));
  if (o.ref != null) { lo = Math.min(lo, o.ref); hi = Math.max(hi, o.ref); }
  const padY = Math.max((hi - lo) * 0.18, o.minPad || 1); lo -= padY; hi += padY;
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1, span = Math.max(1, t1 - t0);
  const X = t => L + (t - t0) / span * (W - L - R), Y = y => Tp + (1 - (y - lo) / (hi - lo)) * (H - Tp - B);
  const path = a => a.map((p, i) => (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join('');
  let grid = '';
  for (let i = 0; i < 4; i++) { const v = lo + (hi - lo) * i / 3, y = Y(v); grid += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" class="grid"/><text x="${L - 5}" y="${y + 3}" class="ax" text-anchor="end">${Math.round(v)}</text>`; }
  const dl = [pts[0], pts[Math.floor(pts.length / 2)], pts[pts.length - 1]];
  const xl = dl.map((p, i) => `<text x="${X(p.t)}" y="${H - 6}" class="ax" text-anchor="${i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}">${p.d}</text>`).join('');
  const area = path(pts) + `L${X(pts[pts.length - 1].t)} ${H - B}L${X(pts[0].t)} ${H - B}Z`;
  const dots = pts.map((p, i) => p.pr ? `<g class="prdot"><circle cx="${X(p.t)}" cy="${Y(p.y)}" r="7"/><path d="M${X(p.t)} ${Y(p.y) - 4}l3 4-3 4-3-4z"/></g>` : `<circle cx="${X(p.t)}" cy="${Y(p.y)}" r="2.600" class="dot"/>`).join('');
  const ref = o.ref != null ? `<line x1="${L}" x2="${W - R}" y1="${Y(o.ref)}" y2="${Y(o.ref)}" class="ref"/><text x="${W - R}" y="${Y(o.ref) - 4}" class="ax" text-anchor="end">${o.refLabel || ''}</text>` : '';
  const avg = o.avg ? `<path d="${path(o.avg)}" class="avgl"/>` : '';
  CH[id] = { pts, X, Y, o };
  return `<svg class="chart" id="${id}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria)}" tabindex="0">
  <defs><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7C3AED" stop-opacity=".28"/><stop offset="1" stop-color="#7C3AED" stop-opacity="0"/></linearGradient></defs>
  ${grid}${ref}<path d="${area}" fill="url(#${id}g)"/>${avg}<path d="${path(pts)}" class="line"/>${dots}<g class="sel" style="display:none"><line y1="${Tp}" y2="${H - B}"/><circle r="5"/></g>${xl}</svg>`;
}
function bindChart(id, readId) {
  const el = document.getElementById(id), c = CH[id]; if (!el || !c) return;
  const rd = document.getElementById(readId), sel = $('.sel', el);
  const pick = ev => {
    const r = el.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * 340;
    let b = c.pts[0]; c.pts.forEach(p => { if (Math.abs(c.X(p.t) - x) < Math.abs(c.X(b.t) - x)) b = p; });
    sel.style.display = ''; $('line', sel).setAttribute('x1', c.X(b.t)); $('line', sel).setAttribute('x2', c.X(b.t));
    const ci = $('circle', sel); ci.setAttribute('cx', c.X(b.t)); ci.setAttribute('cy', c.Y(b.y));
    rd.innerHTML = c.o.read(b);
  };
  el.addEventListener('pointerdown', pick); el.addEventListener('pointermove', ev => { if (ev.buttons || ev.pointerType === 'mouse') pick(ev); });
}

/* ---------- views ---------- */
const main = $('#main');
function render() {
  CH_reset();
  $$('.tabs button').forEach(b => { if (b.dataset.tab === UI.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  const sy = window.scrollY;
  main.innerHTML = { train: viewTrain, progress: viewProgress, body: viewBody, schedule: viewSchedule, system: viewSystem }[UI.tab]();
  const st = streakInfo();
  $('#streakChip').innerHTML = `${svgIcon.bolt}<b>${st.cur}</b><span>session streak</span>`;
  $('#streakChip').setAttribute('aria-label', `Current streak: ${st.cur} sessions`);
  if (UI.tab === 'progress') bindChart('c-lift', 'r-lift');
  if (UI.tab === 'body') bindChart('c-bw', 'r-bw');
  window.scrollTo(0, sy);
}
function CH_reset() { for (const k in CH) delete CH[k]; }
function go(tab) { UI.tab = tab; render(); window.scrollTo(0, 0); }

/* TRAIN */
function weekDays(k) { const mon = addDays(k, -((dow(k) + 6) % 7)); return Array.from({ length: 7 }, (_, i) => addDays(mon, i)); }
function prefillFor(ex, lid, i, date) {
  const last = lastSession(lid, date), sp = ex.sets[i] || ex.sets[ex.sets.length - 1];
  if (!last) return { w: '', r: ex.kind === 'wr' ? '' : sp.hi, hint: '' };
  const ls = last.sets[Math.min(i, last.sets.length - 1)], lw = num(ls.w), lr = num(ls.r);
  let w = lw, r = lr, hint = '';
  if (ex.kind === 'wr' && i === 0 && lr >= sp.hi && ex.unit === 'lb' && ex.main) { const st = (PROG[lid] || [0, 0, 5])[2]; w = lw + st; r = sp.lo; hint = `▲ Hit ${lr} reps last time. Try ${fmtN(w)}.`; }
  else if (ex.kind === 'wr' && i === 0 && lr >= sp.hi && ex.unit === 'lb') { const st = (PROG[lid] || [0, 0, 5])[2]; w = lw + st; r = sp.lo; hint = `▲ Top of range last time. Try ${fmtN(w)}.`; }
  return { w: w == null ? '' : w, r: r == null ? '' : r, hint };
}
function exCard(ex, log, date, editable, stats) {
  const lid = liftId(log, ex), saved = log.sets[ex.id] || [], cnt = Math.max(saved.length, ex.sets.length);
  const last = lastSession(lid, date);
  const unit = ex.kind === 'wr' ? ex.wl : '';
  const lastTxt = last ? last.sets.map(s => ex.kind === 'wr' ? `${fmtN(num(s.w))}×${s.r}` : ex.kind === 't' ? `${s.r}s` : `${s.r}`).join(' · ') : 'First time. Set the baseline.';
  const prev = (stats.by[lid] || []).filter(s => s.d < date).reduce((m, s) => Math.max(m, s.e), 0);
  const hasPrev = (stats.by[lid] || []).some(s => s.d < date);
  let sessBest = 0; saved.forEach(s => { if (s.done) sessBest = Math.max(sessBest, e1(lid, num(s.w), num(s.r), date)); });
  let rows = '', hint = '';
  for (let i = 0; i < cnt; i++) {
    const sp = ex.sets[i] || ex.sets[ex.sets.length - 1], s = saved[i] || null, pf = prefillFor(ex, lid, i, date);
    if (i === 0) hint = pf.hint;
    const done = !!(s && s.done), w = s && s.w !== '' && s.w != null ? s.w : pf.w, r = s && s.r !== '' && s.r != null ? s.r : pf.r;
    const ev = done ? e1(lid, num(s.w), num(s.r), date) : 0;
    const isPR = done && hasPrev && isTracked(lid) && LIFTS[lid].prs && ev > prev + 0.01 && Math.abs(ev - sessBest) < 0.01;
    const nm = `${ex.name} set ${i + 1}`;
    const wi = ex.kind === 'wr' ? `<input class="in" inputmode="decimal" enterkeyhint="done" data-f="w" value="${esc(w)}" placeholder="0" aria-label="${esc(nm)} ${ex.unit === 'in' ? 'box height in inches' : 'weight in pounds'}" ${editable ? '' : 'disabled'}>` : '';
    const ri = `<input class="in" inputmode="numeric" enterkeyhint="done" data-f="r" value="${esc(r)}" placeholder="0" aria-label="${esc(nm)} ${ex.kind === 't' ? 'seconds' : 'reps'}" ${editable ? '' : 'disabled'}>`;
    rows += `<div class="set ${done ? 'done' : ''} ${isPR ? 'pr' : ''} k-${ex.kind}" data-i="${i}">
      <div class="sn"><b>${i + 1}</b><small>${esc(sp.tag ? sp.tag + ' · ' : '')}${esc(sp.t)}</small></div>${wi}${ri}
      <button class="chk" aria-pressed="${done}" aria-label="${done ? 'Undo' : 'Log'} ${esc(nm)}" ${editable ? '' : 'disabled'}>${svgIcon.check}</button>
      ${isPR ? `<span class="prtag" role="img" aria-label="New personal record">PR · e1RM ${Math.round(ev)}</span>` : ''}</div>`;
  }
  const head = `<div class="sethead k-${ex.kind}"><span>SET</span>${ex.kind === 'wr' ? `<span>${ex.wl}</span>` : ''}<span>${ex.kind === 't' ? 'SEC' : 'REPS'}</span><span></span></div>`;
  const variants = ex.variants ? `<div class="seg" role="radiogroup" aria-label="Lift variation">${ex.variants.map(v => `<button role="radio" aria-checked="${v.id === lid}" data-variant="${v.id}" ${editable ? '' : 'disabled'}>${v.name}</button>`).join('')}</div>` : '';
  const doneN = saved.filter(s => s.done).length;
  return `<section class="ex ${doneN >= ex.sets.length ? 'complete' : ''}" data-ex="${ex.id}" aria-labelledby="h-${ex.id}">
    <header><div><h3 id="h-${ex.id}">${esc(LIFTS[lid].name === ex.name || !ex.variants ? ex.name : LIFTS[lid].name)}</h3><p class="tgt">${esc(ex.target)}</p></div><span class="cnt">${doneN}/${ex.sets.length}</span></header>
    ${variants}<p class="last"><span>LAST</span> ${esc(lastTxt)}</p>${hint ? `<p class="hint">${esc(hint)}</p>` : ''}${typeof bxCardExtras === 'function' ? bxCardExtras(ex, log, date, lid) : ''}
    ${head}${rows}${editable ? `<button class="addset" data-add>+ Add set</button>` : ''}</section>`;
}
function viewTrain() {
  const T = today(); UI.view = T;
  const v = T, sid = sessionFor(v), sess = sid ? sessOn(v, sid) : null, editable = true, pos = cycPos();
  const stats = computeStats();
  let body = '';
  if (!sess) {
    const game = isGame(v), nxt = CYCLE[(pos + 1) % 7], nxtS = nxt !== 'rest' ? SESSIONS[nxt] : null;
    body = `<section class="hero rest">
      <p class="eyebrow">${game ? 'GAME DAY' : `REST DAY · DAY ${pos + 1} OF 7`}</p><h1>${game ? 'GO PLAY.' : 'REST IS<br>PART OF THE<br>WEAPON.'}</h1>
      <p class="mute">${game ? 'No lifting today. Eat, hydrate, and leave it all on the court. The cycle waits for you.' : 'Eat. Sleep. Protein. Grow while the room is quiet.'}</p>
      ${game ? '' : '<button class="btn finish" data-cyc-rest>Complete rest day</button>'}
      ${!game && nxtS ? `<div class="next"><span>NEXT UP</span><b>${nxtS.name}</b><small>Day ${((pos + 1) % 7) + 1} of 7 · after this rest day</small></div>` : ''}
      <button class="btn ghost" data-startpick>Train anyway</button>${UI.pickStart ? `<div class="pick">${Object.values(SESSIONS).filter(s => s.cyc).map(s => `<button class="btn" data-start="${s.id}">${s.name}</button>`).join('')}</div>` : ''}</section>`;
  } else {
    const log = S.logs[v] || { w: sid, blk: sess.blk, sets: {}, variants: {} };
    const total = sess.ex.reduce((a, e) => a + e.sets.length, 0);
    const doneSets = sess.ex.reduce((a, e) => a + (log.sets[e.id] || []).filter(s => s.done).length, 0);
    const vol = volumeOf(log);
    const prsToday = stats.prs.filter(p => p.d === v);
    const di = CYCLE.indexOf(sid);
    body = `<section class="hero">
      <p class="eyebrow">${di >= 0 ? `DAY ${di + 1} OF 7` : sess.tod.toUpperCase()} · ${sess.time}</p>
      <h1>${sess.name.toUpperCase()}</h1>
      <p class="focus">${esc(sess.focus)}</p>
      <div class="hrow">${ring(doneSets / total, 84, `${doneSets}/${total}`, 'sets')}
      <div class="hstats"><div><b>${sess.ex.length}</b><small>lifts</small></div><div><b>${vol.v ? (vol.v / 1000).toFixed(1) + 'k' : '0'}</b><small>lb moved</small></div><div><b>${prsToday.length}</b><small>PRs</small></div></div></div>
      <p class="motto">“${esc(sess.motto)}”</p></section>
      ${log.done ? `<section class="complete-card" aria-live="polite"><h2>SESSION COMPLETE</h2><p>${vol.sets} sets · ${Math.round(vol.v).toLocaleString()} lb · ${prsToday.length} PR${prsToday.length === 1 ? '' : 's'}. Streak: <b>${streakInfo().cur}</b>. Zero excuses logged.</p><p class="mute small">Next in cycle: <b>${cycName(CYCLE[pos])}</b></p><button class="btn ghost" data-reopen>Reopen</button></section>` : ''}
      ${typeof bxQuestCard === 'function' ? bxQuestCard(v, editable) : ''}
      ${sess.ex.map(e => exCard(e, log, v, editable, stats)).join('')}
      ${editable && !log.done ? `<button class="btn finish" data-finish ${doneSets ? '' : 'aria-disabled="true"'}>Finish session</button>` : ''}`;
  }
  return `${cycStripHtml()}${inspBanner()}${body}`;
}
/* BLOCK BADGE: current block + month for the viewed date, and when the next one starts */
function blockBar(k) {
  return '';   /* PPLUL demo: no monthly block badge */
  const b = blkOn(k), nx = nextMonthStart(k), nb = blockOf(nx);
  return `<section class="blockbar" aria-label="Training block"><span class="bpill">BLOCK ${b} · ${monthName(k).toUpperCase()}</span>${k >= monthStart(today()) ? `<span class="bnext">Block ${nb} starts ${fmt(nx)}</span>` : ''}</section>`;
}
function inspBanner() {
  const pic = getPhoto();
  if (pic) {
    return `<section class="insp has">
      <img src="${pic}" alt="Your inspiration photo">
      <div class="insp-actions">
        <label class="upl">Change<input type="file" accept="image/*" data-hero-file aria-label="Replace your inspiration photo. Stored only on this device."></label>
        <button type="button" class="clr" data-clear-art aria-label="Remove inspiration photo">Remove</button>
      </div>
    </section>`;
  }
  return `<section class="insp">
    <label class="insp-empty">
      <input type="file" accept="image/*" data-hero-file aria-label="Add your inspiration photo. Tap to upload. Stored only on this device.">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="13" r="3.4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
      <b>Add your inspiration photo</b>
      <small>Tap to upload · stays on this device</small>
    </label>
  </section>`;
}
function compressPhoto(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onerror = () => rej(new Error('read'));
    r.onload = () => {
      const im = new Image();
      im.onerror = () => rej(new Error('img'));
      im.onload = () => {
        const max = 720, sc = Math.min(1, max / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        let out = c.toDataURL('image/webp', 0.72);
        if (!out.startsWith('data:image/webp') || out.length > 180000) out = c.toDataURL('image/jpeg', 0.7);
        if (out.length > 400000) return rej(new Error('too big'));
        res(out);
      };
      im.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

/* PROGRESS */
function viewProgress() {
  const st = computeStats(), T = today();
  /* every chartable lift from every block, history or not; grouped by which block(s) use it */
  const inBlocks = {}; BLOCK_IDS.forEach(b => Object.values(BLOCKS[b]).forEach(list => list.forEach(e => (e.variants ? e.variants.map(v => v.id) : [e.id]).forEach(id => { (inBlocks[id] = inBlocks[id] || new Set()).add(b); }))));
  const lifts = Object.keys(inBlocks).filter(id => LIFTS[id] && isTracked(id)).sort((a, b) => (st.by[b] || []).length - (st.by[a] || []).length);
  if (!LIFTS[UI.lift] || !inBlocks[UI.lift]) UI.lift = lifts[0];
  const ser = st.by[UI.lift] || [], t0 = ser.length ? parse(ser[0].d).getTime() : 0;
  const pts = ser.map(s => ({ t: Math.round((parse(s.d).getTime() - t0) / 864e5), y: Math.round(s.e * 10) / 10, d: fmt(s.d), pr: s.pr, raw: s }));
  const best = ser.reduce((m, s) => s.e > m.e ? s : m, { e: 0 }), first = ser[0], lastS = ser[ser.length - 1];
  const sessions30 = Object.keys(S.logs).filter(d => diff(T, d) <= 30 && S.logs[d].done).length;
  const wkStart = weekDays(T)[0]; let wkVol = 0; Object.keys(S.logs).forEach(d => { if (d >= wkStart && d <= T) wkVol += volumeOf(S.logs[d]).v; });
  const prs30 = st.prs.filter(p => diff(T, p.d) <= 30).length;
  // weekly tonnage
  const weeks = []; for (let i = 7; i >= 0; i--) { const ws = addDays(wkStart, -7 * i); let v = 0; for (let j = 0; j < 7; j++) { const l = S.logs[addDays(ws, j)]; if (l) v += volumeOf(l).v; } weeks.push({ ws, v }); }
  const mx = Math.max(1, ...weeks.map(w => w.v));
  const bars = weeks.map((w, i) => { const h = w.v / mx * 100, x = 14 + i * 40; return `<g><rect x="${x}" y="${120 - h}" width="26" height="${h}" rx="2" class="bar ${i === 7 ? 'cur' : ''}"/><text x="${x + 13}" y="136" class="ax" text-anchor="middle">${fmt(w.ws, { month: 'numeric', day: 'numeric' })}</text><text x="${x + 13}" y="${116 - h}" class="ax val" text-anchor="middle">${w.v ? Math.round(w.v / 1000) + 'k' : ''}</text></g>`; }).join('');
  const cb = T0 => blockOf(T0), curB = cb(T);
  const grp = [['ALL BLOCKS · shared history', l => inBlocks[l].size > 1], ['BLOCK A', l => inBlocks[l].size === 1 && inBlocks[l].has('A')], ['BLOCK B', l => inBlocks[l].size === 1 && inBlocks[l].has('B')], ['BLOCK C', l => inBlocks[l].size === 1 && inBlocks[l].has('C')]];
  const chip = l => `<button class="chip ${l === UI.lift ? 'on' : ''} ${(st.by[l] || []).length ? '' : 'new'}" data-lift="${l}" aria-pressed="${l === UI.lift}">${esc(LIFTS[l].name)}${(st.by[l] || []).length ? '' : ' <em>new</em>'}</button>`;
  const chips = grp.map(([t, f]) => { const ls = lifts.filter(f); return ls.length ? `<p class="cgrp">${t}${t === 'BLOCK ' + curB ? ' · current' : ''}</p><div class="chips" role="group" aria-label="${t}">${ls.map(chip).join('')}</div>` : ''; }).join('');
  const summary = ser.length ? `${LIFTS[UI.lift].name} estimated one-rep max trend, ${ser.length} sessions, from ${Math.round(first.e)} to ${Math.round(lastS.e)} pounds, best ${Math.round(best.e)}.` : '';
  return `<h1 class="pg">PROGRESS</h1>
  <div class="tiles"><div><b>${sessions30}</b><small>sessions · 30d</small></div><div><b>${(wkVol / 1000).toFixed(1)}k</b><small>lb this week</small></div><div class="gold"><b>${prs30}</b><small>PRs · 30d</small></div></div>
  <section class="card"><h2>ESTIMATED 1RM</h2><p class="mute small" style="margin:0 0 6px">PR history is kept per exercise. Lifts used in more than one block share one history.</p><div role="group" aria-label="Choose lift">${chips}</div>
   ${ser.length ? `<div class="bigrow"><div><small>CURRENT e1RM</small><b>${Math.round(lastS.e)}<span> lb</span></b></div><div><small>BEST</small><b class="gold">${Math.round(best.e)}<span> lb</span></b></div><div><small>SINCE START</small><b class="up">+${Math.round(lastS.e - first.e)}<span> lb</span></b></div></div>
   ${lineChart('c-lift', pts, { aria: summary, minPad: 3, read: p => `<b>${p.d}</b> · ${p.raw.w ? fmtN(p.raw.w) : ''}×${p.raw.r} → e1RM <b>${Math.round(p.y)} lb</b>${p.pr ? ' <span class="prtag inline">PR</span>' : ''}` })}
   <p class="readout" id="r-lift" aria-live="polite"><b>${pts[pts.length - 1].d}</b> · ${fmtN(lastS.w)}×${lastS.r} → e1RM <b>${Math.round(lastS.e)} lb</b>${lastS.pr ? ' <span class="prtag inline">PR</span>' : ''}</p>
   <p class="mute small">Tap or drag the chart. <span class="legend"><i></i> PR session</span> · Epley estimate${LIFTS[UI.lift].bwBased ? ' (includes bodyweight)' : ''}.</p>` : `<p class="mute">No history for ${esc(LIFTS[UI.lift].name)} yet. Log it in ${[...inBlocks[UI.lift]].map(b => 'Block ' + b).join(' / ')} and its curve and PRs start here.</p>`}</section>
  <section class="card"><h2>PR WALL</h2><ul class="prs">${st.prs.slice(0, 7).map(p => `<li><span class="prtag">PR</span><div><b>${esc(LIFTS[p.lid].name)}</b><small>${fmtN(p.w)} lb × ${p.r} · ${fmtL(p.d)}</small></div><em>${Math.round(p.e)}<small>e1RM</small></em></li>`).join('') || '<li class="mute">No PRs yet. Go get one.</li>'}</ul></section>
  <section class="card"><h2>WEEKLY TONNAGE</h2><svg class="chart" viewBox="0 0 340 142" role="img" aria-label="Weekly lifting tonnage for the last 8 weeks, in thousands of pounds">${bars}</svg></section>
  <p class="foot">${esc(MOTTOS[new Date(T).getDate() % MOTTOS.length])}</p>`;
}

/* BODY */
const bwEntries = () => S.bw.slice().sort((a, b) => a.d < b.d ? -1 : 1);
const proteinOf = k => (S.protein[k] || []).reduce((a, e) => a + (num(e.g) || 0), 0);
const kcalOf = k => (S.protein[k] || []).reduce((a, e) => a + (num(e.kcal) || 0), 0);
const QA_GENERIC = new Set(['food', 'quick add', 'custom']);
const QA_STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.4l2.35 6.36h6.15l-4.97 3.93 1.9 6.31L12 16.9l-5.43 3.1 1.9-6.31-4.97-3.93h6.15z"/></svg>';
function qaEnsure() {
  if (!S) return;
  if (!Array.isArray(S.quickAdds)) S.quickAdds = [];
  if (!Array.isArray(S.qaDismissed)) S.qaDismissed = [];
  S.quickAdds = S.quickAdds.filter(q => q && q.id && String(q.name || '').trim());
  S.qaDismissed = S.qaDismissed.filter(x => typeof x === 'string');
}
const qaNorm = s => String(s || '').trim().toLowerCase();
const qaIsGeneric = s => QA_GENERIC.has(qaNorm(s));
const qaById = id => (S.quickAdds || []).find(q => q.id === id);
const qaFindName = name => (S.quickAdds || []).find(q => qaNorm(q.name) === qaNorm(name));
function qaSorted() {
  qaEnsure();
  return S.quickAdds.slice().sort((a, b) => (b.uses || 0) - (a.uses || 0) || (b.last || 0) - (a.last || 0));
}
function qaNewId() {
  return 'qa' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}
function qaLog(q, mult) {
  if (!q) return;
  const g = Math.round((num(q.g) || 0) * mult), kcal = Math.round((num(q.kcal) || 0) * mult);
  if (!g && !kcal) return toast('Nothing to log.');
  const T = today();
  (S.protein[T] = S.protein[T] || []).push({ g, kcal, l: q.name, src: 'quick' });
  q.uses = (q.uses || 0) + 1;
  q.last = Date.now();
  save(); render(); setTimeout(sysCheckCalories, 0);
  return toast(`+${g} g · +${kcal} kcal`, proteinOf(T) >= proteinGoal() ? 'good' : '');
}
function qaSaveFromEntry(e) {
  const name = String((e && e.l) || '').trim();
  if (!name) return toast('This entry has no name to save.');
  if (qaFindName(name)) return toast('Already in Quick add.');
  const g = Math.round(num(e.g) || 0), kcal = Math.round(num(e.kcal) || 0);
  if ((g < 0 || g > 200) || (kcal < 0 || kcal > 5000) || (!g && !kcal)) return toast('Enter protein (0–200 g) and/or calories (0–5000).');
  qaEnsure();
  S.quickAdds.push({ id: qaNewId(), name, g, kcal, note: '', uses: 0, last: Date.now() });
  save(); render();
  return toast(`${name} saved to Quick add.`, 'good');
}
function qaSuggest() {
  qaEnsure();
  const counts = {};
  Object.keys(S.protein || {}).sort().forEach(day => {
    (S.protein[day] || []).forEach(e => {
      const key = qaNorm(e.l);
      if (!key || qaIsGeneric(e.l)) return;
      const rec = counts[key] || { n: 0, name: String(e.l || '').trim(), g: 0, kcal: 0, day: '' };
      rec.n++;
      rec.name = String(e.l || '').trim();
      rec.g = Math.round(num(e.g) || 0);
      rec.kcal = Math.round(num(e.kcal) || 0);
      rec.day = day;
      counts[key] = rec;
    });
  });
  const saved = new Set(S.quickAdds.map(q => qaNorm(q.name)));
  const dismissed = new Set(S.qaDismissed.map(qaNorm));
  const hits = Object.keys(counts).map(k => counts[k]).filter(v => v.n >= 3 && !saved.has(qaNorm(v.name)) && !dismissed.has(qaNorm(v.name)));
  hits.sort((a, b) => b.n - a.n || (b.day || '').localeCompare(a.day || ''));
  return hits[0] || null;
}
function qaValidate(name, g, kcal) {
  if (!name) return 'Name is required.';
  if ((g < 0 || g > 200) || (kcal < 0 || kcal > 5000) || (!g && !kcal)) return 'Enter protein (0–200 g) and/or calories (0–5000).';
  return '';
}
function qaFormHtml() {
  if (!UI.qaForm) return '';
  const ed = UI.qaForm !== 'new' ? qaById(UI.qaForm) : null;
  const title = ed ? 'EDIT QUICK ADD' : 'NEW QUICK ADD';
  return `<form class="qa-form" data-form="qa" data-qa-form="${ed ? 'edit' : 'new'}">
    <h3>${title}</h3>
    <label for="qaName">Name</label>
    <input id="qaName" class="in wide" maxlength="40" placeholder="e.g. Chicken" value="${ed ? esc(ed.name) : ''}" aria-label="Quick add name">
    <div class="row"><input id="qaG" class="in wide" inputmode="numeric" placeholder="Protein g" aria-label="Protein grams" value="${ed ? (ed.g || '') : ''}"><input id="qaK" class="in wide" inputmode="numeric" placeholder="Calories" aria-label="Calories in kilocalories" value="${ed ? (ed.kcal || '') : ''}"></div>
    <input id="qaNote" class="in wide" maxlength="40" placeholder="Serving note (optional)" aria-label="Serving note" value="${ed && ed.note ? esc(ed.note) : ''}">
    <div class="row"><button class="btn" type="submit">Save</button><button class="btn ghost" type="button" data-qa-cancel>Cancel</button></div>
  </form>`;
}
function qaSuggestHtml() {
  const s = qaSuggest();
  if (!s) return '';
  return `<div class="qa-suggest" role="status" data-qa-suggest>
    <p>Save <b>${esc(s.name)}</b> as a quick add?</p>
    <p class="mute small">${s.g || 0} g · ${(s.kcal || 0).toLocaleString()} kcal</p>
    <div class="row"><button class="btn" type="button" data-qa-sug-save>Save</button><button class="btn ghost" type="button" data-qa-sug-dismiss>Dismiss</button></div>
  </div>`;
}
function qaMenuHtml() {
  if (!UI.qaMenu) return '';
  const q = qaById(UI.qaMenu);
  if (!q) return '';
  const del = UI.qaDel === q.id;
  return `<button type="button" class="qa-menu-back" data-qa-close aria-label="Close menu"></button>
    <div class="qa-menu" role="menu" aria-label="Quick add actions" data-qa-sheet>
      <h3>${esc(q.name)}</h3>
      <p class="mute small">${q.g || 0} g · ${(q.kcal || 0).toLocaleString()} kcal${q.note ? ' · ' + esc(q.note) : ''}</p>
      <button type="button" class="btn ghost" data-qa-act="edit" role="menuitem">Edit</button>
      <button type="button" class="btn ghost" data-qa-act="log2" role="menuitem">Log 2×</button>
      <button type="button" class="btn ghost" data-qa-act="logh" role="menuitem">Log ½×</button>
      <button type="button" class="btn ${del ? '' : 'ghost'}" data-qa-act="del" role="menuitem">${del ? 'Tap again to confirm' : 'Delete'}</button>
      <button type="button" class="btn ghost" data-qa-close>Close</button>
    </div>`;
}
function qaRowHtml() {
  qaEnsure();
  const list = qaSorted();
  const chips = list.map(q => {
    const note = q.note ? `<small class="qnote">${esc(q.note)}</small>` : '';
    return `<div class="qachip"><button type="button" class="chip" data-qa-log="${esc(q.id)}">${esc(q.name)} <b>${q.g || 0}g · ${q.kcal || 0} kcal</b>${note}</button><button type="button" class="qa-more" data-qa-menu="${esc(q.id)}" aria-haspopup="menu" aria-label="Options for ${esc(q.name)}">···</button></div>`;
  }).join('');
  const empty = list.length ? '' : '<p class="mute small qa-empty">Save foods you eat often for one-tap logging.</p>';
  return `<p class="lbl" id="qa">QUICK ADD</p>
    <div class="presets qa-presets" role="group" aria-labelledby="qa"><button type="button" class="chip new" data-qa-new>+ New</button>${chips}</div>
    ${empty}${qaFormHtml()}${qaSuggestHtml()}${qaMenuHtml()}`;
}


function metricBlock(title, value, unit, goal, goalUnit, left, leftUnit, pct, hitLabel) {
  const done = value >= goal;
  return `<div class="metric">
    <h2>${title}</h2>
    <div class="phead">
      <p class="pamt">${value.toLocaleString()}<span> ${unit} of ${goal.toLocaleString()} ${goalUnit}</span></p>
      <p class="pleft ${done ? 'hit' : ''}">${done ? hitLabel : left.toLocaleString() + ' ' + leftUnit + ' left'}</p>
    </div>
    <div class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${value}" aria-label="${title} today, ${value} of ${goal}"><i style="width:${Math.min(100, Math.round(pct * 100))}%"></i></div>
  </div>`;
}
function proteinBlock(value, lo, hi) {   /* target is a range: 180–190 g */
  const done = value >= lo, left = Math.max(0, lo - value);
  return `<div class="metric">
    <h2>PROTEIN</h2>
    <div class="phead">
      <p class="pamt" id="pAmt">${value.toLocaleString()}<span> g of ${lo}–${hi} g</span></p>
      <p class="pleft ${done ? 'hit' : ''}">${done ? (value > hi ? 'Target hit · over is fine' : 'Target hit') : left + ' g to ' + lo}</p>
    </div>
    <div class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="${hi}" aria-valuenow="${value}" aria-label="Protein today, ${value} grams, target ${lo} to ${hi} grams"><i style="width:${Math.min(100, Math.round(value / hi * 100))}%"></i></div>
  </div>`;
}
const fK = n => Math.round(n).toLocaleString('en-US');
function calCardHtml(T) {
  const base = kcalBase(), earned = earnedOf(T), limit = base + earned, eaten = kcalOf(T), rem = limit - eaten, over = rem < 0;
  return `<section class="card cal-card" aria-labelledby="calT">
    <h2 id="calT">CALORIES TODAY</h2>
    <div class="phead">
      <p class="pamt${over ? ' over' : ''}" id="calRem">${over ? '−' + fK(-rem) : fK(rem)}<span> kcal ${over ? 'over' : 'remaining'}</span></p>
      <p class="pleft ${over ? 'over' : ''}">Limit ${fK(limit)} = ${fK(base)} base + ${fK(earned)} earned</p>
    </div>
    <div class="calgrid" role="list">
      <div role="listitem"><small>Base</small><b id="calBase">${fK(base)}</b></div>
      <div role="listitem" class="earn"><small>Earned</small><b id="calEarned">+${fK(earned)}</b></div>
      <div role="listitem"><small>Eaten</small><b id="calEaten">${fK(eaten)}</b></div>
      <div role="listitem" class="rem${over ? ' over' : ''}"><small>Remaining</small><b id="calRemaining">${over ? '−' + fK(-rem) : fK(rem)}</b></div>
    </div>
    <div class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="${limit}" aria-valuenow="${eaten}" aria-label="Calories eaten ${eaten} of ${limit} limit"><i class="${over ? 'over' : ''}" style="width:${Math.min(100, Math.round(eaten / limit * 100))}%"></i></div>
    <p class="mute small">Earned = 75% of the estimated burn from workouts you log below. The calorie quest and cap use this limit.</p>
  </section>`;
}
function wkPrevHtml() {
  const ty = wkType(UI.wk.type), min = Math.round(+UI.wk.min || 0), burn = wkBurn(ty.id, UI.wk.int, min);
  if (ty.perMin && !(min >= 5)) return 'Enter minutes (5+)';
  return `+${fK(wkEarn(burn))} kcal earned <small>75% of ${fK(burn)}${ty.perMin ? ` · ${ty.perMin[WK_INTS.indexOf(UI.wk.int)]} cal/min × ${min} min` : ''}</small>`;
}
function workoutCardHtml(T) {
  const ty = wkType(UI.wk.type), list = wkOf(T);
  return `<section class="card wk-card" aria-labelledby="wkT">
    <h2 id="wkT">WORKOUTS TODAY</h2>
    <p class="lbl" id="wkTy">TYPE</p>
    <div class="presets" role="group" aria-labelledby="wkTy">${WK_TYPES.map(t => `<button type="button" class="chip ${t.id === ty.id ? 'on' : ''}" data-wk-type="${t.id}" aria-pressed="${t.id === ty.id}">${t.name}</button>`).join('')}</div>
    <p class="lbl" id="wkIn">INTENSITY</p>
    <div class="seg" role="group" aria-labelledby="wkIn">${WK_INTS.map(i => `<button type="button" class="${i === UI.wk.int ? 'on' : ''}" data-wk-int="${i}" aria-pressed="${i === UI.wk.int}">${i[0].toUpperCase() + i.slice(1)}</button>`).join('')}</div>
    ${ty.perMin ? `<div class="goal-field wk-min"><label for="wkMin">Minutes</label><input id="wkMin" class="in wide" inputmode="numeric" placeholder="e.g. 45" aria-label="Workout minutes" value="${UI.wk.min || ''}"></div>` : `<p class="mute small wk-sub">${ty.name} · ${ty.sub}</p>`}
    <p class="wk-prev" id="wkPrev" aria-live="polite">${wkPrevHtml()}</p>
    <button type="button" class="btn" data-wk-add>Log workout</button>
    ${list.length ? `<ul class="nlist wklist">${list.map(w => { const t = wkType(w.type); return `<li><span>${esc(t ? t.name : w.type)}<small>${esc(w.int[0].toUpperCase() + w.int.slice(1))}${w.min ? ' · ' + w.min + ' min' : ''} · burn ${fK(w.burn)}</small></span><b>+${fK(wkEarn(w.burn))} kcal</b><button class="x" data-wk-del="${esc(w.id)}" aria-label="Delete ${esc(t ? t.name : 'workout')}">✕</button></li>`; }).join('')}</ul>` : '<p class="mute small">No workouts logged today. Log one to earn calories.</p>'}
  </section>`;
}

function viewBody() {
  const T = today(), bw = bwEntries(), cur = bw.length ? bw[bw.length - 1].lb : START_BW, delta = cur - START_BW;
  const t0 = bw.length ? parse(bw[0].d).getTime() : 0;
  const pts = bw.map(e => ({ t: Math.round((parse(e.d).getTime() - t0) / 864e5), y: e.lb, d: fmt(e.d), raw: e }));
  const avg = pts.map((p, i) => { const win = pts.filter(q => q.t <= p.t && q.t > p.t - 7); return { t: p.t, y: win.reduce((a, q) => a + q.y, 0) / win.length }; });
  const week = bw.filter(e => diff(T, e.d) <= 7), wavg = week.length ? week.reduce((a, e) => a + e.lb, 0) / week.length : cur;
  const todayBw = bw.find(e => e.d === T);
  const KG = kcalGoal(T), PG = proteinGoal(), PH = PG + PROT_SPAN;
  const pTot = proteinOf(T), kTot = kcalOf(T);
  const ents = S.protein[T] || [];
  const days = Array.from({ length: 7 }, (_, i) => addDays(T, i - 6));
  const pvals = days.map(proteinOf), kvals = days.map(kcalOf);
  const pHit = pvals.filter(v => v >= PG).length, kHit = kvals.filter((v, i) => v > 0 && v <= kcalGoal(days[i])).length;
  const barChart = (vals, goal, label) => {
    const mx = Math.max(goal * 1.1, ...vals, 1), gy = 110 - goal / mx * 100;
    const bars = days.map((k, i) => { const h = vals[i] / mx * 100, x = 22 + i * 44; return `<g><rect x="${x}" y="${110 - h}" width="28" height="${h}" rx="2" class="bar ${vals[i] >= goal ? 'hit' : ''} ${k === T ? 'cur' : ''}"/><text x="${x + 14}" y="126" class="ax" text-anchor="middle">${DOW[dow(k)][0]}</text><text x="${x + 14}" y="${105 - h}" class="ax val" text-anchor="middle">${vals[i] ? (goal > 500 ? Math.round(vals[i] / 100) / 10 + 'k' : vals[i]) : ''}</text></g>`; }).join('');
    return `<svg class="chart" viewBox="0 0 340 134" role="img" aria-label="${label}"><line x1="8" x2="332" y1="${gy}" y2="${gy}" class="ref"/><text x="332" y="${gy - 4}" class="ax" text-anchor="end">${goal > 500 ? goal.toLocaleString() + ' kcal limit' : goal + '–' + (goal + PROT_SPAN) + ' g target'}</text>${bars}</svg>`;
  };
  return `<h1 class="pg">NUTRITION</h1>
  ${calCardHtml(T)}
  ${workoutCardHtml(T)}
  <section class="card protein-card">
    <div class="macros">
      ${proteinBlock(pTot, PG, PH)}
    </div>
    <p class="mute small">${pHit}/7 days at protein target · ${kHit}/7 days within the calorie limit</p>
    <p class="pnote">Manual entry, accuracy depends on what you log.</p>
    <div class="scan-actions">
      <button class="btn" data-scan type="button">Scan barcode</button>
      <p class="mute small">Scanning only works for packaged foods with barcodes. Looks up protein and calories on Open Food Facts.</p>
    </div>
    ${qaRowHtml()}
    <form class="inline" data-form="nutrition">
      <label>Custom entry</label>
      <div class="row"><input id="pIn" class="in wide" inputmode="numeric" placeholder="Protein g" aria-label="Protein grams"><input id="kIn" class="in wide" inputmode="numeric" placeholder="Calories" aria-label="Calories in kilocalories"></div>
      <div class="row" style="margin-top:8px"><input id="lIn" class="in wide" placeholder="Label (optional)" aria-label="Food label"><button class="btn ghost">Add</button></div>
    </form>
    ${ents.length ? `<ul class="nlist">${ents.map((e, i) => { const saved = !!(e.l && qaFindName(e.l)); return `<li><button type="button" class="star${saved ? ' on' : ''}" data-qa-star="${i}" aria-pressed="${saved}" aria-label="${saved ? 'Already saved as a quick add' : 'Save as a quick add'}">${QA_STAR}</button><span>${esc(e.l || 'Food')}<small>${e.src === 'scan' ? 'Scanned' : (e.src === 'custom' ? 'Custom' : 'Quick add')}</small></span><b>${e.g || 0} g · ${(e.kcal || 0).toLocaleString()} kcal</b><button class="x" data-pdel="${i}" aria-label="Remove ${esc(e.l || 'entry')}">✕</button></li>`; }).join('')}</ul>` : '<p class="mute small">Nothing logged today.</p>'}
    <h3 class="sub">PROTEIN · LAST 7 DAYS</h3>
    ${barChart(pvals, PG, `Daily protein for the last 7 days against a ${PG} gram goal.`)}
    <h3 class="sub">CALORIES · LAST 7 DAYS</h3>
    ${barChart(kvals, KG, `Daily calories for the last 7 days against a ${KG} kilocalorie goal.`)}
  </section>
  <section class="card"><h2>BODYWEIGHT</h2>
   <div class="bigrow"><div><small>CURRENT</small><b>${fmtN(cur)}<span> lb</span></b></div><div><small>START</small><b>${START_BW}<span> lb</span></b></div><div><small>CHANGE</small><b class="${delta >= 0 ? 'up' : 'dn'}">${delta >= 0 ? '+' : ''}${fmtN(r1(delta))}<span> lb</span></b></div></div>
   ${lineChart('c-bw', pts, { aria: `Bodyweight over ${pts.length} weigh-ins, from ${START_BW} to ${fmtN(cur)} pounds`, avg, minPad: 1.5, ref: START_BW, refLabel: 'start', read: p => `<b>${p.d}</b> · <b>${fmtN(p.y)} lb</b>` })}
   <p class="readout" id="r-bw" aria-live="polite">7-day avg <b>${fmtN(r1(wavg))} lb</b> · 6'1" · BMI ${(cur * 703 / (73 * 73)).toFixed(1)}</p>
   <p class="mute small"><span class="legend"><i class="avgk"></i> 7-day average</span></p>
   <form class="inline" data-form="bw"><label for="bwIn">${todayBw ? 'Update today' : "Today's weigh-in"} (lb)</label><div class="row"><input id="bwIn" class="in wide" inputmode="decimal" placeholder="${fmtN(cur)}" value="${todayBw ? todayBw.lb : ''}"><button class="btn">${todayBw ? 'Update' : 'Log'}</button></div></form></section>`;
}

/* SCHEDULE */
function viewSchedule() {
  const T = today(), pos = cycPos(), games = S.games.slice().sort();
  const list = CYCLE.map((id, i) => {
    const rest = id === 'rest', s = rest ? null : SESSIONS[id], st = i < pos ? 'DONE' : i === pos ? 'NEXT' : '';
    return `<li class="${i === pos ? 'tod' : ''}"><div class="dd"><small>DAY</small><b>${i + 1}</b></div><div class="dm">${rest ? '<span class="mute">Rest</span>' : `<b>${s.name}</b> <small>${s.ex.map(x => x.name.replace(/ or .*$/, '').replace(/ \(.*$/, '')).join(' · ')}</small>`}</div>${st ? `<span class="cyc-tag ${st === 'NEXT' ? 'now' : ''}">${st}</span>` : ''}</li>`;
  }).join('');
  return `<h1 class="pg">SCHEDULE</h1>
  <section class="card"><h2>TRAINING CYCLE</h2>
   <p class="mute">PPLUL: Push, Pull, Legs, Rest, Upper, Lower, Rest, then repeat. It follows what you finish, not the calendar, so a missed day never breaks it. The next day is always waiting.</p>
   <ul class="cal">${list}</ul></section>
  <section class="card"><h2>GAME DAYS</h2><p class="mute">Optional. A game day skips the lift and does not move the cycle.</p>
   <form class="inline" data-form="game"><label for="gIn">Game date</label><div class="row"><input id="gIn" class="in wide" type="date" min="${T}" value=""><button class="btn">Add game</button></div></form>
   ${games.length ? `<ul class="glist">${games.map(g => `<li>${svgIcon.ball}<span>${fmtL(g)}${g < T ? ' <small class="mute">(past)</small>' : ''}</span><button class="x" data-gdel="${g}" aria-label="Remove game on ${fmtL(g)}">✕</button></li>`).join('')}</ul>` : '<p class="mute small">No games added.</p>'}</section>
  <p class="foot">Cycle: Push · Pull · Legs · Rest · Upper · Lower · Rest</p>`;
}


/* ---------- barcode scan (Open Food Facts) ---------- */
let qrCtl = null;
function closeScanner() {
  stopLiveScan();
  UI.scan = null;
  renderScan();
}
function stopLiveScan() {
  try { if (qrCtl && qrCtl.stop) qrCtl.stop(); } catch (e) { }
  qrCtl = null;
  try { const v = $('#liveVideo'); if (v && v.srcObject) v.srcObject.getTracks().forEach(t => t.stop()); } catch (e) { }
}
function openScanner(opts) {
  const force = !!(opts && (opts.mock || opts.forceMock));
  UI.scan = { view: 'camera', mock: force, forceMock: force, live: false, error: '' };
  renderScan();
  if (force) return;
  startLiveScan().catch(() => { if (UI.scan && UI.scan.view === 'camera') { UI.scan.mock = true; renderScan(); } });
}
function parseOFF(data, barcode) {
  if (!data || data.status !== 1 || !data.product) return null;
  const p = data.product, n = p.nutriments || {};
  const name = p.product_name || p.product_name_en || 'Unknown product';
  const brand = p.brands || '';
  const serving = p.serving_size || '';
  const pServ = num(n.proteins_serving), kServ = num(n['energy-kcal_serving']);
  const p100 = num(n.proteins_100g != null ? n.proteins_100g : n.proteins);
  const k100 = num(n['energy-kcal_100g'] != null ? n['energy-kcal_100g'] : n['energy-kcal']);
  return {
    barcode, name, brand, serving,
    img: p.image_front_small_url || p.image_small_url || '',
    perServing: (pServ != null || kServ != null) ? { protein: pServ == null ? 0 : r1(pServ), kcal: kServ == null ? 0 : Math.round(kServ) } : null,
    per100: (p100 != null || k100 != null) ? { protein: p100 == null ? 0 : r1(p100), kcal: k100 == null ? 0 : Math.round(k100) } : null,
    live: true
  };
}
async function lookupBarcode(code) {
  const barcode = String(code || '').replace(/\D/g, '');
  if (barcode.length < 6) return toast('That barcode looks too short.');
  UI.scan = UI.scan || { view: 'camera' };
  UI.scan.loading = true; UI.scan.error = ''; renderScan();
  try {
    const r = await fetch('https://world.openfoodfacts.org/api/v2/product/' + barcode + '.json', { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('http ' + r.status);
    const prod = parseOFF(await r.json(), barcode);
    if (!prod || (!prod.perServing && !prod.per100)) {
      UI.scan = { view: 'camera', mock: true, error: 'No protein or calorie data for that barcode. Try another packaged food.' };
      renderScan(); return;
    }
    stopLiveScan();
    UI.scan = { view: 'result', product: prod, qty: 1, grams: 100, mode: prod.perServing ? 'serving' : 'per100', live: true };
    renderScan();
  } catch (e) {
    UI.scan = { view: 'camera', mock: true, error: 'Could not reach Open Food Facts. Check the connection and try again.' };
    renderScan();
  }
}
function scanTotals() {
  const sc = UI.scan, p = sc && sc.product; if (!p) return { protein: 0, kcal: 0 };
  if (sc.mode === 'serving' && p.perServing) {
    const q = sc.qty || 1;
    return { protein: r1((p.perServing.protein || 0) * q), kcal: Math.round((p.perServing.kcal || 0) * q) };
  }
  const g = sc.grams || 100;
  return { protein: r1(((p.per100 && p.per100.protein) || 0) * g / 100), kcal: Math.round(((p.per100 && p.per100.kcal) || 0) * g / 100) };
}
function addScanResult() {
  const sc = UI.scan; if (!sc || !sc.product) return;
  const t = scanTotals(), T = today();
  (S.protein[T] = S.protein[T] || []).push({ g: t.protein, kcal: t.kcal, l: sc.product.name, src: 'scan', barcode: sc.product.barcode });
  save(); closeScanner(); render();
  toast(`Added ${t.protein} g · ${t.kcal} kcal`, 'good');
  setTimeout(sysCheckCalories, 0);
}
async function startLiveScan() {
  if (UI.scan && UI.scan.forceMock) return Promise.reject(new Error('mock'));
  const host = $('#qrHost');
  // BarcodeDetector first
  if (window.BarcodeDetector && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    const video = $('#liveVideo'); if (!video) return Promise.reject(new Error('no video'));
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    video.srcObject = stream; await video.play();
    UI.scan.live = true; UI.scan.mock = false; renderScan();
    // re-get video after render
    const v = $('#liveVideo'); if (v && !v.srcObject) { v.srcObject = stream; await v.play(); }
    const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
    const tick = async () => {
      if (!UI.scan || UI.scan.view !== 'camera') return;
      try { const v2 = $('#liveVideo'); if (v2 && v2.readyState >= 2) { const codes = await det.detect(v2); if (codes && codes[0]) return lookupBarcode(codes[0].rawValue); } } catch (e) { }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return;
  }
  if (window.Html5Qrcode && navigator.mediaDevices) {
    const el = $('#qrHost'); if (!el) return Promise.reject(new Error('no host'));
    const qr = new Html5Qrcode('qrHost');
    qrCtl = qr;
    await qr.start({ facingMode: 'environment' }, { fps: 8, qrbox: { width: 220, height: 140 } }, text => { if (text) lookupBarcode(text); }, () => { });
    UI.scan.live = true; UI.scan.mock = false;
    return;
  }
  return Promise.reject(new Error('no scanner api'));
}
function renderScan() {
  const root = $('#scanRoot'); if (!root) return;
  const sc = UI.scan;
  if (!sc) { root.innerHTML = ''; return; }
  if (sc.view === 'result' && sc.product) {
    const p = sc.product, tot = scanTotals();
    const img = p.img || (p.barcode === '0811620021968' ? 'art/core-power-26.jpg' : '');
    const servingUi = p.perServing ? `<div class="qty"><span>Servings</span><button type="button" data-qty="-0.5" aria-label="Fewer servings">−</button><b>${sc.qty}</b><button type="button" data-qty="0.5" aria-label="More servings">+</button><small>${esc(p.serving || 'serving')}</small></div>` : `<div class="qty"><label for="gAmt">Grams</label><input id="gAmt" class="in wide" inputmode="numeric" value="${sc.grams}" aria-label="Grams of product"></div><p class="mute small">Per 100 g: ${p.per100 ? p.per100.protein + ' g protein, ' + p.per100.kcal + ' kcal' : '—'}</p>`;
    root.innerHTML = `<div class="scan-ov" role="dialog" aria-modal="true" aria-labelledby="scanTitle">
      <div class="scan-sheet">
        <h2 id="scanTitle">SCAN RESULT</h2>
        <p class="mute small">${p.live ? 'Looked up live on Open Food Facts.' : 'Example data.'} Barcode ${esc(p.barcode)}</p>
        <div class="result-card">
          <div class="rhead">${img ? `<img src="${esc(img)}" alt="">` : ''}<div><h3>${esc(p.name)}</h3><p class="mute small">${esc(p.brand)}</p></div></div>
          ${servingUi}
          <div class="result-macros"><div><small>Protein</small><b>${tot.protein} g</b></div><div><small>Calories</small><b>${tot.kcal}</b></div></div>
          <button class="btn" type="button" data-add-scan>Add to today</button>
          <button class="btn ghost" type="button" data-scan-close>Cancel</button>
        </div>
      </div>
    </div>`;
    const gAmt = $('#gAmt');
    if (gAmt) gAmt.addEventListener('input', () => { UI.scan.grams = Math.max(1, num(gAmt.value) || 1); const t = scanTotals(); const b = $$('.result-macros b'); if (b[0]) b[0].textContent = t.protein + ' g'; if (b[1]) b[1].textContent = String(t.kcal); });
    return;
  }
  // camera / mock
  root.innerHTML = `<div class="scan-ov" role="dialog" aria-modal="true" aria-labelledby="scanTitle">
    <div class="scan-sheet">
      <h2 id="scanTitle">SCAN BARCODE</h2>
      <p class="mute small">Point the camera at a packaged-food barcode, or type the number. Scanning only works for packaged foods with barcodes.</p>
      <div class="viewfinder">
        <video id="liveVideo" autoplay playsinline muted ${sc.mock || sc.forceMock ? 'hidden' : ''}></video>
        <div id="qrHost" ${sc.mock || sc.forceMock ? 'hidden' : ''}></div>
        ${(sc.mock || sc.forceMock) && !sc.live ? '<div class="mock-code" aria-hidden="true"></div>' : ''}
        <div class="scan-frame" aria-hidden="true"></div>
        <div class="scan-laser" aria-hidden="true"></div>
        <p class="scan-hint">${sc.loading ? 'Looking up product…' : (sc.live ? 'Scanning…' : 'Camera preview')}</p>
      </div>
      ${sc.error ? `<p class="mute small" style="color:#B91C1C">${esc(sc.error)}</p>` : ''}
      <form class="inline" data-form="barcode"><label for="bcIn">Manual barcode</label><div class="row"><input id="bcIn" class="in wide" inputmode="numeric" placeholder="e.g. 0811620021968" aria-label="Barcode number"><button type="button" class="btn" data-scan-lookup>Look up</button></div></form>
      <button class="btn ghost" type="button" data-scan-close style="width:100%;margin-top:10px">Close</button>
    </div>
  </div>`;
}

/* ---------- events ---------- */
function ensureLog(date, sid) { if (!S.logs[date]) S.logs[date] = { w: sid, blk: blockOf(date), sets: {}, variants: {}, done: false }; return S.logs[date]; }
function readRow(row) { const g = f => { const e = $(`[data-f="${f}"]`, row); return e ? e.value.trim() : null; }; return { w: g('w'), r: g('r') }; }
main.addEventListener('change', e => {
  const inp = e.target.closest('[data-hero-file]'); if (!inp || !inp.files || !inp.files[0]) return;
  const f = inp.files[0]; if (!f.type.startsWith('image/')) return toast('Choose a photo.');
  compressPhoto(f).then(d => { setPhoto(d); render(); toast('Photo saved on this device only.', 'good'); }).catch(() => toast('Could not use that image. Try a smaller one.'));
});
main.addEventListener('input', e => {
  const row = e.target.closest('.set'); if (!row) return;
  const card = row.closest('.ex'), v = UI.view, sid = sessionFor(v), log = ensureLog(v, sid), id = card.dataset.ex, i = +row.dataset.i;
  const arr = log.sets[id] = log.sets[id] || [], cur = readRow(row);
  arr[i] = { ...(arr[i] || {}), w: cur.w == null ? '' : cur.w, r: cur.r, done: arr[i] ? arr[i].done : false };
  for (let j = 0; j < i; j++) if (!arr[j]) arr[j] = { w: '', r: '', done: false };
  if (arr[i].done) { arr[i].done = false; row.classList.remove('done', 'pr'); $('.chk', row).setAttribute('aria-pressed', 'false'); }
  save();
});
main.addEventListener('input', e => { if (e.target.id === 'wkMin') { UI.wk.min = e.target.value; const p = $('#wkPrev'); if (p) p.innerHTML = wkPrevHtml(); } });
main.addEventListener('focusin', e => { if (e.target.matches('.set .in')) setTimeout(() => e.target.select(), 0); });
main.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.set .in')) { e.preventDefault(); $('.chk', e.target.closest('.set')).click(); } });
main.addEventListener('click', e => {
  if (e.target.closest('[data-qa-close]')) { UI.qaMenu = null; UI.qaDel = null; return render(); }
  const t = e.target.closest('button, a'); if (!t) return;
  const T = today();
  if (t.matches('[data-sys-class]')) return sysClassPopup();
  if (t.matches('[data-go]')) { e.preventDefault(); return go(t.dataset.go); }
  if (t.dataset.view) { UI.view = t.dataset.view; UI.pickStart = false; return render(); }
  if (t.matches('[data-startpick]')) { UI.pickStart = !UI.pickStart; return render(); }
  if (t.matches('[data-clear-art]')) { setPhoto(''); render(); return toast('Inspiration photo removed.'); }
  if (t.dataset.start) { ensureLog(UI.view, t.dataset.start); UI.pickStart = false; save(); return render(); }
  if (t.matches('.chk')) return toggleSet(t);
  if (t.matches('[data-add]')) { const id = t.closest('.ex').dataset.ex, log = ensureLog(UI.view, sessionFor(UI.view)), ex = sessOf(log).ex.find(x => x.id === id), arr = log.sets[id] = log.sets[id] || []; while (arr.length < ex.sets.length) arr.push({ w: '', r: '', done: false }); arr.push({ w: '', r: '', done: false }); save(); return render(); }
  if (t.dataset.variant) { const id = t.closest('.ex').dataset.ex, log = ensureLog(UI.view, sessionFor(UI.view)); log.variants = log.variants || {}; log.variants[id] = t.dataset.variant; S.lastVariant[id] = t.dataset.variant; save(); return render(); }
  if (t.matches('[data-finish]')) {
    const log = S.logs[UI.view]; const n = log ? volumeOf(log).sets : 0;
    if (!n) return toast('Log at least one set first.');
    log.done = true; log.t = new Date().toISOString(); cycFinish(log); save(); render(); window.scrollTo(0, 0); toast(`Session complete. Next: ${cycName(CYCLE[cycPos()])}.`, 'good'); sysAfterFinish(); return;
  }
  if (t.matches('[data-reopen]')) { S.logs[UI.view].done = false; cycUnfinish(S.logs[UI.view]); save(); return render(); }
  if (t.dataset.lift) { UI.lift = t.dataset.lift; return render(); }
  if (t.dataset.cycRest != null) { if (cycCompleteRest()) { save(); render(); window.scrollTo(0, 0); return toast(`Rest day complete. Next: ${cycName(CYCLE[cycPos()])}.`, 'good'); } return; }
  if (t.dataset.wkType) { UI.wk.type = t.dataset.wkType; return render(); }
  if (t.dataset.wkInt) { UI.wk.int = t.dataset.wkInt; return render(); }
  if (t.dataset.wkAdd != null) {
    const ty = wkType(UI.wk.type), min = Math.round(+UI.wk.min || 0);
    if (ty.perMin && (min < 5 || min > 300)) return toast('Enter minutes between 5 and 300.');
    const burn = wkBurn(ty.id, UI.wk.int, min);
    S.wk = S.wk || {}; (S.wk[T] = S.wk[T] || []).push({ id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type: ty.id, int: UI.wk.int, min: ty.perMin ? min : null, burn });
    save(); render(); return toast(`+${wkEarn(burn)} kcal earned (75% of ${burn}).`, 'good');
  }
  if (t.dataset.wkDel) { S.wk[T] = wkOf(T).filter(w => w.id !== t.dataset.wkDel); save(); render(); setTimeout(sysCheckCalories, 0); return toast('Workout removed.'); }
  if (t.dataset.qaNew != null) { UI.qaForm = 'new'; UI.qaMenu = null; return render(); }
  if (t.dataset.qaCancel != null) { UI.qaForm = null; return render(); }
  if (t.dataset.qaLog) { if (UI.qaHold) { UI.qaHold = false; return; } return qaLog(qaById(t.dataset.qaLog), 1); }
  if (t.dataset.qaMenu) { UI.qaMenu = t.dataset.qaMenu; UI.qaDel = null; UI.qaHold = false; return render(); }
  if (t.dataset.qaStar != null) { const ent = (S.protein[T] || [])[+t.dataset.qaStar]; if (ent) qaSaveFromEntry(ent); return; }
  if (t.dataset.qaSugSave != null) {
    const s = qaSuggest(); if (!s) return render();
    if (qaFindName(s.name)) { UI.qaForm = null; return toast('Already in Quick add.'); }
    qaEnsure(); S.quickAdds.push({ id: qaNewId(), name: s.name, g: s.g, kcal: s.kcal, note: '', uses: 0, last: Date.now() });
    save(); render(); return toast(`${s.name} saved to Quick add.`, 'good');
  }
  if (t.dataset.qaSugDismiss != null) {
    const s = qaSuggest(); if (s) { qaEnsure(); if (!S.qaDismissed.includes(qaNorm(s.name))) S.qaDismissed.push(qaNorm(s.name)); save(); }
    return render();
  }
  if (t.dataset.qaAct) {
    const q = qaById(UI.qaMenu); if (!q) { UI.qaMenu = null; return render(); }
    if (t.dataset.qaAct === 'edit') { UI.qaForm = q.id; UI.qaMenu = null; UI.qaDel = null; return render(); }
    if (t.dataset.qaAct === 'log2') { UI.qaMenu = null; UI.qaDel = null; return qaLog(q, 2); }
    if (t.dataset.qaAct === 'logh') { UI.qaMenu = null; UI.qaDel = null; return qaLog(q, 0.5); }
    if (t.dataset.qaAct === 'del') {
      if (UI.qaDel !== q.id) { UI.qaDel = q.id; return render(); }
      S.quickAdds = S.quickAdds.filter(x => x.id !== q.id); UI.qaMenu = null; UI.qaDel = null; save(); render(); return toast(`${q.name} removed from Quick add.`);
    }
    return;
  }
  if (t.matches('[data-scan]')) { openScanner({ mock: true }); return; }
  if (t.matches('[data-scan-close]')) { closeScanner(); return; }
  if (t.matches('[data-scan-lookup]')) { const v = ($('#bcIn') && $('#bcIn').value || '').replace(/\s+/g, ''); if (!v) return toast('Enter a barcode first.'); return lookupBarcode(v); }
  if (t.matches('[data-qty]')) { if (UI.scan && UI.scan.view === 'result') { UI.scan.qty = Math.max(0.25, r1((UI.scan.qty || 1) + (+t.dataset.qty))); renderScan(); } return; }
  if (t.matches('[data-add-scan]')) { return addScanResult(); }
  if (t.dataset.pdel) { S.protein[T].splice(+t.dataset.pdel, 1); save(); return render(); }
  if (t.dataset.sel) { UI.swapSel[t.dataset.game] = t.dataset.sel; return render(); }
  if (t.dataset.accept) {
    const s = suggestions().find(x => x.game === t.dataset.accept); if (!s) return;
    const to = UI.swapSel[s.game] && s.opts.includes(UI.swapSel[s.game]) ? UI.swapSel[s.game] : s.opts[0]; if (!to) return;
    applyMove(s.from, to, s.w, s.game); save(); render(); return toast(`${SESSIONS[s.w].name} moved to ${fmtL(to)}.`, 'good');
  }
  if (t.dataset.dismiss) { S.dismissed.push(t.dataset.dismiss); save(); render(); return toast('Keeping the original day.'); }
  if (t.dataset.gdel) { const g = t.dataset.gdel; S.games = S.games.filter(x => x !== g); S.moves = S.moves.filter(m => m.game !== g); S.dismissed = S.dismissed.filter(x => x !== g); save(); return render(); }
});
let qaHoldT = 0;
const qaClearHold = () => { if (qaHoldT) { clearTimeout(qaHoldT); qaHoldT = 0; } };
main.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-qa-log]');
  if (!b || e.target.closest('[data-qa-menu],[data-qa-new]')) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  UI.qaHold = false;
  qaHoldT = setTimeout(() => { UI.qaHold = true; UI.qaMenu = b.dataset.qaLog; UI.qaDel = null; render(); }, 500);
});
main.addEventListener('pointerup', qaClearHold);
main.addEventListener('pointercancel', qaClearHold);
main.addEventListener('lostpointercapture', qaClearHold);
main.addEventListener('contextmenu', e => {
  const b = e.target.closest('[data-qa-log], [data-qa-menu]');
  if (!b) return;
  e.preventDefault();
  qaClearHold();
  UI.qaMenu = b.dataset.qaLog || b.dataset.qaMenu;
  UI.qaDel = null;
  UI.qaHold = true;
  render();
});

document.addEventListener('submit', e => {
  if (e.target.dataset.form === 'barcode') {
    e.preventDefault();
    const v = ($('#bcIn') && $('#bcIn').value || '').replace(/\s+/g,'');
    if (!v) return toast('Enter a barcode first.');
    return lookupBarcode(v);
  }
});
main.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target.dataset.form, T = today(), inp = $('input', e.target);
  if (f === 'bw') {
    const v = num(inp.value); if (!v || v < 80 || v > 400) return toast('Enter a weight between 80 and 400 lb.');
    S.bw = S.bw.filter(x => x.d !== T); S.bw.push({ d: T, lb: r1(v) }); S.bw.sort((a, b) => a.d < b.d ? -1 : 1); save(); render(); return toast(`Logged ${fmtN(r1(v))} lb.`, 'good');
  }
  if (f === 'qa') {
    const name = ($('#qaName').value || '').trim(), g = Math.round(num($('#qaG').value) || 0), kcal = Math.round(num($('#qaK').value) || 0), note = ($('#qaNote').value || '').trim();
    const err = qaValidate(name, g, kcal); if (err) return toast(err);
    qaEnsure();
    if (UI.qaForm && UI.qaForm !== 'new') {
      const q = qaById(UI.qaForm); if (!q) { UI.qaForm = null; return render(); }
      const clash = qaFindName(name); if (clash && clash.id !== q.id) return toast('A quick add with that name already exists.');
      q.name = name; q.g = g; q.kcal = kcal; q.note = note;
    } else {
      if (qaFindName(name)) return toast('A quick add with that name already exists.');
      S.quickAdds.push({ id: qaNewId(), name, g, kcal, note, uses: 0, last: Date.now() });
    }
    UI.qaForm = null; save(); render(); return toast(`${name} saved to Quick add.`, 'good');
  }
  if (f === 'nutrition') {
    const g = Math.round(num($('#pIn').value) || 0), kcal = Math.round(num($('#kIn').value) || 0), l = ($('#lIn').value || 'Custom').trim();
    if ((g < 0 || g > 200) || (kcal < 0 || kcal > 5000) || (!g && !kcal)) return toast('Enter protein (0–200 g) and/or calories (0–5000).');
    (S.protein[T] = S.protein[T] || []).push({ g, kcal, l, src: 'custom' }); save(); render(); setTimeout(sysCheckCalories, 0); return toast(`+${g} g · +${kcal} kcal`);
  }
  if (f === 'game') {
    const v = inp.value; if (!v) return toast('Pick a game date first.');
    if (v < T) return toast('Pick today or a future date.'); if (isGame(v)) return toast('That game is already added.');
    S.games.push(v); S.dismissed = S.dismissed.filter(x => x !== v); save(); render();
    const s = suggestions().find(x => x.game === v); return toast(s ? `Game added. Lifts on ${fmtL(s.from)} conflict. See the swap.` : 'Game added. No lift conflicts.', s ? 'warn' : 'good');
  }
});
function toggleSet(btn) {
  const row = btn.closest('.set'), card = row.closest('.ex'), v = UI.view, log = ensureLog(v, sessionFor(v)), id = card.dataset.ex, i = +row.dataset.i;
  const ex = sessOf(log).ex.find(x => x.id === id), arr = log.sets[id] = log.sets[id] || [];
  while (arr.length < i) arr.push({ w: '', r: '', done: false });
  if (arr[i] && arr[i].done) { arr[i].done = false; save(); return render(); }
  const c = readRow(row), r = num(c.r), w = c.w == null ? 0 : num(c.w);
  if (!r || (ex.kind === 'wr' && w == null)) { toast(ex.kind === 'wr' ? 'Enter weight and reps first.' : 'Enter reps first.'); const inp = $('.in:placeholder-shown', row) || $('.in', row); return inp && inp.focus(); }
  const before = computeStats(); arr[i] = { ...(arr[i] || {}), w: ex.kind === 'wr' ? w : '', r, done: true }; if (!log.st) log.st = new Date().toISOString(); save();
  const after = computeStats(), lid = liftId(log, ex), a = (after.by[lid] || []).find(s => s.d === v), hadPrev = (before.by[lid] || []).some(s => s.d < v);
  render();
  if (a && a.pr) { toast(`NEW PR · ${LIFTS[lid].name} e1RM ${Math.round(a.e)} lb`, 'pr'); navigator.vibrate && navigator.vibrate([30, 40, 60]); }
  else toast(['Logged. Stay cold.', 'Set banked.', 'Output recorded.', 'Next.'][i % 4]);
}
$('.tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { UI.pickStart = false; if (b.dataset.tab === 'train') UI.view = today(); go(b.dataset.tab); } });
const dlg = $('#settings');
function fillGoals() {
  const k = $('#kcalGoal'), p = $('#proteinGoal');
  if (k) k.value = String(kcalBase());
  if (p) p.value = String(proteinGoal());
}
function saveGoals() {
  const k = parseGoal($('#kcalGoal') && $('#kcalGoal').value);
  const p = parseGoal($('#proteinGoal') && $('#proteinGoal').value);
  if (k == null || k < 1200 || k > 6000) { toast('Enter base daily calories between 1,200 and 6,000 kcal.'); return false; }
  if (p == null || p < 50 || p > 400) { toast('Enter a daily protein goal between 50 and 400 g.'); return false; }
  S.kcalGoal = k; S.proteinGoal = p; save();
  fillGoals();
  toast('Saved: ' + p + '–' + (p + PROT_SPAN) + ' g protein · ' + k.toLocaleString() + ' base kcal/day.', 'good');
  render();
  return true;
}
function requestCloseSettings() {
  const kEl = $('#kcalGoal'), pEl = $('#proteinGoal');
  const k = parseGoal(kEl && kEl.value), p = parseGoal(pEl && pEl.value);
  const changed = (k != null && k !== kcalBase()) || (p != null && p !== proteinGoal()) ||
    (kEl && String(kEl.value).replace(/,/g, '').replace(/\s/g, '') !== String(kcalBase())) ||
    (pEl && String(pEl.value).replace(/,/g, '').replace(/\s/g, '') !== String(proteinGoal()));
  if (changed) { if (!saveGoals()) return; }
  dlg.close();
}
$('#openSettings').addEventListener('click', () => { fillGoals(); dlg.showModal(); });
dlg.addEventListener('click', e => { if (e.target === dlg) requestCloseSettings(); });
const settingsForm = $('#settingsForm');
if (settingsForm) settingsForm.addEventListener('submit', e => { e.preventDefault(); saveGoals(); });
function maybeSaveGoals() {
  const k = parseGoal($('#kcalGoal') && $('#kcalGoal').value);
  const p = parseGoal($('#proteinGoal') && $('#proteinGoal').value);
  if (k == null || p == null || k < 1200 || k > 6000 || p < 50 || p > 400) return;
  if (k === kcalBase() && p === proteinGoal()) return;
  saveGoals();
}
['kcalGoal', 'proteinGoal'].forEach(id => {
  const el = $('#' + id); if (!el) return;
  el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveGoals(); } });
  el.addEventListener('change', maybeSaveGoals);
  el.addEventListener('blur', maybeSaveGoals);
});
function confirmBtn(id, label, fn) {
  const b = $(id); b.addEventListener('click', () => {
    if (UI.confirm === id) { UI.confirm = null; b.textContent = label; fn(); dlg.close(); return; }
    UI.confirm = id; b.textContent = 'Tap again to confirm'; setTimeout(() => { if (UI.confirm === id) { UI.confirm = null; b.textContent = label; } }, 4000);
  });
}
confirmBtn('#resetDemo', 'Load sample data', () => { S = seed(); sysInit(true); save(); UI.view = today(); UI.lift = 'bench'; UI.tab = 'train'; render(); toast('Sample data loaded.', 'good'); });
confirmBtn('#clearAll', 'Start fresh (empty log)', () => { S = { v: 1, logs: {}, bw: [{ d: today(), lb: START_BW }], protein: {}, games: [], moves: [], dismissed: [], lastVariant: {}, kcalGoal: kcalBase(), proteinGoal: proteinGoal(), quickAdds: [], qaDismissed: [], cyc: { pos: 0, rests: [] }, wk: {} }; sysInit(true); save(); UI.view = today(); render(); toast('Fresh start. Weigh-in set to 188 lb.'); });


$('#scanRoot').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.matches('[data-scan-close]')) { closeScanner(); return; }
  if (t.matches('[data-scan-lookup]')) { const v = ($('#bcIn') && $('#bcIn').value || '').replace(/\s+/g, ''); if (!v) return toast('Enter a barcode first.'); return lookupBarcode(v); }
  if (t.matches('[data-qty]')) { if (UI.scan && UI.scan.view === 'result') { UI.scan.qty = Math.max(0.25, r1((UI.scan.qty || 1) + (+t.dataset.qty))); renderScan(); } return; }
  if (t.matches('[data-add-scan]')) { return addScanResult(); }
});
$('#saveGoals').addEventListener('click', () => saveGoals());
$('#closeSettings').addEventListener('click', () => requestCloseSettings());

load(); sysInit(); render();
renderScan();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('sw.js').catch(() => { });
  if (navigator.serviceWorker.controller) {
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return;
      reloading = true;
      location.reload();
    });
  }
}

window.__demo = {
  version: APP_VERSION,
  openScanner: () => openScanner({ mock: true }),
  showResult: (prod) => { stopLiveScan(); UI.scan = { view: 'result', product: prod, qty: 1, grams: 100, mode: prod.perServing ? 'serving' : 'per100', live: !!prod.live }; renderScan(); },
  lookup: lookupBarcode
};
