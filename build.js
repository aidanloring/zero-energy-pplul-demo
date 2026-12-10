'use strict';
/* ZERO ENERGY — BUILD layer (v23). Build-responsive XP: overload, build targets, e1RM power-ups,
   physique balance, strength gates, daily bonus quests, weak-point checks.
   Loaded after system.js, before app.js. Uses app.js globals only at call time.
   Everything is derived from S.logs / S.bw / S.games / S.protein on every call, so XP replays deterministically.
   Stored here: log.st (first set time), S.xp = { qc: {date: [questIds self-checked]}, gseen: [gateIds already celebrated] }.
   v23: per-set RIR and form/pain inputs were removed. Leftover s.rir / s.flag in old logs is ignored (harmless).

   ======================================================================================
   BUILD_CFG — every tunable number lives here.
   [P] = Pulse coaching targets (Pulse - Health Bot, 2026-12-05).
   [F] = Forge placeholder (Pulse did not specify; swap in real values when Pulse sends them).
   ====================================================================================== */
const BUILD_CFG = {
  SOURCE: 'Pulse coaching targets · 2026-12-05',
  BW_DEFAULT: 188,                                   /* [P] lb; editable in Settings (S.bwDefault). Logged weigh-ins win. */
  E1RM: { minReps: 3, maxReps: 10 },                 /* [P] e1RM only from 3–10 rep sets, Epley w*(1+r/30). No 1RM testing. */
  /* [P] build targets as × bodyweight, milestones [M1, M2, GOAL]. lifts: {liftId: factor to barbell-equivalent} */
  TARGETS: [
    { id: 'bench', name: 'Bench', kind: 'e1rm', ms: [0.75, 1.0, 1.25], lifts: { bench: 1, dbbench: 1.8, machpress: 1, inclbb: 1 } },  /* factors [F] (reuse SYSTEM STAT_GROUPS) */
    { id: 'squat', name: 'Squat', kind: 'e1rm', ms: [1.0, 1.25, 1.5], lifts: { squat: 1, frontsq: 1.25 } },
    { id: 'hinge', name: 'RDL / trap bar', kind: 'e1rm', ms: [1.0, 1.25, 1.5], lifts: { rdl: 1, trapbar: 1 } },
    { id: 'ohp', name: 'Overhead press', kind: 'e1rm', ms: [0.5, 0.6, 0.75], lifts: { smp: 1, sdp: 1.6, arnold: 1.5 } },          /* DB factors [F] */
    { id: 'row', name: 'DB row · per hand × 10', kind: 'load10', ms: [0.3, 0.35, 0.4], lifts: { dbrow: 1 } },                   /* load at ≥10 reps, not e1RM */
    { id: 'pullup', name: 'Strict pull-ups', kind: 'reps', ms: [5, 8, 12], lifts: { pullup: 1 }, bonus: { w: 25, r: 5 } }       /* BW reps; bonus +25 lb × 5 */
  ],
  TARGET_XP: { perSetMax: 5, pullupBonus: 10 },      /* [F] per planned working set: perSetMax × (value / goal), capped at 1 */
  /* [P] overload rules; XP sizes [F] */
  OVERLOAD: {
    stepUpper: 5, stepLower: 10,                     /* [P] +5 lb upper / +10 lb lower at same reps */
    loadXP: 10, perExtraStep: 2, extraStepsMax: 3,   /* [F] */
    repXP: 4, repsMax: 3,                            /* [F] per extra rep at same weight */
    topRangeXP: 5,                                   /* [F] all planned sets at the top of the rep range */
    liftCap: 20, dayCap: 60,                         /* [F] */
    maxJumpPct: 0.10, jumpLookbackDays: 14,          /* [P] >10% week-over-week load jump = no bonus (a single minimum step is always allowed [F]) */
    bwDropPerWeek: 1.5                               /* [P] lb/week (7-day avg vs prior 7-day avg) */
  },
  POWER_UP: { base: 15, perPct: 1, cap: 30 },        /* [F] new e1RM high (3–10 reps): base + 1 XP per 1% gain, capped */
  /* [P] weekly working-set targets [lo, hi] and look weight. In-season game weeks use × GAME_WEEK. */
  GROUPS: {
    delts: { name: 'Side delts', lo: 10, hi: 16, w: 1.3 },
    back: { name: 'Back / lats', lo: 12, hi: 16, w: 1.3 },
    chest: { name: 'Chest', lo: 8, hi: 12, w: 1.0 },
    biceps: { name: 'Biceps', lo: 6, hi: 10, w: 1.0 },
    triceps: { name: 'Triceps', lo: 6, hi: 10, w: 1.0 },
    core: { name: 'Core', lo: 6, hi: 9, w: 1.0 },
    quads: { name: 'Quads', lo: 8, hi: 12, w: 0.8 },
    hams: { name: 'Hams / glutes', lo: 8, hi: 12, w: 0.8 },
    calves: { name: 'Calves', lo: 6, hi: 6, w: 0.5 }
  },
  GAME_WEEK: 0.7,                                    /* [P] */
  GROUP_XP: 20,                                      /* [F] × look weight, once per group per week when the weekly target is reached */
  /* [F] exercise -> muscle groups (primary 1 set, secondary 0.5 set). Every lift id in Blocks A/B/C is mapped. */
  MUSCLES: {
    bench: { chest: 1, triceps: .5 }, dbbench: { chest: 1, triceps: .5 }, incline: { chest: 1, triceps: .5 }, inclbb: { chest: 1, triceps: .5 }, machpress: { chest: 1, triceps: .5 },
    dip: { triceps: 1, chest: .5 }, adip: { triceps: 1, chest: .5 },
    latpd: { back: 1, biceps: .5 }, cgpd: { back: 1, biceps: .5 }, ngpd: { back: 1, biceps: .5 }, pullup: { back: 1, biceps: .5 }, apullup: { back: 1, biceps: .5 },
    cablerow: { back: 1, biceps: .5 }, csrow: { back: 1, biceps: .5 }, widerow: { back: 1, biceps: .5 }, dbrow: { back: 1, biceps: .5 }, tbar: { back: 1, biceps: .5 }, sarow: { back: 1, biceps: .5 },
    sdp: { delts: .5, triceps: .5 }, smp: { delts: .5, triceps: .5 }, arnold: { delts: .5, triceps: .5 },
    lateral: { delts: 1 }, clat: { delts: 1 }, dblat: { delts: 1 }, mlat: { delts: 1 }, reardelt: { delts: .5, back: .5 },
    curl: { biceps: 1 }, hammer: { biceps: 1 }, ezcurl: { biceps: 1 }, pushdown: { triceps: 1 }, ohtri: { triceps: 1 },
    crunch: { core: 1 }, deadbug: { core: 1 }, cablecrunch: { core: 1 }, declsit: { core: 1 }, plank: { core: 1 }, sideplank: { core: 1 }, hkr: { core: 1 }, hlr: { core: 1 }, abwheel: { core: 1 }, pallof: { core: 1 }, woodchop: { core: 1 },
    squat: { quads: 1, hams: .5 }, frontsq: { quads: 1 }, goblet: { quads: 1 }, legpress: { quads: 1, hams: .5 }, legext: { quads: 1 }, bulg: { quads: 1, hams: .5 },
    lunge: { quads: 1, hams: .5 }, revlunge: { quads: 1, hams: .5 }, latlunge: { quads: 1, hams: .5 }, stepup: { quads: 1, hams: .5 },
    rdl: { hams: 1 }, trapbar: { hams: 1, quads: .5 }, slrdl: { hams: 1 }, hipthrust: { hams: 1 }, glutebr: { hams: 1 }, legcurl: { hams: 1 }, slegcurl: { hams: 1 }, lyleg: { hams: 1 },
    calf: { calves: 1 }, scalf: { calves: 1 }, stcalf: { calves: 1 }
  },
  PRESS_IDS: ['sdp', 'smp', 'arnold'],               /* [F] overhead pressing (counts with chest as "pressing" for the pull vs press check) */
  /* [P] strength gates, in order. Cleared by a logged set (weight × reps) or by e1RM from a 3–10 rep set. Never max attempts.
     Gate lifts are the barbell lifts only [F] (DB variants don't clear barbell gates). titles/badges [F] */
  GATES: [
    { n: 1, name: 'Bench 135 × 5', any: [{ t: 'set', lifts: ['bench'], w: 135, r: 5 }], title: 'Plate Bearer' },
    { n: 2, name: '5 strict pull-ups', any: [{ t: 'reps', lifts: ['pullup'], r: 5 }], title: 'Wall Climber' },
    { n: 3, name: 'Squat 185 × 5', any: [{ t: 'set', lifts: ['squat'], w: 185, r: 5 }], title: 'Iron Legs' },
    { n: 4, name: 'OHP 95 × 5', any: [{ t: 'set', lifts: ['smp'], w: 95, r: 5 }], title: 'Sky Press' },
    { n: 5, name: 'RDL / trap 225 × 8', any: [{ t: 'set', lifts: ['rdl', 'trapbar'], w: 225, r: 8 }], title: 'Posterior Chain' },
    { n: 6, name: 'Bench 185 × 3 or e1RM ≥ bodyweight', any: [{ t: 'set', lifts: ['bench'], w: 185, r: 3 }, { t: 'e1rm', lifts: ['bench'], bw: 1.0 }], title: 'Bodyweight Bencher' },
    { n: 7, name: 'Squat 225 × 5', any: [{ t: 'set', lifts: ['squat'], w: 225, r: 5 }], title: 'Two-Plate Squatter' },
    { n: 8, name: '10 strict pull-ups', any: [{ t: 'reps', lifts: ['pullup'], r: 10 }], title: 'V-Taper' },
    { n: 9, name: 'Squat e1RM ≥ 280', any: [{ t: 'e1rm', lifts: ['squat'], v: 280 }], title: 'Restriction Breaker' },
    { n: 10, name: 'Bench e1RM ≥ 235', any: [{ t: 'e1rm', lifts: ['bench'], v: 235 }], title: 'Heavenly Frame' }
  ],
  GATE_XP: 250,                                      /* [F] one-time per gate */
  /* [P] daily bonus quest pool; 2–3 per session day, seeded by date. XP [F] */
  QUESTS: { min: 2, max: 3, xp: 15, proteinG: 180, sessionMin: 75 },
  QUEST_POOL: [
    { id: 'allsets', label: 'Finish all prescribed sets' },
    { id: 'warmup', label: 'Warm-up done' },
    { id: 'beat', label: 'Beat one lift by 1 rep or 5 lb' },
    { id: 'ecc', label: '3-sec eccentric on laterals' },
    { id: 'protein', label: 'Protein ≥ 180 g' },
    { id: 'sleep', label: 'Slept 8 h+' },
    { id: 'plyo', label: 'Plyos under 25 jumps, fresh' },
    { id: 'mobility', label: '10-min mobility' },
    { id: 'water', label: 'Hit your water goal' },
    { id: 'bwlog', label: 'Weekly bodyweight logged' },
    { id: 'time', label: 'Session ≤ 75 min' }
  ],
  /* [P] weak-point rules */
  WEAK: { underPct: 0.7, weeks: 2, lookbackWeeks: 6, stallWeeks: 3, priority: ['delts', 'back', 'chest', 'biceps', 'triceps', 'core', 'quads', 'hams', 'calves'] },
  STALL_TARGET: { chest: 'bench', quads: 'squat', hams: 'hinge', delts: 'ohp', back: 'row' }   /* [F] group -> its main lift target */
};

/* ---------- small helpers ---------- */
const BX = BUILD_CFG;
const bxRound = n => Math.round(n);
const bxBW = d => { const v = (typeof bwOn === 'function') ? bwOn(d) : BX.BW_DEFAULT; return v > 0 ? v : BX.BW_DEFAULT; };
const bxIsLower = lid => (typeof SYS_LEG_IDS !== 'undefined' && SYS_LEG_IDS.includes(lid));
const bxStep = lid => bxIsLower(lid) ? BX.OVERLOAD.stepLower : BX.OVERLOAD.stepUpper;
const bxGrind = s => false;                                           /* v23: RIR input removed; leftover s.rir is ignored */
const bxValid = s => !!(s && s.done);                                 /* leftover s.flag is ignored */
/* Epley e1RM, only for 3–10 reps (else 0). Bodyweight lifts add bodyweight. */
function bxE1(lid, w, r, d) {
  const ex = LIFTS[lid]; if (!ex || w == null || !r) return 0;
  if (r < BX.E1RM.minReps || r > BX.E1RM.maxReps) return 0;
  const load = (ex.bwBased ? bxBW(d) : 0) + w; if (load <= 0) return 0;
  return load * (1 + r / 30);
}
const bxTargetOf = lid => BX.TARGETS.find(t => t.lifts[lid] != null) || null;
const bxGoalVal = (t, d, i) => t.kind === 'reps' ? t.ms[i] : t.ms[i] * bxBW(d);
/* the "value" a set contributes to a build target (0 if it doesn't qualify) */
function bxTargetVal(t, lid, s, d) {
  if (!bxValid(s)) return 0;
  const w = num(s.w), r = num(s.r); if (r == null) return 0;
  if (t.kind === 'e1rm') return bxE1(lid, w, r, d) * t.lifts[lid];
  if (t.kind === 'load10') return r >= 10 ? (w || 0) * t.lifts[lid] : 0;
  if (t.kind === 'reps') return (w || 0) >= 0 ? r : 0;
  return 0;
}
function bxHash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function bxRng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const bxMon = d => addDays(d, -((dow(d) + 6) % 7));
const bxGameWeek = mon => (S.games || []).some(g => g >= mon && g <= addDays(mon, 6));
const bxGroupTarget = (g, mon) => { const c = BX.GROUPS[g]; const k = bxGameWeek(mon) ? BX.GAME_WEEK : 1; return { lo: Math.round(c.lo * k * 10) / 10, hi: Math.round(c.hi * k * 10) / 10, game: k < 1 }; };
function bxState() { if (!S) return { qc: {}, gseen: [] }; if (!S.xp || typeof S.xp !== 'object') S.xp = { qc: {}, gseen: null }; S.xp.qc = S.xp.qc || {}; return S.xp; }

/* 7-day average bodyweight vs the 7 days before. Returns lb lost per week (positive = dropping), or null without data. */
function bxBwDrop(d) {
  const a = [], b = [];
  (S.bw || []).forEach(e => { const k = diff(d, e.d); if (k >= 0 && k < 7) a.push(e.lb); else if (k >= 7 && k < 14) b.push(e.lb); });
  if (!a.length || !b.length) return null;
  const av = x => x.reduce((s, v) => s + v, 0) / x.length;
  return av(b) - av(a);
}

/* ---------- context: one pass over the log ---------- */
/* hist[lid] = [{d, ex, sets:[{...set, i, plan}]}] chronological, done sets only */
function bxCtx() {
  const days = Object.keys(S.logs).sort(), hist = {}, byDay = {};
  days.forEach(d => {
    const log = S.logs[d], sess = sessOf(log); if (!sess) return;
    const ent = byDay[d] = { d, log, sess, lifts: [] };
    sess.ex.forEach(ex => {
      const lid = liftId(log, ex);
      const sets = (log.sets[ex.id] || []).map((s, i) => s && s.done ? { ...s, w: num(s.w), r: num(s.r), i, plan: i < ex.sets.length } : null).filter(Boolean);
      const e = { d, ex, lid, sets };
      ent.lifts.push(e);
      if (sets.length) (hist[lid] = hist[lid] || []).push(e);
    });
  });
  const ctx = { days, hist, byDay, day: {}, gates: {}, groupAward: {} };
  bxGates(ctx); bxGroups(ctx);
  return ctx;
}
const bxPrev = (ctx, lid, d) => { const h = ctx.hist[lid] || []; let p = null; for (const e of h) { if (e.d < d) p = e; else break; } return p; };

/* day-level blocks: no overload / target / power-up bonus on these days */
function bxDayBlocks(ctx, d) {
  const out = [], ent = ctx.byDay[d];
  if (isGame(d)) out.push({ k: 'game', label: 'Game day: no bonus XP for lifting' });
  else if (isGame(addDays(d, 1))) out.push({ k: 'game', label: 'Game tomorrow: no bonus XP for lifting' });
  const drop = bxBwDrop(d);
  if (drop != null && drop > BX.OVERLOAD.bwDropPerWeek) out.push({ k: 'bw', label: `Bodyweight down ${drop.toFixed(1)} lb this week: no bonus XP` });
  return out;
}

/* per-lift overload analysis for one day (raw = before day blocks) */
function bxLiftDay(ctx, e) {
  const O = BX.OVERLOAD, lid = e.lid, ex = e.ex, d = e.d, plan = e.sets.filter(s => s.plan);
  const res = { lid, name: LIFTS[lid] ? LIFTS[lid].name : ex.name, ovr: 0, ovrKind: '', ovrTxt: '', top: 0, pwr: 0, pwrFrom: 0, pwrTo: 0, tgt: 0, beatSets: [], blocked: '', grind: 0, extra: e.sets.length - plan.length };
  res.grind = e.sets.filter(bxGrind).length;
  if (ex.kind === 't') return res;
  const prev = bxPrev(ctx, lid, d), pplan = prev ? prev.sets.filter(s => s.plan) : [];
  /* load jump guard */
  if (prev && ex.kind === 'wr' && diff(d, prev.d) <= O.jumpLookbackDays) {
    const bw = Math.max(0, ...plan.map(s => s.w || 0)), pw = Math.max(0, ...pplan.map(s => s.w || 0));
    if (pw > 0 && (bw - pw) / pw > O.maxJumpPct && (bw - pw) > bxStep(lid)) res.blocked = `${res.name}: load jump > ${Math.round(O.maxJumpPct * 100)}% vs last time`;
  }
  /* overload vs last session, set by set */
  if (prev && pplan.length) {
    let best = 0, kind = '', txt = '';
    plan.forEach((s, j) => {
      if (!bxValid(s)) return;
      const p = pplan[Math.min(j, pplan.length - 1)]; if (!p) return;
      let sc = 0, k = '', t = '';
      if (ex.kind === 'wr') {
        const st = bxStep(lid), dw = (s.w || 0) - (p.w || 0);
        if (dw >= st && s.r >= p.r) { const extra = Math.min(O.extraStepsMax, Math.floor(dw / st) - 1); sc = O.loadXP + O.perExtraStep * extra; k = 'load'; t = `+${fmtN(dw)} lb`; }
        else if (Math.abs(dw) < 0.01 && s.r >= p.r + 1) { const n = Math.min(O.repsMax, s.r - p.r); sc = O.repXP * n; k = 'rep'; t = `+${n} rep${n > 1 ? 's' : ''}`; }
      } else if (ex.kind === 'r' && s.r >= p.r + 1) { const n = Math.min(O.repsMax, s.r - p.r); sc = O.repXP * n; k = 'rep'; t = `+${n} rep${n > 1 ? 's' : ''}`; }
      if (sc) res.beatSets.push(s.i);
      if (sc > best) { best = sc; kind = k; txt = t; }
    });
    res.ovr = best; res.ovrKind = kind; res.ovrTxt = txt;
  }
  /* all planned sets at the top of the rep range */
  if (plan.length >= ex.sets.length && plan.every((s, j) => bxValid(s) && s.r >= (ex.sets[j] || ex.sets[ex.sets.length - 1]).hi)) res.top = O.topRangeXP;
  /* e1RM power-up (tracked weighted lifts, 3–10 reps) */
  if (typeof isTracked === 'function' && isTracked(lid)) {
    const cur = Math.max(0, ...plan.map(s => bxValid(s) ? bxE1(lid, s.w, s.r, d) : 0));
    let pb = 0; (ctx.hist[lid] || []).forEach(h => { if (h.d < d) h.sets.forEach(s => { if (s.plan && bxValid(s)) pb = Math.max(pb, bxE1(lid, s.w, s.r, h.d)); }); });
    if (cur > 0 && pb > 0 && cur > pb + 0.01) {
      const pct = (cur / pb - 1) * 100;
      res.pwr = Math.min(BX.POWER_UP.cap, BX.POWER_UP.base + BX.POWER_UP.perPct * Math.floor(pct));
      res.pwrFrom = pb; res.pwrTo = cur;
    }
  }
  /* build target XP per planned working set */
  const t = bxTargetOf(lid);
  if (t) {
    const goal = bxGoalVal(t, d, 2);
    plan.forEach(s => { const v = bxTargetVal(t, lid, s, d); if (v > 0) res.tgt += bxRound(BX.TARGET_XP.perSetMax * Math.min(1, v / goal)); });
    if (t.bonus && plan.some(s => bxValid(s) && (s.w || 0) >= t.bonus.w && s.r >= t.bonus.r)) res.tgt += BX.TARGET_XP.pullupBonus;
  }
  res.ovr = Math.min(O.liftCap, res.ovr + res.top) - res.top;   /* overload + top-range share the per-lift cap */
  return res;
}

/* ---------- strength gates (one-time, chronological) ---------- */
function bxGateTest(c, e, d) {
  if (!c.lifts.includes(e.lid)) return false;
  return e.sets.some(s => {
    if (!s.done) return false;
    const w = s.w || 0, r = s.r || 0;
    if (c.t === 'reps') return w >= 0 && r >= c.r;
    if (c.t === 'set') return (w >= c.w && r >= c.r) || bxE1(e.lid, w, r, d) >= c.w * (1 + c.r / 30) - 0.01;
    if (c.t === 'e1rm') return bxE1(e.lid, w, r, d) >= (c.v != null ? c.v : c.bw * bxBW(d)) - 0.01;
    return false;
  });
}
function bxGates(ctx) {
  ctx.days.forEach(d => {
    const ent = ctx.byDay[d]; if (!ent) return;
    BX.GATES.forEach(g => {
      if (ctx.gates[g.n]) return;
      if (ent.lifts.some(e => g.any.some(c => bxGateTest(c, e, d)))) ctx.gates[g.n] = d;
    });
  });
}

/* ---------- physique balance: weekly planned working sets per group ---------- */
function bxWeekSets(ctx, mon, upTo) {
  const out = {}; Object.keys(BX.GROUPS).forEach(g => out[g] = 0);
  for (let i = 0; i < 7; i++) {
    const d = addDays(mon, i); if (upTo && d > upTo) break;
    const ent = ctx.byDay[d]; if (!ent) continue;
    ent.lifts.forEach(e => { const m = BX.MUSCLES[e.lid] || BX.MUSCLES[e.ex.id]; if (!m) return; const n = e.sets.filter(s => s.plan).length; Object.keys(m).forEach(g => out[g] += n * m[g]); });
  }
  return out;
}
function bxGroups(ctx) {
  const weeks = [...new Set(ctx.days.map(bxMon))];
  weeks.forEach(mon => {
    const hit = {};
    for (let i = 0; i < 7; i++) {
      const d = addDays(mon, i); if (!ctx.byDay[d]) continue;
      const cum = bxWeekSets(ctx, mon, d);
      Object.keys(BX.GROUPS).forEach(g => {
        if (hit[g]) return; const tg = bxGroupTarget(g, mon);
        if (cum[g] >= tg.lo - 1e-9) { hit[g] = d; (ctx.groupAward[d] = ctx.groupAward[d] || []).push(g); }
      });
    }
  });
}

/* ---------- daily bonus quests ---------- */
function bxQuestPick(d, sess) {
  const pool = BX.QUEST_POOL.filter(q => q.id !== 'ecc' || (sess && sess.ex.some(e => (BX.MUSCLES[e.id] || {}).delts === 1)));
  const r = bxRng(bxHash('zq|' + d)), a = pool.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  const n = BX.QUESTS.min + Math.floor(r() * (BX.QUESTS.max - BX.QUESTS.min + 1));
  return a.slice(0, n);
}
/* returns [{id,label,auto,done,why}] */
function bxQuests(d, ctx, liftRes) {
  const sid = sessionFor(d); if (!sid) return [];
  const log = S.logs[d], sess = log ? sessOf(log) : sessOn(d, sid);
  const qc = (bxState().qc[d]) || [];
  const sets = log ? sess.ex.flatMap(ex => (log.sets[ex.id] || []).filter(s => s && s.done).map(s => ({ s, ex }))) : [];
  return bxQuestPick(d, sess).map(q => {
    let auto = null, why = '';
    switch (q.id) {
      case 'allsets': auto = !!log && sess.ex.every(ex => (log.sets[ex.id] || []).slice(0, ex.sets.length).filter(s => s && s.done).length >= ex.sets.length); why = 'auto · from your log'; break;
      case 'beat': auto = (liftRes || []).some(l => l.ovrKind); why = 'auto · vs last session'; break;
      case 'protein': if (S.protein && S.protein[d] && S.protein[d].length) { auto = proteinOf(d) >= BX.QUESTS.proteinG; why = `auto · ${Math.round(proteinOf(d))} g logged`; } break;
      case 'bwlog': auto = (S.bw || []).some(e => { const k = diff(d, e.d); return k >= 0 && k < 7; }); why = 'auto · Nutrition tab weigh-in'; break;
      case 'time': if (log && log.st && log.t && /T/.test(log.t) && log.t.length > 16) { const m = (new Date(log.t) - new Date(log.st)) / 6e4; if (isFinite(m) && m > 0) { auto = m <= BX.QUESTS.sessionMin; why = `auto · ${Math.round(m)} min`; } } break;
    }
    const done = auto != null ? auto : qc.includes(q.id);
    return { id: q.id, label: q.label, auto: auto != null, done: !!done, why: auto != null ? why : 'tap to self-check' };
  });
}

/* ---------- the day's build XP (added to lifting base BEFORE class bonus and streak multiplier) ---------- */
function bxDay(d, ctx) {
  ctx = ctx || bxCtx();
  if (ctx.day[d]) return ctx.day[d];
  const ent = ctx.byDay[d];
  const R = { ovr: 0, top: 0, pwr: 0, tgt: 0, grp: 0, gate: 0, quest: 0, total: 0, items: [], blocked: [], lifts: [], groups: [], gates: [], quests: [], grind: 0, flag: 0, extra: 0 };
  ctx.day[d] = R;
  if (!ent) return R;
  const blocks = bxDayBlocks(ctx, d);
  R.blocked = blocks.slice();
  const lifts = ent.lifts.filter(e => e.sets.length).map(e => bxLiftDay(ctx, e));
  R.lifts = lifts;
  R.grind = lifts.reduce((a, l) => a + l.grind, 0); R.extra = lifts.reduce((a, l) => a + Math.max(0, l.extra), 0);
  R.flag = ent.lifts.reduce((a, e) => a + e.sets.filter(s => s.flag).length, 0);
  if (!blocks.length) {
    let ovr = 0, top = 0;
    lifts.forEach(l => {
      if (l.blocked) { R.blocked.push({ k: 'jump', label: l.blocked + ': no bonus for this lift' }); return; }
      if (l.ovr) { ovr += l.ovr; R.items.push({ k: 'ovr', label: `Overload · ${l.name} ${l.ovrTxt}`, xp: l.ovr }); }
      if (l.top) { top += l.top; R.items.push({ k: 'top', label: `Top of range · ${l.name}`, xp: l.top }); }
      if (l.pwr) { R.pwr += l.pwr; R.items.push({ k: 'pwr', label: `POWER UP · ${l.name} e1RM ${Math.round(l.pwrFrom)}→${Math.round(l.pwrTo)}`, xp: l.pwr }); }
      if (l.tgt) { R.tgt += l.tgt; R.items.push({ k: 'tgt', label: `Build target · ${l.name}`, xp: l.tgt }); }
    });
    const capT = Math.min(BX.OVERLOAD.dayCap, ovr + top);
    if (capT < ovr + top) { const cut = ovr + top - capT; R.items.push({ k: 'cap', label: `Overload day cap (${BX.OVERLOAD.dayCap})`, xp: -cut }); }
    R.ovr = capT;   /* overload + top-range after the day cap */
  }
  if (R.extra) R.blocked.push({ k: 'extra', label: `${R.extra} extra set${R.extra > 1 ? 's' : ''} beyond the plan: no bonus` });
  (ctx.groupAward[d] || []).forEach(g => { const xp = bxRound(BX.GROUP_XP * BX.GROUPS[g].w); R.grp += xp; R.groups.push(g); R.items.push({ k: 'grp', label: `Weekly target hit · ${BX.GROUPS[g].name}`, xp }); });
  BX.GATES.forEach(g => { if (ctx.gates[g.n] === d) { R.gate += BX.GATE_XP; R.gates.push(g.n); R.items.push({ k: 'gate', label: `GATE ${g.n} CLEARED · ${g.name}`, xp: BX.GATE_XP }); } });
  R.quests = bxQuests(d, ctx, lifts);
  R.quests.forEach(q => { if (q.done) { R.quest += BX.QUESTS.xp; R.items.push({ k: 'quest', label: `Quest · ${q.label}`, xp: BX.QUESTS.xp }); } });
  R.total = R.ovr + R.pwr + R.tgt + R.grp + R.gate + R.quest;
  return R;
}

/* ---------- read-only views used by the UI ---------- */
/* best value toward each build target up to date d */
function bxTargetBest(t, d, ctx) {
  ctx = ctx || bxCtx(); let best = 0, bonus = false;
  Object.keys(t.lifts).forEach(lid => (ctx.hist[lid] || []).forEach(h => { if (h.d > d) return; h.sets.forEach(s => { if (!s.plan) return; best = Math.max(best, bxTargetVal(t, lid, s, h.d)); if (t.bonus && bxValid(s) && (s.w || 0) >= t.bonus.w && s.r >= t.bonus.r) bonus = true; }); }));
  return { best, bonus };
}
function bxWeekly(d, ctx) {
  ctx = ctx || bxCtx(); const mon = bxMon(d), sets = bxWeekSets(ctx, mon, d);
  let wsum = 0, score = 0;
  const groups = Object.keys(BX.GROUPS).map(g => { const tg = bxGroupTarget(g, mon), p = Math.min(1, tg.lo ? sets[g] / tg.lo : 0); wsum += BX.GROUPS[g].w; score += p * BX.GROUPS[g].w; return { g, name: BX.GROUPS[g].name, sets: sets[g], lo: tg.lo, hi: tg.hi, game: tg.game, pct: p, w: BX.GROUPS[g].w }; });
  return { mon, groups, look: wsum ? score / wsum : 0, game: bxGameWeek(mon) };
}
/* weak points as of date d. Returns [{g, name, reasons:[]}] in priority order */
function bxWeak(d, ctx) {
  ctx = ctx || bxCtx(); const W = BX.WEAK, out = {}, add = (g, why) => { (out[g] = out[g] || []).push(why); };
  const first = ctx.days[0]; if (!first) return [];
  const thisMon = bxMon(d), firstMon = bxMon(first), done = [];
  for (let k = 1; k <= W.lookbackWeeks && done.length < W.weeks; k++) { const mon = addDays(thisMon, -7 * k); if (mon < firstMon) break; if (!bxGameWeek(mon)) done.push(mon); }
  if (done.length >= W.weeks) {
    const per = done.map(mon => ({ mon, sets: bxWeekSets(ctx, mon) }));
    Object.keys(BX.GROUPS).forEach(g => { if (per.every(p => p.sets[g] < W.underPct * BX.GROUPS[g].lo)) add(g, `under ${Math.round(W.underPct * 100)}% of weekly sets ${W.weeks} weeks in a row (${per.map(p => fmtN(p.sets[g])).reverse().join(', ')} of ${BX.GROUPS[g].lo})`); });
  }
  /* stall: main lift's best in the last N weeks isn't above its best before that */
  const cut = addDays(d, -7 * W.stallWeeks);
  Object.keys(BX.STALL_TARGET).forEach(g => {
    const t = BX.TARGETS.find(x => x.id === BX.STALL_TARGET[g]); if (!t) return;
    /* same lift id only, so block rotation (e.g. trap bar in Oct vs RDL in Dec) never reads as a stall */
    Object.keys(t.lifts).forEach(lid => {
      let before = 0, recent = 0;
      (ctx.hist[lid] || []).forEach(h => { if (h.d > d) return; h.sets.forEach(s => { if (!s.plan) return; const v = bxTargetVal(t, lid, s, h.d); if (h.d <= cut) before = Math.max(before, v); else recent = Math.max(recent, v); }); });
      if (recent > 0 && before > 0 && recent <= before + 0.01 && !(out[g] || []).some(x => x.includes('stalled'))) add(g, `${LIFTS[lid] ? LIFTS[lid].name : t.name}: no new high in ${W.stallWeeks}+ weeks (stuck at ${fmtN(Math.round(before))}${t.kind === 'reps' ? ' reps' : ' lb'})`);
    });
  });
  /* pulling vs pressing, last completed week */
  const lw = addDays(thisMon, -7);
  if (lw >= firstMon) {
    let pull = 0, press = 0;
    for (let i = 0; i < 7; i++) { const ent = ctx.byDay[addDays(lw, i)]; if (!ent) continue; ent.lifts.forEach(e => { const m = BX.MUSCLES[e.lid] || {}, n = e.sets.filter(s => s.plan).length; if (m.back === 1) pull += n; if (m.chest === 1 || BX.PRESS_IDS.includes(e.lid)) press += n; }); }
    if (pull < press) add('back', `pulling sets (${pull}) < pressing sets (${press}) last week`);
  }
  return W.priority.filter(g => out[g]).map(g => ({ g, name: BX.GROUPS[g].name, reasons: out[g] }));
}
/* did set i of exercise id beat last session? (for the set pop) */
function bxSetBeat(d, exId, i, ctx) {
  ctx = ctx || bxCtx(); const ent = ctx.byDay[d]; if (!ent) return false;
  const e = ent.lifts.find(x => x.ex.id === exId); if (!e) return false;
  return bxLiftDay(ctx, e).beatSets.includes(i);
}
