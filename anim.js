'use strict';
/* ZERO ENERGY — level-up animations. Loaded after app.js. Wraps sysAfterFinish() without touching system.js.
   Level-up: System window boot + number roll + XP bar sweep (~1.95s). Rank-up: full-screen takeover (~2s).
   Evolution: icon shatters into tiles that reform as the evolved icon (~1.95s). Tap skips. Reduced motion = fade. */
(() => {
  const RM = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const eo3 = x => 1 - Math.pow(1 - x, 3), eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* controller: owns WAAPI animations, rAF loop and skip handling for one sequence */
  function Ctl(host, onEnd) {
    const c = { anims: [], raf: 0, done: false, last: 0, loop: null, swallow: 0, host };
    c.A = (el, kf, o) => { const a = el.animate(kf, Object.assign({ fill: 'both', easing: 'ease-out' }, o)); c.anims.push(a); return a; };
    c.end = skipped => {
      if (c.done) return; c.done = true; cancelAnimationFrame(c.raf);
      host.removeEventListener('pointerdown', c.pd, true);
      c.anims.forEach(a => a.cancel());
      if (c.loop) c.loop(1e9, true);
      onEnd(skipped);
    };
    c.pd = e => { /* tap skips; the click that follows must not hit CONFIRM / close the popup */
      if (c.done) return; const sw = ev => { ev.stopPropagation(); ev.preventDefault(); };
      document.addEventListener('click', sw, true); setTimeout(() => document.removeEventListener('click', sw, true), 450); c.end(true); };
    host.addEventListener('pointerdown', c.pd, true);
    c.run = (END, fn) => {
      c.loop = fn; const t0 = performance.now();
      const f = now => { if (c.done) return; const t = (now - t0) / 1000; fn(t, false); if (t >= END) c.end(false); else c.raf = requestAnimationFrame(f); };
      c.raf = requestAnimationFrame(f);
    };
    return c;
  }
  const buzz = () => { try { navigator.vibrate && navigator.vibrate(18); } catch (e) { } };

  /* ---------- sparks (canvas) ---------- */
  function Sparks(canvas, cx, cy0, n, seed) {
    const r = rng(seed), P = [];
    for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, sp = 150 + r() * 560; P.push({ vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 140, life: .4 + r() * .7, sz: 1 + r() * 2.4, hue: r() < .35 ? 0 : r() < .6 ? 1 : 2 }); }
    const dpr = Math.min(2, window.devicePixelRatio || 1); let g;
    return (t, cy) => { /* t = seconds since impact */
      if (!g) { canvas.width = canvas.clientWidth * dpr; canvas.height = canvas.clientHeight * dpr; g = canvas.getContext('2d'); }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
      if (t < 0 || t > 1.4) return; g.globalCompositeOperation = 'lighter';
      const pos = (p, tt) => { const dr = (1 - Math.exp(-3 * tt)) / 3; return [cx + p.vx * dr, cy + p.vy * dr + 170 * tt * tt]; };
      P.forEach(p => {
        if (t > p.life) return; const k = t / p.life, a = (1 - k) * (1 - k), [x, y] = pos(p, t), [px, py] = pos(p, Math.max(0, t - .05));
        const col = p.hue === 0 ? '255,255,255' : p.hue === 1 ? '205,182,255' : '143,208,255';
        g.strokeStyle = `rgba(${col},${a})`; g.lineWidth = p.sz; g.lineCap = 'round'; g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke();
        g.fillStyle = `rgba(${col},${a})`; g.beginPath(); g.arc(x, y, p.sz * (1 - k * .5), 0, 7); g.fill();
      });
      g.globalCompositeOperation = 'source-over';
    };
  }

  /* ---------- evolution: shatter -> reform (canvas tiles from the real icons) ---------- */
  function Evo(host, oldSrc, newSrc, seed) {
    const W = 300, H = 240, S = 96, N = 12, ts = S / N, ox = (W - S) / 2, oy = (H - S) / 2, dpr = Math.min(2, window.devicePixelRatio || 1);
    const cv = mk('canvas'); host.appendChild(cv); cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d');
    const imgs = [oldSrc, newSrc].map(s => { const i = new Image(); i.src = s; return i; });
    const r = rng(seed), T = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const cx = x * ts + ts / 2 - S / 2, cy = y * ts + ts / 2 - S / 2, d = Math.hypot(cx, cy) || 1, a = Math.atan2(cy, cx) + (r() - .5) * .7, sp = 70 + r() * 150;
      const sa = r() * Math.PI * 2, sr = 95 + r() * 60;
      T.push({ x, y, cx, cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30 - r() * 40, rot: (r() - .5) * 9, dl: (d / 68) * .16 + r() * .07, sx: Math.cos(sa) * sr, sy: Math.sin(sa) * sr * .8, sr: (r() - .5) * 8 });
    }
    const cracks = []; for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + r() * .6, pts = [[0, 0]]; let px = 0, py = 0; for (let j = 0; j < 5; j++) { const aa = a + (r() - .5) * .9; px += Math.cos(aa) * 11; py += Math.sin(aa) * 11; pts.push([px, py]); } cracks.push(pts); }
    const dust = []; for (let i = 0; i < 70; i++) { const a = r() * 7, sp = 60 + r() * 170; dust.push({ a, sp, sz: .8 + r() * 2, dl: r() * .25, c: r() < .5 ? '255,255,255' : '183,156,255' }); }
    const tile = (im, t, px, py, rot, sc, al, rim) => {
      if (al <= 0.01) return; g.save(); g.globalAlpha = al; g.translate(ox + S / 2 + px, oy + S / 2 + py); g.rotate(rot); g.scale(sc, sc);
      const iw = im.naturalWidth / N, ih = im.naturalHeight / N;
      g.drawImage(im, t.x * iw, t.y * ih, iw, ih, -ts / 2 - .35, -ts / 2 - .35, ts + .7, ts + .7);
      if (rim > .02) { g.strokeStyle = `rgba(205,182,255,${rim})`; g.lineWidth = .8; g.strokeRect(-ts / 2, -ts / 2, ts, ts); } g.restore();
    };
    /* t: seconds since evolve start. 0-.2 crack, .2-.58 shatter, .48-1.05 reform, 1.05-1.25 flash */
    function draw(t) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      if (!imgs[0].complete || !imgs[1].complete) return;
      const sh = seg(t, .2, .58), crk = seg(t, 0, .2);
      if (t < .2) { const j = crk * 2.2; g.save(); g.translate(Math.sin(t * 160) * j, Math.cos(t * 130) * j); g.drawImage(imgs[0], ox, oy, S, S);
        g.translate(ox + S / 2, oy + S / 2); g.strokeStyle = `rgba(255,255,255,${.4 + crk * .6})`; g.shadowColor = '#7C3AED'; g.shadowBlur = 8; g.lineWidth = 1.4;
        cracks.forEach(p => { const m = Math.max(2, Math.ceil(p.length * crk)); g.beginPath(); p.slice(0, m).forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke(); }); g.restore(); }
      else {
        T.forEach(tl => { /* old tiles flying out */
          const k = clamp((t - .2 - tl.dl * .6) / .38); if (k <= 0) { tile(imgs[0], tl, tl.cx, tl.cy, 0, 1, 1); return; } if (k >= 1) return;
          const e = eo3(k); tile(imgs[0], tl, tl.cx + tl.vx * e, tl.cy + tl.vy * e + 60 * k * k, tl.rot * k, 1 - .4 * k, 1 - k * k, .75 * Math.min(1, k * 6));
        });
        g.globalCompositeOperation = 'lighter';
        dust.forEach(d => { const k = clamp((t - .22 - d.dl * .3) / .5); if (k <= 0 || k >= 1) return; const e = eo3(k); g.fillStyle = `rgba(${d.c},${(1 - k) * .9})`; g.beginPath(); g.arc(ox + S / 2 + Math.cos(d.a) * d.sp * e * 1.1, oy + S / 2 + Math.sin(d.a) * d.sp * e * .9, d.sz * (1 - k * .5), 0, 7); g.fill(); });
        g.globalCompositeOperation = 'source-over';
        T.forEach(tl => { /* new tiles converging */
          const k = clamp((t - .48 - tl.dl) / .42); if (k <= 0) return; const e = eo3(k), im = imgs[1];
          const tr = k < 1 ? 1 : 0; tile(im, tl, tl.sx * (1 - e) + tl.cx * e, tl.sy * (1 - e) + tl.cy * e, tl.sr * (1 - e), .55 + .45 * e, clamp(k * 3), k < 1 ? .7 * Math.pow(1 - k, 1.5) : 0);
          if (tr && k < .9) { g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(183,156,255,${(1 - k) * .55})`; g.lineWidth = 1; g.beginPath(); g.moveTo(ox + S / 2 + tl.sx * (1 - e * .7) + (tl.cx - tl.sx) * 0, oy + S / 2 + tl.sy * (1 - e * .7)); g.lineTo(ox + S / 2 + tl.sx * (1 - e) + tl.cx * e, oy + S / 2 + tl.sy * (1 - e) + tl.cy * e); g.stroke(); g.globalCompositeOperation = 'source-over'; }
        });
      }
      const f = seg(t, 1.0, 1.25); if (f > 0 && f < 1) { /* arrival flash + ring */
        g.globalCompositeOperation = 'lighter'; const ra = Math.sin(f * Math.PI);
        const gr = g.createRadialGradient(ox + S / 2, oy + S / 2, 0, ox + S / 2, oy + S / 2, 40 + f * 90); gr.addColorStop(0, `rgba(255,255,255,${ra * .85})`); gr.addColorStop(.4, `rgba(183,156,255,${ra * .5})`); gr.addColorStop(1, 'rgba(124,58,237,0)');
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
        g.strokeStyle = `rgba(205,182,255,${1 - f})`; g.lineWidth = 2; g.beginPath(); g.arc(ox + S / 2, oy + S / 2, 30 + f * 100, 0, 7); g.stroke(); g.globalCompositeOperation = 'source-over';
      }
    }
    return { cv, draw, ready: Promise.all(imgs.map(i => i.decode ? i.decode().catch(() => { }) : 0)), clear: () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); cv.remove(); } };
  }

  /* ---------- level-up / evolution popup sequence ---------- */
  function popupSeq(scrim, I) {
    const panel = scrim.querySelector('.sys'), kids = [...panel.children], evo = I.kind === 'evo', kind = I.kind;
    const head = panel.querySelector('.sys-head'), sub = panel.querySelector('.sub'), big = panel.querySelector('.big'), lvl = panel.querySelector('.lvl'), evh = panel.querySelector('.evohero');
    const label = I.rankUp ? '[ RANK UP ]' : '[ LEVEL UP ]';
    big.classList.add('lu-big'); big.setAttribute('aria-label', label.replace(/[\[\]]/g, '').trim());
    big.innerHTML = [...label].map(c => `<span class="ch" aria-hidden="true">${c}</span>`).join('');
    const chars = [...big.querySelectorAll('.ch')];
    /* new XP bar row (final state kept after the animation) */
    const fmtn = v => Math.round(v).toLocaleString('en-US');
    const wd = I.nextCum - I.curCum, newX = I.total - I.curCum, newP = clamp(newX / wd);
    const oldW = I.curNext - I.curOld, oldX = clamp(I.oldTotal - I.curOld, 0, oldW), oldP = clamp(oldX / oldW);
    const xp = mk('div', 'lu-xp', `<div class="t"><span class="lu-xl">LV ${I.lv}</span><b><span class="lu-xn">${fmtn(newX)}</span><i class="lu-xw"> / ${fmtn(wd)} XP</i></b></div><div class="lu-bar" role="progressbar" aria-label="XP to next level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(newP * 100)}"><u style="transform:scaleX(${newP})"></u><s></s><span class="lu-fx g"></span></div>`);
    lvl.after(xp);
    const u = xp.querySelector('u'), bar = xp.querySelector('.lu-bar'), flashS = bar.querySelector('s'), ovr = bar.querySelector('.lu-fx'), xl = xp.querySelector('.lu-xl'), xn = xp.querySelector('.lu-xn'), xw = xp.querySelector('.lu-xw');
    const emB = lvl.querySelectorAll('em')[1];
    let frame, glow, bg, evoC, odo;
    const finalize = () => {
      [frame, glow, bg].forEach(n => n && n.remove()); panel.classList.remove('lu-run');
      if (odo) { emB.textContent = I.lv; emB.style.margin = ''; } big.innerHTML = label; big.removeAttribute('aria-label');
      if (evoC) evoC.clear(); lvl.querySelectorAll('.lu-fx').forEach(n => n.remove());
      u.style.transform = `scaleX(${newP})`; xl.textContent = 'LV ' + I.lv; xn.textContent = fmtn(newX); xw.textContent = ' / ' + fmtn(wd) + ' XP';
      scrim.classList.remove('lu-hold');
    };
    if (RM() || kind === 'rank') { /* static final state + simple fade */
      finalize();
      const a = scrim.animate({ opacity: [0, 1] }, { duration: RM() ? 220 : (I.instant ? 120 : 300), easing: 'ease-out' });
      if (kind === 'rank' && !RM()) { /* buzz already fired by the takeover */ } else buzz();
      return { end() { a.cancel(); } };
    }
    frame = mk('div', 'lu-frame'); glow = mk('div', 'lu-glow'); bg = mk('div', 'lu-bg');
    [['h', 'top:0;left:0', 90], ['h', 'top:0;right:0', 270], ['h', 'bottom:0;left:0', 90], ['h', 'bottom:0;right:0', 270], ['v', 'top:0;left:0', 180], ['v', 'bottom:0;left:0', 0], ['v', 'top:0;right:0', 180], ['v', 'bottom:0;right:0', 0]].forEach(([k, pos, d]) => {
      const i = mk('i', k); i.style.cssText = pos + ';--d:' + d + 'deg;transform-origin:' + (/left/.test(pos) ? 'left' : 'right') + ' ' + (/top/.test(pos) ? 'top' : 'bottom'); i.dataset.h = k; frame.appendChild(i);
    });
    panel.append(bg, glow, frame); panel.classList.add('lu-run'); scrim.classList.remove('lu-hold');
    let buzzed = false;
    const ctl = Ctl(scrim, () => { finalize(); if (!buzzed) { buzzed = true; buzz(); } }), A = ctl.A;
    const TM = evo ? { frame: .05, bg: .15, head: .3, sub: .4, ty0: .45, tyN: .04, lvl: .6, roll: .66, slam: .93, rest: 1.25 }
                   : { frame: .05, bg: .15, head: .35, sub: .5, ty0: .55, tyN: .038, lvl: .75, roll: .86, slam: 1.17, rest: 1.4 };
    const END = 1.98, ms = x => Math.round(x * 1000);
    const fadeIn = (el, at, dy = 6, d = 260) => A(el, [{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }], { delay: ms(at), duration: d });
    A(scrim, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    frame.querySelectorAll('i').forEach(i => {
      A(i, [{ transform: i.dataset.h === 'h' ? 'scaleX(0)' : 'scaleY(0)' }, { transform: 'none' }], { delay: ms(TM.frame), duration: 480, easing: 'cubic-bezier(.3,.7,.2,1)' });
      A(i, [{ opacity: 1 }, { opacity: 0 }], { delay: ms(TM.frame + .5), duration: 300, easing: 'linear' });
    });
    A(bg, [{ opacity: 0 }, { opacity: 1 }], { delay: ms(TM.bg), duration: 350 });
    A(glow, [{ opacity: 0 }, { opacity: 1 }], { delay: ms(TM.frame + .3), duration: 400 });
    fadeIn(head, TM.head, 0, 240); fadeIn(sub, TM.sub, 0, 240);
    let n = 0; kids.forEach(k => { if (k === head || k === sub || k === big || k === lvl || k === evh) return; fadeIn(k, TM.rest + .035 * n++, 8, 260); });
    A(lvl, [{ opacity: 0 }, { opacity: 1 }], { delay: ms(TM.lvl), duration: 160 });
    /* number roll: odometer stack old..new, slam on landing */
    const keep = []; for (let v = I.from; v <= I.lv; v++) keep.push(v); keep.splice(0, Math.max(0, keep.length - 7));
    const steps = keep.length - 1, rollMs = 300 + Math.min(steps, 5) * 40;
    odo = mk('span', 'lu-odo'); const inner = mk('span', '', keep.map(v => `<span>${v}</span>`).join('')); inner.style.cssText = 'display:block;will-change:transform'; odo.appendChild(inner);
    emB.textContent = ''; emB.style.margin = '0'; emB.appendChild(odo);
    A(inner, [{ transform: 'translateY(0)' }, { transform: `translateY(-${steps}em)` }], { delay: ms(TM.roll), duration: rollMs, easing: 'cubic-bezier(.5,0,.15,1)' });
    const lr = lvl.getBoundingClientRect(), br = odo.getBoundingClientRect(), cx = br.left - lr.left + br.width / 2, cy = br.top - lr.top + br.height / 2, sl = ms(TM.slam);
    A(odo, [{ transform: 'scale(1.9)' }, { transform: 'scale(.94)', offset: .62 }, { transform: 'scale(1)' }], { delay: sl, duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
    A(lvl, [{ transform: 'none' }, { transform: 'translate(2px,-1.5px)', offset: .2 }, { transform: 'translate(-2px,1px)', offset: .45 }, { transform: 'translate(1px,0)', offset: .7 }, { transform: 'none' }], { delay: sl, duration: 200, easing: 'linear', fill: 'forwards' });
    const fg = mk('span', 'lu-fx g'), fr = mk('span', 'lu-fx r');
    [fg, fr].forEach(f => { f.style.cssText = `width:70px;height:70px;left:${cx - 35}px;top:${cy - 35}px`; lvl.appendChild(f); });
    A(fg, [{ opacity: .95, transform: 'scale(.4)' }, { opacity: 0, transform: 'scale(3.4)' }], { delay: sl, duration: 520, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' });
    A(fr, [{ opacity: 1, transform: 'scale(.3)' }, { opacity: 0, transform: 'scale(2.9)' }], { delay: sl, duration: 460, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' });
    /* evolution: old icon -> tiles -> evolved icon */
    let e0 = .68, imgAt = 0;
    if (evo && evh) {
      const img = evh.querySelector('img'), wrap = mk('div', 'lu-evo'); img.before(wrap); wrap.appendChild(img);
      const ho = evh.querySelector('.sub');
      fadeIn(evh, .5, 0, 180);
      evoC = Evo(wrap, I.oldIcon, img.src, 7); imgAt = e0 + 1.12;
      A(ho, [{ opacity: 0 }, { opacity: 1 }], { delay: ms(1.62), duration: 250 });
      A(img, [{ opacity: 0 }, { opacity: 1 }], { delay: ms(imgAt), duration: 130, easing: 'linear' });
    }
    if (evo) A(xp, [{ opacity: 0 }, { opacity: 1 }], { delay: ms(TM.rest + .35), duration: 260 });
    else {
      A(xp, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { delay: ms(TM.roll), duration: 240 });
      u.style.transform = `scaleX(${oldP})`; xl.textContent = 'LV ' + I.from; xn.textContent = fmtn(oldX); xw.textContent = ' / ' + fmtn(oldW) + ' XP';
    }
    const typeEnd = TM.ty0 + chars.length * TM.tyN; let flashed = false, lastN = -1; const caret = mk('span', 'lu-caret');
    chars.forEach(c => c.style.opacity = 0);
    const fire = () => { /* bar hit 100%: overflow flash, then level label flips */
      xl.textContent = 'LV ' + I.lv; xw.textContent = ' / ' + fmtn(wd) + ' XP';
      A(flashS, [{ opacity: 0 }, { opacity: .95, offset: .25 }, { opacity: 0 }], { duration: 380, easing: 'ease-out' });
      A(bar, [{ transform: 'scaleY(1)' }, { transform: 'scaleY(1.9)', offset: .25 }, { transform: 'scaleY(1)' }], { duration: 380 });
      A(ovr, [{ opacity: 1, transform: 'scale(.3)' }, { opacity: 0, transform: 'scale(3.6)' }], { duration: 540, easing: 'cubic-bezier(.1,.7,.3,1)' });
      A(xl, [{ transform: 'scale(1.5)', color: '#fff' }, { transform: 'scale(1)' }], { duration: 320 });
    };
    ctl.run(END, (t, fin) => {
      if (fin) return;
      const k = clamp(Math.floor((t - TM.ty0) / TM.tyN) + 1, 0, chars.length);
      if (k !== lastN) { lastN = k; chars.forEach((c, i) => c.style.opacity = i < k ? 1 : 0); if (k < chars.length && t >= TM.ty0 - .08) big.insertBefore(caret, chars[k]); else if (caret.parentNode) caret.remove(); }
      if (k === chars.length && t < typeEnd + .15 && !caret.parentNode) big.appendChild(caret);
      if (t > typeEnd + .15 && caret.parentNode) caret.remove();
      if (t >= TM.slam && !buzzed) { buzzed = true; buzz(); }
      if (evoC) { const te = t - e0; if (te > -.05) evoC.draw(Math.max(0, te)); if (t > imgAt + .15) evoC.cv.style.display = 'none'; return; }
      /* XP bar: fill old->100% (1.0-1.36), flash, reset (1.48), fill to new progress (-1.98) */
      if (t < 1.48) { const a = eo3(seg(t, 1.0, 1.36)); u.style.transform = `scaleX(${oldP + (1 - oldP) * a})`; xn.textContent = fmtn(oldX + (oldW - oldX) * a); if (t >= 1.36 && !flashed) { flashed = true; fire(); } }
      else { const b = eo3(seg(t, 1.48, 1.98)); u.style.transform = `scaleX(${Math.max(newP * b, .0001)})`; xn.textContent = fmtn(newX * b); }
    });
    return ctl;
  }

  /* ---------- rank-up takeover ---------- */
  function takeover(I, release) {
    const el = mk('div', 'lu-take'); el.setAttribute('role', 'alert');
    const rankName = I.cls.evo[sysEvoIdx(I.from)];   /* evolution name is revealed in the popup */
    el.innerHTML = `<span class="sr-only-lu">Rank up. Rank ${I.rank}. Level ${I.lv}.</span><div class="lu-vig"></div><div class="lu-scan"></div><canvas></canvas><div class="tk-flash"></div>
      <div class="tk-top" aria-hidden="true">[ RANK UP ]</div><div class="tk-line"></div>
      <div class="tk-rank" aria-hidden="true"><span class="lu-fx g"></span><span class="tk-old">${I.oldRank}</span><span class="tk-new">${I.rank}</span></div>
      <div class="tk-icon"><img alt="" src="${I.takeIcon}"></div>
      <div class="tk-title">${I.rank}-RANK ${rankName.toUpperCase()}</div><div class="tk-lv">LV ${I.from} → LV ${I.lv}</div>`;
    document.body.appendChild(el);
    const q = s => el.querySelector(s), top = q('.tk-top'), line = q('.tk-line'), oldL = q('.tk-old'), newL = q('.tk-new'), icon = q('.tk-icon'), title = q('.tk-title'), lv = q('.tk-lv'), fl = q('.tk-flash'), rk = q('.tk-rank'), fx = q('.tk-rank .lu-fx'), cv = q('canvas');
    let rel = false; const go = sk => { if (!rel) { rel = true; release(sk); } };
    const ctl = Ctl(el, sk => { el.remove(); go(sk); }), A = ctl.A, IMP = .72;
    A(el, [{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .9 }, { opacity: 0 }], { duration: 2000, easing: 'linear' });
    A(line, [{ transform: 'scaleX(0)', opacity: 0 }, { transform: 'scaleX(1)', opacity: 1 }], { delay: 150, duration: 400 });
    A(oldL, [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'scale(1)', offset: .5 }, { opacity: 1, transform: 'scale(1)', offset: .66 }, { opacity: 0, transform: 'scale(1.18)', filter: 'blur(5px)' }], { delay: 250, duration: 560, easing: 'linear' });
    A(newL, [{ opacity: 0, transform: 'scale(2.7)', filter: 'blur(14px)' }, { opacity: 1, transform: 'scale(.93)', filter: 'blur(0px)', offset: .62 }, { opacity: 1, transform: 'scale(1.03)', offset: .8 }, { opacity: 1, transform: 'scale(1)', filter: 'blur(0px)' }], { delay: ms0(IMP - .22), duration: 380, easing: 'cubic-bezier(.5,0,.8,.4)' });
    A(rk, [{ transform: 'none' }, { transform: 'translate(7px,-5px)', offset: .15 }, { transform: 'translate(-6px,4px)', offset: .32 }, { transform: 'translate(4px,2px)', offset: .5 }, { transform: 'translate(-2px,-1px)', offset: .7 }, { transform: 'none' }], { delay: ms0(IMP), duration: 330, easing: 'linear', fill: 'forwards' });
    A(fl, [{ opacity: .24 }, { opacity: 0 }], { delay: ms0(IMP), duration: 220, fill: 'forwards' });
    A(fx, [{ opacity: 1, transform: 'scale(.5)' }, { opacity: 0, transform: 'scale(5)' }], { delay: ms0(IMP), duration: 620, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' });
    const ring = mk('span', 'lu-fx r'); ring.style.cssText = 'width:120px;height:120px;left:50%;top:50%;margin:-60px 0 0 -60px'; rk.appendChild(ring);
    A(ring, [{ opacity: 1, transform: 'scale(.4)' }, { opacity: 0, transform: 'scale(4.6)' }], { delay: ms0(IMP), duration: 700, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' });
    A(icon, [{ opacity: 0, transform: 'scale(.82) translateY(8px)' }, { opacity: 1, transform: 'none' }], { delay: 1050, duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
    A(title, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { delay: 1250, duration: 300 });
    A(lv, [{ opacity: 0 }, { opacity: 1 }], { delay: 1400, duration: 300 });
    const topT = [...'[ RANK UP ]']; let topN = -1, bz = false; top.textContent = '\u00a0';
    const sp = Sparks(cv, innerWidth / 2, 0, 130, 11);
    ctl.run(2.0, (t, f) => {
      if (f) return;
      const n = clamp(Math.floor((t - .2) / .03), 0, topT.length); if (n !== topN) { topN = n; top.textContent = n ? topT.slice(0, n).join('') : '\u00a0'; }
      const r = rk.getBoundingClientRect(); sp(t - IMP, r.top + r.height / 2);
      if (t >= IMP && !bz) { bz = true; buzz(); }
      if (t >= 1.6) go(false);   /* popup starts underneath while the takeover fades out */
    });
    return ctl;
  }
  const ms0 = x => Math.round(x * 1000);

  /* ---------- wrapper around sysAfterFinish (system.js untouched) ---------- */
  const orig = window.sysAfterFinish;
  window.sysAfterFinish = function () {
    sysInit();
    const T = today(), d = UI.view || T, x0 = sysXP(), seenLv = S.sys.lv || 1, seenRank = S.sys.rank || 'E', cls = sysClassOn(d), opts = window.__luOpts || {};
    const res = orig.apply(this, arguments);
    if (!res) return res;
    const scrim = document.querySelector('.sys-scrim'); if (!scrim) return res;
    const day = x0.days[d] || {}, evo = sysEvoIdx(x0.lv) > sysEvoIdx(seenLv), rankUp = sysRankIdx(x0.rank) > sysRankIdx(seenRank);
    const I = { from: seenLv, lv: x0.lv, total: x0.total, oldTotal: x0.total - (day.net || 0), curCum: sysCum(x0.lv), nextCum: sysCum(x0.lv + 1), curOld: sysCum(seenLv), curNext: sysCum(seenLv + 1),
      evo, rankUp, rank: x0.rank, oldRank: seenRank, cls, oldIcon: sysIconSrc(cls, seenLv), takeIcon: sysIconSrc(cls, seenLv) };
    const seq = kind => { I.kind = kind; return popupSeq(scrim, I); };
    if (RM()) { seq('rank'); return res; }
    if (rankUp && !opts.noTakeover) {
      scrim.classList.add('lu-hold'); let pop = null;
      takeover(I, skipped => { if (skipped) { I.instant = true; pop = seq('rank'); } else pop = seq(evo ? 'evo' : 'rank'); });
      return res;
    }
    seq(evo ? 'evo' : rankUp ? 'rank' : 'level');
    return res;
  };

  /* ---------- demo-only triggers: ?demo=levelup|rankup|evolve ---------- */
  const P = new URLSearchParams(location.search), DEMO = P.get('demo');
  if (DEMO) {
    try { Storage.prototype.setItem = function () { }; } catch (e) { }      /* demo never writes to localStorage */
    const realXP = window.sysXP, realStats = window.sysStats;
    const run = kind => {
      document.querySelectorAll('.sys-scrim,.lu-take').forEach(n => n.remove());
      const cid = P.get('cls') || 'sk', T = today();
      S = seed(); S.cls = { hist: [['0000-00-00', cid]], last: null };
      const to = +(P.get('to') || { levelup: 12, rankup: 20, evolve: 40 }[kind]), from = to - 1;
      S.sys = { lv: from, rank: sysRankOf(from), pen: {} };
      S.logs[T] = { w: 'upperStrength', blk: blockOf(T), sets: {}, done: true, t: T + 'T19:00' };
      UI.view = T;
      const day = { sets: 21, main: 6, prs: 1, done: 1, cb: 9.4, cls: cid, run: 4, mult: 1.08, net: 411, lift: 411, protein: 0, pen: 0 };
      window.sysXP = () => ({ total: sysCum(to) + 120, lv: to, rank: sysRankOf(to), run: 4, pens: [], days: { [T]: day } });
      window.sysStats = e => ({ STR: 40 + (e === T ? 3 : 0), AGI: 36 + (e === T ? 1 : 0), VIT: 38 + (e === T ? 2 : 0), SEN: 30, END: 34 + (e === T ? 1 : 0) });
      window.__luOpts = { noTakeover: kind === 'evolve' && !P.get('take') };
      sysAfterFinish();
      window.sysXP = realXP; window.sysStats = realStats;
    };
    const bar = mk('div', 'lu-demobar', '<b>DEMO</b><button data-k="levelup">LEVEL UP</button><button data-k="rankup">RANK UP</button><button data-k="evolve">EVOLVE</button>');
    if (P.get('bar') !== '0') document.body.appendChild(bar);
    bar.addEventListener('click', e => { const k = e.target.dataset && e.target.dataset.k; if (k) run(k); });
    window.__luDemo = run;
    if (['levelup', 'rankup', 'evolve'].includes(DEMO)) setTimeout(() => run(DEMO), +(P.get('delay') || 500));
  }
})();
