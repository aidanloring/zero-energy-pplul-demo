'use strict';
/* ZERO ENERGY — build XP UI + animations (v25 gate demo). Loaded last. Uses build.js logic; never changes XP math.
   Animations: set pop, PR flash, POWER UP, gate cleared, weak-point notice. transform/opacity + canvas, tap skips,
   prefers-reduced-motion = quick fade, one short vibrate. Demo: ?demo=setpop|pr|powerup|gate|quest|weak|body (never writes storage). */
(() => {
  const RM = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const buzz = p => { try { navigator.vibrate && navigator.vibrate(p || 18); } catch (e) { } };
  const f0 = n => Math.round(n).toLocaleString('en-US');
  const XPQ = BUILD_CFG.QUESTS.xp;

  /* per-render ctx cache */
  let CC = null; const cctx = () => CC || (CC = bxCtx());
  const origRender = window.render;
  window.render = function () { CC = null; return origRender.apply(this, arguments); };

  function bxInit() {
    if (!S) return; const st = bxState();
    if (!Array.isArray(st.gseen)) { const c = bxCtx(); st.gseen = Object.keys(c.gates).map(Number); save(); }   /* don't celebrate gates cleared before this version */
  }

  /* ---------- exercise card: e1RM + build target bar ---------- */
  const unitOf = t => t.kind === 'reps' ? 'reps' : 'lb';
  function tgtBar(t, d, ctx, opts = {}) {
    const goal = bxGoalVal(t, d, 2), b = bxTargetBest(t, d, ctx), p = Math.min(1, goal ? b.best / goal : 0);
    const ticks = [0, 1].map(i => ({ x: bxGoalVal(t, d, i) / goal, v: bxGoalVal(t, d, i), n: 'M' + (i + 1) }));
    const hit = ms => b.best >= ms - 0.01;
    const goalTxt = t.kind === 'reps' ? `${t.ms[2]} reps` : `${t.ms[2]}×BW · ${f0(goal)} lb`;
    return `<div class="bx-tgt${opts.dark ? ' dk' : ''}" data-tgt="${t.id}" style="--p:${(p * 100).toFixed(1)}%">
      <div class="bx-tt"><span>${opts.label === '' ? '' : 'BUILD TARGET · '}${esc(opts.label === '' ? t.name : t.name.toUpperCase())}</span><b>${b.best ? f0(b.best) : '—'}<i> / ${goalTxt}</i></b></div>
      <div class="bx-bar"><u></u>${ticks.map(k => `<s class="${hit(k.v) ? 'on' : ''}" style="left:${(k.x * 100).toFixed(1)}%"></s>`).join('')}</div>
      <div class="bx-ticks">${ticks.map(k => `<em class="${hit(k.v) ? 'on' : ''}" style="left:${(k.x * 100).toFixed(1)}%">${k.n} ${f0(k.v)}</em>`).join('')}${ticks[1].x < 0.8 ? `<em class="g ${hit(goal) ? 'on' : ''}" style="left:100%">GOAL</em>` : ''}</div>
      ${t.bonus ? `<small class="bx-bon ${b.bonus ? 'on' : ''}">${b.bonus ? '✓' : '○'} Bonus: +${t.bonus.w} lb × ${t.bonus.r}</small>` : ''}</div>`;
  }
  window.bxCardExtras = function (ex, log, date, lid) {
    const ctx = cctx(), t = bxTargetOf(lid), sets = (log.sets[ex.id] || []);
    let out = '';
    if (ex.kind !== 't' && typeof isTracked === 'function' && isTracked(lid)) {
      let cur = 0; sets.forEach(s => { if (bxValid(s)) cur = Math.max(cur, bxE1(lid, num(s.w), num(s.r), date)); });
      let best = 0; (ctx.hist[lid] || []).forEach(h => { if (h.d < date) h.sets.forEach(s => { if (s.plan && bxValid(s)) best = Math.max(best, bxE1(lid, s.w, s.r, h.d)); }); });
      const up = cur > best + 0.01 && best > 0;
      out += `<p class="bx-e1 ${up ? 'up' : ''}"><span>e1RM</span><b data-e1>${cur ? f0(cur) : '—'}</b><i>today${best ? ` · best ${f0(best)}` : ''}${up ? ' · POWER UP' : ''}</i></p>`;
    }
    if (t) out += tgtBar(t, date, ctx);
    const ent = ctx.byDay[date], e = ent && ent.lifts.find(x => x.ex.id === ex.id);
    if (e && e.sets.length) {
      const r = bxLiftDay(ctx, e);
      if (r.top) out += `<p class="bx-up">▲ Every set at the top of the range. Go up next time.</p>`;
    }
    return out ? `<div class="bx-card">${out}</div>` : '';
  };

  /* ---------- quest card ---------- */
  function questList(d, ctx) { const R = bxDay(d, ctx); return R.quests.length ? R.quests : bxQuests(d, ctx, []); }
  window.bxQuestCard = function (d, editable) {
    if (!sessionFor(d)) return '';
    const ctx = cctx(), qs = questList(d, ctx), n = qs.filter(q => q.done).length;
    return `<section class="sys bxq" aria-label="Bonus quests">${sysHead(`[DAILY BONUS · ${n}/${qs.length}]`)}
      <h2 class="qt">BONUS QUESTS</h2><p class="sub">Small goals for today · +${XPQ} XP each</p>
      <div class="qlist">${qs.map(q => `<button class="q ${q.done ? 'ok' : ''} ${q.auto ? 'auto' : ''}" data-q="${q.id}" data-qd="${d}" aria-pressed="${q.done}" ${q.auto || !editable ? 'aria-disabled="true"' : ''}>
        <i aria-hidden="true">${q.done ? '✓' : ''}</i><span>${esc(q.label)}<small>${esc(q.why)}</small></span><b>+${XPQ}</b></button>`).join('')}</div>
      <p class="src">Same quests all day (seeded by date). Auto quests check themselves from your log. XP posts once you log a set.</p></section>`;
  };

  /* ---------- silhouette (front + back, stylized) ---------- */
  function bodySVG(W) {
    const P = {}; W.groups.forEach(g => P[g.g] = g.pct);
    const f = g => { const p = P[g] || 0; return `class="m ${p >= 1 ? 'full' : ''}" data-g="${g}" style="fill-opacity:${(0.1 + 0.85 * p).toFixed(2)}"`; };
    const base = `<g class="base"><ellipse cx="60" cy="19" rx="10.5" ry="12.5"/><path d="M54 30h12v10H54z"/>
      <path d="M36 44Q60 37 84 44L91 58Q89 90 79 110L77 128Q60 135 43 128L41 110Q31 90 29 58Z"/>
      <path d="M30 50Q22 54 21 66L17 104Q14 122 15 142L23 143Q26 122 28 106L36 70Z"/><path d="M90 50Q98 54 99 66L103 104Q106 122 105 142L97 143Q94 122 92 106L84 70Z"/>
      <path d="M43 126Q38 160 41 192Q40 214 42 240L53 240Q55 214 56 192Q60 160 59 132Z"/><path d="M77 126Q82 160 79 192Q80 214 78 240L67 240Q65 214 64 192Q60 160 61 132Z"/></g>`;
    const L = (s) => s + `<g transform="matrix(-1 0 0 1 120 0)">${s}</g>`;
    const front = base + L(`<ellipse ${f('delts')} cx="31" cy="54" rx="8.5" ry="10" transform="rotate(-18 31 54)"/>
      <path ${f('chest')} d="M59 49L44 48Q36 53 38 66Q41 75 50 76Q56 76 59 73Z"/>
      <path ${f('back')} d="M38 72Q36 86 43 101L47 98Q44 86 44 76Z"/>
      <ellipse ${f('biceps')} cx="26" cy="80" rx="5.5" ry="12" transform="rotate(10 26 80)"/>
      <ellipse ${f('quads')} cx="50" cy="160" rx="8.5" ry="28" transform="rotate(4 50 160)"/>
      <ellipse ${f('calves')} cx="47" cy="210" rx="4.5" ry="14"/>`) +
      `<rect ${f('core')} x="51" y="79" width="18" height="45" rx="6"/><path class="ab" d="M60 81v41M52 93h16M52 105h16"/>`;
    const back = base + L(`<ellipse ${f('delts')} cx="31" cy="54" rx="8.5" ry="10" transform="rotate(-18 31 54)"/>
      <path ${f('back')} d="M59 45L48 42Q40 47 39 56Q36 78 45 102L59 110Z"/>
      <ellipse ${f('triceps')} cx="26" cy="80" rx="5.5" ry="12" transform="rotate(10 26 80)"/>
      <ellipse ${f('hams')} cx="51" cy="135" rx="9" ry="8.5"/>
      <ellipse ${f('hams')} cx="50" cy="168" rx="8" ry="22" transform="rotate(3 50 168)"/>
      <ellipse ${f('calves')} cx="48" cy="209" rx="6" ry="15"/>`) +
      `<rect ${f('core')} x="54" y="104" width="12" height="20" rx="4"/>`;
    return `<div class="bx-figs" role="img" aria-label="Weekly volume by muscle group, filled purple by percent of target">
      <figure><svg viewBox="8 0 104 246">${front}</svg><figcaption>FRONT</figcaption></figure>
      <figure><svg viewBox="8 0 104 246">${back}</svg><figcaption>BACK</figcaption></figure></div>`;
  }
  function bodySection(d) {
    const ctx = cctx(), W = bxWeekly(d, ctx);
    const rows = W.groups.slice().sort((a, b) => b.w - a.w).map(g => `<div class="bx-g ${g.pct >= 1 ? 'ok' : ''}"><span>${esc(g.name)}<i>×${g.w}</i></span><div class="bar"><u style="width:${(g.pct * 100).toFixed(0)}%"></u></div><b>${fmtN(g.sets)}<i>/${fmtN(g.lo)}</i></b></div>`).join('');
    return `<section class="sys bx-body" aria-label="Build progress" id="bx-body">${sysHead(`[BUILD · WEEK OF ${fmt(W.mon).toUpperCase()}]`)}
      <div class="bx-look"><span>LOOK SCORE</span><b>${Math.round(W.look * 100)}%</b><small>weighted for lean · wide shoulders · V-taper${W.game ? ' · game week ×0.7' : ''}</small></div>
      ${bodySVG(W)}<div class="bx-glist">${rows}</div>
      <p class="src">Weekly working sets (planned sets; secondary muscles count ½). Hit a group's weekly target: +${BUILD_CFG.GROUP_XP} XP × look weight, once a week. Targets: ${BUILD_CFG.SOURCE}.</p></section>`;
  }
  function targetsSection(d) {
    const ctx = cctx();
    return `<section class="sys" aria-label="Build targets">${sysHead('[BUILD TARGETS]')}
      ${BUILD_CFG.TARGETS.map(t => tgtBar(t, d, ctx, { dark: 1, label: '' })).join('')}
      <p class="src">e1RM = weight × (1 + reps/30), from 3–10 rep sets only. No max testing in season. DB lifts convert to barbell-equivalent. Bodyweight ${fmtN(bxBW(d))} lb.</p></section>`;
  }
  function gateProg(g, d, ctx) {   /* progress toward the first condition */
    const c = g.any[g.any.length - 1].t === 'e1rm' && g.any.length > 1 ? g.any[0] : g.any[0];
    let best = 0, need = 0, u = 'lb e1RM';
    if (c.t === 'reps') { need = c.r; u = 'reps'; c.lifts.forEach(l => (ctx.hist[l] || []).forEach(h => h.sets.forEach(s => { if (h.d <= d && s.done && (s.w || 0) >= 0) best = Math.max(best, s.r || 0); }))); }
    else { need = c.t === 'set' ? c.w * (1 + c.r / 30) : (c.v != null ? c.v : c.bw * bxBW(d)); c.lifts.forEach(l => (ctx.hist[l] || []).forEach(h => h.sets.forEach(s => { if (h.d <= d && bxValid(s)) best = Math.max(best, bxE1(l, s.w, s.r, h.d)); }))); }
    return { best, need, u };
  }
  function gatesSection(d) {
    const ctx = cctx(); let nextShown = false;
    const rows = BUILD_CFG.GATES.map(g => {
      const cd = ctx.gates[g.n] && ctx.gates[g.n] <= d ? ctx.gates[g.n] : null;
      let st = '', extra = '';
      if (cd) st = `<b class="ok">CLEARED ${fmt(cd).toUpperCase()}</b>`;
      else if (!nextShown) { nextShown = true; const p = gateProg(g, d, ctx); st = '<b class="nx">NEXT</b>'; extra = sysGoal('PROGRESS', Math.round(p.best), Math.round(p.need), p.u); }
      else st = '<b class="lk">LOCKED</b>';
      return `<div class="bx-gate ${cd ? 'ok' : ''}"><div class="hex"><b>${g.n}</b></div><div><span>${esc(g.name)}</span><small>${cd ? 'TITLE · ' + esc(g.title.toUpperCase()) : `+${BUILD_CFG.GATE_XP} XP · title`}</small>${extra}</div>${st}</div>`;
    }).join('');
    return `<section class="sys" aria-label="Strength gates">${sysHead(`[STRENGTH GATES · ${Object.values(ctx.gates).filter(x => x <= d).length}/${BUILD_CFG.GATES.length}]`)}${rows}
      <p class="src">Cleared by a logged set or by e1RM from a 3–10 rep set. Never max attempts.</p></section>`;
  }
  function weakSection(d) {
    const W = bxWeak(d, cctx()); if (!W.length) return '';
    const top = W[0];
    return `<section class="sys bx-weak" role="alert" aria-label="Weak point warning">${sysHead('[WARNING]')}
      <h2 class="qt red">WEAK POINT</h2><p class="sub warn">${esc(top.name.toUpperCase())} IS FALLING BEHIND</p>
      <div class="caution"><b>[ DETECTED ]</b>${top.reasons.map(esc).join('<br>')}</div>
      ${W.length > 1 ? `<div class="bx-wlist">${W.slice(1).map(w => `<div><b>${esc(w.name)}</b> · ${w.reasons.map(esc).join('; ')}</div>`).join('')}</div>` : ''}
      <p class="src">Priority: side delts, then back, then the rest. Game weeks are skipped. Ask Pulse before changing the plan.</p></section>`;
  }
  function breakdown(x) {
    const T = today(), day = x.days[T] || {}, B = day.bx;
    const R = (l, v, c) => `<div class="row ${c || ''}"><span>${l}</span><b>${v}</b></div>`;
    let rows = '';
    if (day.sets) {
      rows += R(`${day.sets} sets × ${SYS.SET}`, '+' + day.sets * SYS.SET);
      if (day.main) rows += R(`Main lift sets (${day.main} × ${SYS.MAIN})`, '+' + day.main * SYS.MAIN);
      if (day.prs) rows += R(`PR bonus (${day.prs} × ${SYS.PR})`, `<span class="g">+${day.prs * SYS.PR}</span>`);
      if (day.done) rows += R('Session finished', '+' + SYS.DONE);
      if (B) B.items.forEach(it => rows += R(esc(it.label), `<span class="${it.xp < 0 ? 'bad' : 'g'}">${it.xp < 0 ? '−' + (-it.xp) : '+' + it.xp}</span>`, 'bx k-' + it.k));
      if (day.cb) rows += R(`Class bonus (${esc(sysClassById(day.cls).evo[0])})`, `<span class="g">+${day.cb.toFixed(1)}</span>`);
      rows += R(`Streak multiplier (${day.run || 0} in a row)`, '×' + (day.mult || 1).toFixed(2));
      rows += R('Lifting XP', `+${f0(day.lift)}`, 'bx-sum');
    } else rows += R('No lifting logged today', '0');
    if (day.protein) rows += R('Protein goal hit', '+' + day.protein);
    if (day.photo) rows += R('Physique check-in', '+' + day.photo, 'bx k-photo');
    if (day.pen) rows += R('Calorie cap penalty', '−' + day.pen, 'bad');
    const blocked = B && B.blocked.length ? `<div class="caution small bx-blk"><b>[ NO BONUS ]</b>${B.blocked.map(b => esc(b.label)).join('<br>')}</div>` : '';
    return `<section class="sys" aria-label="XP breakdown" id="bx-xp">${sysHead('[XP BREAKDOWN · TODAY]')}
      <div class="rows">${rows}${R('TODAY', `+${f0(day.net || 0)} XP`, 'tot')}</div>${blocked}
      <p class="src">Lifting XP = (set XP + bonuses + class bonus) × streak. Recomputed from your log every time.</p></section>`;
  }
  window.SYS_HOOKS = {
    top: x => weakSection(today()) + breakdown(x),
    mid: x => (sessionFor(today()) ? window.bxQuestCard(today(), true) : '') + bodySection(today()) + targetsSection(today()) + gatesSection(today()),
    rules: () => {
      const O = BUILD_CFG.OVERLOAD, P = BUILD_CFG.POWER_UP;
      return [['Overload: +5 lb upper / +10 lb lower, same reps', `+${O.loadXP}`], ['Overload: +1 rep at same weight', `+${O.repXP}/rep`], ['All sets at top of rep range', `+${O.topRangeXP}`],
      ['Overload cap', `${O.liftCap}/lift · ${O.dayCap}/day`], ['POWER UP: new e1RM (3–10 reps)', `+${P.base} +${P.perPct}/1% (cap ${P.cap})`], ['Build target, per planned set', `up to +${BUILD_CFG.TARGET_XP.perSetMax}`],
      ['Physique check-in (photos, once per 4 weeks)', `+${SYS.PHOTO}`], ['Weekly muscle target hit', `${BUILD_CFG.GROUP_XP} × look wt`], ['Strength gate (once)', `+${BUILD_CFG.GATE_XP}`], ['Bonus quest', `+${XPQ}`]].map(([a, b]) => `<div class="row"><span>${a}</span><b>${b}</b></div>`).join('') +
        `<div class="row bad"><span>No bonus: &gt;10% jump, extra sets, game day or day before, BW −1.5 lb/wk</span><b>0</b></div>`;
    }
  };

  /* ---------- events: quests / bodyweight setting ---------- */
  main.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.matches('[data-q]')) {
      if (t.getAttribute('aria-disabled') === 'true') { const q = t.querySelector('small'); return toast(q ? 'Auto quest: ' + q.textContent : 'Auto quest'); }
      const d = t.dataset.qd, st = bxState(), arr = st.qc[d] = st.qc[d] || [], id = t.dataset.q, i = arr.indexOf(id);
      if (i >= 0) arr.splice(i, 1); else arr.push(id);
      if (!arr.length) delete st.qc[d];
      save(); const y = t.getBoundingClientRect(); render();
      if (i < 0) { const nb = document.querySelector(`[data-q="${id}"]`); if (nb) { const r = nb.getBoundingClientRect(); pop(r.right - 30, r.top + r.height / 2, XPQ, false, 'QUEST'); } }
    }
  });
  const bwIn = document.getElementById('bwDefault');
  if (bwIn) {
    const fill = () => { bwIn.value = String((S && S.bwDefault) || BUILD_CFG.BW_DEFAULT); };
    document.getElementById('openSettings').addEventListener('click', fill);
    const saveBw = () => { const v = num(bwIn.value); if (!v || v < 80 || v > 400) { toast('Enter a bodyweight between 80 and 400 lb.'); fill(); return; } if (v === (S.bwDefault || BUILD_CFG.BW_DEFAULT)) return; S.bwDefault = r1(v); save(); render(); toast(`Default bodyweight ${fmtN(S.bwDefault)} lb.`, 'good'); };
    bwIn.addEventListener('change', saveBw); bwIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveBw(); } });
  }

  /* ===================== ANIMATIONS ===================== */
  /* skip-able controller */
  function Ctl(onEnd) {
    const c = { anims: [], done: false, raf: 0, tm: [] };
    c.A = (el, kf, o) => { const a = el.animate(kf, Object.assign({ fill: 'both', easing: 'ease-out' }, o)); c.anims.push(a); return a; };
    c.at = (ms, fn) => c.tm.push(setTimeout(() => { if (!c.done) fn(); }, ms));
    c.end = () => { if (c.done) return; c.done = true; cancelAnimationFrame(c.raf); c.tm.forEach(clearTimeout); c.anims.forEach(a => { try { a.cancel(); } catch (e) { } }); document.removeEventListener('pointerdown', c.pd, true); onEnd && onEnd(); };
    c.pd = ev => { if (c.done) return; if (c.noSkip && !c.noSkip(ev)) return; c.end(); };
    setTimeout(() => document.addEventListener('pointerdown', c.pd, true), 60);
    return c;
  }
  function particles(cv, opts) {   /* small canvas burst / rise */
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d'), r = bxRng(opts.seed || 7), P = [];
    for (let i = 0; i < opts.n; i++) {
      if (opts.rise) P.push({ x: r() * W, y: H * (.55 + r() * .5), vx: (r() - .5) * 18, vy: -(40 + r() * 110), life: .7 + r() * .9, sz: 1 + r() * 2.6, dl: r() * .5 });
      else { const a = r() * Math.PI * 2, sp = 120 + r() * (opts.sp || 420); P.push({ x: opts.cx, y: opts.cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, life: .4 + r() * .7, sz: 1 + r() * 2.4, dl: 0 }); }
    }
    return t => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
      P.forEach((p, i) => {
        const tt = t - p.dl; if (tt < 0 || tt > p.life) return; const k = tt / p.life, a = opts.rise ? Math.sin(k * Math.PI) : (1 - k) * (1 - k);
        const x = opts.rise ? p.x + p.vx * tt + Math.sin(tt * 4 + i) * 6 : p.x + p.vx * (1 - Math.exp(-3 * tt)) / 3;
        const y = opts.rise ? p.y + p.vy * tt : p.y + p.vy * (1 - Math.exp(-3 * tt)) / 3 + 160 * tt * tt;
        const col = i % 3 === 0 ? '255,255,255' : i % 3 === 1 ? '205,182,255' : '143,108,255';
        g.fillStyle = `rgba(${col},${a})`; g.shadowColor = '#7C3AED'; g.shadowBlur = 8; g.beginPath(); g.arc(x, y, p.sz * (1 - k * .4), 0, 7); g.fill();
      });
      g.globalCompositeOperation = 'source-over';
    };
  }
  const loop = (c, END, fn) => { const t0 = performance.now(); const f = now => { if (c.done) return; const t = (now - t0) / 1000; fn(t); if (t >= END) c.end(); else c.raf = requestAnimationFrame(f); }; c.raf = requestAnimationFrame(f); };

  /* 7. set check-off pop */
  function pop(x, y, xp, beat, tag) {
    const el = mk('div', 'xp-pop' + (beat ? ' beat' : ''), `${beat ? '<small>▲ BEAT LAST</small>' : tag ? `<small>${tag}</small>` : ''}<b>+${xp} XP</b>`);
    x = Math.max(56, Math.min(innerWidth - (beat ? 66 : 50), x));
    el.style.left = x + 'px'; el.style.top = y + 'px'; el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    if (RM()) { el.animate([{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 0 }], { duration: 900 }).onfinish = () => el.remove(); return; }
    const ring = mk('i', 'xp-ring'); ring.style.left = x + 'px'; ring.style.top = y + 'px'; document.body.appendChild(ring);
    ring.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: .9 }, { transform: 'translate(-50%,-50%) scale(' + (beat ? 2.6 : 1.8) + ')', opacity: 0 }], { duration: beat ? 650 : 480, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => ring.remove();
    const rise = beat ? 74 : 52;
    el.animate([
      { transform: 'translate(-50%,-50%) translateY(0) scale(.5)', opacity: 0 },
      { transform: `translate(-50%,-50%) translateY(-${rise * .45}px) scale(${beat ? 1.25 : 1.08})`, opacity: 1, offset: .22 },
      { transform: `translate(-50%,-50%) translateY(-${rise * .7}px) scale(1)`, opacity: 1, offset: .6 },
      { transform: `translate(-50%,-50%) translateY(-${rise}px) scale(.96)`, opacity: 0 }], { duration: beat ? 1250 : 1000, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => el.remove();
    if (beat) {
      for (let i = 0; i < 10; i++) {
        const s = mk('i', 'xp-spark'); s.style.left = x + 'px'; s.style.top = y + 'px'; document.body.appendChild(s);
        const a = i / 10 * Math.PI * 2 + .3, d = 26 + (i % 3) * 10;
        s.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(.2)`, opacity: 0 }], { duration: 560, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => s.remove();
      }
      buzz(14);
    }
  }

  /* 8. PR flash: [ NEW RECORD ] banner + card shake + old weight struck -> new */
  function prFlash(o, done) {
    document.querySelectorAll('.xp-banner').forEach(n => n.remove());
    const el = mk('div', 'xp-banner', `<div class="sys"><div class="xb-h">[ NEW RECORD ]</div><div class="xb-n">${esc(o.name.toUpperCase())}</div>
      <div class="xb-v"><span class="old">${esc(o.oldTxt)}<i></i></span><span class="arr">→</span><span class="new">${esc(o.newTxt)}</span></div>
      <div class="xb-e">e1RM ${f0(o.e1From)} → <b>${f0(o.e1To)}</b>${o.xp ? ` · +${o.xp} XP` : ''}</div><s class="xb-fl"></s></div>`);
    el.setAttribute('role', 'status'); document.body.appendChild(el);
    const box = el.firstElementChild, $q = s => el.querySelector(s);
    const c = Ctl(() => { el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'both' }).onfinish = () => { el.remove(); done && done(); }; });
    if (RM()) { c.A(box, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 }); c.at(1600, c.end); return c; }
    c.A(box, [{ transform: 'scaleX(.04) scaleY(.2)', opacity: 0 }, { transform: 'scaleX(1.03) scaleY(.2)', opacity: 1, offset: .45 }, { transform: 'scaleX(1) scaleY(1)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
    c.A($q('.xb-h'), [{ opacity: 0, letterSpacing: '.6em' }, { opacity: 1, letterSpacing: '.28em' }], { duration: 360, delay: 260 });
    c.A($q('.xb-n'), [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 360 });
    c.A($q('.xb-v'), [{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: 440 });
    c.A($q('.old i'), [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 260, delay: 640, easing: 'cubic-bezier(.6,0,.4,1)' });
    c.A($q('.old'), [{ opacity: 1 }, { opacity: .45 }], { duration: 200, delay: 860 });
    c.A($q('.arr'), [{ opacity: 0, transform: 'translateX(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 200, delay: 840 });
    c.A($q('.new'), [{ opacity: 0, transform: 'scale(2.2)' }, { opacity: 1, transform: 'scale(.92)', offset: .7 }, { opacity: 1, transform: 'scale(1)' }], { duration: 300, delay: 900, easing: 'cubic-bezier(.3,1.4,.5,1)' });
    c.A($q('.xb-fl'), [{ opacity: 0 }, { opacity: .85 }, { opacity: 0 }], { duration: 300, delay: 1060 });
    c.A($q('.xb-e'), [{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: 1150 });
    c.A(box, [{ transform: 'translate(0,0)' }, { transform: 'translate(-6px,2px)' }, { transform: 'translate(5px,-2px)' }, { transform: 'translate(-3px,1px)' }, { transform: 'translate(0,0)' }], { duration: 260, delay: 1060, composite: 'add', fill: 'none' });
    if (o.card) c.A(o.card, [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(2px)' }, { transform: 'translateX(0)' }], { duration: 340, delay: 1060, fill: 'none' });
    c.at(1060, () => buzz([30, 40, 60]));
    c.at(2500, c.end);
    return c;
  }

  /* POWER UP: aura on the exercise card, target bar surges, e1RM rolls up */
  function powerUp(o, done) {
    const card = o.card; if (!card) { done && done(); return; }
    const r = card.getBoundingClientRect();
    const el = mk('div', 'xp-pwr', `<i class="aura"></i><canvas></canvas><div class="pw-t"><b>[ POWER UP ]</b><span>e1RM <em class="o">${f0(o.from)}</em> → <em class="n">${f0(o.from)}</em></span>${o.xp ? `<small>+${o.xp} XP</small>` : ''}</div>`);
    Object.assign(el.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el);
    const tg = card.querySelector('.bx-tgt'), e1 = card.querySelector('[data-e1]');
    if (tg) el.querySelector('.pw-t').style.top = Math.round(tg.getBoundingClientRect().bottom - r.top + 58) + 'px';
    const c = Ctl(() => { if (tg) tg.style.removeProperty('--p0'); if (e1) e1.textContent = f0(o.to); el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'both' }).onfinish = () => { el.remove(); done && done(); }; });
    if (RM()) { c.A(el.querySelector('.pw-t'), [{ opacity: 0 }, { opacity: 1 }], { duration: 200 }); c.at(1400, c.end); return c; }
    const P = particles(el.querySelector('canvas'), { rise: 1, n: 46, seed: 11 });
    c.A(el.querySelector('.aura'), [{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'scale(1.02)', offset: .3 }, { opacity: .75, transform: 'scale(1)', offset: .75 }, { opacity: 0, transform: 'scale(1.04)' }], { duration: 1700 });
    c.A(card, [{ transform: 'scale(1)' }, { transform: 'scale(1.015)', offset: .35 }, { transform: 'scale(1)' }], { duration: 700, delay: 150, fill: 'none' });
    const pt = el.querySelector('.pw-t');
    c.A(pt, [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.6)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1.12)', offset: .5 }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }], { duration: 420, delay: 180, easing: 'cubic-bezier(.3,1.4,.5,1)' });
    c.A(pt, [{ opacity: 1 }, { opacity: 0, transform: 'translate(-50%,-62%)' }], { duration: 300, delay: 1450, composite: 'replace' });
    const n = el.querySelector('.n');
    if (tg && o.pFrom != null) tg.animate([{ '--p': (o.pFrom * 100).toFixed(1) + '%' }, { '--p': (o.pTo * 100).toFixed(1) + '%' }], { duration: 700, delay: 350, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    if (tg) { const u = tg.querySelector('.bx-bar u'); if (u) c.A(u, [{ filter: 'brightness(1)', boxShadow: '0 0 0 rgba(124,58,237,0)' }, { filter: 'brightness(1.6)', boxShadow: '0 0 16px rgba(124,58,237,1)', offset: .4 }, { filter: 'brightness(1)', boxShadow: '0 0 0 rgba(124,58,237,0)' }], { duration: 1100, delay: 350, fill: 'none' }); }
    loop(c, 1.8, t => { P(t); const k = Math.max(0, Math.min(1, (t - .35) / .7)), e = 1 - Math.pow(1 - k, 3), v = o.from + (o.to - o.from) * e; n.textContent = f0(v); if (e1) e1.textContent = f0(v); });
    c.at(380, () => buzz(20));
    return c;
  }

  /* 10. gate cleared (v25 demo): doors split from a seam of light, lightning + god rays, GATE N CLEARED glitch slam,
     title badge stamp + shockwave, XP count-up, CLAIM glow-in. Intro ≈2.3s, tap skips to final, reduced motion = fade. */
  const ROM = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const GX_RUNES = "<svg xmlns='http://www.w3.org/2000/svg' width='45.03' height='78' viewBox='0 0 45.03 78'><g fill='none' stroke='%23b79cff' stroke-opacity='.15' stroke-width='1'><path d='M0 -26 22.5 -13 22.5 13 0 26-22.5 13-22.5-13ZM45 -26 67.5-13 67.5 13 45 26 22.5 13 22.5-13ZM22.5 13 45 26 45 52 22.5 65 0 52 0 26ZM0 52 22.5 65 22.5 91 0 104-22.5 91-22.5 65ZM45 52 67.5 65 67.5 91 45 104 22.5 91 22.5 65Z'/></g><g fill='none' stroke='%23cdb6ff' stroke-opacity='.26' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round'><path d='M22.5 26v11M17.5 30h10M16.5 43l6 7 6-7M-5 5l5 6 5-6M40 5l5 6 5-6'/></g></svg>";
  const GX_T = { seam: .12, door: .42, doorEnd: 1.22, s1: .52, s2: .86, main: 1.18, text: 1.3, badge: 1.64, xp: 1.8, xpEnd: 2.12, claim: 2.1, end: 2.32 };
  const gxEase = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  const gxClamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  /* procedural lightning: midpoint displacement + branches */
  function gxBolt(x1, y1, x2, y2, disp, rng, depth, segs, branches) {
    if (disp < 5 || depth > 7) { segs.push([x1, y1, x2, y2]); return; }
    const mx = (x1 + x2) / 2 + (rng() - .5) * disp, my = (y1 + y2) / 2 + (rng() - .5) * disp * .25;
    gxBolt(x1, y1, mx, my, disp / 1.9, rng, depth + 1, segs, branches);
    gxBolt(mx, my, x2, y2, disp / 1.9, rng, depth + 1, segs, branches);
    if (rng() < .32 && depth >= 1 && depth < 6) {
      const side = rng() < .5 ? -1 : 1, ang = side * (.7 + rng() * .6), len = Math.hypot(x2 - x1, y2 - y1) * (.18 + rng() * .28);
      const bx = mx + Math.sin(ang) * len, by = my + Math.cos(ang) * len * (rng() < .5 ? 1 : -1) * .6;
      gxBolt(mx, my, bx, by, disp / 2.2, rng, depth + 2, branches, []);
    }
  }
  function gxStrikeSet(cx, H, rng, power) {
    const main = [], br = [];
    gxBolt(cx + (rng() - .5) * 6, -10, cx + (rng() - .5) * 6, H + 10, 70 * power, rng, 0, main, br);
    /* side forks reaching toward the edges */
    const forks = [];
    for (let i = 0; i < 2; i++) {
      const y = H * (.22 + rng() * .56), side = i === 0 ? -1 : 1, f = [], fb = [];
      gxBolt(cx, y, cx + side * (175 + rng() * 80) * power, y + (rng() - .5) * H * .3, 50, rng, 1, f, fb);
      forks.push(...f, ...fb);
    }
    return { main, br: br.concat(forks) };
  }
  function gxDrawSegs(g, segs, w, col, blur) {
    g.lineWidth = w; g.strokeStyle = col; g.shadowColor = '#a78bfa'; g.shadowBlur = blur;
    g.beginPath(); segs.forEach(s => { g.moveTo(s[0], s[1]); g.lineTo(s[2], s[3]); }); g.stroke();
  }

  function gateCleared(g0, xp, done) {
    document.querySelectorAll('.xp-gate').forEach(n => n.remove());
    const g = g0, rn = ROM[g.n] || g.n, title = esc(String(g.title || '').toUpperCase()), head = `GATE ${g.n} CLEARED`;
    const el = mk('div', 'xp-gate gx2', `
      <div class="gx-shake">
        <i class="gx-core"></i>
        <div class="gx-door l" style="--rune:url(&quot;data:image/svg+xml,${GX_RUNES}&quot;)"><i class="gx-edge"></i></div>
        <div class="gx-door r" style="--rune:url(&quot;data:image/svg+xml,${GX_RUNES}&quot;)"><i class="gx-edge"></i></div>
        <i class="gx-seam"></i>
        <canvas class="gx-cv"></canvas>
        <div class="gx-stage">
          <div class="gt-top" data-t="[ ${head} ]"><span class="gx-base">[ ${head} ]</span><span class="gx-gh a" aria-hidden="true">[ ${head} ]</span><span class="gx-gh b" aria-hidden="true">[ ${head} ]</span><i class="gx-scanl" aria-hidden="true"></i></div>
          <div class="gx-sub">GATE ${rn} · ${esc(String(g.name || '').toUpperCase())}</div>
          <div class="gx-badge"><i class="gx-shock"></i><i class="gx-shock s2"></i>
            <div class="gx-hex"><svg viewBox="0 0 120 132" aria-hidden="true"><path d="M60 3 115 34v64L60 129 5 98V34Z" fill="rgba(124,58,237,.22)" stroke="#cdb6ff" stroke-width="2.2"/><path d="M60 12 107 38.5v55L60 120 13 93.5v-55Z" fill="none" stroke="rgba(183,156,255,.45)" stroke-width="1"/></svg>
              <small>TITLE</small><b>${title}</b></div></div>
          <div class="gx-xp"><span>+</span><b data-xp>0</b><span> XP</span></div>
          <button class="gt-claim">CLAIM</button>
        </div>
      </div>
      <s class="gt-fl"></s>`);
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', `Gate ${g.n} cleared: ${g.name}. Plus ${xp} XP, title ${g.title}.`);
    document.body.appendChild(el);
    const $q = s => el.querySelector(s), $a = s => [...el.querySelectorAll(s)];
    const xpEl = $q('[data-xp]'), claim = $q('.gt-claim');
    let landed = false, stopFx = false;
    const c = Ctl(() => { if (!landed) { landed = true; showFinal(); } });
    function showFinal() {
      c.anims.forEach(a => { try { a.cancel(); } catch (e) { } });
      stopFx = true; cancelAnimationFrame(fxRaf);
      el.classList.add('final'); xpEl.textContent = f0(xp);
      drawFinalFx();
    }
    const close = () => { stopFx = true; cancelAnimationFrame(fxRaf); el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'both' }).onfinish = () => { el.remove(); done && done(); }; };
    claim.addEventListener('click', e => { e.stopPropagation(); if (!el.classList.contains('final')) return; close(); });

    /* ---- canvas FX: god rays, lightning, embers ---- */
    const cv = $q('.gx-cv'), dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.clientWidth || innerWidth, H = cv.clientHeight || innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const ctx = cv.getContext('2d'), cx = W / 2, cy = H * .46;
    const rng = bxRng(97 + g.n * 13);
    const strikes = [
      { t: GX_T.s1, dur: .2, p: .55, sets: [gxStrikeSet(cx, H, rng, .7), gxStrikeSet(cx, H, rng, .7)] },
      { t: GX_T.s2, dur: .22, p: .8, sets: [gxStrikeSet(cx, H, rng, .9), gxStrikeSet(cx, H, rng, .9), gxStrikeSet(cx, H, rng, .9)] },
      { t: GX_T.main, dur: .34, p: 1, sets: [gxStrikeSet(cx, H, rng, 1.15), gxStrikeSet(cx, H, rng, 1.15), gxStrikeSet(cx, H, rng, 1.15)] }
    ];
    const rays = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * Math.PI * 2 + rng() * .3, w: .05 + rng() * .09, sp: (rng() - .5) * .18, k: .55 + rng() * .45 }));
    const embers = Array.from({ length: 34 }, () => ({ x: cx + (rng() - .5) * W * .5, y: H * (.45 + rng() * .6), vx: (rng() - .5) * 14, vy: -(28 + rng() * 70), life: 1.2 + rng() * 1.4, sz: .8 + rng() * 2, dl: rng() * .8, ph: rng() * 6.28 }));
    const doorOpen = t => t <= GX_T.door ? 0 : gxEase(gxClamp((t - GX_T.door) / (GX_T.doorEnd - GX_T.door)));
    let fxRaf = 0;
    function drawFx(t) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      const open = doorOpen(t), gap = open * W;
      ctx.globalCompositeOperation = 'lighter';
      /* god rays: clipped to the opening between the doors */
      if (open > .01) {
        ctx.save(); ctx.beginPath(); ctx.rect(cx - gap / 2, 0, gap, H); ctx.clip();
        const burst = gxClamp((t - .55) / .7), fade = 1 - .45 * gxClamp((t - 1.6) / .9);
        const inten = burst * fade;
        const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(gap * .9, 60) + 160 * burst);
        glow.addColorStop(0, `rgba(255,255,255,${.55 * inten})`); glow.addColorStop(.25, `rgba(205,182,255,${.38 * inten})`); glow.addColorStop(1, 'rgba(124,58,237,0)');
        ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
        const L = Math.hypot(W, H);
        rays.forEach(r => {
          const a = r.a + t * r.sp, hw = r.w * (.6 + .4 * burst);
          const grd = ctx.createRadialGradient(cx, cy, 10, cx, cy, L * .7);
          grd.addColorStop(0, `rgba(240,232,255,${.34 * inten * r.k})`); grd.addColorStop(.45, `rgba(167,139,250,${.16 * inten * r.k})`); grd.addColorStop(1, 'rgba(124,58,237,0)');
          ctx.fillStyle = grd; ctx.beginPath(); ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(a - hw) * L, cy + Math.sin(a - hw) * L); ctx.lineTo(cx + Math.cos(a + hw) * L, cy + Math.sin(a + hw) * L); ctx.closePath(); ctx.fill();
        });
        ctx.restore();
      }
      /* lightning strikes with flicker */
      strikes.forEach(s => {
        const u = t - s.t; if (u < 0 || u > s.dur) return;
        const k = u / s.dur, env = (1 - k) * (1 - k);
        const fl = Math.sin(u * 140) * Math.sin(u * 61 + 1.3) > -.25 ? 1 : .25;
        const a = env * fl * s.p;
        const set = s.sets[Math.min(s.sets.length - 1, Math.floor(u / .055))];
        gxDrawSegs(ctx, set.br, 5, `rgba(139,92,246,${.22 * a})`, 18);
        gxDrawSegs(ctx, set.main, 9, `rgba(124,58,237,${.28 * a})`, 26);
        gxDrawSegs(ctx, set.main, 3.2, `rgba(196,170,255,${.75 * a})`, 12);
        gxDrawSegs(ctx, set.main, 1.2, `rgba(255,255,255,${.95 * a})`, 4);
        gxDrawSegs(ctx, set.br, 1, `rgba(235,225,255,${.7 * a})`, 6);
      });
      /* embers drift up */
      const e0 = .95;
      embers.forEach((p, i) => {
        const tt = t - e0 - p.dl; if (tt < 0) return;
        const k = (tt % p.life) / p.life, a = Math.sin(k * Math.PI) * .85 * gxClamp((t - e0) / .4);
        const x = p.x + p.vx * tt + Math.sin(tt * 3 + p.ph) * 7, y = p.y + p.vy * (tt % p.life);
        const col = i % 3 === 0 ? '255,255,255' : i % 3 === 1 ? '205,182,255' : '167,139,250';
        ctx.fillStyle = `rgba(${col},${a})`; ctx.shadowColor = '#a78bfa'; ctx.shadowBlur = 7;
        ctx.beginPath(); ctx.arc(x, y, p.sz * (1 - k * .35), 0, 7); ctx.fill();
      });
      ctx.shadowBlur = 0; ctx.globalCompositeOperation = 'source-over';
    }
    function drawFinalFx() {   /* static final: soft rays from behind, a few embers */
      drawFx(GX_T.end + 1.2);
    }

    if (RM()) { el.classList.add('final', 'rm'); el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250 }); xpEl.textContent = f0(xp); landed = true; c.done = true; document.removeEventListener('pointerdown', c.pd, true); drawFinalFx(); setTimeout(() => claim.focus(), 50); return c; }

    /* ---- timeline ---- */
    const T = GX_T, ms = s => Math.round(s * 1000);
    c.A(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
    c.A($q('.gx-core'), [{ opacity: 0 }, { opacity: 1 }], { duration: 380, delay: 40 });
    c.A($q('.gx-seam'), [{ transform: 'translateX(-50%) scaleY(0)', opacity: 0 }, { transform: 'translateX(-50%) scaleY(1)', opacity: 1, offset: .8 }, { transform: 'translateX(-50%) scaleY(1)', opacity: 1 }], { duration: 320, delay: ms(T.seam) });
    c.A($q('.gx-seam'), [{ opacity: 1 }, { opacity: 0 }], { duration: 260, delay: ms(T.main + .1) });
    const dEase = 'cubic-bezier(.65,.02,.2,1)';
    c.A($q('.gx-door.l'), [{ transform: 'translateX(0)' }, { transform: 'translateX(-101%)' }], { duration: ms(T.doorEnd - T.door), delay: ms(T.door), easing: dEase });
    c.A($q('.gx-door.r'), [{ transform: 'translateX(0)' }, { transform: 'translateX(101%)' }], { duration: ms(T.doorEnd - T.door), delay: ms(T.door), easing: dEase });
    $a('.gx-edge').forEach(e => c.A(e, [{ opacity: .2 }, { opacity: 1, offset: .5 }, { opacity: .55 }], { duration: ms(T.doorEnd - T.door), delay: ms(T.door) }));
    /* one soft full-screen flash on the main strike only (photosensitivity: ≤3 flashes/s) */
    c.A($q('.gt-fl'), [{ opacity: 0 }, { opacity: .2, offset: .3 }, { opacity: 0 }], { duration: 300, delay: ms(T.main) });
    c.A($q('.gx-shake'), [{ transform: 'translate(0,0)' }, { transform: 'translate(-6px,3px)' }, { transform: 'translate(5px,-4px)' }, { transform: 'translate(-4px,-2px)' }, { transform: 'translate(2px,2px)' }, { transform: 'translate(0,0)' }], { duration: 300, delay: ms(T.main), fill: 'none' });
    /* GATE N CLEARED slam + glitch */
    const top = $q('.gt-top');
    c.A(top, [{ opacity: 0, transform: 'scale(1.38)' }, { opacity: 1, transform: 'scale(.96)', offset: .7 }, { opacity: 1, transform: 'scale(1)' }], { duration: 320, delay: ms(T.text), easing: 'cubic-bezier(.2,.9,.25,1)' });
    c.A($q('.gx-gh.a'), [{ opacity: 0, transform: 'translate(0,0)', clipPath: 'inset(0 0 0 0)' }, { opacity: .9, transform: 'translate(-5px,-1px)', clipPath: 'inset(8% 0 62% 0)', offset: .2 }, { opacity: .8, transform: 'translate(4px,1px)', clipPath: 'inset(55% 0 18% 0)', offset: .45 }, { opacity: .6, transform: 'translate(-3px,0)', clipPath: 'inset(30% 0 40% 0)', offset: .7 }, { opacity: 0, transform: 'translate(0,0)', clipPath: 'inset(0 0 0 0)' }], { duration: 520, delay: ms(T.text) });
    c.A($q('.gx-gh.b'), [{ opacity: 0, transform: 'translate(0,0)', clipPath: 'inset(0 0 0 0)' }, { opacity: .8, transform: 'translate(5px,1px)', clipPath: 'inset(60% 0 10% 0)', offset: .25 }, { opacity: .7, transform: 'translate(-4px,-1px)', clipPath: 'inset(15% 0 55% 0)', offset: .55 }, { opacity: 0, transform: 'translate(0,0)', clipPath: 'inset(0 0 0 0)' }], { duration: 520, delay: ms(T.text) });
    c.A($q('.gx-scanl'), [{ opacity: 0, transform: 'translateY(-120%)' }, { opacity: .9, offset: .15 }, { opacity: .9, offset: .8 }, { opacity: 0, transform: 'translateY(120%)' }], { duration: 460, delay: ms(T.text) });
    c.A($q('.gx-sub'), [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 280, delay: ms(T.text + .22) });
    /* title badge stamp + shockwave */
    c.A($q('.gx-hex'), [{ opacity: 0, transform: 'scale(2.1)' }, { opacity: 1, transform: 'scale(.92)', offset: .65 }, { opacity: 1, transform: 'scale(1.03)', offset: .85 }, { opacity: 1, transform: 'scale(1)' }], { duration: 380, delay: ms(T.badge), easing: 'cubic-bezier(.3,.7,.3,1)' });
    c.A($q('.gx-shock'), [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.5)' }, { opacity: .9, offset: .15 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(2.1)' }], { duration: 620, delay: ms(T.badge + .2) });
    c.A($q('.gx-shock.s2'), [{ opacity: 0, transform: 'translate(-50%,-50%) scale(.5)' }, { opacity: .6, offset: .15 }, { opacity: 0, transform: 'translate(-50%,-50%) scale(2.6)' }], { duration: 760, delay: ms(T.badge + .3) });
    /* XP + claim */
    c.A($q('.gx-xp'), [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: ms(T.xp - .08) });
    c.A(claim, [{ opacity: 0, transform: 'translateY(12px)', boxShadow: '0 0 0 rgba(124,58,237,0)' }, { opacity: 1, transform: 'none', boxShadow: '0 0 26px rgba(167,139,250,.95)', offset: .7 }, { opacity: 1, transform: 'none', boxShadow: '0 0 16px rgba(124,58,237,.8)' }], { duration: 360, delay: ms(T.claim) });
    c.at(ms(T.s2), () => buzz(15));
    c.at(ms(T.main), () => buzz([30, 30, 60]));
    c.at(ms(T.badge + .2), () => buzz(25));
    const t0 = performance.now();
    const f = now => {
      if (stopFx) return;
      const t = (now - t0) / 1000;
      drawFx(t);
      if (t >= T.xp) { const k = gxClamp((t - T.xp) / (T.xpEnd - T.xp)), e = 1 - Math.pow(1 - k, 3); xpEl.textContent = f0(xp * e); }
      fxRaf = requestAnimationFrame(f);
    };
    fxRaf = requestAnimationFrame(f);
    c.at(ms(T.end), () => { landed = true; c.done = true; document.removeEventListener('pointerdown', c.pd, true); el.classList.add('final'); c.anims.forEach(a => { try { a.finish(); } catch (e) { } }); xpEl.textContent = f0(xp); claim.focus(); });
    c.noSkip = ev => !ev.target.closest('.gt-claim');
    return c;
  }


  /* 11. weak point popup (System notice, red) */
  function weakPopup(list) {
    if (!list.length) return;
    const top = list[0];
    sysPopup(`${sysHead('[WARNING]')}<h2 class="qt red">WEAK POINT</h2><p class="sub warn">${esc(top.name.toUpperCase())} IS FALLING BEHIND</p>
      <div class="caution"><b>[ DETECTED ]</b>${top.reasons.map(esc).join('<br>')}</div>
      ${list.length > 1 ? `<div class="bx-wlist">${list.slice(1).map(w => `<div><b>${esc(w.name)}</b> · ${w.reasons.map(esc).join('; ')}</div>`).join('')}</div>` : ''}
      <p class="src">Side delts and back come first for the V-taper. Ask Pulse before changing the plan.</p>
      <div class="foot"><button class="p" data-sys-close>UNDERSTOOD</button></div>`, 'bx-weakpop');
    const s = document.querySelector('.sys-scrim .sys');
    if (s && !RM()) { s.animate([{ transform: 'scale(.9)', opacity: 0 }, { transform: 'scale(1.02)', opacity: 1, offset: .6 }, { transform: 'scale(1)', opacity: 1 }], { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' }); s.animate([{ boxShadow: '0 0 0 rgba(255,60,80,0)' }, { boxShadow: '0 0 40px rgba(255,60,80,.8)' }, { boxShadow: '0 0 14px rgba(255,60,80,.35)' }], { duration: 900, delay: 200, fill: 'forwards' }); }
    buzz([20, 50, 20]);
  }

  /* ---------- wire animations to real set logging ---------- */
  const queue = []; let busy = false;
  const enqueue = fn => { queue.push(fn); if (!busy) next(); };
  function next() { const fn = queue.shift(); if (!fn) { busy = false; return; } busy = true; fn(() => setTimeout(next, 120)); }
  const origToggle = window.toggleSet;
  window.toggleSet = function (btn) {
    const row = btn.closest('.set'), card = row && row.closest('.ex'); if (!row || !card) return origToggle(btn);
    const v = UI.view, id = card.dataset.ex, i = +row.dataset.i, was = row.classList.contains('done');
    let d0 = {}, c0 = null;
    try { d0 = sysXP(v).days[v] || {}; c0 = bxCtx(); } catch (e) { }
    const res = origToggle(btn);
    if (was || !c0) return res;
    const hideToast = () => { const t = document.getElementById('toast'); if (t) t.className = ''; };
    const log = S.logs[v], s = log && log.sets[id] && log.sets[id][i]; if (!s || !s.done) return res;
    const x1 = sysXP(v), d1 = x1.days[v] || {}, c1 = bxCtx(), gain = Math.max(0, Math.round((d1.lift || 0) - (d0.lift || 0)));
    const beat = bxSetBeat(v, id, i, c1), opts = window.__bxOpts || {};
    const nrow = document.querySelector(`.ex[data-ex="${id}"] .set[data-i="${i}"]`), ncard = nrow && nrow.closest('.ex');
    const chk = nrow && nrow.querySelector('.chk');
    if (chk && gain) { const r = chk.getBoundingClientRect(); pop(r.left + r.width / 2, r.top + r.height / 2 - 6, gain, beat); }
    const ex = sessOf(log).ex.find(x => x.id === id), lid = liftId(log, ex);
    const L0 = ((d0.bx || {}).lifts || []).find(l => l.lid === lid) || {}, L1 = ((d1.bx || {}).lifts || []).find(l => l.lid === lid) || {};
    if (!opts.noPR && nrow && nrow.classList.contains('pr')) {
      const st = computeStats(), prev = (st.by[lid] || []).filter(x => x.d < v).reduce((m, x) => (!m || x.e > m.e) ? x : m, null);
      if (prev) { hideToast(); const nE = e1(lid, num(s.w), num(s.r), v); enqueue(dn => prFlash({ name: LIFTS[lid].name, oldTxt: `${fmtN(prev.w)} × ${prev.r}`, newTxt: `${fmtN(num(s.w))} × ${num(s.r)}`, e1From: prev.e, e1To: nE, xp: SYS.PR, card: ncard }, dn)); }
    }
    if (!opts.noPower && L1.pwr && (L1.pwrTo || 0) > (L0.pwrTo || 0) + 0.01) {
      hideToast();
      const t = bxTargetOf(lid); let pf = null, pt = null;
      if (t) { const goal = bxGoalVal(t, v, 2); pf = Math.min(1, bxTargetBest(t, addDays(v, -1), c0).best / goal); pt = Math.min(1, bxTargetBest(t, v, c1).best / goal); }
      enqueue(dn => powerUp({ card: document.querySelector(`.ex[data-ex="${id}"]`), from: Math.max(L0.pwrTo || 0, L1.pwrFrom), to: L1.pwrTo, xp: L1.pwr - (L0.pwr || 0), pFrom: pf, pTo: pt }, dn));
    }
    const st = bxState(); if (!Array.isArray(st.gseen)) st.gseen = [];
    BUILD_CFG.GATES.forEach(g => { if (c1.gates[g.n] && !c0.gates[g.n] && !st.gseen.includes(g.n)) { st.gseen.push(g.n); save(); enqueue(dn => setTimeout(() => gateCleared(g, BUILD_CFG.GATE_XP, () => { render(); dn(); }), 500)); } });
    return res;
  };

  window.__bx = { pop, prFlash, powerUp, gateCleared, weakPopup, bodySVG, init: bxInit };
  bxInit(); render();

  /* ===================== DEMO (?demo=…) — seeded data, never writes storage ===================== */
  const Q = new URLSearchParams(location.search), DEMO = Q.get('demo');
  const KINDS = ['setpop', 'pr', 'powerup', 'gate', 'quest', 'weak', 'body', 'card'];
  if (!KINDS.includes(DEMO)) return;
  try { Storage.prototype.setItem = function () { }; } catch (e) { }
  document.querySelectorAll('.lu-demobar').forEach(n => n.remove());
  function demoState() {
    const T = today(); S = seed(); S.cls = { hist: [['0000-00-00', 'sk']], last: null };
    /* demo: a lighter shoulder fortnight so the weak-point rule has something to show */
    if (DEMO === 'weak' || DEMO === 'body') {
      const mon = bxMon(T);
      [-14, -7].forEach(o => { for (let i = 0; i < 7; i++) { const d = addDays(mon, o + i), l = S.logs[d]; if (!l) continue; ['lateral', 'clat', 'dblat', 'mlat'].forEach(k => { if (l.sets[k]) l.sets[k] = l.sets[k].slice(0, 1); }); } });
    }
    S.xp = { qc: {}, gseen: [] }; S.sys = null; sysInit(true);
    S.xp.gseen = Object.keys(bxCtx().gates).map(Number);
    UI.view = T;
    return T;
  }
  const T = demoState(), sid = sessionFor(T);
  let log = null, sess = null;
  const grab = () => { log = sid ? ensureLog(T, sid) : null; sess = log ? sessOf(log) : null; };
  /* today: first exercise 2 sets done at last session's numbers, rest open */
  function primeToday(nDone) {
    if (!log) return;
    sess.ex.forEach((ex, k) => {
      const lid = liftId(log, ex), last = lastSession(lid, T);
      log.sets[ex.id] = ex.sets.map((sp, j) => { const ls = last ? last.sets[Math.min(j, last.sets.length - 1)] : null; return { w: ls ? ls.w : '', r: ls ? ls.r : sp.hi, done: k < 2 ? j < nDone : (k === 2 && j === 0) }; });
    });
    log.st = T + 'T18:05:00';
  }
  const scrollToEl = (el, off) => { if (!el) return; const y = el.getBoundingClientRect().top + scrollY - (off || 120); scrollTo(0, Math.max(0, y)); };
  const sl = ms => new Promise(r => setTimeout(r, ms));
  async function run(kind) {
    document.querySelectorAll('.sys-scrim,.xp-gate,.xp-banner,.xp-pwr').forEach(n => n.remove());
    demoState(); grab(); window.__bxOpts = {};
    const ex0 = sess && sess.ex[0];
    if (kind === 'setpop' || kind === 'pr' || kind === 'powerup' || kind === 'card') {
      primeToday(2); UI.tab = 'train'; render();
      const card = document.querySelector(`.ex[data-ex="${ex0.id}"]`); scrollToEl(card, 70);
      if (kind === 'card') return;
      const last = lastSession(liftId(log, ex0), T), lw = num(last.sets[0].w), lr = Math.max(...last.sets.map(s => num(s.r)));
      if (kind === 'setpop') {
        window.__bxOpts = { noPR: 1, noPower: 1 };
        await sl(400);
        /* set 3: same as last time (normal pop) */
        let row = document.querySelector(`.ex[data-ex="${ex0.id}"] .set[data-i="2"]`); row.querySelector('[data-f="w"]').value = lw; row.querySelector('[data-f="r"]').value = Math.max(1, num(last.sets[2] ? last.sets[2].r : lr) - 1); row.querySelector('.chk').click();
        await sl(1500);
        /* add-on set on exercise 2 that beats last time */
        /* exercise 3, set 2: one more rep than last time at the same weight (beats last time, not an e1RM record) */
        const ex2 = sess.ex[2], l2 = lastSession(liftId(log, ex2), T), ls = l2.sets[Math.min(1, l2.sets.length - 1)];
        row = document.querySelector(`.ex[data-ex="${ex2.id}"] .set[data-i="1"]`); scrollToEl(row, 420); await sl(450);
        row.querySelector('[data-f="w"]').value = num(ls.w); row.querySelector('[data-f="r"]').value = num(ls.r) + 1; row.querySelector('.chk').click();
        return;
      }
      /* PR / POWER UP: set 3 beats the old best */
      const st = computeStats(), lid = liftId(log, ex0), best = (st.by[lid] || []).reduce((m, x) => (!m || x.e > m.e) ? x : m, null);
      const w = best.w + 10, rr = Math.min(8, best.r);
      if (kind === 'pr') window.__bxOpts = { noPower: 1 }; else window.__bxOpts = { noPR: 1 };
      await sl(400);
      const row = document.querySelector(`.ex[data-ex="${ex0.id}"] .set[data-i="2"]`); row.querySelector('[data-f="w"]').value = w; row.querySelector('[data-f="r"]').value = rr; row.querySelector('.chk').click();
      return;
    }
    if (kind === 'gate') { const n = Math.round(+Q.get('n') || 3), gg = BUILD_CFG.GATES.find(x => x.n === n) || BUILD_CFG.GATES[2]; UI.tab = 'system'; render(); await sl(300); gateCleared(gg, BUILD_CFG.GATE_XP); return; }
    if (kind === 'quest') { primeToday(3); UI.tab = 'train'; render(); scrollToEl(document.querySelector('.bxq'), 70); return; }
    if (kind === 'weak') { UI.tab = 'system'; render(); scrollToEl(document.querySelector('.bx-weak'), 70); if (Q.get('popup') !== '0') { await sl(300); weakPopup(bxWeak(T, bxCtx())); } return; }
    if (kind === 'body') { primeToday(3); UI.tab = 'system'; render(); scrollToEl(document.getElementById(Q.get('at') || 'bx-body'), 70); return; }
  }
  window.__bxDemo = run;
  if (Q.get('bar') !== '0') {
    const bar = mk('div', 'lu-demobar', '<b>DEMO</b>' + ['setpop', 'pr', 'powerup', 'gate', 'weak'].map(k => `<button data-k="${k}">${k.toUpperCase()}</button>`).join(''));
    document.body.appendChild(bar); bar.addEventListener('click', e => { const k = e.target.dataset && e.target.dataset.k; if (k) run(k); });
  }
  if (Q.get('auto') !== '0') setTimeout(() => run(DEMO), +(Q.get('delay') || 300));
})();
