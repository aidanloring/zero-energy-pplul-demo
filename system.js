'use strict';
/* ZERO ENERGY — SYSTEM layer (v10). Loaded before app.js; only uses app.js globals at call time.
   Everything here is derived from localStorage data on each render. Only "already shown" flags are stored (S.sys). */
const SYS = {
  K: 200, EXP: 1.5, LV_MAX: 999, // XP needed to reach level n = K * (n-1)^EXP; cap is a safety bound, not a gameplay ceiling (S rank and final evos are at 100)
  SET: 10, MAIN: 5, PR: 75, DONE: 50, PROTEIN: 40,
  PHOTO: 25, PHOTO_DAYS: 28,   /* physique check-in (photos.js): flat XP, once per 28 days, no multipliers; S.photoCI = dates awarded */
  STREAK_STEP: 0.02, STREAK_CAP: 1.5,
  KCAL_OVER: 1.10, KCAL_PEN: 50,
  RANKS: [['E', 1], ['D', 20], ['C', 40], ['B', 60], ['A', 80], ['S', 100]]
};
/* ---------- CLASSES (v17 icons) ----------
   Evolution: base name, C rank (Lv40), S rank (Lv100). Bonus is added to lifting XP BEFORE the streak multiplier. */
const SYS_LEG_IDS = ['squat', 'rdl', 'legpress', 'legcurl', 'calf', 'goblet', 'lunge', 'hipthrust', 'legext', 'frontsq', 'trapbar', 'bulg', 'slegcurl', 'scalf', 'revlunge', 'glutebr', 'slrdl', 'stepup', 'lyleg', 'stcalf', 'latlunge'];
let _big3; const sysBig3 = () => _big3 || (_big3 = [...new Set(['bench', 'squat', 'rdl'].flatMap(g => Object.keys(STAT_GROUPS[g])))]);   /* bench / squat / deadlift-hinge patterns, all blocks */
const SYS_CLASSES = [
  { id: 'sk', evo: ['Sorcerer Killer', 'Heavenly Restriction', 'Toji'], eids: ['sorcerer-killer', 'heavenly-restriction', 'toji'], build: 'Athlete (Toji look)', stat: 'AGI', bonus: '+15% XP on leg lifts, lunges, hip thrusts' },
  { id: 'gr', evo: ['Grappler', "Ogre's Blood", 'Yujiro'], eids: ['grappler', 'ogres-blood', 'yujiro'], build: 'Powerlifter', stat: 'STR', bonus: '+15% XP on bench, squat, deadlift sets' },
  { id: 'sy', evo: ['Saiyan', 'Super Saiyan', 'Broly'], eids: ['saiyan', 'super-saiyan', 'broly'], build: 'Bodybuilder', stat: 'VIT', bonus: '+15% XP per set' },
  { id: 'cm', evo: ['Corps Member', 'Hashira', 'Sun Breather'], eids: ['corps-member', 'hashira', 'sun-breather'], build: 'Shredded', stat: 'END', bonus: '+15% XP on accessory sets, calorie penalty −35' },
  { id: 'hu', evo: ['Hunter', 'Shadow Monarch', 'Sung Jin-Woo'], eids: ['hunter', 'shadow-monarch', 'sung-jin-woo'], build: 'Hybrid', stat: 'ALL', bonus: '+5% all lifting XP, +1 streak count' }
];
const sysClassById = id => SYS_CLASSES.find(c => c.id === id) || SYS_CLASSES[0];
const sysEvoIdx = lv => lv >= 100 ? 2 : lv >= 40 ? 1 : 0;
const sysEvoName = (c, lv) => c.evo[sysEvoIdx(lv)];
const sysIconSrc = (c, lv) => (typeof SYS_ICON_DATA !== 'undefined' && SYS_ICON_DATA[c.eids[sysEvoIdx(lv)]]) || ('icons/class/' + c.eids[sysEvoIdx(lv)] + '.webp');
const sysIconImg = (c, lv, px, extra) => `<img class="clsico${extra ? ' ' + extra : ''}" src="${sysIconSrc(c, lv)}" alt="" width="${px}" height="${px}">`;
const sysClsState = () => {
  if (!S) return { hist: [['0000-00-00', 'sk']], last: null };
  if (!S.cls || !Array.isArray(S.cls.hist) || !S.cls.hist.length) S.cls = { hist: [['0000-00-00', 'sk']], last: null };
  return S.cls;
};
/* the class active on day d (history keeps old XP stable when you switch) */
const sysClassOn = d => { let id = 'sk'; sysClsState().hist.forEach(([k, c]) => { if (k <= d) id = c; }); return sysClassById(id); };
const sysPenOf = d => sysClassOn(d).id === 'cm' ? 35 : SYS.KCAL_PEN;
const sysMultOf = (run, c) => 1 + Math.min(SYS.STREAK_CAP - 1, SYS.STREAK_STEP * (run + (c.id === 'hu' ? 1 : 0)));
/* switch rule: once per calendar month; the first switch is free. Returns {ok, until} */
function sysCanSwitch() {
  const st = sysClsState(), T = today();
  if (!st.last || st.last.slice(0, 7) !== T.slice(0, 7)) return { ok: true };
  return { ok: false, until: nextMonthStart(T) };
}
function sysSetClass(id) {
  const st = sysClsState(), T = today();
  if (!SYS_CLASSES.some(c => c.id === id) || sysClassOn(T).id === id || !sysCanSwitch().ok) return false;
  st.hist = st.hist.filter(h => h[0] < T); st.hist.push([T, id]); st.last = T; save(); return true;
}

const sysCum = n => Math.round(SYS.K * Math.pow(Math.max(0, n - 1), SYS.EXP));
const sysLevelOf = x => { let n = 1; while (n < SYS.LV_MAX && sysCum(n + 1) <= x) n++; return n; };
const sysRankOf = lv => { let r = 'E'; SYS.RANKS.forEach(([k, m]) => { if (lv >= m) r = k; }); return r; };
const sysRankIdx = r => SYS.RANKS.findIndex(x => x[0] === r);
const sysCap = d => Math.round(kcalGoal(d || today()) * SYS.KCAL_OVER);   /* PPLUL demo: per-day limit = base + earned workout calories, +10% grace */
const sysFmt = n => Math.round(n).toLocaleString('en-US');

/* Per-day lifting XP inputs */
function sysDayLift(d, prsByDay, cid) {
  const log = S.logs[d]; if (!log) return null;
  const sess = sessOf(log); if (!sess) return null;
  let sets = 0, main = 0, cb = 0;
  sess.ex.forEach(ex => (log.sets[ex.id] || []).forEach(s => {
    if (!s || !s.done) return;
    sets++; if (ex.main) main++;
    const setXP = SYS.SET + (ex.main ? SYS.MAIN : 0);          /* base XP of this one set */
    if (cid === 'sk' && SYS_LEG_IDS.includes(ex.id)) cb += 0.15 * setXP;
    else if (cid === 'gr' && sysBig3().includes(ex.id)) cb += 0.15 * setXP;
    else if (cid === 'sy') cb += 0.15 * SYS.SET;
    else if (cid === 'cm' && !ex.main) cb += 0.15 * SYS.SET;
  }));
  if (!sets) return null;
  return { sets, main, cb, prs: prsByDay[d] || 0, done: log.done ? 1 : 0 };
}

/* Full deterministic XP replay up to `upTo` (default today). */
function sysXP(upTo) {
  const T = today(), end = upTo || T, stats = computeStats(), prsByDay = {};
  stats.prs.forEach(p => { prsByDay[p.d] = (prsByDay[p.d] || 0) + 1; });
  const ci = Array.isArray(S.photoCI) ? S.photoCI : [];
  const keys = [...new Set([...Object.keys(S.logs), ...Object.keys(S.protein || {}), ...ci])].filter(k => k <= end).sort();
  const res = { total: 0, days: {}, pens: [], lv: 1, rank: 'E', run: 0 };
  if (!keys.length) return res;
  const PG = proteinGoal();
  const bctx = typeof bxCtx === 'function' ? bxCtx() : null;   /* v22 build layer (build.js) */
  let total = 0, run = 0;
  for (let d = keys[0]; d <= end; d = addDays(d, 1)) {
    const cls = sysClassOn(d);
    const day = { photo: ci.includes(d) ? SYS.PHOTO : 0, lift: 0, mult: 1, sets: 0, main: 0, prs: 0, done: 0, protein: 0, pen: 0, kcal: 0, cb: 0, cls: cls.id, pcap: sysPenOf(d) };
    const L = sysDayLift(d, prsByDay, cls.id), l = S.logs[d], sched = sessionFor(d);
    if (L) {
      day.mult = sysMultOf(run, cls);
      Object.assign(day, L);
      day.base = L.sets * SYS.SET + L.main * SYS.MAIN + L.prs * SYS.PR + L.done * SYS.DONE;
      if (bctx) { day.bx = bxDay(d, bctx); day.build = day.bx.total; day.base += day.build; }   /* build XP joins the base: class + streak apply */
      if (cls.id === 'hu') day.cb = 0.05 * day.base;          /* Hunter: +5% of ALL lifting XP */
      day.lift = Math.round((day.base + day.cb) * day.mult);  /* class bonus first, THEN streak multiplier */
      day.run = run;
    }
    if (l && l.done) run++; else if (sched && d < T) run = 0;
    if (S.protein && S.protein[d] && proteinOf(d) >= PG) day.protein = SYS.PROTEIN;
    total += day.lift + day.protein + day.photo;
    day.kcal = kcalOf(d);
    const cap = sysCap(d);   /* that day's own limit (base + earned) */
    if (day.kcal > cap) {
      const floor = sysCum(sysLevelOf(total));            // level can never drop
      const after = Math.max(floor, total - sysPenOf(d));
      day.pen = Math.round(total - after); total = after;
      res.pens.push({ d, kcal: day.kcal, cap, xp: day.pen });
    }
    day.net = day.lift + day.protein + day.photo - day.pen;
    res.days[d] = day;
  }
  res.total = total; res.run = run; res.lv = sysLevelOf(total); res.rank = sysRankOf(res.lv);
  return res;
}

/* Attribute stats: weightlifting data only. */
function sysStats(end) {
  const stats = computeStats(), by = stats.by;
  const bestOne = lid => (by[lid] || []).filter(s => s.d <= end).reduce((m, s) => Math.max(m, s.e / bwOn(s.d)), 0);
  /* a stat counts the best of every same-pattern lift across blocks (scaled), so block B/C lifts feed the same stat */
  const best = g => Object.entries(STAT_GROUPS[g] || { [g]: 1 }).reduce((m, [lid, k]) => Math.max(m, bestOne(lid) * k), 0);
  let sets = 0, reps = 0, vol = 0, done = 0, sched = 0;
  const ds = Object.keys(S.logs).filter(d => d <= end).sort();
  ds.forEach(d => {
    const log = S.logs[d], sess = sessOf(log); if (!sess) return;
    sess.ex.forEach(ex => (log.sets[ex.id] || []).forEach(s => {
      if (!s || !s.done) return; sets++;
      const r = num(s.r) || 0; reps += ex.kind === 't' ? Math.round(r / 3) : r;
      if (ex.kind === 'wr') vol += (num(s.w) || 0) * r;
    }));
  });
  if (ds.length) {
    const from = [ds[0], addDays(end, -55)].sort()[1];
    for (let d = from; d <= end; d = addDays(d, 1)) {
      const sc = sessionFor(d), l = S.logs[d];
      if (d === today() && !(l && l.done)) continue;   // today isn't missed yet
      if (sc) sched++;
      if (l && l.done) done++;
    }
  }
  const cap2 = v => Math.min(2, v);
  return {
    STR: 1 + Math.round(30 * (best('bench') + best('squat') + best('rdl')) / 3),
    AGI: 1 + Math.round(30 * (cap2(best('hipthrust') / 1.5) + cap2(best('goblet') / 0.5) + cap2(best('lunge') / 0.35)) / 3),
    VIT: 1 + Math.floor(sets / 25),
    SEN: 1 + Math.round(30 * (sched ? Math.min(1, done / sched) : 0)),
    END: 1 + Math.floor(reps / 250),
    _sets: sets, _reps: reps, _vol: vol
  };
}
const SYS_STAT_INFO = {
  STR: 'Bench, squat, RDL (and block equivalents) best e1RM ÷ bodyweight',
  AGI: 'Hip thrust, goblet squat, lunge (and block equivalents)',
  VIT: 'Total sets completed (1 per 25)',
  SEN: 'Sessions done vs scheduled, last 8 weeks',
  END: 'Total reps logged (1 per 250)'
};

function sysTitle(x) {
  return `${x.rank}-Rank ${sysEvoName(sysClassOn(today()), x.lv)}`;
}

/* ---------- UI helpers ---------- */
const sysLogo = () => `<img src="icons/icon-192.png" alt="" width="20" height="20">`;
const sysHead = r => `<div class="sys-head"><span class="l">${sysLogo()}SYSTEM</span><span class="r">${r}</span></div>`;
function sysGoal(label, cur, max, unit, o = {}) {
  const p = Math.max(0, Math.min(1, max ? cur / max : 0)), ok = o.ok != null ? o.ok : cur >= max, bad = !!o.bad;
  return `<div class="goal ${ok ? 'ok' : ''} ${bad ? 'bad' : ''}"><div class="t"><span>${bad ? '[!]' : ok ? '[✓]' : '[ ]'} ${label}</span><b>${sysFmt(cur)}<i> / ${sysFmt(max)}${unit ? ' ' + unit : ''}</i></b></div><div class="bar"><u style="width:${(p * 100).toFixed(1)}%"></u></div>${o.note ? `<small>${o.note}</small>` : ''}</div>`;
}

function sysQuest(x) {
  const T = today(), sid = sessionFor(T), PG = proteinGoal(), cap = sysCap();
  const P = proteinOf(T), K = kcalOf(T), over = K > cap;
  const PEN = sysPenOf(T);
  const pItem = sysGoal('PROTEIN', P, PG, 'g', { note: `Hit the goal: +${SYS.PROTEIN} XP. No penalty for going over.` });
  const kItem = sysGoal('CALORIES (cap)', K, cap, 'kcal', { ok: !over && K > 0 ? true : false, bad: over, note: over ? `Over the cap: −${PEN} XP today.` : `Limit ${sysFmt(kcalGoal())} (base + earned) + 10% = ${sysFmt(cap)}. Over it costs ${PEN} XP.` });
  if (isGame(T)) {
    return `<section class="sys" aria-label="Emergency quest">${sysHead('[EMERGENCY QUEST]')}
      <h2 class="qt">WIN THE GAME</h2><p class="sub warn">Game day · no lifting today</p>
      ${pItem}${kItem}
      <div class="notice"><b>[ NOTICE ]</b>Today's lift is skipped for the game. Your streak is protected.</div></section>`;
  }
  if (!sid) {
    return `<section class="sys" aria-label="Recovery">${sysHead('[QUEST INFO]')}
      <h2 class="qt">RECOVERY DAY</h2><p class="sub">Rest is part of the weapon</p>
      <div class="notice"><b>[ NOTICE ]</b>No lifting quest today. No penalty for resting, and your streak is safe. Muscles grow while you recover.</div>
      <p class="src">Protein bonus and the daily calorie cap still count today.</p>
      ${pItem}${kItem}</section>`;
  }
  const sess = sessOn(T, sid), log = S.logs[T] || { sets: {} };
  const tot = sess.ex.reduce((a, e) => a + e.sets.length, 0);
  const done = sess.ex.reduce((a, e) => a + (log.sets[e.id] || []).filter(s => s && s.done).length, 0);
  const cleared = log.done;
  const mult = sysMultOf(x.run, sysClassOn(T));
  return `<section class="sys" aria-label="Daily quest">${sysHead(cleared ? '[QUEST CLEARED]' : '[QUEST INFO]')}
    <h2 class="qt">DAILY QUEST</h2><p class="sub">Preparations to become strong</p>
    ${sysGoal(`${sess.name.toUpperCase()} · BLOCK ${sess.blk}`, done, tot, 'sets', { ok: cleared, note: sess.ex.map(e => e.name.replace(' or Assisted Pull-up', '')).join(', ') })}
    ${pItem}${kItem}
    <div class="caution"><b>[ CAUTION ]</b>Calories over ${sysFmt(cap)}: −${PEN} XP. Skipping the lift resets your streak. Your level can never drop.</div>
    <div class="reward"><b>[ REWARD ]</b><em>${SYS.SET} XP</em> per set (+${SYS.MAIN} main lift) · <em>+${SYS.DONE}</em> finish · <em>+${SYS.PR}</em> per PR · streak <em>×${mult.toFixed(2)}</em></div>
    ${cleared ? '' : `<div class="foot"><button class="p" data-go="train">GO TRAIN</button></div>`}</section>`;
}

function viewSystem() {
  const T = today(), x = sysXP(), now = sysStats(T), past = sysStats(addDays(T, -14));
  const lvS = sysCum(x.lv), lvE = sysCum(x.lv + 1), pct = (x.total - lvS) / (lvE - lvS);
  const ri = sysRankIdx(x.rank), nextR = SYS.RANKS[ri + 1];
  const recentPens = x.pens.filter(p => diff(T, p.d) < 7).reverse();
  const bw = bwOn(T);
  const stats = computeStats();
  const bestE = g => Object.entries(STAT_GROUPS[g] || { [g]: 1 }).reduce((m, [lid, k]) => Math.max(m, (stats.by[lid] || []).reduce((a, s) => Math.max(a, s.e), 0) * k), 0);
  const ms = [['bench', 'Bench', 1.0], ['squat', 'Squat', 1.5], ['rdl', 'RDL', 1.5]];
  const cur = sysClassOn(T);
  return `<h1 class="pg">SYSTEM</h1>
  <section class="sys" aria-label="Status">${sysHead('[STATUS]')}
    <div class="who"><div class="portrait"><img src="icons/icon-192.png" alt=""></div>
      <div class="kv"><span>NAME</span><b>AIDAN</b><span>CLASS</span><b><button class="clsbtn" data-sys-class aria-label="Change class">${sysIconImg(cur, x.lv, 30)}${esc(sysEvoName(cur, x.lv).toUpperCase())} ›</button></b><span>LEVEL</span><b class="lv">${x.lv}</b><span>RANK</span><b class="rk">${x.rank}</b></div></div>
    <div class="title"><span>TITLE</span>${sysIconImg(cur, x.lv, 28)}<b>${esc(sysTitle(x))}</b></div>
    <div class="meter"><span>XP</span><div class="bar"><u style="width:${(pct * 100).toFixed(1)}%"></u></div><b>${Math.floor(pct * 100)}%</b></div>
    <p class="src">${sysFmt(x.total - lvS)} / ${sysFmt(lvE - lvS)} XP to LV ${x.lv + 1} · ${sysFmt(x.total)} total XP · streak ${x.run} (×${sysMultOf(x.run, sysClassOn(T)).toFixed(2)})</p>
    ${recentPens.length ? `<div class="caution small"><b>[ PENALTY LOG · 7 DAYS ]</b>${recentPens.map(p => `${fmtL(p.d)}: ${sysFmt(p.kcal)} kcal &gt; ${sysFmt(p.cap)} · −${p.xp} XP`).join('<br>')}</div>` : ''}
  </section>
  ${sysHook('top', x)}
  <section class="sys" aria-label="Stats">${sysHead('[STATS]')}
    <div class="stats">${['STR', 'AGI', 'VIT', 'SEN', 'END'].map(k => { const d = now[k] - past[k]; return `<div class="stat"><div><span>${k}</span></div><b>${now[k]}${d > 0 ? `<i>▲${d}</i>` : ''}</b></div>`; }).join('')}</div>
    <p class="src">Derived from your lifting log only. ▲ = gain in the last 14 days. ${sysFmt(now._sets)} sets · ${sysFmt(now._reps)} reps · ${sysFmt(now._vol)} lb lifted.</p>
  </section>
  ${sysQuest(x)}
  ${sysHook('mid', x)}
  <section class="sys" aria-label="Rank">${sysHead('[HUNTER RANK]')}
    <div class="rankhero"><div class="badge"><b>${x.rank}</b></div>
      <div class="kv"><span>RANK</span><b>${x.rank}</b><span>LEVEL</span><b>${x.lv}</b><span>NEXT</span><b class="nx">${nextR ? `${nextR[0]} at LV ${nextR[1]}` : 'MAX'}</b></div></div>
    <div class="ladder">${SYS.RANKS.map(([r, m], i) => `<div class="${i < ri ? 'done' : i === ri ? 'cur' : i === ri + 1 ? 'nx' : ''}">${r}<small>LV ${m}</small></div>`).join('')}</div>
    ${nextR ? sysGoal(`XP TO RANK ${nextR[0]}`, x.total, sysCum(nextR[1]), 'XP', { note: `${sysFmt(Math.max(0, sysCum(nextR[1]) - x.total))} XP to go. Rank comes from XP: log lifts, finish sessions.` }) : ''}
    ${typeof bxTargetsHTML === 'function' ? '<p class="src">Lift milestones moved to [BUILD TARGETS] and [STRENGTH GATES].</p>' : `<h4>[ MILESTONES · FLAVOR ONLY ]</h4>
    ${ms.map(([lid, n, m]) => sysGoal(`${n} ${m.toFixed(1)}×BW`, Math.round(bestE(lid)), Math.round(m * bw), 'lb e1RM')).join('')}
    <p class="src">Milestones never block rank. e1RM = weight × (1 + reps/30).</p>`}
  </section>
  <details class="sys rules"><summary>${sysHead('[XP RULES] ▾')}</summary>
    <div class="rows">
      <div class="row"><span>Each completed set</span><b>+${SYS.SET}</b></div>
      <div class="row"><span>Main lift set (bench, squat)</span><b>+${SYS.MAIN}</b></div>
      <div class="row"><span>New e1RM PR (per lift)</span><b>+${SYS.PR}</b></div>
      <div class="row"><span>Session finished</span><b>+${SYS.DONE}</b></div>
      <div class="row"><span>Class bonus (see CLASS row)</span><b>before streak</b></div>
      <div class="row"><span>Streak: +2% per session in a row</span><b>cap ×${SYS.STREAK_CAP.toFixed(2)}</b></div>
      <div class="row"><span>Protein goal hit (day)</span><b>+${SYS.PROTEIN}</b></div>
      <div class="row"><span>Over protein goal</span><b>no penalty</b></div>
      <div class="row bad"><span>Calories &gt; goal + 10% (day)</span><b>−${SYS.KCAL_PEN} (Corps Member −35)</b></div>
      ${sysHook('rules', x)}
      <div class="row"><span>Level / rank can drop?</span><b>never</b></div>
      <div class="row"><span>XP to reach LV n</span><b>${SYS.K} × (n−1)^${SYS.EXP}</b></div>
      <div class="row"><span>Ranks</span><b>E1 · D20 · C40 · B60 · A80 · S100</b></div>
    </div>
    <p class="src">Class bonus is added to lifting XP first, then the streak multiplier applies. Class XP bonuses cover set XP (Hunter: all lifting XP). Switching class keeps past XP as earned. Missing a scheduled lift resets the streak; rest and game days don't. XP is recalculated from your log every time.</p>
  </details>`;
}

/* optional extension points (build.js / xpui.js fill these) */
function sysHook(where, x) { try { return (typeof window !== 'undefined' && window.SYS_HOOKS && window.SYS_HOOKS[where]) ? window.SYS_HOOKS[where](x) : ''; } catch (e) { console.error(e); return ''; } }

/* ---------- popups ---------- */
function sysPopup(html, cls) {
  const old = $('.sys-scrim'); if (old) old.remove();
  const d = document.createElement('div'); d.className = 'sys-scrim ' + (cls || '');
  d.innerHTML = `<div class="sys" role="dialog" aria-modal="true" aria-label="System notification">${html}</div>`;
  d.addEventListener('click', e => { if (sysClassClick(e, d)) return; if (e.target === d || e.target.closest('[data-sys-close]')) d.remove(); });
  document.body.appendChild(d);
  const b = $('[data-sys-close]', d); if (b) b.focus();
}
function sysInit(force) {
  if (!S) return;
  sysClsState();
  if (!S.sys || force) {
    const x = sysXP(), T = today();
    S.sys = { lv: x.lv, rank: x.rank, pen: {} };
    if (kcalOf(T) > sysCap()) S.sys.pen[T] = 1;
    save();
  }
  S.sys.pen = S.sys.pen || {};
}
/* Call after a session is finished. */
function sysAfterFinish() {
  sysInit();
  const T = today(), d = UI.view || T, x = sysXP(), seenLv = S.sys.lv || 1, seenRank = S.sys.rank || 'E';
  if (x.lv <= seenLv && sysRankIdx(x.rank) <= sysRankIdx(seenRank)) return false;
  const day = x.days[d] || {}, before = sysStats(addDays(d, -1)), after = sysStats(d);
  const gains = ['STR', 'AGI', 'VIT', 'SEN', 'END'].map(k => [k, after[k] - before[k]]).filter(g => g[1] > 0);
  const rankUp = sysRankIdx(x.rank) > sysRankIdx(seenRank);
  S.sys.lv = x.lv; S.sys.rank = x.rank; save();
  sysPopup(`${sysHead('[NOTIFICATION]')}
    <p class="sub" style="margin:4px 0 0">QUEST CLEARED${S.logs[d] ? ' · ' + SESSIONS[S.logs[d].w].name.toUpperCase() : ''}</p>
    <div class="big">${rankUp ? 'RANK UP!' : 'LEVEL UP!'}</div>
    <div class="lvl">LV<em>${seenLv}</em>→ LV<em>${x.lv}</em></div>
    ${rankUp ? `<div class="lvl">RANK<em>${seenRank}</em>→<em>${x.rank}</em></div>` : ''}
    ${sysEvoIdx(x.lv) > sysEvoIdx(seenLv) ? `<div class="evohero">${sysIconImg(sysClassOn(d), x.lv, 96, 'xl')}<p class="sub warn">EVOLVED: ${esc(sysEvoName(sysClassOn(d), x.lv))}</p></div>` : ''}
    <h4>[ XP EARNED · THIS SESSION ]</h4>
    <div class="rows">
      <div class="row"><span>${day.sets || 0} sets × ${SYS.SET}</span><b>+${(day.sets || 0) * SYS.SET}</b></div>
      ${day.cb ? `<div class="row"><span>Class bonus (${esc(sysClassById(day.cls).evo[0])})</span><b class="g">+${day.cb.toFixed(1)}</b></div>` : ''}
      ${day.main ? `<div class="row"><span>Main lift sets (${day.main} × ${SYS.MAIN})</span><b>+${day.main * SYS.MAIN}</b></div>` : ''}
      ${day.prs ? `<div class="row"><span>PR bonus (${day.prs} × ${SYS.PR})</span><b class="g">+${day.prs * SYS.PR}</b></div>` : ''}
      ${day.build ? `<div class="row"><span>Build bonuses (overload, targets, quests…)</span><b class="g">+${day.build}</b></div>` : ''}
      ${day.done ? `<div class="row"><span>Session finished</span><b>+${SYS.DONE}</b></div>` : ''}
      <div class="row"><span>Streak multiplier (${day.run || 0} in a row)</span><b>×${(day.mult || 1).toFixed(2)}</b></div>
      ${day.protein ? `<div class="row"><span>Protein goal hit</span><b>+${day.protein}</b></div>` : ''}
      ${day.pen ? `<div class="row bad"><span>Calorie cap penalty</span><b>−${day.pen}</b></div>` : ''}
      <div class="row tot"><span>TODAY</span><b>+${sysFmt(day.net || 0)} XP</b></div>
    </div>
    ${gains.length ? `<h4>[ STATS ]</h4><div class="rows">${gains.map(([k, v]) => `<div class="row"><span>${k}</span><b class="g">+${v}</b></div>`).join('')}</div>` : ''}
    <div class="foot"><button class="p" data-sys-close>CONFIRM</button></div>`, 'deep');
  return true;
}
/* Call after food is added. Shows the calorie penalty once per day. */
function sysCheckCalories() {
  sysInit();
  const T = today(), K = kcalOf(T), cap = sysCap();
  if (K <= cap || S.sys.pen[T]) return false;
  S.sys.pen[T] = 1; save();
  const x = sysXP(), day = x.days[T] || {};
  sysPopup(`${sysHead('[WARNING]')}
    <h2 class="qt red">PENALTY</h2><p class="sub warn">Calorie cap exceeded</p>
    ${sysGoal('CALORIES TODAY', K, cap, 'kcal', { bad: true, note: `Limit ${sysFmt(kcalGoal())} (base + earned) + 10% = ${sysFmt(cap)} cap` })}
    <div class="caution"><b>[ PENALTY ]</b>−${day.pen || 0} XP${(day.pen || 0) < sysPenOf(T) ? ` (capped: XP can't go below the start of LV ${x.lv})` : ''}. Your level stays LV ${x.lv}.</div>
    <p class="src">Protein over goal is never penalized. Remove the entry if it was logged by mistake and the penalty goes away.</p>
    <div class="foot"><button class="p" data-sys-close>UNDERSTOOD</button></div>`);
  return true;
}

/* ---------- class selector ---------- */
function sysClassPopup() {
  const T = today(), cur = sysClassOn(T), lv = sysXP().lv, can = sysCanSwitch();
  sysPopup(`${sysHead('[CLASS]')}
    <p class="sub">${can.ok ? 'Pick a class. You can switch once per calendar month.' : `Switch locked. Unlocks ${esc(fmt(can.until, { month: 'short', day: 'numeric' }))}.`}</p>
    <div class="clslist">${SYS_CLASSES.map(c => `<button class="clsopt ${c.id === cur.id ? 'cur' : ''}" data-cls="${c.id}" ${(!can.ok || c.id === cur.id) ? 'disabled' : ''}>
      ${sysIconImg(c, lv, 40)}<div class="clsopt-txt"><b>${esc(c.evo[0].toUpperCase())}${c.id === cur.id ? ' · CURRENT' : ''}</b>
      <span>${esc(c.build)} · ${c.stat} · ${esc(c.bonus)}</span>
      <small>${c.evo.map(esc).join(' › ')}</small></div></button>`).join('')}</div>
    <p class="src">Evolves at LV 40 (C rank) and LV 100 (S rank). Now: ${esc(sysEvoName(cur, lv))}. Past XP stays as earned; the new bonus applies from today.</p>
    <div class="foot"><button class="p" data-cls-ok disabled>SWITCH</button><button data-sys-close>CLOSE</button></div>`);
}
function sysClassClick(e, root) {
  const o = e.target.closest('[data-cls]');
  if (o && !o.disabled) {
    $$('.clsopt', root).forEach(b => b.classList.toggle('sel', b === o));
    const ok = $('[data-cls-ok]', root); ok.disabled = false; ok.dataset.pick = o.dataset.cls;
    ok.textContent = 'SWITCH TO ' + sysClassById(o.dataset.cls).evo[0].toUpperCase();
    return true;
  }
  const ok = e.target.closest('[data-cls-ok]');
  if (ok) {
    if (!ok.disabled && sysSetClass(ok.dataset.pick)) { root.remove(); render(); toast('Class changed: ' + sysClassById(ok.dataset.pick).evo[0], 'good'); }
    return true;
  }
  return false;
}
