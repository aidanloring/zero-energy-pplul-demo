'use strict';
/* ZERO ENERGY — Physique log (v22). Photos live ONLY in this browser's IndexedDB. No network code in this file.
   Metadata pinned per photo: date, bodyweight, Look score (from training volume, never from the photo).
   XP: S.photoCI = dates a check-in was awarded (flat SYS.PHOTO XP, once per SYS.PHOTO_DAYS). Photos themselves never touch localStorage.
   Demo: ?demo=photos|photocompare [&state=empty|due|done] [&step=add|align] [&mode=side|slider] [&pose=front|side|back] [&at=system|photos]
   Demo mode keeps everything in memory (no IndexedDB, no localStorage — a tiny inline guard in index.html blocks setItem). */
(() => {
  const Q = new URLSearchParams(location.search), DEMO = Q.get('demo');
  const PDEMO = DEMO === 'photos' || DEMO === 'photocompare';
  const POSES = [['front', 'FRONT'], ['side', 'SIDE'], ['back', 'BACK']];
  const IMG_W = 810, IMG_H = 1080, TH_W = 240, TH_H = 320, Q_IMG = 0.8, Q_TH = 0.7, MAX_SRC = 1600;
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const RM = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PH = { items: [], ready: false, mem: PDEMO, urls: {}, pose: 'front', a: null, b: null, mode: 'side', sp: 50, add: null, busy: false };
  const poseName = p => (POSES.find(x => x[0] === p) || [0, p.toUpperCase()])[1];

  /* ---------- IndexedDB (never opened in demo mode) ---------- */
  let dbp;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('zero-energy-pplul-photos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const idb = async (mode, fn) => {
    const d = await db();
    return new Promise((res, rej) => { const t = d.transaction('photos', mode); const rq = fn(t.objectStore('photos')); t.oncomplete = () => res(rq && rq.result); t.onerror = t.onabort = () => rej(t.error); });
  };
  const sortItems = () => PH.items.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t || '') < (b.t || '') ? -1 : 1);
  async function loadAll() {
    if (PH.mem) { PH.ready = true; return; }
    try { PH.items = (await idb('readonly', s => s.getAll())) || []; sortItems(); } catch (e) { console.error(e); PH.err = true; }
    PH.ready = true;
  }
  async function putPhoto(rec) { if (!PH.mem) await idb('readwrite', s => s.put(rec)); PH.items.push(rec); sortItems(); }
  async function delPhoto(id) {
    if (!PH.mem) await idb('readwrite', s => s.delete(id));
    PH.items = PH.items.filter(p => p.id !== id);
    ['img', 'thumb'].forEach(k => { const u = PH.urls[id + k]; if (u) { URL.revokeObjectURL(u); delete PH.urls[id + k]; } });
  }
  const url = (p, kind) => { const k = p.id + kind; return PH.urls[k] || (PH.urls[k] = URL.createObjectURL(new Blob([p[kind]], { type: 'image/jpeg' }))); };

  /* ---------- state helpers ---------- */
  const ciList = () => Array.isArray(S.photoCI) ? S.photoCI : (S.photoCI = []);
  const lastCI = () => { const a = ciList(); return a.length ? a.slice().sort().pop() : null; };
  const nextDue = () => { const l = lastCI(); return l ? addDays(l, SYS.PHOTO_DAYS) : null; };
  const isDue = () => { const n = nextDue(); return !n || today() >= n; };
  const daysLeft = () => { const n = nextDue(); return n ? Math.max(0, diff(n, today())) : 0; };
  const lookNow = () => { try { const W = bxWeekly(today(), bxCtx()); return Math.round(W.look * 100); } catch (e) { return null; } };
  const ofPose = p => PH.items.filter(i => i.pose === p);
  const lastOf = p => { const a = ofPose(p); return a.length ? a[a.length - 1] : null; };
  const fmtD = d => fmt(d, { month: 'short', day: 'numeric', year: 'numeric' });
  const wtTxt = p => `${p.bw != null ? fmtN(p.bw) + ' lb' : '—'}${p.look != null ? ' · LOOK ' + p.look + '%' : ''}`;
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* ---------- image processing: normalise, crop to 3:4, resize, JPEG ---------- */
  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('decode')); i.src = src; });
  const toBlob = (c, q) => new Promise(res => c.toBlob(res, 'image/jpeg', q));
  async function normalize(file) {   /* downscale huge camera shots; drawImage honours EXIF orientation on iOS 13.4+ */
    const u = URL.createObjectURL(file);
    try {
      const i = await loadImg(u), w = i.naturalWidth, h = i.naturalHeight, k = Math.min(1, MAX_SRC / Math.max(w, h));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c;
    } finally { URL.revokeObjectURL(u); }
  }
  /* geometry: image covers the 3:4 frame; k = zoom (>=1); fx/fy = pan as a fraction of frame width */
  function place(src, fw, k, fx, fy) {
    const fh = fw * 4 / 3, s0 = Math.max(fw / src.width, fh / src.height), dw = src.width * s0 * k, dh = src.height * s0 * k;
    return { fw, fh, dw, dh, x: fw / 2 + fx * fw - dw / 2, y: fh / 2 + fy * fw - dh / 2 };
  }
  const clampPan = (a, fw) => { const g = place(a.src, fw, a.k, 0, 0), mx = Math.max(0, (g.dw - fw) / 2 / fw), my = Math.max(0, (g.dh - g.fh) / 2 / fw); a.fx = Math.max(-mx, Math.min(mx, a.fx)); a.fy = Math.max(-my, Math.min(my, a.fy)); };
  async function encode(src, k, fx, fy) {
    const c = document.createElement('canvas'); c.width = IMG_W; c.height = IMG_H;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, IMG_W, IMG_H);
    const g = place(src, IMG_W, k, fx, fy); x.drawImage(src, g.x, g.y, g.dw, g.dh);
    const t = document.createElement('canvas'); t.width = TH_W; t.height = TH_H; t.getContext('2d').drawImage(c, 0, 0, TH_W, TH_H);
    const [bi, bt] = await Promise.all([toBlob(c, Q_IMG), toBlob(t, Q_TH)]);
    return { img: await bi.arrayBuffer(), thumb: await bt.arrayBuffer() };
  }
  /* save one photo; awards the check-in XP when due. Returns { rec, xp } */
  async function savePhoto(pose, src, k, fx, fy) {
    const T = today(), enc = await encode(src, k || 1, fx || 0, fy || 0);
    const rec = { id: newId(), d: T, pose, bw: bwOn(T), look: lookNow(), w: IMG_W, h: IMG_H, t: new Date().toISOString(), img: enc.img, thumb: enc.thumb };
    await putPhoto(rec);
    let xp = 0;
    if (isDue()) { ciList().push(T); save(); xp = SYS.PHOTO; }
    try { if (!PH.mem && navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
    return { rec, xp };
  }

  /* ---------- zip (store only) + export ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = -1; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  function makeZip(files) {
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    const n = new Date(), dt = ((n.getHours() << 11) | (n.getMinutes() << 5) | (n.getSeconds() >> 1)) & 0xFFFF, dd = (((n.getFullYear() - 1980) << 9) | ((n.getMonth() + 1) << 5) | n.getDate()) & 0xFFFF;
    files.forEach(f => {
      const nm = enc.encode(f.name), crc = crc32(f.data), L = new DataView(new ArrayBuffer(30)), C = new DataView(new ArrayBuffer(46));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, dt, 2], [12, dd, 2], [14, crc, 4], [18, f.data.length, 4], [22, f.data.length, 4], [26, nm.length, 2], [28, 0, 2]].forEach(([o, v, s]) => s === 4 ? L.setUint32(o, v, true) : L.setUint16(o, v, true));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, dt, 2], [14, dd, 2], [16, crc, 4], [20, f.data.length, 4], [24, f.data.length, 4], [28, nm.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]].forEach(([o, v, s]) => s === 4 ? C.setUint32(o, v, true) : C.setUint16(o, v, true));
      parts.push(new Uint8Array(L.buffer), nm, f.data); cen.push(new Uint8Array(C.buffer), nm); off += 30 + nm.length + f.data.length;
    });
    const csz = cen.reduce((a, u) => a + u.length, 0), E = new DataView(new ArrayBuffer(22));
    E.setUint32(0, 0x06054b50, true); E.setUint16(8, files.length, true); E.setUint16(10, files.length, true); E.setUint32(12, csz, true); E.setUint32(16, off, true);
    return new Blob([...parts, ...cen, new Uint8Array(E.buffer)], { type: 'application/zip' });
  }
  const fname = p => `${p.d}_${p.pose}${p.n > 1 ? '_' + p.n : ''}.jpg`;
  const fileList = () => { const seen = {}; return PH.items.map(p => { const k = p.d + p.pose; seen[k] = (seen[k] || 0) + 1; return { p, name: fname({ d: p.d, pose: p.pose, n: seen[k] }) }; }); };
  function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  async function shareOrSave(files, title, zipName) {   /* share sheet when it can take files, else plain downloads */
    try { if (navigator.canShare && navigator.canShare({ files })) { await navigator.share({ files, title }); return 'shared'; } } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
    if (zipName) { download(files[0], zipName); } else files.forEach((f, i) => setTimeout(() => download(f, f.name), i * 250));
    return 'downloaded';
  }
  async function exportZip() {
    const files = fileList().map(f => ({ name: 'zero-energy-physique/' + f.name, data: new Uint8Array(f.p.img) }));
    const meta = fileList().map(f => ({ file: f.name, date: f.p.d, pose: f.p.pose, bodyweight_lb: f.p.bw, look_score_pct: f.p.look }));
    files.push({ name: 'zero-energy-physique/photos.json', data: new TextEncoder().encode(JSON.stringify(meta, null, 2)) });
    const zn = `zero-energy-physique-${today()}.zip`, blob = makeZip(files);
    return shareOrSave([new File([blob], zn, { type: 'application/zip' })], 'ZERO ENERGY physique log', zn);
  }
  const exportImages = () => shareOrSave(fileList().map(f => new File([f.p.img], f.name, { type: 'image/jpeg' })), 'ZERO ENERGY physique photos');

  /* ---------- UI: System page card ---------- */
  const rowsHtml = (a, b) => `<div class="row"><span>${a}</span><b>${b}</b></div>`;
  function sysCard() {
    const due = isDue(), l = lastCI(), doneToday = l === today();
    const r = due ? '[CHECK-IN DUE]' : doneToday ? '[CHECK-IN DONE]' : '[ON TRACK]';
    let body;
    if (due) body = `<p class="ph-msg">${l ? `Last check-in ${fmtD(l)} (${diff(today(), l)} days ago).` : 'No check-ins yet.'} Front, side, back. Same spot, same light, same distance.</p>
      <div class="reward"><b>[ REWARD ]</b><em>+${SYS.PHOTO} XP</em> for your check-in. Once every ${SYS.PHOTO_DAYS / 7} weeks. Photos never leave this phone.</div>`;
    else body = `<p class="ph-msg">${doneToday ? `<span class="ok">[✓]</span> Check-in done today: <em>+${SYS.PHOTO} XP</em>.` : `Last check-in ${fmtD(l)}.`} Next one in <em>${daysLeft()} day${daysLeft() === 1 ? '' : 's'}</em> (${fmtD(nextDue())}).</p>`;
    return `<section class="sys ph-card${due ? ' due' : ''}" aria-label="Physique check-in" id="ph-card">${sysHead(r)}
      <h2 class="qt ph-qt">PHYSIQUE LOG</h2>${body}
      <div class="foot"><button class="p" data-ph="open">${due ? 'START CHECK-IN' : 'OPEN LOG'}</button></div></section>`;
  }

  /* ---------- UI: Physique page ---------- */
  const ensureCmp = () => {
    const a = ofPose(PH.pose);
    if (!PH.a || !a.some(p => p.id === PH.a)) PH.a = a.length ? a[0].id : null;
    if (!PH.b || !a.some(p => p.id === PH.b)) PH.b = a.length ? a[a.length - 1].id : null;
  };
  const byId = id => PH.items.find(p => p.id === id);
  const optHtml = (list, sel) => list.map(p => `<option value="${p.id}"${p.id === sel ? ' selected' : ''}>${esc(p.d.slice(0, 4) === today().slice(0, 4) ? fmt(p.d) : fmt(p.d) + ' ’' + p.d.slice(2, 4))}${p.bw != null ? ' · ' + fmtN(p.bw) + ' lb' : ''}</option>`).join('');
  function cmpHtml() {
    const list = ofPose(PH.pose);
    if (list.length < 2) return `<section class="sys" aria-label="Compare">${sysHead('[COMPARE · ' + poseName(PH.pose) + ']')}<p class="ph-msg">${list.length ? 'One photo so far. Add another next check-in and the compare view unlocks.' : 'Nothing to compare yet.'}</p></section>`;
    ensureCmp();
    const A = byId(PH.a), B = byId(PH.b), gap = Math.abs(diff(B.d, A.d)), dbw = (A.bw != null && B.bw != null) ? B.bw - A.bw : null;
    const view = PH.mode === 'slider'
      ? `<div class="ph-cmp slider" id="phSlider" style="--sp:${PH.sp}%">
          <img src="${url(A, 'img')}" alt="Before: ${esc(poseName(PH.pose).toLowerCase())}, ${esc(fmtD(A.d))}" draggable="false">
          <img class="aft" src="${url(B, 'img')}" alt="After: ${esc(poseName(PH.pose).toLowerCase())}, ${esc(fmtD(B.d))}" draggable="false">
          <span class="lb l">${esc(fmt(A.d))}</span><span class="lb r">${esc(fmt(B.d))}</span>
          <div class="hd" role="slider" tabindex="0" aria-label="Compare slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(PH.sp)}"><i></i></div></div>`
      : `<div class="ph-cmp side">${[A, B].map(p => `<figure><img src="${url(p, 'img')}" alt="${esc(poseName(PH.pose).toLowerCase())}, ${esc(fmtD(p.d))}" draggable="false"><figcaption><b>${esc(fmt(p.d, { month: 'short', day: 'numeric', year: 'numeric' }))}</b><span>${esc(wtTxt(p))}</span></figcaption></figure>`).join('')}</div>`;
    return `<section class="sys" aria-label="Compare">${sysHead('[COMPARE · ' + poseName(PH.pose) + ']')}
      <div class="ph-seg" role="radiogroup" aria-label="Compare mode">${[['side', 'SIDE BY SIDE'], ['slider', 'SLIDER']].map(([k, n]) => `<button role="radio" aria-checked="${PH.mode === k}" data-ph-mode="${k}">${n}</button>`).join('')}</div>
      <div class="ph-sel"><label>BEFORE<select data-ph-a>${optHtml(list, PH.a)}</select></label><label>AFTER<select data-ph-b>${optHtml(list, PH.b)}</select></label></div>
      ${view}
      <p class="src">${gap} day${gap === 1 ? '' : 's'} apart${dbw != null ? ` · bodyweight ${dbw > 0 ? '+' : dbw < 0 ? '−' : ''}${fmtN(Math.abs(dbw))} lb` : ''}. Look score comes from your training volume, never from the photo.</p></section>`;
  }
  function viewPhotos() {
    const due = isDue(), list = ofPose(PH.pose), l = lastCI(), doneToday = l === today();
    const status = due ? '[CHECK-IN DUE]' : doneToday ? '[CHECK-IN DONE]' : '[ON TRACK]';
    const grid = list.length ? `<div class="ph-grid">${list.slice().reverse().map(p => `<button class="ph-th" data-ph-view="${p.id}" aria-label="${esc(poseName(p.pose).toLowerCase())} photo, ${esc(fmtD(p.d))}"><img src="${url(p, 'thumb')}" alt="" draggable="false"><b>${esc(fmt(p.d))}</b><span>${p.bw != null ? fmtN(p.bw) + ' lb' : ''}${p.look != null ? ' · ' + p.look + '%' : ''}</span></button>`).join('')}</div>`
      : `<div class="ph-empty"><svg viewBox="0 0 60 80" aria-hidden="true"><rect x="2" y="2" width="56" height="76" rx="4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 4"/><circle cx="30" cy="22" r="7" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M16 66V44c0-6 6-10 14-10s14 4 14 10v22" fill="none" stroke="currentColor" stroke-width="1.5"/></svg><p>No ${esc(poseName(PH.pose).toLowerCase())} photos yet.</p></div>`;
    return `<button class="ph-back" data-ph="back" aria-label="Back to System">‹ SYSTEM</button>
    <h1 class="pg">PHYSIQUE LOG</h1>
    <section class="sys ph-card${due ? ' due' : ''}" aria-label="Check-in">${sysHead(status)}
      ${due ? `<p class="ph-msg"><b>CHECK-IN DUE.</b> ${l ? `Last one was ${diff(today(), l)} days ago.` : 'Take your first set of photos: front, side, back.'} Same spot, same light, same distance, relaxed.</p>
      <div class="reward"><b>[ REWARD ]</b><em>+${SYS.PHOTO} XP</em> once per ${SYS.PHOTO_DAYS / 7} weeks. Extra photos any time are free but earn nothing.</div>`
        : `<p class="ph-msg">${doneToday ? `<span class="ok">[✓]</span> Check-in done today: <em>+${SYS.PHOTO} XP</em>.` : `Last check-in ${fmtD(l)}.`} Next in <em>${daysLeft()} day${daysLeft() === 1 ? '' : 's'}</em> (${fmtD(nextDue())}).</p>`}
      <div class="foot"><button class="p" data-ph="add">ADD PHOTO</button></div></section>
    <div class="ph-seg ph-poses" role="radiogroup" aria-label="Pose">${POSES.map(([k, n]) => `<button role="radio" aria-checked="${PH.pose === k}" data-ph-pose="${k}">${n}<small>${ofPose(k).length}</small></button>`).join('')}</div>
    <section class="sys" aria-label="Photos">${sysHead('[PHOTOS · ' + poseName(PH.pose) + ']')}${grid}
      <p class="src">Each photo pins that day's bodyweight and Look score. No body-fat guesses, no scoring from photos.</p></section>
    ${cmpHtml()}
    <section class="sys" aria-label="Backup">${sysHead('[BACKUP]')}
      <div class="foot"><button data-ph="zip"${PH.items.length ? '' : ' disabled'}>EXPORT ZIP</button><button data-ph="imgs"${PH.items.length ? '' : ' disabled'}>SAVE TO PHOTOS</button></div>
      <div class="caution small"><b>[ NOTE ]</b>Photos are stored only in this browser on this phone. Clearing Safari website data, or deleting the app, erases them. Export now and then. Adding the app to your Home Screen also keeps iOS from clearing it after a week of non-use.</div></section>`;
  }

  /* ---------- UI: add flow (pick → align with ghost → save) ---------- */
  const scrim = () => document.getElementById('phAdd');
  function closeAdd() { const s = scrim(); if (s) s.remove(); if (PH.add && PH.add.url) URL.revokeObjectURL(PH.add.url); PH.add = null; document.body.classList.remove('ph-lock'); }
  function openAdd(pose, opt) {
    closeAdd(); PH.add = { pose: pose || PH.pose, src: null, url: null, k: 1, fx: 0, fy: 0, ghost: true, gop: 0.4 };
    const s = mk('div', 'ph-add'); s.id = 'phAdd'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-label', 'Add physique photo');
    document.body.appendChild(s); document.body.classList.add('ph-lock'); s.addEventListener('click', addClick); s.addEventListener('input', addInput); s.addEventListener('change', addChange);
    if (opt && opt.src) setSrc(opt.src); else drawAdd();
  }
  function ghostOf(a) { return lastOf(a.pose); }
  const guides = `<svg class="ph-guide" viewBox="0 0 30 40" preserveAspectRatio="none" aria-hidden="true"><path d="M15 0v40M0 4h30M0 36h30M0 13h30" stroke="#fff" stroke-opacity=".5" stroke-width=".12" stroke-dasharray=".6 .6" fill="none"/></svg>`;
  function drawAdd() {
    const s = scrim(); if (!s) return; const a = PH.add, g = ghostOf(a);
    if (!a.src) {
      s.innerHTML = `<div class="ph-add-in"><div class="ph-add-top"><b>ADD PHOTO</b><button class="x" data-ph="cancel" aria-label="Close">✕</button></div>
        <div class="ph-seg" role="radiogroup" aria-label="Pose">${POSES.map(([k, n]) => `<button role="radio" aria-checked="${a.pose === k}" data-ap="${k}">${n}</button>`).join('')}</div>
        <div class="ph-ref">${g ? `<img src="${url(g, 'thumb')}" alt="" draggable="false"><div><b>LAST ${esc(poseName(a.pose))}</b><span>${esc(fmtD(g.d))}</span><small>It shows as a ghost on your new photo so pose and distance line up.</small></div>`
          : `<div class="ph-ref-none"><b>FIRST ${esc(poseName(a.pose))} PHOTO</b><small>Next time, this photo shows as a ghost to line up against.</small></div>`}</div>
        <ul class="ph-tips"><li>Same spot, same light, same time of day</li><li>Phone at chest height, 6 to 8 feet away, full body in frame</li><li>Relaxed, not flexed. Same pose every time</li></ul>
        <label class="ph-big p"><input type="file" accept="image/*" capture data-file hidden>TAKE PHOTO</label>
        <label class="ph-big"><input type="file" accept="image/*" data-file hidden>CHOOSE FROM LIBRARY</label>
        <p class="src">Saved on this phone only. Resized to ${IMG_H}px and compressed. Never uploaded.</p></div>`;
      return;
    }
    s.innerHTML = `<div class="ph-add-in"><div class="ph-add-top"><b>ALIGN · ${esc(poseName(a.pose))}</b><button class="x" data-ph="cancel" aria-label="Close">✕</button></div>
      <p class="ph-hint">${g ? 'Drag to move, pinch or use ZOOM. Line yourself up with the ghost.' : 'Drag to move, pinch or use ZOOM. Use the guide lines.'}</p>
      <div class="ph-fw"><div class="ph-frame" id="phFrame"><img class="ph-pic" id="phPic" src="${a.url}" alt="New photo preview" draggable="false">
        ${g && a.ghost ? `<img class="ph-ghost" id="phGhost" src="${url(g, 'img')}" alt="" draggable="false" style="opacity:${a.gop}">` : ''}${g && a.ghost ? '' : guides}</div></div>
      <div class="ph-ctl"><label>ZOOM<input type="range" min="1" max="3" step="0.01" value="${a.k}" data-zoom aria-label="Zoom"></label>
        ${g ? `<label>GHOST<input type="range" min="0" max="0.8" step="0.02" value="${a.gop}" data-gop aria-label="Ghost opacity"></label>` : ''}</div>
      <div class="ph-acts"><button class="ph-big" data-ph="retake">RETAKE</button><button class="ph-big p" data-ph="save">SAVE</button></div>
      <p class="src">Cropped to 3:4, resized and saved on this phone only.${isDue() ? ` This check-in earns <em>+${SYS.PHOTO} XP</em>.` : ''}</p></div>`;
    applyXf(); bindFrame();
  }
  function applyXf() {
    const a = PH.add, fr = document.getElementById('phFrame'), pic = document.getElementById('phPic'); if (!a || !fr || !pic || !a.src) return;
    const fw = fr.clientWidth || 300; clampPan(a, fw); const g = place(a.src, fw, a.k, a.fx, a.fy);
    pic.style.width = g.dw + 'px'; pic.style.height = g.dh + 'px'; pic.style.transform = `translate(${g.x}px,${g.y}px)`;
  }
  function bindFrame() {
    const fr = document.getElementById('phFrame'); if (!fr) return; const a = PH.add, pts = new Map(); let d0 = 0, k0 = 1;
    const dist = () => { const p = [...pts.values()]; return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); };
    fr.addEventListener('pointerdown', e => { fr.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { d0 = dist(); k0 = a.k; } });
    fr.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return; const fw = fr.clientWidth;
      if (pts.size === 1) { a.fx += (e.clientX - p.x) / fw; a.fy += (e.clientY - p.y) / fw; }
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2 && d0) { a.k = Math.max(1, Math.min(3, k0 * dist() / d0)); const z = document.querySelector('[data-zoom]'); if (z) z.value = a.k; }
      applyXf();
    });
    const up = e => { pts.delete(e.pointerId); d0 = 0; };
    fr.addEventListener('pointerup', up); fr.addEventListener('pointercancel', up);
    fr.addEventListener('wheel', e => { e.preventDefault(); a.k = Math.max(1, Math.min(3, a.k - e.deltaY / 600)); const z = document.querySelector('[data-zoom]'); if (z) z.value = a.k; applyXf(); }, { passive: false });
  }
  async function setSrc(canvas) {
    const a = PH.add; if (!a) return; a.src = canvas; a.k = 1; a.fx = 0; a.fy = 0;
    const b = await toBlob(canvas, 0.85); if (a.url) URL.revokeObjectURL(a.url); a.url = URL.createObjectURL(b); drawAdd();
  }
  async function addChange(e) {
    const f = e.target.matches('[data-file]') && e.target.files && e.target.files[0]; if (!f) return;
    try { await setSrc(await normalize(f)); } catch (err) { toast('Could not read that image. Try another.', 'warn'); }
    e.target.value = '';
  }
  function addInput(e) {
    const a = PH.add; if (!a) return;
    if (e.target.matches('[data-zoom]')) { a.k = +e.target.value; applyXf(); }
    if (e.target.matches('[data-gop]')) { a.gop = +e.target.value; const g = document.getElementById('phGhost'); if (g) g.style.opacity = a.gop; }
  }
  async function addClick(e) {
    const a = PH.add; if (!a) return; const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.ap) { a.pose = t.dataset.ap; return drawAdd(); }
    const k = t.dataset.ph;
    if (k === 'cancel') return closeAdd();
    if (k === 'retake') { a.src = null; return drawAdd(); }
    if (k === 'save') {
      if (PH.busy || !a.src) return; PH.busy = true; t.textContent = 'SAVING…'; t.disabled = true;
      try {
        const r = await savePhoto(a.pose, a.src, a.k, a.fx, a.fy); PH.pose = a.pose; PH.a = null; PH.b = null;
        closeAdd(); UI.tab = 'system'; UI.sub = 'photos'; render(); scrollTo(0, 0);
        if (r.xp) { toast(`Check-in logged: +${r.xp} XP`, 'good'); if (window.__bx && __bx.pop) setTimeout(() => __bx.pop(innerWidth / 2, innerHeight * 0.34, r.xp, false, 'CHECK-IN'), 250); } else toast('Photo saved on this phone.', 'good');
      } catch (err) { console.error(err); toast('Could not save the photo (storage full or blocked).', 'warn'); PH.busy = false; t.disabled = false; t.textContent = 'SAVE'; return; }
      PH.busy = false;
    }
  }

  /* ---------- viewer ---------- */
  function openViewer(id) {
    const p = byId(id); if (!p) return; const old = document.getElementById('phView'); if (old) old.remove();
    const s = mk('div', 'ph-add ph-viewer'); s.id = 'phView'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-label', 'Photo');
    s.innerHTML = `<div class="ph-add-in"><div class="ph-add-top"><b>${esc(poseName(p.pose))} · ${esc(fmtD(p.d))}</b><button class="x" data-v="close" aria-label="Close">✕</button></div>
      <div class="ph-fw"><div class="ph-frame"><img class="ph-full" src="${url(p, 'img')}" alt="${esc(poseName(p.pose).toLowerCase())}, ${esc(fmtD(p.d))}" draggable="false"></div></div>
      <div class="rows ph-meta">${rowsHtml('Bodyweight', p.bw != null ? fmtN(p.bw) + ' lb' : '—')}${rowsHtml('Look score (training)', p.look != null ? p.look + '%' : '—')}${rowsHtml('Size', `${p.w}×${p.h} · ${Math.round(p.img.byteLength / 1024)} KB`)}</div>
      <div class="ph-acts"><button class="ph-big" data-v="save">SAVE IMAGE</button><button class="ph-big danger" data-v="del" data-label="DELETE">DELETE</button></div>
      <p class="src">Deleting removes the photo from this phone. XP already earned stays.</p></div>`;
    document.body.appendChild(s); document.body.classList.add('ph-lock');
    s.addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.v === 'close') { s.remove(); document.body.classList.remove('ph-lock'); }
      if (t.dataset.v === 'save') shareOrSave([new File([p.img], fname({ d: p.d, pose: p.pose }), { type: 'image/jpeg' })], 'ZERO ENERGY photo');
      if (t.dataset.v === 'del') {
        if (t.dataset.arm !== '1') { t.dataset.arm = '1'; t.textContent = 'TAP AGAIN TO DELETE'; setTimeout(() => { if (t.isConnected) { t.dataset.arm = ''; t.textContent = 'DELETE'; } }, 4000); return; }
        await delPhoto(p.id); s.remove(); document.body.classList.remove('ph-lock'); render(); toast('Photo deleted.');
      }
    });
    s.querySelector('[data-v="close"]').focus();
  }

  /* ---------- wiring ---------- */
  const origViewSystem = window.viewSystem;
  window.viewSystem = function () { return UI.sub === 'photos' ? viewPhotos() : origViewSystem(); };
  const origGo = window.go;
  window.go = function (tab) { UI.sub = null; return origGo.apply(this, arguments); };
  const origRender = window.render;
  window.render = function () {
    const r = origRender.apply(this, arguments);
    const b = document.querySelector('.tabs [data-tab="system"]'); if (b && S) { b.classList.toggle('ph-due', isDue()); }
    if (UI.tab === 'system' && UI.sub === 'photos') wireSlider();
    return r;
  };
  const oh = window.SYS_HOOKS && SYS_HOOKS.top; if (oh) SYS_HOOKS.top = x => oh(x) + sysCard();

  function wireSlider() {
    const el = document.getElementById('phSlider'); if (!el) return; const hd = el.querySelector('.hd');
    const set = v => { PH.sp = Math.max(0, Math.min(100, v)); el.style.setProperty('--sp', PH.sp + '%'); hd.setAttribute('aria-valuenow', Math.round(PH.sp)); };
    const at = e => { const r = el.getBoundingClientRect(); set((e.clientX - r.left) / r.width * 100); };
    let down = false;
    el.addEventListener('pointerdown', e => { down = true; el.setPointerCapture(e.pointerId); at(e); });
    el.addEventListener('pointermove', e => { if (down) at(e); });
    const up = () => { down = false; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    hd.addEventListener('keydown', e => { const k = { ArrowLeft: -4, ArrowRight: 4, Home: -100, End: 100 }[e.key]; if (k != null) { e.preventDefault(); set(e.key === 'Home' ? 0 : e.key === 'End' ? 100 : PH.sp + k); } });
    window.__phSlider = set;
  }
  main.addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.ph === 'open') { UI.sub = 'photos'; render(); scrollTo(0, 0); }
    else if (t.dataset.ph === 'back') { UI.sub = null; render(); scrollTo(0, 0); }
    else if (t.dataset.ph === 'add') openAdd(PH.pose);
    else if (t.dataset.phPose) { PH.pose = t.dataset.phPose; PH.a = PH.b = null; render(); }
    else if (t.dataset.phMode) { PH.mode = t.dataset.phMode; render(); }
    else if (t.dataset.phView) openViewer(t.dataset.phView);
    else if (t.dataset.ph === 'zip') { t.disabled = true; try { const r = await exportZip(); if (r === 'downloaded') toast('ZIP saved to your downloads.', 'good'); } finally { t.disabled = false; } }
    else if (t.dataset.ph === 'imgs') { t.disabled = true; try { await exportImages(); } finally { t.disabled = false; } }
  });
  main.addEventListener('change', e => {
    if (e.target.matches('[data-ph-a]')) { PH.a = e.target.value; render(); }
    if (e.target.matches('[data-ph-b]')) { PH.b = e.target.value; render(); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (document.getElementById('phView')) { document.getElementById('phView').remove(); document.body.classList.remove('ph-lock'); } else if (scrim()) closeAdd(); } });

  /* ---------- demo: generated silhouette placeholders (no real photos) ---------- */
  function silhouette(pose, stage, opt) {
    opt = opt || {}; const c = document.createElement('canvas'); c.width = IMG_W; c.height = IMG_H; const x = c.getContext('2d');
    const bg = x.createLinearGradient(0, 0, 0, IMG_H); bg.addColorStop(0, '#EDE9FE'); bg.addColorStop(1, '#FAF8FF'); x.fillStyle = bg; x.fillRect(0, 0, IMG_W, IMG_H);
    x.fillStyle = '#DDD6FE'; x.fillRect(0, 960, IMG_W, 120); x.fillStyle = '#C4B5FD'; x.fillRect(0, 960, IMG_W, 3);
    const cx = 405 + (opt.dx || 0), s = stage, ink = '#1B1033', hi = '#7C3AED';
    x.save(); x.translate(cx, 0); const sc = opt.scale || 1; x.translate(0, 960 * (1 - sc)); x.scale(sc, sc);
    x.fillStyle = ink; x.strokeStyle = ink; x.lineCap = 'round';
    const ell = (px, py, rx, ry, rot) => { x.beginPath(); x.ellipse(px, py, rx, ry, rot || 0, 0, 7); x.fill(); };
    if (pose === 'side') {
      ell(0, 150, 50, 58); x.fillRect(-16, 190, 32, 40);
      x.beginPath(); x.moveTo(-34 - s * 2, 230); x.quadraticCurveTo(-58 - s * 6, 330, -42, 470); x.lineTo(-38, 640); x.lineTo(40, 640); x.quadraticCurveTo(46 + s * 3, 470, 40 + s * 6, 360); x.quadraticCurveTo(44 + s * 7, 270, 24, 230); x.closePath(); x.fill();
      ell(4, 330, 24 + s * 2, 78, 0.12);   /* arm */
      x.lineWidth = 36; x.beginPath(); x.moveTo(0, 610); x.lineTo(-6, 800); x.lineTo(-10, 940); x.stroke(); x.beginPath(); x.moveTo(14, 610); x.lineTo(20, 800); x.lineTo(24, 940); x.stroke();
      x.fillRect(-40, 930, 90, 30);
      x.fillStyle = hi; x.globalAlpha = .55; ell(8 + s * 2, 300, 12 + s, 40, .1); x.globalAlpha = 1;
    } else {
      const back = pose === 'back', sw = 118 + s * 15, ww = 88 + s * 2.5, hw = 98 + s * 3;
      ell(0, 148, 52, 60); x.fillRect(-20, 190, 40, 46);
      x.beginPath(); x.moveTo(-sw, 262); x.quadraticCurveTo(-sw + 6, 238, -50, 232); x.lineTo(50, 232); x.quadraticCurveTo(sw - 6, 238, sw, 262);
      x.quadraticCurveTo(sw - 8, 380, ww + 4, 470); x.lineTo(ww, 600); x.lineTo(hw, 660); x.lineTo(-hw, 660); x.lineTo(-ww, 600); x.lineTo(-ww - 4, 470); x.quadraticCurveTo(-sw + 8, 380, -sw, 262); x.closePath(); x.fill();
      ell(-sw - 8, 268, 30 + s * 2.5, 34); ell(sw + 8, 268, 30 + s * 2.5, 34);
      x.lineWidth = 34 + s * 1.5; [-1, 1].forEach(m => { x.beginPath(); x.moveTo(m * (sw + 14), 290); x.lineTo(m * (sw + 36), 430); x.lineTo(m * (sw + 44), 560); x.stroke(); });
      x.lineWidth = 62; [-1, 1].forEach(m => { x.beginPath(); x.moveTo(m * 46, 640); x.lineTo(m * 52, 800); x.lineTo(m * 50, 940); x.stroke(); }); x.fillRect(-92, 930, 80, 30); x.fillRect(12, 930, 80, 30);
      x.fillStyle = hi; x.globalAlpha = .5;
      if (back) { x.beginPath(); x.moveTo(-sw + 26, 300); x.quadraticCurveTo(0, 270, sw - 26, 300); x.quadraticCurveTo(ww + 20, 420, 0, 520); x.quadraticCurveTo(-ww - 20, 420, -sw + 26, 300); x.fill(); }
      else { ell(-44, 300, 36 + s * 3, 26); ell(44, 300, 36 + s * 3, 26); x.fillRect(-4, 330, 8, 150); }
      x.globalAlpha = 1;
    }
    x.restore();
    x.fillStyle = 'rgba(27,16,51,.55)'; x.font = '700 26px ui-monospace,Menlo,monospace'; x.textAlign = 'right'; x.fillText('SAMPLE', IMG_W - 28, IMG_H - 24);
    return c;
  }
  async function demoSetup() {
    const T = today(), st = Q.get('state') || 'due';
    S = seed(); S.cls = { hist: [['0000-00-00', 'sk']], last: null }; S.xp = { qc: {}, gseen: [] };
    if (st === 'done' && sessionFor(T)) {   /* a finished session today so the breakdown shows lifting + the check-in line */
      const log = ensureLog(T, sessionFor(T)), sess = sessOf(log);
      sess.ex.forEach(ex => { const last = lastSession(liftId(log, ex), T); log.sets[ex.id] = ex.sets.map((sp, j) => { const ls = last ? last.sets[Math.min(j, last.sets.length - 1)] : null; return { w: ls ? ls.w : '', r: ls ? ls.r : sp.hi, done: true }; }); });
      log.done = true; log.t = T + 'T19:00';
    }
    S.sys = null; sysInit(true); S.xp.gseen = Object.keys(bxCtx().gates).map(Number);
    UI.view = T; S.photoCI = []; PH.items = [];
    if (st !== 'empty') {
      const offs = [-114, -86, -58, -30], bws = [183.8, 185.4, 186.9, 188.0], looks = [41, 52, 61, 68], stages = [0, 1, 2, 3];
      const rows = offs.map((o, i) => ({ d: addDays(T, o), bw: bws[i], look: looks[i], stage: stages[i] }));
      if (st === 'done') rows.push({ d: T, bw: 188.6, look: lookNow(), stage: 4 });
      for (const r of rows) {
        S.photoCI.push(r.d);
        for (const [pose] of POSES) {
          const c = silhouette(pose, r.stage), e = await encode(c, 1, 0, 0);
          PH.items.push({ id: `demo-${r.d}-${pose}`, d: r.d, pose, bw: r.bw, look: r.look, w: IMG_W, h: IMG_H, t: r.d + 'T18:00:00', img: e.img, thumb: e.thumb });
        }
      }
      sortItems();
    }
    if (DEMO === 'photocompare') PH.mode = Q.get('mode') === 'side' ? 'side' : 'slider';
    if (Q.get('mode')) PH.mode = Q.get('mode') === 'slider' ? 'slider' : 'side';
    if (Q.get('p')) PH.sp = +Q.get('p');
    if (Q.get('pose') && POSES.some(p => p[0] === Q.get('pose'))) PH.pose = Q.get('pose');
    PH.ready = true; UI.tab = 'system'; UI.sub = ['system', 'xp', 'card'].includes(Q.get('at')) ? null : 'photos'; render(); scrollTo(0, 0);
    if (Q.get('at') === 'xp') { const el = document.getElementById('bx-xp'); if (el) scrollTo(0, el.getBoundingClientRect().top + scrollY - 70); }
    if (Q.get('at') === 'card') { const el = document.getElementById('ph-card'); if (el) scrollTo(0, el.getBoundingClientRect().top + scrollY - 70); }
    if (Q.get('step') === 'add' || Q.get('step') === 'align') {
      openAdd(Q.get('pose') || 'front');
      if (Q.get('step') === 'align') { const cand = silhouette(PH.add.pose, 4, { dx: 34, scale: 0.88 }); await setSrc(cand); const a = PH.add; a.fx = 0.0; a.fy = 0.0; applyXf(); }
    }
  }

  /* test/dev hooks (no network, no storage unless the call says so) */
  window.__ph = { PH, savePhoto, silhouette, openAdd, openViewer, delPhoto, loadAll, isDue, lastCI, nextDue, makeZip, exportZip, idb, fileList, viewPhotos, demoSetup };

  if (PDEMO) {
    document.querySelectorAll('.lu-demobar').forEach(n => n.remove());
    demoSetup().catch(console.error);
  } else {
    loadAll().then(() => { if (UI.tab === 'system') render(); });
    if (S) render();
  }
})();
