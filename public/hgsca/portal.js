/* HGSCA explorer. One script, no dependencies. Data, in data/ beside this script: portal.json, genes.json, genes.bin (one fixed-size
   record per gene, read with an HTTP Range request where the host supports it), sky.json + sky.bin (embedding sample), epi.json +
   epi.bin (sample of malignant cells with the score of each program, read when the list of programs is drawn). */
(() => {
  'use strict';
  const SCRIPT = document.currentScript, BASE = SCRIPT && SCRIPT.src ? new URL('.', SCRIPT.src).href : '';
  const dataURL = (file) => `${BASE}data/${file}${SCRIPT && SCRIPT.dataset.v ? `?v=${SCRIPT.dataset.v}` : ''}`;

  // ------------------------------------------------------------------ helpers
  const $ = (s, r = document) => r.querySelector(s);
  const SVG_TAGS = new Set(['svg', 'g', 'circle', 'line', 'rect', 'path', 'text', 'polygon', 'tspan']);
  function el(tag, attrs = {}, ...kids) {
    const n = SVG_TAGS.has(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    }
    for (const c of kids.flat(Infinity)) if (c != null) n.append(c);
    return n;
  }
  const nf = (x) => Number(x).toLocaleString('en-CA');
  const f1 = (x) => Number(x).toFixed(1);
  const f2 = (x) => Number(x).toFixed(2);
  const signed = (x, f = f2) => (x > 0 ? '+' : '') + f(x);
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function pText(p) {
    if (p == null || !isFinite(p)) return 'n/a';
    if (p >= 0.095) return p.toFixed(2);
    if (p >= 0.001) return p.toPrecision(1).replace(/0+$/, '');
    const e = Math.floor(Math.log10(p)), m = Math.round(p / 10 ** e);
    return `${m === 10 ? 1 : m} × 10${String(m === 10 ? e + 1 : e).split('').map((c) => SUP[c]).join('')}`;
  }
  const short = (name) => name.replace(' (HGSC)', '').replace('Memory T (Helper & Type-17/Innate-like)', 'Memory T (Helper / Type-17)');
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
  function heatRamp() {                                           // 0..1 -> colour of the sequential scale, in the current theme
    const dim = rgb(css('--dim')), c1 = rgb(css('--heat-1')), c2 = rgb(css('--heat-2'));
    return (e) => (e < 0.55 ? mix(dim, c1, e / 0.55) : mix(c1, c2, (e - 0.55) / 0.45));
  }
  const rampStops = (ramp) => [0, 0.275, 0.55, 0.775, 1].map((e) => hex(ramp(e))).join(', ');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  function niceStep(max, n = 4) {
    const raw = max / n, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  // Diverging colour for v in [-1, 1]: the theme's low colour, its midpoint and its high colour (rust).
  function divColour(v) {
    const t = Math.max(-1, Math.min(1, v));
    return hex(mix(rgb(css('--div-mid')), rgb(css(t < 0 ? '--div-neg' : '--div-pos')), Math.abs(t) ** 0.7));
  }
  const divScale = () => `linear-gradient(90deg, ${[-1, -0.5, 0, 0.5, 1].map(divColour).join(', ')})`;

  const tip = $('#tip');
  function tipShow(e, html) {
    tip.innerHTML = html;
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.transform = `translate(${Math.round(Math.min(e.clientX + 14, innerWidth - r.width - 8))}px, ${Math.round(e.clientY + 18 + r.height > innerHeight ? e.clientY - r.height - 10 : e.clientY + 18)}px)`;
  }
  const tipHide = () => { tip.hidden = true; };
  function tipOn(node, html) {
    node.addEventListener('pointermove', (e) => tipShow(e, typeof html === 'function' ? html() : html));
    node.addEventListener('pointerleave', tipHide);
  }

  // ------------------------------------------------------------------ data
  const INL = window.HGSCA_INLINE || null;
  let P, GENES, SKY, sky;                       // portal.json, genes.json, sky.json, decoded points
  let genesBuf = null;
  const recCache = new Map();
  const U = [], symIdx = new Map(), ensIdx = new Map(), dupSym = new Set();
  const linIdx = {}, typeByName = {}, linOf = { L1: {}, L2: {} }, skyType = {}, featByKey = {};
  let fileName = 'hgsca';                       // name of an exported image

  function bytes(b64) {
    const raw = atob(b64), out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  async function load() {
    const j = async (n) => (INL ? INL[n] : (await fetch(dataURL(`${n}.json`))).json());
    [P, GENES, SKY] = await Promise.all([j('portal'), j('genes'), j('sky')]);
    const b = INL ? bytes(INL.skyBin) : new Uint8Array(await (await fetch(dataURL('sky.bin'))).arrayBuffer());
    const n = SKY.n, x = new Uint16Array(b.buffer, 0, n), y = new Uint16Array(b.buffer, 2 * n, n);
    sky = { n, x, y, type: b.subarray(4 * n, 5 * n) };
    if (INL) genesBuf = bytes(INL.genesBin).buffer;
    GENES.sym.forEach((s, i) => {
      const u = s.toUpperCase();
      U.push(u);
      if (symIdx.has(u)) dupSym.add(u); else symIdx.set(u, i);
      ensIdx.set(GENES.ens[i], i);
    });
    P.lineages.forEach((l, i) => { linIdx[l.name] = i; linOf.L1[l.name] = l.name; });
    P.types.forEach((t) => { typeByName[t.name] = t; linOf.L2[t.name] = t.lineage; });
    SKY.types.forEach((t, i) => { skyType[t.name] = i; });
    P.outcome.features.forEach((f) => { featByKey[f.key] = f; });
  }
  async function record(i) {
    if (recCache.has(i)) return recCache.get(i);
    const R = P.record.bytes;
    let u;
    if (!genesBuf) {
      const r = await fetch(dataURL('genes.bin'), { headers: { Range: `bytes=${i * R}-${(i + 1) * R - 1}` } });
      if (r.status === 206) u = new Uint8Array(await r.arrayBuffer());
      else genesBuf = await r.arrayBuffer();                       // host without Range support: keep the whole file
    }
    if (!u) u = new Uint8Array(genesBuf, i * R, R);
    const dv = new DataView(u.buffer, u.byteOffset, u.byteLength), gmax = dv.getFloat32(0, true), out = { i, gmax, lv: {} };
    for (const L of P.record.levels) {
      const mean = new Float32Array(L.n), pct = new Float32Array(L.n);
      for (let k = 0; k < L.n; k++) {
        const q = u[L.pct + k];
        pct[k] = q === 255 ? NaN : q / 2;
        mean[k] = q === 255 ? NaN : (u[L.mean + k] / 255) * gmax;
      }
      out.lv[L.level] = { mean, pct };
    }
    const o = P.record.de.offset;
    out.de = P.record.de.tests.map((t, k) => {
      const l = dv.getInt8(o + 3 * k), f = u[o + 3 * k + 1], g = u[o + 3 * k + 2];
      return l === -128 || f === 255 ? null : { ...t, lfc: l / 20, fdr: 10 ** (-f / 20), sig: !!(g & 1) && !!(g & 4), foreign: !!(g & 2) };
    });
    recCache.set(i, out);
    return out;
  }
  const geneIndex = (id) => (ensIdx.has(id) ? ensIdx.get(id) : symIdx.get(String(id).toUpperCase()));
  const geneKey = (i) => (dupSym.has(U[i]) ? GENES.ens[i] : GENES.sym[i]);

  // ------------------------------------------------------------------ theme, routing
  let theme = 'dark';
  try { theme = localStorage.getItem('hgsca-theme') || theme; } catch (e) { /* storage unavailable */ }
  function applyTheme(t, keep) {
    theme = t;
    document.documentElement.dataset.theme = t;
    const b = $('#btn-theme'), other = t === 'dark' ? 'light' : 'dark';
    b.setAttribute('aria-label', `Switch to the ${other} theme`);
    b.title = `Switch to the ${other} theme`;
    if (keep) { try { localStorage.setItem('hgsca-theme', t); } catch (e) { /* storage unavailable */ } }
    if (P) P.lineages.forEach((l, i) => document.documentElement.style.setProperty(`--lin-${i}`, l[t]));
  }
  const linVar = (name) => `var(--lin-${linIdx[name]})`;
  const linLabel = (name) => P.lineages[linIdx[name]].label;
  /* A lineage name for the middle of a sentence: a noun phrase, lower case except for abbreviations and proper names. */
  const midSentence = (text) => (/^(T,|B |Schwann)/.test(text) ? text : text[0].toLowerCase() + text.slice(1));
  const linNoun = (name) => { const l = linLabel(name); return midSentence(/(s|ILC)$/.test(l) ? l : `${l} cells`); };
  const typeColour = (t) => t[theme];
  const progColour = (p) => (theme === 'dark' ? hex(mix(rgb(p.colour), [1, 1, 1], 0.32)) : p.colour);
  const progName = (p) => `${p.key} ${p.name}`;

  const HOME_TITLE = 'All cell types and programs';
  function parseHash() {
    const q = new URLSearchParams(location.hash.slice(1));
    for (const kind of ['gene', 'type', 'lineage', 'program']) if (q.has(kind)) return { kind, id: q.get(kind), q };
    return { kind: 'home', q, section: q.get('browse') };
  }
  function titleOf(r) {
    if (r.kind === 'gene') { const i = geneIndex(r.id); return i == null ? r.id : GENES.sym[i]; }
    if (r.kind === 'type') return short(r.id);
    if (r.kind === 'lineage') return linIdx[r.id] == null ? r.id : P.lineages[linIdx[r.id]].long;
    if (r.kind === 'program') { const p = P.programs.find((x) => x.key === r.id); return p ? progName(p) : r.id; }
    return HOME_TITLE;
  }
  function go(kind, id, extra = {}) {
    const q = new URLSearchParams();
    if (kind === 'home') { if (id) q.set('browse', id); } else q.set(kind, id);
    for (const [k, v] of Object.entries(extra)) if (v != null) q.set(k, v);
    const h = q.toString();
    if (location.hash.slice(1) === h) route(); else location.hash = '#' + h;
  }
  function setOpt(k, v) {
    const q = new URLSearchParams(location.hash.slice(1));
    q.set(k, v);
    history.replaceState(null, '', '#' + q.toString());
    route(true);
  }

  /* The views opened in this tab, oldest first. The back link names the previous view and returns to it at the scroll position
     it was left at. */
  const trail = [];
  function track(r, keep) {
    const h = location.hash.slice(1), title = titleOf(r);
    if (keep && trail.length) { Object.assign(trail.at(-1), { hash: h, title }); return null; }
    if (trail.length) trail.at(-1).y = scrollY;
    if (trail.length > 1 && trail.at(-2).hash === h) { trail.pop(); return trail.at(-1).y || 0; }   // back link or the browser's Back
    if (!trail.length || trail.at(-1).hash !== h) trail.push({ hash: h, title });
    return null;
  }
  function goBack() {
    const p = trail.at(-2);
    if (p) location.hash = '#' + p.hash; else go('home');
  }
  const backTitle = () => (trail.at(-2) ? trail.at(-2).title : HOME_TITLE);
  function backLink() {
    return el('button', { type: 'button', class: 'hx-back', onclick: goBack }, el('span', { 'aria-hidden': 'true', text: '←' }), backTitle());
  }

  let routeId = 0;
  async function route(keep) {
    const id = ++routeId, r = parseHash(), y = scrollY, restore = track(r, keep);
    skyJobs.length = 0;
    epiJobs.length = 0;
    tipHide();
    const view = el('div');
    try {
      if (r.kind === 'gene') await geneView(view, r);
      else if (r.kind === 'type') await typeView(view, r);
      else if (r.kind === 'lineage') await lineageView(view, r);
      else if (r.kind === 'program') await programView(view, r);
      else homeView(view);
    } catch (e) {
      console.error(e);
      view.replaceChildren(el('div', { class: 'hx-head' }, backLink(), el('h1', { text: 'This view could not be drawn' }), el('p', { class: 'hx-facts', text: String(e.message || e) })));
    }
    if (id !== routeId) return;
    document.documentElement.dataset.view = r.kind;
    $('#btn-back').hidden = r.kind === 'home';
    $('#btn-back').title = `Back to ${backTitle()}`;
    document.title = (r.kind === 'home' ? '' : `${titleOf(r)} · `) + 'HGSCA explorer — Cook Lab';
    $('#view').replaceChildren(view);
    $('#print-url').textContent = location.href;
    paintSkies();
    const section = !keep && restore == null && r.section ? $(`#browse-${r.section}`) : null;
    if (section) section.scrollIntoView({ behavior: 'instant' });
    else scrollTo({ top: keep ? y : restore || 0, behavior: 'instant' });
  }
  function width() {                                              // width available to a chart: the page column, as in the site layout
    const m = $('#main'), cs = getComputedStyle(m);
    return Math.max(640, Math.min(1056, m.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)));
  }

  // ------------------------------------------------------------------ shared pieces
  function head(title, facts, ...extra) {
    return el('div', { class: 'hx-head' }, backLink(), el('h1', {}, title), facts ? el('p', { class: 'hx-facts' }, facts) : null, extra);
  }
  function panel(title, sub, ...body) {
    return el('section', { class: 'hx-panel' }, el('h2', { text: title }), sub ? el('p', { class: 'sub', text: sub }) : null, el('div', { class: 'body' }, body));
  }
  function seg(options, value, onpick) {
    return el('div', { class: 'hx-seg' }, options.map(([v, label]) => el('button', { type: 'button', 'aria-pressed': String(v === value), text: label, onclick: () => onpick(v) })));
  }
  function geneButton(g) {
    return geneIndex(g) == null ? el('span', {}, el('i', { text: g })) : el('button', { type: 'button', text: g, onclick: (e) => { e.stopPropagation(); go('gene', g); } });
  }
  const geneList = (genes) => el('span', { class: 'hx-genes is-inline' }, genes.map((g, k) => [k ? ', ' : null, geneButton(g)]));
  const mark = (w, ...shape) => el('svg', { width: w, height: 12 }, shape);     // a legend swatch
  const SIG_LEGEND = () => [el('span', {}, mark(12, el('circle', { cx: 6, cy: 6, r: 5, fill: 'var(--ink-3)' })), 'FDR < 0.05'),
    el('span', {}, mark(12, el('circle', { cx: 6, cy: 6, r: 4.3, fill: 'none', stroke: 'var(--ink-3)', 'stroke-width': 1.5 })), 'not significant')];
  const dotSpan = (colour) => el('span', { class: 'dot', style: `background:${colour}` });

  // ------------------------------------------------------------------ UMAP (embedding sample drawn on a canvas)
  /* Every sampled cell is one point. A panel may group the points (by lineage or by cell type). The group under the pointer is
     selected: its points keep their strength, the rest fade, and an outline is drawn around it. */
  const skyJobs = [], GRID = 128;
  function skyPanel({ colourOf, labels = [], groupOf = null, onpick = null, tip = null }) {
    const base = el('canvas', { role: 'img', 'aria-label': 'UMAP of the atlas' }), top = el('canvas', { class: 'sel', 'aria-hidden': 'true' });
    const ring = el('svg', { class: 'hx-outline', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    const box = el('div', { class: 'hx-sky' }, base, top, ring);
    const job = { box, base, top, ring, colourOf, groupOf, onpick, tip, sel: null, labs: [] };
    labels.forEach((l) => {
      const node = el(l.onclick ? 'button' : 'span', { class: 'lab' + (l.top ? ' is-top' : ''), text: l.text, onclick: l.onclick, type: l.onclick ? 'button' : null });
      node.style.left = `${l.x * 100}%`;
      node.style.top = `${l.y * 100}%`;
      if (groupOf && l.group != null) {
        node.addEventListener('pointerenter', () => { tipHide(); skySelect(job, l.group); });
        node.addEventListener('pointerleave', () => skySelect(job, null));
      }
      job.labs.push({ node, group: l.group });
      box.append(node);
    });
    if (groupOf) {
      box.addEventListener('pointermove', (e) => {
        if (e.target.closest('.lab')) return;
        const g = skyHit(job, e);
        skySelect(job, g);
        if (g != null && tip) tipShow(e, tip(g)); else tipHide();
      });
      box.addEventListener('pointerleave', () => { skySelect(job, null); tipHide(); });
      box.addEventListener('click', (e) => { const g = e.target.closest('.lab') ? null : skyHit(job, e); if (g != null && onpick) onpick(g); });
    }
    skyJobs.push(job);
    return box;
  }
  /* Draw the points of the types flagged in `member` (all types when it is null). Overlapping points are averaged, weighted by alpha. */
  function skyDraw(canvas, cols, member) {
    const W = canvas.width, H = canvas.height, dark = theme === 'dark', s = W / Math.max(1, canvas.clientWidth) >= 1.5 ? 2 : 1;
    const acc = new Float32Array(W * H * 4);
    for (let i = 0; i < sky.n; i++) {
      const t = sky.type[i];
      if (member && !member[t]) continue;
      const c = cols[t], px = Math.min(W - s, (sky.x[i] / 65535) * W | 0), py = Math.min(H - s, (sky.y[i] / 65535) * H | 0);
      for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) {
        const o = ((py + dy) * W + px + dx) * 4;
        acc[o] += c[0] * c[3]; acc[o + 1] += c[1] * c[3]; acc[o + 2] += c[2] * c[3]; acc[o + 3] += c[3];
      }
    }
    const ctx = canvas.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
    for (let p = 0; p < W * H; p++) {
      const o = p * 4, w = acc[o + 3];
      if (w <= 0) continue;                                         // no cell here: the pixel stays transparent
      const bloom = dark ? Math.min(0.4, Math.max(0, (w - 5) / 40)) : 0, cr = acc[o] / w, cg = acc[o + 1] / w, cb = acc[o + 2] / w;
      d[o] = (cr + (1 - cr) * bloom) * 255; d[o + 1] = (cg + (1 - cg) * bloom) * 255; d[o + 2] = (cb + (1 - cb) * bloom) * 255;
      d[o + 3] = (1 - Math.exp(-0.62 * w)) * 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  function skyLabels(job) {                                       // keep every label inside the panel and clear of the labels placed before it
    const box = job.box.getBoundingClientRect(), placed = [];
    job.labs.forEach(({ node }) => {
      node.style.marginLeft = node.style.marginTop = '0px';
      let r = node.getBoundingClientRect();
      if (r.left < box.left) node.style.marginLeft = `${Math.ceil(box.left - r.left)}px`;
      else if (r.right > box.right) node.style.marginLeft = `${Math.floor(box.right - r.right)}px`;
      r = node.getBoundingClientRect();
      const free = (dy) => r.top + dy >= box.top && r.bottom + dy <= box.bottom
        && !placed.some((q) => r.left < q.right - 2 && r.right > q.left + 2 && r.top + dy + 3 < q.bottom && r.bottom + dy - 3 > q.top);   // the text, not its padding
      const dy = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6].map((n) => (n * r.height) / 2).find(free) || 0;   // half a line at a time
      if (dy) node.style.marginTop = `${Math.round(dy)}px`;
      placed.push({ left: r.left, right: r.right, top: r.top + dy, bottom: r.bottom + dy });
    });
  }
  function paintSkies() {
    for (const job of skyJobs) {
      const cw = job.base.clientWidth, ch = job.base.clientHeight;
      if (!cw) continue;
      const dpr = Math.min(2, devicePixelRatio || 1);
      for (const c of [job.base, job.top]) { c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); }
      job.ring.setAttribute('viewBox', `0 0 ${cw} ${ch}`);
      job.cols = SKY.types.map((t, k) => job.colourOf(k, t));
      job.groups = SKY.types.map((t, k) => (job.groupOf ? job.groupOf(k, t) : null));
      job.sel = null;
      job.box.classList.remove('has-sel');
      skyDraw(job.base, job.cols, null);
      skyLabels(job);
    }
    epiJobs.forEach(epiPaint);
  }
  const skyCell = (i) => (sky.y[i] * GRID >> 16) * GRID + (sky.x[i] * GRID >> 16);
  /* The group under the pointer: the group with the most points in the grid cell there, or in the nearest occupied cell within three. */
  function skyHit(job, e) {
    if (!job.groups) return null;
    if (!job.owner) {
      const keys = [], idx = new Map();
      const gOf = job.groups.map((g) => { if (g == null) return -1; if (!idx.has(g)) { idx.set(g, keys.length); keys.push(g); } return idx.get(g); });
      const n = keys.length, cnt = new Uint16Array(GRID * GRID * n), owner = new Int16Array(GRID * GRID).fill(-1);
      for (let i = 0; i < sky.n; i++) { const g = gOf[sky.type[i]]; if (g >= 0) { const o = skyCell(i) * n + g; if (cnt[o] < 65535) cnt[o]++; } }
      for (let c = 0; c < GRID * GRID; c++) { let best = 0; for (let g = 0; g < n; g++) if (cnt[c * n + g] > best) { best = cnt[c * n + g]; owner[c] = g; } }
      Object.assign(job, { owner, keys });
    }
    const r = job.base.getBoundingClientRect(), gx = Math.floor((e.clientX - r.left) / r.width * GRID), gy = Math.floor((e.clientY - r.top) / r.height * GRID);
    let best = -1, bd = 10;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const x = gx + dx, y = gy + dy, d = dx * dx + dy * dy;
      if (x < 0 || y < 0 || x >= GRID || y >= GRID || d >= bd) continue;
      if (job.owner[y * GRID + x] >= 0) { bd = d; best = job.owner[y * GRID + x]; }
    }
    return best < 0 ? null : job.keys[best];
  }
  /* Outline of a group: contours of its smoothed point density on the grid, as closed loops in panel fractions [[u, v], ...].
     Small islands and holes are left out. */
  function skyOutline(job, group) {
    job.loops = job.loops || new Map();
    if (job.loops.has(group)) return job.loops.get(group);
    const pad = 3, N = GRID + 2 * pad;
    let f = new Float32Array(N * N);
    for (let i = 0; i < sky.n; i++) if (job.groups[sky.type[i]] === group) f[((sky.y[i] * GRID >> 16) + pad) * N + (sky.x[i] * GRID >> 16) + pad] += 1;
    for (let pass = 0; pass < 2; pass++) {                          // two 3 x 3 box blurs
      const g = new Float32Array(N * N);
      for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += f[(y + dy) * N + x + dx];
        g[y * N + x] = sum / 9;
      }
      f = g;
    }
    let max = 0;
    for (let i = 0; i < f.length; i++) if (f[i] > max) max = f[i];
    const level = Math.max(0.1, 0.012 * max), seg = new Map();
    const link = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { if (!seg.has(p)) seg.set(p, []); seg.get(p).push(q); } };
    for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) {   // marching squares; edges are numbered 2i (right of corner i) and 2i + 1 (below it)
      const i = y * N + x, k = (f[i] > level ? 1 : 0) | (f[i + 1] > level ? 2 : 0) | (f[i + N + 1] > level ? 4 : 0) | (f[i + N] > level ? 8 : 0);
      if (k === 0 || k === 15) continue;
      const T = 2 * i, R = 2 * (i + 1) + 1, B = 2 * (i + N), L = 2 * i + 1;
      if (k === 1 || k === 14) link(L, T);
      else if (k === 2 || k === 13) link(T, R);
      else if (k === 4 || k === 11) link(R, B);
      else if (k === 8 || k === 7) link(B, L);
      else if (k === 3 || k === 12) link(L, R);
      else if (k === 6 || k === 9) link(T, B);
      else if (k === 5) { link(L, T); link(R, B); } else { link(T, R); link(B, L); }
    }
    const point = (e) => {
      const i = e >> 1, x = i % N, y = (i / N) | 0, j = e & 1 ? i + N : i + 1, t = (level - f[i]) / (f[j] - f[i]);
      return [(x + (e & 1 ? 0 : t) - pad + 0.5) / GRID, (y + (e & 1 ? t : 0) - pad + 0.5) / GRID];
    };
    const seen = new Set();
    let loops = [];
    for (const start of seg.keys()) {
      if (seen.has(start)) continue;
      const pts = [];
      let prev = -1, cur = start;
      while (!seen.has(cur)) { seen.add(cur); pts.push(point(cur)); const nb = seg.get(cur), next = nb[0] !== prev ? nb[0] : nb[1]; prev = cur; cur = next; }
      let area = 0;
      pts.forEach((p, k) => { const q = pts[(k + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; });
      if (pts.length > 3) loops.push({ pts, area: Math.abs(area) / 2 });
    }
    loops.sort((a, b) => b.area - a.area);
    const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    const minArea = Math.max(12 / (GRID * GRID), loops.length ? 0.03 * loops[0].area : 0);
    loops = loops.filter((l, k) => (k === 0 || l.area >= minArea) && !loops.slice(0, k).some((o) => inside(l.pts[0], o.pts)));
    const out = loops.map((l) => l.pts.flatMap((p, k) => { const q = l.pts[(k + 1) % l.pts.length]; return [[0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]], [0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]]]; }));
    job.loops.set(group, out);
    return out;
  }
  function skySelect(job, group) {
    if (job.sel === group || !job.groups) return;
    job.sel = group;
    job.box.classList.toggle('has-sel', group != null);
    job.box.style.cursor = group != null && job.onpick ? 'pointer' : '';
    job.labs.forEach((l) => l.node.classList.toggle('is-on', group != null && l.group === group));
    if (group == null) return;                                      // the previous selection fades out with the class
    skyDraw(job.top, job.cols, job.groups.map((g) => g === group));
    const cw = job.base.clientWidth, ch = job.base.clientHeight;
    job.ring.replaceChildren(...skyOutline(job, group).map((pts) => el('path', { pathLength: 1, d: 'M' + pts.map(([u, v]) => `${(u * cw).toFixed(1)} ${(v * ch).toFixed(1)}`).join('L') + 'Z' })));
  }
  function skyFollow(node, box, group) {                          // the pointer on `node` (a table row) selects `group` in the UMAP of `box`
    const job = skyJobs.find((j) => j.box === box);
    node.addEventListener('pointerenter', () => skySelect(job, group));
    node.addEventListener('pointerleave', () => skySelect(job, null));
    return node;
  }
  function spread(labels) {                                       // move labels that would overlap up, one line at a time
    const placed = [];
    labels.forEach((l) => {
      while (placed.some((q) => Math.abs(q.x - l.x) < 0.32 && Math.abs(q.y - l.y) < 0.052)) l.y -= 0.052;
      placed.push(l);
    });
    return labels;
  }
  const skyLineage = (k, t) => [...rgb(P.lineages[t.lineage][theme]), 1];
  const skyLineageName = (k, t) => P.lineages[t.lineage].name;
  function lineageLabels(onpick) {
    return SKY.lineages.map((l) => ({ text: l.label, group: l.name, x: l.lx, y: l.ly - (l.side === 'top' ? 0.02 : 0), onclick: () => onpick(l.name) }));
  }
  const cellTypes = (n) => `${n} cell type${n > 1 ? 's' : ''}`;
  const lineageTip = (name) => { const L = P.lineages[linIdx[name]]; return `<b>${L.long}</b><span class="num">${nf(L.n_cells)}</span> cells · ${cellTypes(P.types.filter((t) => t.lineage === name).length)}`; };
  const typeTip = (name) => { const t = typeByName[name]; return `<b>${short(name)}</b><span class="num">${nf(t.n_cells)}</span> cells from <span class="num">${t.n_patients}</span> patients`; };

  // ------------------------------------------------------------------ malignant cells by program (epithelial embedding)
  /* A sample of malignant cells on the epithelial embedding, on one canvas. A view is the mean colour of the cells in each occupied
     pixel: the dominant program of each cell, or the score of one program. A change of view is blended from what is on screen. */
  let epiData = null;
  const epiJobs = [];
  function loadEpi() {
    if (!epiData) {
      epiData = (async () => {
        const E = INL ? INL.epi : await (await fetch(dataURL('epi.json'))).json();
        const b = INL ? bytes(INL.epiBin) : new Uint8Array(await (await fetch(dataURL('epi.bin'))).arrayBuffer()), n = E.n;
        return Object.assign(E, { x: new Uint16Array(b.buffer, 0, n), y: new Uint16Array(b.buffer, 2 * n, n), top: b.subarray(4 * n, 5 * n),
          act: E.programs.map((k, j) => b.subarray((5 + j) * n, (6 + j) * n)) });
      })();
    }
    return epiData;
  }
  function epiPanel() {
    const canvas = el('canvas', { role: 'img', 'aria-label': 'Malignant cells on the epithelial UMAP' }), box = el('div', { class: 'hx-epi' }, canvas);
    const title = el('p', { class: 'hx-kind hx-epi-title' }), max = el('span', { class: 'num' }), ramp = heatRamp();
    const legend = el('div', { class: 'hx-epi-key' },
      el('div', { class: 'hx-legend' }, el('span', {}, mark(12, el('circle', { cx: 6, cy: 6, r: 5, fill: 'var(--dim)' })), 'no dominant program')),
      el('div', { class: 'hx-scale' }, el('span', { class: 'num', text: '≤ 0' }), el('i', { style: `background:linear-gradient(90deg, ${rampStops(ramp)})` }), max, 'program score'));
    const job = { box, canvas, title, max, legend, ramp, shown: null, raf: 0 };
    epiJobs.push(job);
    epiLabel(job);
    loadEpi().then((E) => { job.E = E; box.style.aspectRatio = String(E.aspect); if (canvas.isConnected) epiPaint(job); }, (e) => console.error(e));
    return { node: el('div', {}, title, box, legend), show: (key) => epiShow(job, key) };
  }
  function epiLabel(job) {
    const p = job.shown == null ? null : P.programs.find((x) => x.key === job.shown);
    job.title.textContent = p ? `Score of ${progName(p)}` : 'Dominant program of each malignant cell';
    job.legend.classList.toggle('is-score', !!p);
    if (p && job.E) job.max.textContent = `≥ ${f2(job.E.scale_max[job.E.programs.indexOf(p.key)])}`;
  }
  function epiPaint(job) {                                        // size the canvas, place the cells on its pixels, draw the current view
    const E = job.E, cw = job.box.clientWidth, ch = job.box.clientHeight;
    if (!E || !cw) return;
    cancelAnimationFrame(job.raf);
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(cw * dpr), H = Math.round(ch * dpr), s = dpr >= 1.5 ? 3 : 2;      // a cell covers s x s pixels
    job.canvas.width = W; job.canvas.height = H;
    const pix = new Uint32Array(E.n), cnt = new Uint16Array(W * H);
    for (let i = 0; i < E.n; i++) {
      pix[i] = Math.min(H - s, (E.y[i] / 65535) * H | 0) * W + Math.min(W - s, (E.x[i] / 65535) * W | 0);
      for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) cnt[pix[i] + dy * W + dx]++;
    }
    let m = 0;
    for (let q = 0; q < W * H; q++) if (cnt[q]) m++;
    const occ = new Uint32Array(m), img = job.canvas.getContext('2d').createImageData(W, H);
    for (let q = 0, k = 0; q < W * H; q++) if (cnt[q]) { occ[k++] = q; img.data[q * 4 + 3] = (1 - Math.exp(-0.8 * cnt[q])) * 255; }
    Object.assign(job, { W, s, pix, cnt, occ, img, views: new Map() });
    job.cur = epiView(job, job.shown).slice();
    epiLabel(job);
    epiBlit(job);
  }
  function epiView(job, key) {                                    // mean colour of the cells in each occupied pixel, three bytes per pixel
    if (job.views.has(key)) return job.views.get(key);
    const { E, W, s, pix, cnt, occ } = job, acc = new Float32Array(cnt.length * 3);
    let code = E.top, lut;
    if (key == null) {
      lut = new Array(256).fill(rgb(css('--dim')));               // 255: no dominant program
      P.programs.forEach((p) => { const j = E.programs.indexOf(p.key); if (j >= 0) lut[j] = rgb(progColour(p)); });
    } else {
      code = E.act[E.programs.indexOf(key)];
      lut = Array.from({ length: 256 }, (_, v) => job.ramp(v / 255));
    }
    for (let i = 0; i < E.n; i++) {
      const c = lut[code[i]];
      for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) { const o = (pix[i] + dy * W + dx) * 3; acc[o] += c[0]; acc[o + 1] += c[1]; acc[o + 2] += c[2]; }
    }
    const out = new Uint8Array(occ.length * 3);
    for (let k = 0; k < occ.length; k++) { const q = occ[k], f = 255 / cnt[q]; out[3 * k] = acc[3 * q] * f; out[3 * k + 1] = acc[3 * q + 1] * f; out[3 * k + 2] = acc[3 * q + 2] * f; }
    job.views.set(key, out);
    return out;
  }
  function epiBlit(job) {
    const d = job.img.data, { occ, cur } = job;
    for (let k = 0; k < occ.length; k++) { const o = occ[k] * 4; d[o] = cur[3 * k]; d[o + 1] = cur[3 * k + 1]; d[o + 2] = cur[3 * k + 2]; }
    job.canvas.getContext('2d').putImageData(job.img, 0, 0);
  }
  function epiShow(job, key) {                                    // key of a program, or null for the dominant program of each cell
    if (job.shown === key) return;
    job.shown = key;
    epiLabel(job);
    if (!job.cur) return;                                         // not drawn yet: epiPaint draws this view
    const to = epiView(job, key), cur = job.cur, from = cur.slice(), t0 = performance.now(), dur = still.matches ? 0 : 380;
    cancelAnimationFrame(job.raf);
    const step = (now) => {
      const t = dur ? Math.min(1, Math.max(0, (now - t0) / dur)) : 1, e = 1 - (1 - t) ** 3;
      for (let i = 0; i < cur.length; i++) cur[i] = from[i] + (to[i] - from[i]) * e;
      epiBlit(job);
      if (t < 1) job.raf = requestAnimationFrame(step);
    };
    job.raf = requestAnimationFrame(step);
  }

  // ------------------------------------------------------------------ overview: every cell type and every program
  const SITE = { adnexa: ['Ad', 'Adnexa', 'the adnexa'], omentum: ['Om', 'Omentum', 'the omentum'], ascites: ['As', 'Ascites', 'ascites'], peritoneum: ['Pe', 'Peritoneum', 'the peritoneum'] };
  const ratio = (enr) => { const x = 2 ** enr; return `${x >= 10 ? Math.round(x) : x >= 1 ? x.toFixed(1) : x.toFixed(2)}×`; };
  function siteCells(t) {
    const s = 16, pitch = 20, svg = el('svg', { class: 'hx-sites', width: P.sites.length * pitch - 4, height: s, role: 'img', 'aria-label': `Site enrichment of ${short(t.name)}` });
    P.sites.forEach((k, j) => {
      const [n, enr] = t.site[k], x = j * pitch, lin = linNoun(t.lineage);
      const cell = el('g', {}, el('rect', { x: x + 0.5, y: 0.5, width: s - 1, height: s - 1, fill: enr == null ? 'transparent' : divColour(enr / 2), stroke: 'var(--hair-2)', 'stroke-width': 0.7 }),
        enr == null ? el('line', { x1: x + 5.5, x2: x + 10.5, y1: s / 2, y2: s / 2, stroke: 'var(--ink-4)', 'stroke-width': 1.2 }) : null);
      tipOn(cell, `<b>${SITE[k][1]}</b>` + (enr == null ? `Fewer than 2,000 ${lin} were sampled at this site; no value is shown.`
        : `<span class="num">${ratio(enr)}</span> its overall share of ${lin}<br><span class="num">${nf(n)}</span> cells of this type from ${SITE[k][2]}`));
      svg.append(cell);
    });
    return svg;
  }
  const siteHead = () => el('span', { class: 'hx-site-h' }, P.sites.map((k) => el('abbr', { title: SITE[k][1], text: SITE[k][0] })));

  function typeBrowser() {
    const rows = [], groups = [];
    const colHead = () => el('tr', {}, el('th', { text: 'Cell type' }), el('th', { class: 'r', text: 'Cells' }), el('th', { class: 'r', text: 'Donors' }), el('th', {}, siteHead()), el('th', { text: 'Markers' }));
    const block = (L) => {
      const types = P.types.filter((t) => t.lineage === L.name);
      const g = { rows: [], tr: el('tr', { class: 'lin row', onclick: () => go('lineage', L.name) },
        el('th', { colspan: 5, style: `border-color:${linVar(L.name)}` }, el('span', { class: 'name', text: L.long }),
          el('span', { class: 'hx-meta', text: `${nf(L.n_cells)} cells · ${types.length} cell type${types.length > 1 ? 's' : ''}` }))) };
      groups.push(g);
      return [g.tr, types.map((t) => {
        
        
        const tr = el('tr', { class: 'row', onclick: () => go('type', t.name) },
          el('td', {}, dotSpan(typeColour(t)), short(t.name)),
          el('td', { class: 'r num', text: nf(t.n_cells) }),
          el('td', { class: 'r num', text: t.n_patients }),
          el('td', {}, siteCells(t)),
          el('td', {}, geneList(t.top)));
        const row = { tr, text: [t.name, L.long, L.label, ...t.top, ...t.markers.map((m) => m[0]), ...t.sib_up.map((m) => m[0])].join(' ').toUpperCase() };
        rows.push(row); g.rows.push(row);
        return tr;
      })];
    };
    const half = (P.types.length + P.lineages.length) / 2;        // split the lineages into two columns of about equal length
    let n = 0, cut = P.lineages.length;
    P.lineages.some((L, i) => { const k = 1 + P.types.filter((t) => t.lineage === L.name).length; if (n + k / 2 > half) { cut = i; return true; } n += k; return false; });
    const col = (Ls) => el('table', { class: 'hx-table hx-browse' }, colHead(), Ls.map(block));
    const count = el('span', { class: 'hx-count num' }), empty = el('p', { class: 'hx-empty', hidden: '', text: 'No cell type matches.' });
    const filter = el('input', { type: 'search', class: 'hx-filter', placeholder: 'Filter by cell type, lineage or marker gene', 'aria-label': 'Filter the cell types' });
    filter.addEventListener('input', () => {
      const q = filter.value.trim().toUpperCase();
      let shown = 0;
      rows.forEach((x) => { x.tr.hidden = !!q && !x.text.includes(q); if (!x.tr.hidden) shown++; });
      groups.forEach((g) => { g.tr.hidden = g.rows.every((x) => x.tr.hidden); });
      empty.hidden = shown > 0;
      count.textContent = q ? `${shown} of ${P.types.length}` : '';
    });
    return el('section', { class: 'hx-panel', id: 'browse-types' },
      el('h2', { text: 'Cell types' }),
      el('div', { class: 'hx-ctrl' }, filter, count),
      el('div', { class: 'hx-legend' },
        el('span', { class: 'hx-scale' }, '¼×', el('i', { style: `background:${divScale()}` }), '4× the share of its lineage, by site: adnexa (Ad), omentum (Om), ascites (As), peritoneum (Pe)'),
        el('span', {}, el('svg', { width: 16, height: 16 }, el('rect', { x: 0.5, y: 0.5, width: 15, height: 15, fill: 'none', stroke: 'var(--hair-2)' }), el('line', { x1: 5.5, x2: 10.5, y1: 8, y2: 8, stroke: 'var(--ink-4)', 'stroke-width': 1.2 })), 'fewer than 2,000 cells of the lineage at the site')),
      el('div', { class: 'body hx-browse-cols' }, col(P.lineages.slice(0, cut)), col(P.lineages.slice(cut))), empty);
  }

  function activityHeat(focus, panelName) {
    const F = P.activity, s = 19, labW = 272, gapG = 9, top = 92, gapR = 10;
    const xs = [];
    let x = labW;
    F.forEach((f, j) => { if (j && (f.group !== F[j - 1].group || f.block !== F[j - 1].block)) x += gapG; xs.push(x); x += s; });
    const W = x + 4, nb = P.programs.filter((p) => p.role === 'biological').length;
    const yOf = (i) => top + i * s + (i >= nb ? gapR : 0), H = yOf(P.programs.length - 1) + s + 4;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': panelName });
    const BLOCK = { 'PROGENy pathway': 'PROGENy pathways', 'HGSC ChIP-anchored regulon': 'Regulons anchored on HGSC ChIP-seq', 'CollecTRI regulon': 'CollecTRI regulons' };
    const KIND = { 'PROGENy pathway': 'PROGENy pathway', 'HGSC ChIP-anchored regulon': 'regulon anchored on HGSC ChIP-seq', 'CollecTRI regulon': 'CollecTRI regulon' };
    let a = 0;
    F.forEach((f, j) => {
      if (j + 1 < F.length && F[j + 1].block === f.block) return;
      svg.append(el('text', { x: xs[a], y: 11, text: BLOCK[f.block] || f.block }), el('line', { class: 'axis', x1: xs[a], x2: xs[j] + s, y1: 17, y2: 17 }));
      a = j + 1;
    });
    F.forEach((f, j) => {
      const cx = xs[j] + s / 2, gene = f.block !== 'PROGENy pathway' && geneIndex(f.name) != null;
      svg.append(el('text', { class: gene ? 'link' : null, 'font-style': gene ? 'italic' : null, x: cx + 4, y: top - 6, transform: `rotate(-90 ${cx + 4} ${top - 6})`, text: f.name, onclick: gene ? () => go('gene', f.name) : null }));
    });
    P.programs.forEach((p, i) => {
      const y = yOf(i);
      svg.append(el('circle', { cx: 6, cy: y + s / 2, r: 4, fill: progColour(p) }),
        el('text', { class: (p.key === focus ? 'strong ' : '') + 'link', x: 17, y: y + s / 2 + 4, text: progName(p), onclick: () => go('program', p.key) }));
      F.forEach((f, j) => {
        const t = p.activity[j], cell = el('rect', { x: xs[j], y, width: s, height: s, fill: divColour(t / 20), stroke: 'var(--hair-2)', 'stroke-width': 0.6 });
        tipOn(cell, `<b>${f.name} in ${progName(p)}</b><i>t</i> = <span class="num">${signed(t, f1)}</span> · ${KIND[f.block] || f.block}`);
        svg.append(cell);
        
      });
    });
    const fi = P.programs.findIndex((p) => p.key === focus);
    if (fi >= 0) svg.append(el('rect', { x: labW - 1, y: yOf(fi) - 1, width: W - labW - 2, height: s + 2, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.4, 'pointer-events': 'none' }));
    return el('div', {}, el('div', { class: 'hx-scroll' }, svg),
      el('div', { class: 'hx-scale', style: 'margin-top:10px' }, '−20', el('i', { style: `background:${divScale()}` }), '+20', el('span', {}, el('i', { text: 't' }), ' statistic, cells of the program against other malignant cells')));
  }

  function programBrowser() {
    const epi = epiPanel();
    const row = (p) => {
      const tr = el('tr', { class: 'row', onclick: () => go('program', p.key) },
        el('td', {}, dotSpan(progColour(p)), el('span', { class: 'num key', text: p.key }), p.name),
        el('td', {}, geneList(p.top)),
        el('td', { class: 'r num', text: p.n_patients }), el('td', { class: 'r num', text: p.n_studies }),
        el('td', { class: 'r num', text: p.pct_dominant == null ? '–' : `${f1(p.pct_dominant)}%` }));
      tr.addEventListener('pointerenter', () => epi.show(p.key));   // the embedding shows the score of the program under the pointer
      tr.addEventListener('pointerleave', () => epi.show(null));
      return tr;
    };
    const group = (label, role) => [el('tr', { class: 'lin' }, el('th', { colspan: 5 }, el('span', { class: 'name', text: label }))), P.programs.filter((p) => p.role === role).map(row)];
    const table = el('table', { class: 'hx-table hx-browse' },
      el('tr', {}, el('th', { text: 'Program' }), el('th', { text: 'Top genes' }), el('th', { class: 'r', text: 'Patients', title: 'Patients in which the program was recovered' }), el('th', { class: 'r', text: 'Studies', title: 'Studies in which the program was recovered' }),
        el('th', { class: 'r is-wrap', text: 'Malignant cells', title: 'Share of malignant cells in which it is the dominant biological program' })),
      group('Biological programs', 'biological'), group('Covariates: cell cycle and stress', 'covariate'));
    const name = 'Pathway and regulator activity by program';
    return el('section', { class: 'hx-panel', id: 'browse-programs' },
      el('h2', { text: 'Malignant-cell programs' }),
      el('div', { class: 'body hx-prog-cols' }, epi.node, el('div', { class: 'hx-scroll' }, table)),
      el('h3', { class: 'hx-h3', text: name }),
      el('div', { class: 'body' }, activityHeat(null, name)));
  }

  function homeView(view) {
    fileName = 'hgsca_overview';
    const t = P.totals;
    const input = el('input', { id: 'q-home', type: 'text', autocomplete: 'off', spellcheck: 'false', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'suggest-home', 'aria-autocomplete': 'list',
      'aria-label': 'Gene, cell type or program', placeholder: `Search ${nf(P.record.n_genes)} genes, ${P.types.length} cell types and ${P.programs.length} programs` });
    const box = el('div', { id: 'suggest-home', class: 'hx-suggest', role: 'listbox', hidden: '' });
    attachSearch(input, box);
    const eg = ['FOLR1', 'CXCL13', 'SPP1'].filter((g) => geneIndex(g) != null);
    view.append(
      el('section', { class: 'hx-home' },
        el('div', { class: 'hx-hero' },
          el('div', {},
            el('h1', { text: 'High-Grade Serous Ovarian Carcinoma Atlas' }),
            el('p', { class: 'lede' }, `${(t.n_cells / 1e6).toFixed(1)} million cells from ${t.n_patients} patients and ${t.n_studies} public `, el('span', { style: 'white-space:nowrap', text: 'single-cell' }), ' studies'),
            el('div', { class: 'hx-search hx-search-lg' },
              el('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'aria-hidden': 'true' }, el('circle', { cx: 11, cy: 11, r: 7.5 }), el('path', { d: 'm20.5 20.5-4.2-4.2' })),
              input, box),
            el('p', { class: 'hx-eg' }, 'Examples: ', geneList(eg))),
          el('div', {}, skyPanel({ colourOf: skyLineage, labels: lineageLabels((n) => go('lineage', n)), groupOf: skyLineageName, onpick: (n) => go('lineage', n), tip: lineageTip })))),
      typeBrowser(), programBrowser());
  }

  // ------------------------------------------------------------------ gene view
  const LEVEL_LABEL = { L1: 'Lineage', L2: 'Cell type' };
  const openLevel = (level, name) => go(level === 'L1' ? 'lineage' : 'type', name);
  async function geneView(view, r) {
    const i = geneIndex(r.id);
    if (i == null) {
      view.append(head('Gene not found', `No gene named ${r.id} passes the expression filter (at least 1% of the cells of one cell type).`));
      return;
    }
    const rec = await record(i), symbol = GENES.sym[i], level = r.q.get('level') === 'L1' ? 'L1' : 'L2';
    fileName = `hgsca_gene_${symbol}`;
    const names = P.order[level], v = rec.lv[level], pn = `Expression by ${LEVEL_LABEL[level].toLowerCase()}`;
    const ranked = names.map((n, k) => ({ n, mean: v.mean[k], pct: v.pct[k] })).filter((d) => isFinite(d.mean)).sort((a, b) => b.mean - a.mean);

    view.append(head(el('i', { text: symbol }),
      [`${GENES.ens[i]} · measured in `, el('b', { text: GENES.n_studies[i] }), ` of ${P.totals.n_studies} public studies`, ranked.length ? [' · highest in ', el('b', { text: short(ranked[0].n) })] : null],
      el('div', { class: 'hx-ctrl' }, el('span', { text: 'Resolution' }), seg([['L1', `${P.order.L1.length} lineages`], ['L2', `${P.order.L2.length} cell types`]], level, (x) => setOpt('level', x)))));

    view.append(panel(pn, null,
      stripChart(rec, level), el('div', { class: 'hx-legend' },
        el('span', {}, el('svg', { width: 54, height: 20 }, [[6, 3.5], [22, 6.5], [42, 9.5]].map(([x, rr]) => el('circle', { cx: x, cy: 10, r: rr, fill: 'none', stroke: 'var(--ink-3)', 'stroke-width': 1.2 }))), '5%, 40% and 100% of cells with at least one count'),
        el('span', {}, el('svg', { width: 12, height: 12 }, el('path', { d: 'M2 2 10 10M10 2 2 10', stroke: 'var(--ink-4)', 'stroke-width': 1.3 })), 'not measured'))));

    // UMAP coloured by the mean of each group, and the groups with the highest mean
    const vmax = ranked.length ? ranked[0].mean : 0, unit = LEVEL_LABEL[level].toLowerCase(), value = {};
    names.forEach((n, k) => { value[n] = { mean: v.mean[k], pct: v.pct[k] }; });
    const dim = rgb(css('--dim')), ramp = heatRamp();
    const nameOf = (t) => (level === 'L1' ? P.lineages[t.lineage].name : t.name);
    const top = level === 'L1' ? [] : ranked.filter((d) => d.mean > 0.25 * vmax).slice(0, 3);
    const skyBox = skyPanel({
      colourOf: (k, t) => { const d = value[nameOf(t)]; return d && isFinite(d.mean) && vmax > 0 ? [...ramp(d.mean / vmax), 1] : [...dim, d ? 1 : 0.45]; },
      labels: level === 'L1' ? lineageLabels((n) => go('lineage', n))
        : spread(top.map((d) => ({ text: short(d.n), group: d.n, x: SKY.types[skyType[d.n]].x, y: SKY.types[skyType[d.n]].y - 0.05, top: true, onclick: () => go('type', d.n) }))),
      groupOf: (k, t) => (value[nameOf(t)] ? nameOf(t) : null), onpick: (n) => openLevel(level, n),
      tip: (n) => `<b>${short(level === 'L1' ? P.lineages[linIdx[n]].long : n)}</b>` + (isFinite(value[n].mean) ? `Mean <span class="num">${f2(value[n].mean)}</span> · <span class="num">${f1(value[n].pct)}%</span> of cells` : 'Not measured'),
    });
    const table = el('table', { class: 'hx-table' },
      el('tr', {}, el('th', { text: LEVEL_LABEL[level] }), el('th', { text: 'Mean expression' }), el('th', { class: 'r', text: 'Cells expressing' })),
      ranked.slice(0, 12).map((d) => skyFollow(el('tr', { class: 'row', onclick: () => openLevel(level, d.n) },
        el('td', {}, dotSpan(linVar(linOf[level][d.n])), short(d.n), level === 'L1' ? null : el('span', { class: 'lin', text: `  ${linLabel(linOf[level][d.n])}` })),
        el('td', { class: 'num' }, f2(d.mean), el('span', { class: 'bar', style: `width:${Math.round(64 * d.mean / (vmax || 1))}px;background:${hex(ramp(d.mean / (vmax || 1)))}` })),
        el('td', { class: 'r num', text: `${f1(d.pct)}%` })), skyBox, d.n)));
    view.append(panel(`UMAP coloured by the mean expression of each ${unit}`, null,
      el('div', { class: 'hx-cols wide-right' },
        el('div', {}, skyBox, el('div', { class: 'hx-scale' }, el('span', { class: 'num', text: '0' }), el('i', { style: `background:linear-gradient(90deg, ${rampStops(ramp)})` }),
          el('span', { class: 'num', text: f2(vmax) }), `mean of the ${unit}, log1p(CP10K)`)),
        el('div', {}, table))));

    view.append(panel('Change with site, treatment and genotype', null,
      deGrid(rec), el('div', { class: 'hx-legend' },
        el('span', {}, mark(12, el('circle', { cx: 6, cy: 6, r: 5, fill: 'var(--ink-3)' })), 'FDR < 0.05 in limma and edgeR'),
        el('span', {}, mark(12, el('circle', { cx: 6, cy: 6, r: 4.3, fill: 'none', stroke: 'var(--ink-3)', 'stroke-width': 1.5 })), 'not significant'),
        el('span', {}, mark(12, el('circle', { cx: 6, cy: 6, r: 4.3, fill: 'none', stroke: 'var(--ink-3)', 'stroke-width': 1.5, 'stroke-dasharray': '2 2' })), 'gene not typical of the lineage (possible ambient RNA)'),
        el('span', { text: 'no point: not tested' }))));
  }

  function stripChart(rec, level) {
    const names = P.order[level], v = rec.lv[level], W = width(), H = 330, m = { l: 52, r: 14, t: 22, b: 92 };
    const ymaxRaw = Math.max(0.05, ...Array.from(v.mean).filter(isFinite)), step = niceStep(ymaxRaw), ymax = Math.ceil(ymaxRaw / step) * step;
    const groups = [];
    names.forEach((n) => { const g = linOf[level][n]; if (!groups.length || groups.at(-1).g !== g) groups.push({ g, items: [] }); groups.at(-1).items.push(n); });
    const gap = level === 'L1' ? 0 : 12, slot = (W - m.l - m.r - gap * (groups.length - 1)) / names.length;
    const y = (val) => H - m.b - (val / ymax) * (H - m.t - m.b), y0 = y(0);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': `Expression of ${GENES.sym[rec.i]} by ${LEVEL_LABEL[level].toLowerCase()}` });
    for (let t = 0; t <= ymax + 1e-9; t += step) {
      svg.append(el('line', { class: t === 0 ? 'axis' : 'gridline', x1: m.l, x2: W - m.r, y1: y(t), y2: y(t) }),
        el('text', { class: 'n', x: m.l - 8, y: y(t) + 4, 'text-anchor': 'end', text: step < 0.1 ? t.toFixed(2) : step < 1 ? t.toFixed(1) : t }));
    }
    svg.append(el('text', { x: 14, y: (H - m.b + m.t) / 2, transform: `rotate(-90 14 ${(H - m.b + m.t) / 2})`, 'text-anchor': 'middle', text: 'Mean expression, log1p(CP10K)' }));
    let x = m.l, k = 0;
    const stems = el('g', { 'pointer-events': 'none' }), dots = el('g'), labels = el('g'), pts = [];
    groups.forEach((gr, gi) => {
      const w = slot * gr.items.length, cx = x + w / 2;
      if (level !== 'L1' && gi % 2 === 0) svg.append(el('rect', { class: 'band', x: x - gap / 2, y: m.t - 8, width: w + gap, height: H - m.b - m.t + 8 }));
      svg.append(el('text', { class: 'link', x: cx + 4, y: H - m.b + 16, transform: `rotate(-38 ${cx + 4} ${H - m.b + 16})`, 'text-anchor': 'end', text: linLabel(gr.g), onclick: () => go('lineage', gr.g) }));
      gr.items.forEach((n, j) => {
        const px = x + slot * (j + 0.5), mean = v.mean[k], pct = v.pct[k], ok = isFinite(mean);
        pts.push({ n, g: gr.g, px, py: ok ? y(mean) : y0 - 4, rr: ok ? 2 + 7.5 * Math.sqrt(pct / 100) : 4, mean: ok ? mean : -1, ok,
          html: `<b>${short(n)}</b>${linLabel(gr.g)}<br>` + (ok ? `Mean <span class="num">${f2(mean)}</span> · <span class="num">${f1(pct)}%</span> of cells` : 'Not measured in the studies that contribute these cells') });
        k++;
      });
      x += w + gap;
    });

    /* The value shown belongs to the mark under the pointer. Each dot and each label answers for itself; over empty space the
       nearest dot or stem within 22 px answers, and a ring marks it. */
    const ring = el('circle', { class: 'hx-ring', r: 0, fill: 'none', 'pointer-events': 'none' });
    let active = null;
    const show = (p, e) => { active = p; ring.setAttribute('cx', p.px); ring.setAttribute('cy', p.py); ring.setAttribute('r', p.rr + 3.5); tipShow(e, p.html); };
    const hide = () => { active = null; ring.setAttribute('r', 0); tipHide(); };
    const own = (node, p) => { node.addEventListener('pointermove', (e) => show(p, e)); node.addEventListener('pointerleave', hide); node.addEventListener('click', () => openLevel(level, p.n)); };
    const plot = el('rect', { x: m.l, y: 0, width: W - m.l - m.r, height: y0 + 6, fill: 'transparent' });
    plot.addEventListener('pointermove', (e) => {
      const b = svg.getBoundingClientRect(), sx = (e.clientX - b.left) * W / b.width, sy = (e.clientY - b.top) * H / b.height;
      let best = null, bd = 22;
      for (const p of pts) {
        const dx = Math.abs(sx - p.px), dDot = Math.hypot(dx, sy - p.py) - p.rr, dStem = p.ok && sy > p.py && sy <= y0 + 6 ? dx : Infinity, d = Math.min(dDot, dStem);
        if (d < bd) { bd = d; best = p; }
      }
      if (best) show(best, e); else hide();
      plot.style.cursor = best ? 'pointer' : 'default';
    });
    plot.addEventListener('pointerleave', hide);
    plot.addEventListener('click', () => { if (active) openLevel(level, active.n); });

    [...pts].sort((a, b) => b.rr - a.rr).forEach((p) => {          // larger dots first, so that a small dot is never covered
      const col = linVar(p.g);
      let mark;
      if (p.ok) {
        stems.append(el('line', { x1: p.px, x2: p.px, y1: y0, y2: p.py, stroke: col, 'stroke-width': 1.2, 'stroke-opacity': 0.5 }));
        mark = el('circle', { class: 'hit' + (p.mean / ymax > 0.45 ? ' glow' : ''), cx: p.px, cy: p.py, r: p.rr, fill: col, 'fill-opacity': 0.92, color: col });
      } else {
        mark = el('g', { class: 'hit' }, el('rect', { x: p.px - 5, y: p.py - 5, width: 10, height: 10, fill: 'transparent' }), el('path', { d: `M${p.px - 3} ${p.py - 3}l6 6m0-6-6 6`, stroke: 'var(--ink-4)', 'stroke-width': 1.2, fill: 'none' }));
      }
      own(mark, p);
      dots.append(mark);
    });
    const placed = [];
    [...pts].sort((a, b) => b.mean - a.mean).slice(0, 6).forEach((p) => {
      if (placed.length >= 3 || p.mean < 0.25 * ymaxRaw) return;
      const right = p.px < W * 0.72, tx = p.px + (right ? p.rr + 5 : -p.rr - 5), ty = Math.max(12, p.py - 4);
      if (placed.some((q) => Math.abs(q.ty - ty) < 15 && Math.abs(q.tx - tx) < 210)) return;
      placed.push({ tx, ty });
      const label = el('text', { class: 'strong link', x: tx, y: ty, 'text-anchor': right ? 'start' : 'end', text: short(p.n) });
      own(label, p);
      labels.append(label);
    });
    svg.append(plot, stems, dots, labels, ring);
    return svg;
  }

  function deGrid(rec) {
    /* One row per lineage and one column per contrast, so every test has a place of its own. */
    if (!rec.de.some(Boolean)) return el('p', { class: 'hx-empty', text: 'This gene was not tested: it did not pass the expression filter in any lineage.' });
    const keys = Object.keys(P.contrasts), tested = new Set(P.record.de.tests.map((t) => t.lineage)), lins = P.lineages.filter((l) => tested.has(l.name));
    const W = Math.max(940, width()), labW = 128, gap = 18, pad = 12, pw = (W - labW - gap * (keys.length - 1)) / keys.length;
    const top = 44, rh = 26, bottom = top + lins.length * rh, H = bottom + 44;
    let ext = 1;
    rec.de.forEach((d) => { if (d) ext = Math.max(ext, Math.abs(d.lfc)); });
    const step = niceStep(ext, 2);
    ext = Math.ceil(ext / step - 1e-9) * step;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': `Differential expression of ${GENES.sym[rec.i]} by lineage and contrast` });
    lins.forEach((l, i) => {
      const y = top + i * rh;
      if (i % 2 === 0) svg.append(el('rect', { class: 'band', x: 0, y, width: W, height: rh }));
      svg.append(el('circle', { cx: 8, cy: y + rh / 2, r: 4, fill: linVar(l.name) }), el('text', { class: 'strong link', x: 20, y: y + rh / 2 + 4, text: l.label, onclick: () => go('lineage', l.name) }));
    });
    svg.append(el('line', { class: 'axis', x1: 0, x2: W, y1: top, y2: top }), el('line', { class: 'axis', x1: 0, x2: W, y1: bottom, y2: bottom }),
      el('text', { x: labW - 14, y: bottom + 16, 'text-anchor': 'end', text: 'log₂ fold change' }));
    keys.forEach((key, k) => {
      const c = P.contrasts[key], x0 = labW + k * (pw + gap), X = (val) => x0 + pad + ((val + ext) / (2 * ext)) * (pw - 2 * pad);
      c.lines.forEach((line, j) => svg.append(el('text', { class: 'strong', x: x0 + pw / 2, y: 14 + j * 16, 'text-anchor': 'middle', text: line })));
      for (let t = -ext; t <= ext + 1e-9; t += step) {
        const tt = Math.abs(t) < 1e-9 ? 0 : t, edge = Math.abs(Math.abs(tt) - ext) < 1e-9;
        svg.append(el('line', { class: tt === 0 ? 'zero' : 'gridline', x1: X(tt), x2: X(tt), y1: top, y2: bottom }));
        if (tt === 0 || edge) svg.append(el('text', { class: 'n', x: X(tt), y: bottom + 16, 'text-anchor': 'middle', text: (tt > 0 ? '+' : '') + tt }));
      }
      svg.append(el('text', { x: x0 + 2, y: bottom + 36, text: `← ${c.left}` }), el('text', { x: x0 + pw - 2, y: bottom + 36, 'text-anchor': 'end', text: `${c.right} →` }));
      lins.forEach((l, i) => {
        const d = rec.de.find((q) => q && q.contrast === key && q.lineage === l.name), cy = top + i * rh + rh / 2, col = linVar(l.name);
        if (!d) return;
        
        const hit = el('rect', { class: 'hit', x: x0, y: cy - rh / 2, width: pw, height: rh, fill: 'transparent', onclick: () => go('lineage', l.name) });
        tipOn(hit, `<b>${l.label} · ${c.label}</b>log₂ fold change <span class="num">${signed(d.lfc)}</span> · FDR <span class="num">${pText(d.fdr)}</span><br>${d.sig ? 'Significant in limma and edgeR' : 'Not significant'} · ${d.n1} and ${d.n2} pseudobulk samples${d.foreign ? '<br>Gene not typical of this lineage' : ''}`);
        svg.append(el('line', { x1: X(0), x2: X(d.lfc), y1: cy, y2: cy, stroke: col, 'stroke-width': 1.6, 'stroke-opacity': 0.55 }),
          el('circle', { cx: X(d.lfc), cy, r: d.foreign ? 4.6 : 5.2, fill: d.sig ? col : 'var(--ground)', stroke: col, 'stroke-width': 1.7, 'stroke-dasharray': d.foreign ? '2 2' : null }), hit);
      });
    });
    return el('div', { class: 'hx-scroll' }, svg);
  }

  function rowsChart(rows, opt) {
    /* Rows with one point each on a shared symmetric axis. rows: {label, sub, lower, higher, right, onclick, none, points:[{x, lo, hi, fill, colour, tip, r, onclick}]} */
    const W = width(), labW = Math.min(300, W * 0.3), rightW = opt.rightW || 0, x0 = labW + 14, x1 = W - rightW - 14, rh = opt.rowH || 58, top = 6;
    const H = top + rows.length * rh + 44;
    let ext = opt.min || 1;
    rows.forEach((r) => r.points.forEach((p) => { ext = Math.max(ext, Math.abs(p.x), Math.abs(p.lo ?? 0), Math.abs(p.hi ?? 0)); }));
    const step = niceStep(ext, 3);
    ext = Math.ceil(ext / step - 1e-9) * step;
    const X = (val) => x0 + ((val + ext) / (2 * ext)) * (x1 - x0);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': opt.label });
    rows.forEach((r, i) => { if (i % 2 === 0) svg.append(el('rect', { class: 'band', x: 0, y: top + i * rh, width: W, height: rh })); });
    for (let t = -ext; t <= ext + 1e-9; t += step) {
      const tt = Math.abs(t) < 1e-9 ? 0 : t;
      svg.append(el('line', { class: tt === 0 ? 'zero' : 'gridline', x1: X(tt), x2: X(tt), y1: top, y2: top + rows.length * rh }),
        el('text', { class: 'n', x: X(tt), y: top + rows.length * rh + 18, 'text-anchor': 'middle', text: (tt > 0 ? '+' : '') + (step < 1 ? tt.toFixed(1) : tt) }));
    }
    svg.append(el('text', { x: (x0 + x1) / 2, y: H - 6, 'text-anchor': 'middle', text: opt.axis }));
    rows.forEach((r, i) => {
      const yc = top + i * rh + rh / 2, cy = r.lower ? yc - 7 : yc;
      svg.append(el('text', { class: 'strong' + (r.onclick ? ' link' : ''), x: 10, y: yc - (r.sub ? 4 : -4), text: r.label, onclick: r.onclick }));
      if (r.sub) svg.append(el('text', { x: 10, y: yc + 13, text: r.sub }));
      if (r.lower) svg.append(el('text', { x: x0 + 2, y: top + (i + 1) * rh - 6, text: `← ${r.lower}` }), el('text', { x: x1 - 2, y: top + (i + 1) * rh - 6, 'text-anchor': 'end', text: `${r.higher} →` }));
      if (r.right) svg.append(el('text', { class: 'n', x: W - 8, y: yc + 4, 'text-anchor': 'end', text: r.right }));
      if (!r.points.length) svg.append(el('text', { x: X(0) + 10, y: yc - 4, text: r.none || 'not tested' }));
      r.points.forEach((p) => {
        const col = p.colour || 'var(--ink-2)';
        if (p.lo != null) svg.append(el('line', { x1: X(p.lo), x2: X(p.hi), y1: cy, y2: cy, stroke: col, 'stroke-width': 1.6 }));
        const c = el('circle', { class: p.onclick ? 'hit' : null, cx: X(p.x), cy, r: p.r || 5.5, fill: p.fill ? col : 'var(--ground)', stroke: col, 'stroke-width': 1.7, onclick: p.onclick });
        if (p.tip) tipOn(c, p.tip);
        svg.append(c);
      });
    });
    return svg;
  }

  // ------------------------------------------------------------------ cell-type, lineage and program panels
  function dumbbell(rows, colour, selfLabel, otherLabel, panelName) {
    const W = Math.min(520, (width() - 48) / 2), g0 = 4, x0 = 96, x1 = W - 64, rh = 25, top = 26, H = top + rows.length * rh + 6;
    const X = (p) => x0 + (p / 100) * (x1 - x0);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': panelName });
    [0, 50, 100].forEach((t) => svg.append(el('line', { class: 'gridline', x1: X(t), x2: X(t), y1: top - 4, y2: H - 4 }), el('text', { class: 'n', x: X(t), y: 12, 'text-anchor': 'middle', text: `${t}%` })));
    svg.append(el('text', { class: 'n', x: W - 2, y: 12, 'text-anchor': 'end', text: 'log₂ FC' }));
    rows.forEach(([gene, self, other, lfc], i) => {
      const y = top + i * rh + rh / 2, known = geneIndex(gene) != null;
      if (i % 2 === 0) svg.append(el('rect', { class: 'band', x: 0, y: y - rh / 2, width: W, height: rh }));
      const label = el('text', { class: 'strong' + (known ? ' link' : ''), x: g0, y: y + 4, 'font-style': 'italic', text: gene, onclick: known ? () => go('gene', gene) : null });
      const dotS = el('circle', { cx: X(self), cy: y, r: 5, fill: colour }), dotO = el('circle', { cx: X(other), cy: y, r: 4, fill: 'var(--ground)', stroke: 'var(--ink-3)', 'stroke-width': 1.5 });
      const hit = el('rect', { x: x0 - 8, y: y - rh / 2, width: x1 - x0 + 16, height: rh, fill: 'transparent' });
      tipOn(hit, `<b><i>${gene}</i></b>${selfLabel}: <span class="num">${f1(self)}%</span> of cells<br>${otherLabel}: <span class="num">${f1(other)}%</span>`);
      svg.append(label, el('line', { x1: X(self), x2: X(other), y1: y, y2: y, stroke: 'var(--ink-4)', 'stroke-width': 1.2 }), dotO, dotS, hit,
        el('text', { class: 'n', x: W - 2, y: y + 4, 'text-anchor': 'end', text: signed(lfc, f1) }));
      
    });
    return svg;
  }

  async function heatmap(genes, cols, focus, panelName) {
    const idx = genes.map(geneIndex).filter((i) => i != null).slice(0, 14);
    if (idx.length < 2 || cols.length < 2) return null;
    const recs = await Promise.all(idx.map(record)), ck = cols.map((c) => P.order.L2.indexOf(c));
    const s = Math.max(15, Math.min(22, Math.floor((width() - 150) / cols.length))), labW = 96, headH = 140, W = labW + cols.length * s + 220, H = headH + recs.length * s + 8;
    const c0 = rgb(css('--heat-0')), c1 = rgb(css('--heat-1')), c2 = rgb(css('--heat-2'));
    const ramp = (t) => hex(t < 0.6 ? mix(c0, c1, t / 0.6) : mix(c1, c2, (t - 0.6) / 0.4));
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': panelName });
    cols.forEach((c, j) => {
      const x = labW + j * s + s / 2;
      svg.append(el('text', { class: (c === focus ? 'strong ' : '') + 'link', x, y: headH - 8, transform: `rotate(-42 ${x} ${headH - 8})`, text: short(c), onclick: () => go('type', c) }));
    });
    recs.forEach((r, i) => {
      const vals = ck.map((k) => r.lv.L2.mean[k]), mx = Math.max(1e-6, ...vals.filter(isFinite)), y = headH + i * s, sym = GENES.sym[r.i];
      svg.append(el('text', { class: 'strong link', x: labW - 8, y: y + s / 2 + 4, 'text-anchor': 'end', 'font-style': 'italic', text: sym, onclick: () => go('gene', geneKey(r.i)) }));
      vals.forEach((val, j) => {
        const cell = el('rect', { x: labW + j * s, y, width: s, height: s, fill: isFinite(val) ? ramp(val / mx) : 'none', stroke: 'var(--hair-2)', 'stroke-width': 0.6 });
        tipOn(cell, `<b><i>${sym}</i> in ${short(cols[j])}</b>` + (isFinite(val) ? `Mean <span class="num">${f2(val)}</span> · <span class="num">${f1(r.lv.L2.pct[ck[j]])}%</span> of cells` : 'Not measured'));
        svg.append(cell);
        
      });
    });
    const fj = cols.indexOf(focus);
    if (fj >= 0) svg.append(el('rect', { x: labW + fj * s, y: headH, width: s, height: recs.length * s, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.4, 'pointer-events': 'none' }));
    const scale = el('div', { class: 'hx-scale' }, 'Low', el('i', { style: `background:linear-gradient(90deg, ${ramp(0)}, ${ramp(0.3)}, ${ramp(0.6)}, ${ramp(0.8)}, ${ramp(1)})` }), 'Highest in the lineage (each gene scaled to its own maximum)');
    return el('div', {}, svg, scale);
  }

  function abundance(category, comps, basis, panelName) {
    const rows = Object.entries(P.contrasts).map(([key, c]) => {
      const a = P.abundance.find((r) => r[0] === key && r[2] === category && comps.includes(r[1]));
      if (!a) return { label: c.label, points: [], none: 'not tested' };
      const [, , , n1, n2, coef, se, fdr, up, design] = a;
      
      return { label: c.label, sub: design === 'paired' ? `${n1} patients, paired` : `${n1} and ${n2} patients`, lower: c.lower.replace('higher', 'more'), higher: c.higher.replace('higher', 'more'),
        right: `FDR ${pText(fdr)}`,
        points: [{ x: coef, lo: coef - se, hi: coef + se, fill: fdr < 0.05, colour: fdr < 0.05 ? 'var(--rust)' : 'var(--ink-3)', r: 6,
          tip: `<b>${c.label}</b>Coefficient <span class="num">${signed(coef)}</span> ± <span class="num">${f2(se)}</span> (s.e.)<br>FDR <span class="num">${pText(fdr)}</span>` + (up != null ? `<br>Higher in <span class="num">${Math.round(up * 100)}%</span> of patients` : '') }] };
    });
    if (!rows.some((r) => r.points.length)) return el('p', { class: 'hx-empty', text: 'No abundance contrast was tested for this group.' });
    return rowsChart(rows, { label: panelName, axis: `Change in the share of ${basis}, centred log-ratio (point ± s.e.)`, min: 1, rightW: 110, rowH: 62 });
  }

  function forest(featureKey, endpoint, panelName) {
    const O = P.outcome, feat = featByKey[featureKey];
    const rows = O.per_cohort.filter((r) => r[0] === endpoint && r[1] === featureKey).sort((a, b) => b[3] - a[3] || b[8] - a[8]);
    const meta = O.meta.find((r) => r[0] === endpoint && r[1] === featureKey);
    if (!rows.length) return el('p', { class: 'hx-empty', text: 'No cohort has this endpoint for this feature.' });
    const W = Math.min(width(), 980), cA = 8, cN = 300, x0 = 330, x1 = W - 178, rh = 24, top = 28, H = top + (rows.length + (meta ? 2 : 0)) * rh + 46;
    const lo = Math.log(0.5), hi = Math.log(2), X = (hr) => x0 + ((Math.max(lo, Math.min(hi, Math.log(hr))) - lo) / (hi - lo)) * (x1 - x0);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': panelName });
    svg.append(el('text', { x: cA, y: 12, text: 'Cohort' }), el('text', { x: cN, y: 12, 'text-anchor': 'end', text: 'Patients (events)' }), el('text', { x: W - 4, y: 12, 'text-anchor': 'end', text: 'Hazard ratio per SD (95% CI)' }));
    [0.5, 0.75, 1, 1.5, 2].forEach((t) => svg.append(el('line', { class: t === 1 ? 'zero' : 'gridline', x1: X(t), x2: X(t), y1: top - 6, y2: H - 42 }), el('text', { class: 'n', x: X(t), y: H - 26, 'text-anchor': 'middle', text: t })));
    svg.append(el('text', { x: x0, y: H - 6, text: '← longer survival with more' }), el('text', { x: x1, y: H - 6, 'text-anchor': 'end', text: 'shorter survival with more →' }));
    const line = (y, hr, l, h, pooled, inPool) => {
      const col = pooled ? 'var(--rust)' : 'var(--ink-2)';
      svg.append(el('line', { x1: X(l), x2: X(h), y1: y, y2: y, stroke: col, 'stroke-width': pooled ? 2 : 1.4 }));
      svg.append(pooled ? el('polygon', { points: `${X(hr) - 7},${y} ${X(hr)},${y - 6} ${X(hr) + 7},${y} ${X(hr)},${y + 6}`, fill: col })
        : el('rect', { x: X(hr) - 4, y: y - 4, width: 8, height: 8, fill: inPool ? col : 'var(--ground)', stroke: col, 'stroke-width': 1.4 }));
      svg.append(el('text', { class: 'n' + (pooled ? ' strong' : ''), x: W - 4, y: y + 4, 'text-anchor': 'end', text: `${f2(hr)} (${f2(l)} to ${f2(h)})` }));
    };
    rows.forEach((r, i) => {
      const [, , cohort, inPool, hr, l, h, p, n, ev] = r, y = top + i * rh + rh / 2, info = O.cohorts[cohort] || {};
      if (i % 2 === 0) svg.append(el('rect', { class: 'band', x: 0, y: y - rh / 2, width: W, height: rh }));
      const name = cohort.replace(/^cOD_/, '').replace('_dedup', ', deduplicated').replace(/_/g, ' ');
      const t = el('text', { class: 'strong', x: cA, y: y + 4, text: name });
      tipOn(t, `<b>${name}</b>${info.citation || ''}<br>${(info.platform || '').replace(/_/g, ' ')}${inPool ? '' : '<br>Not in the pooled estimate (overlaps another cohort)'}<br>P = <span class="num">${pText(p)}</span>`);
      svg.append(t, el('text', { class: 'n', x: cN, y: y + 4, 'text-anchor': 'end', text: `${nf(n)} (${nf(ev)})` }));
      line(y, hr, l, h, false, inPool);
      
    });
    if (meta) {
      const [, , k, n, ev, hr, l, h, p, fdr, i2] = meta, y = top + (rows.length + 1) * rh;
      svg.append(el('line', { class: 'axis', x1: 0, x2: W, y1: y - rh * 0.75, y2: y - rh * 0.75 }),
        el('text', { class: 'strong', x: cA, y: y + 4, text: `Pooled, random effects (${k} cohorts)` }), el('text', { class: 'n', x: cN, y: y + 4, 'text-anchor': 'end', text: `${nf(n)} (${nf(ev)})` }),
        el('text', { x: cA, y: y + 21, text: `P = ${pText(p)} · FDR ${pText(fdr)} · I² = ${Math.round(i2)}%` }));
      line(y, hr, l, h, true, true);
      
    }
    return svg;
  }
  function outcomePanel(featureKey, r, feature) {
    const name = 'Survival in bulk tumour cohorts';
    if (!featureKey || !featByKey[featureKey]) return panel(name, null, el('p', { class: 'hx-empty', text: 'No bulk estimate for this group.' }));
    const ep = P.outcome.endpoints[r.q.get('endpoint')] ? r.q.get('endpoint') : 'OS_stage_adj', f = featByKey[featureKey];
    return panel(name, feature || null,
      el('div', { class: 'hx-ctrl' }, seg([['OS_stage_adj', 'Overall survival'], ['OS_rd_adj', 'Overall, adjusted for residual disease'], ['PFS_stage_adj', 'Progression-free'], ['PFS_rd_adj', 'Progression-free, adjusted for residual disease']], ep, (x) => setOpt('endpoint', x))),
      el('div', { style: 'margin-top:14px' }, forest(featureKey, ep, `${name}: ${f.label}, ${P.outcome.endpoints[ep]}`)),
      el('div', { class: 'hx-legend' }, el('span', {}, mark(12, el('rect', { x: 2, y: 2, width: 8, height: 8, fill: 'var(--ink-2)' })), 'cohort in the pooled estimate'),
        el('span', {}, mark(12, el('rect', { x: 2, y: 2, width: 8, height: 8, fill: 'none', stroke: 'var(--ink-2)', 'stroke-width': 1.4 })), 'overlapping cohort, not pooled'),
        el('span', {}, mark(16, el('polygon', { points: '1,6 8,1 15,6 8,11', fill: 'var(--rust)' })), 'pooled estimate, random effects'),
        el('span', { text: 'adjusted for age, stratified by stage' })));
  }
  const TIER = { TierA: 'cell-type proportion', TierB: 'state score within its lineage', TierC: 'malignant-cell program score' };
  const bulkFeature = (f) => `Bulk estimate: ${f.label}, ${TIER[f.tier]}`;

  async function typeView(view, r) {
    const t = typeByName[r.id];
    if (!t) { view.append(head('Cell type not found')); return; }
    const L = P.lineages[linIdx[t.lineage]], lin = linNoun(t.lineage), sibs = P.types.filter((x) => x.lineage === t.lineage).map((x) => x.name);
    fileName = `hgsca_celltype_${t.name.replace(/[^A-Za-z0-9]+/g, '_').replace(/_$/, '')}`;
    view.append(head(short(t.name),
      ['Cell type in ', el('button', { type: 'button', text: midSentence(L.long), onclick: () => go('lineage', t.lineage) }), ' · ',
        el('b', { text: nf(t.n_cells) }), ' cells from ', el('b', { text: t.n_patients }), ' patients in ', el('b', { text: t.n_studies }), ' studies · Cell Ontology: ',
        el('a', { href: `https://www.ebi.ac.uk/ols4/search?q=${encodeURIComponent(t.cl)}`, target: '_blank', rel: 'noopener', text: `${t.cl_label} (${t.cl})` })]));

    view.append(panel('Marker genes', t.largest_state ? `Statistics of the largest of its ${t.n_states} states.` : null,
      el('div', { class: 'hx-cols' },
        el('div', {}, el('p', { class: 'hx-kind', text: 'Against all other cells in the atlas' }), dumbbell(t.markers, linVar(t.lineage), 'this cell type', 'all other cells', 'Markers against all other cells')),
        el('div', {}, el('p', { class: 'hx-kind', text: `Against other ${lin}: higher, then lower` }), dumbbell([...t.sib_up, ...t.sib_down], linVar(t.lineage), 'this cell type', `other ${lin}`, 'Markers against other cell types of the lineage'))),
      el('div', { class: 'hx-legend' }, el('span', { text: 'Share of cells with at least one count:' }),
        el('span', {}, mark(12, el('circle', { cx: 6, cy: 6, r: 5, fill: linVar(t.lineage) })), 'this cell type'),
        el('span', {}, mark(12, el('circle', { cx: 6, cy: 6, r: 4, fill: 'none', stroke: 'var(--ink-3)', 'stroke-width': 1.5 })), 'comparison group'))));

    const hm = await heatmap([...new Set([...t.sib_up.map((m) => m[0]), ...t.markers.map((m) => m[0])])], sibs, t.name, `Marker expression across ${lin}`);
    const dim = rgb(css('--dim'));
    const skyBox = skyPanel({
      colourOf: (k, x) => (x.name === t.name ? [...rgb(L[theme]), 1] : P.lineages[x.lineage].name === t.lineage ? [...mix(dim, rgb(L[theme]), 0.3), 0.5] : [...dim, 0.3]),
      labels: [{ text: short(t.name), group: t.name, x: SKY.types[skyType[t.name]].x, y: SKY.types[skyType[t.name]].y - 0.05, top: true }],
      groupOf: (k, x) => (typeByName[x.name] && typeByName[x.name].lineage === t.lineage ? x.name : null), onpick: (n) => go('type', n), tip: typeTip });
    view.append(panel(`Position among ${lin}`, null,
      el('div', { class: 'hx-cols wide-right' }, el('div', {}, skyBox), el('div', {}, hm || el('p', { class: 'hx-empty', text: 'This lineage has one cell type.' })))));

    const site = el('table', { class: 'hx-table', style: 'max-width:40rem;margin-top:18px' },
      el('tr', {}, el('th', { text: 'Sampling site' }), el('th', { class: 'r', text: 'Cells of this type' }), el('th', { class: 'r', text: `Share of ${lin} at the site, relative to its share overall` })),
      P.sites.map((k) => { const [n, enr] = t.site[k];
        return el('tr', {}, el('td', { text: SITE[k][1] }), el('td', { class: 'r num', text: nf(n) }),
          el('td', { class: 'r num', text: enr == null ? '–' : ratio(enr), title: enr == null ? `Fewer than 2,000 ${lin} were sampled at this site` : null })); }));
    view.append(panel('Abundance by site, treatment and genotype', null, abundance(t.name, [`L2_within_${t.lineage}`], lin, 'Abundance contrasts'), el('div', { class: 'hx-legend' }, SIG_LEGEND()), site));

    const fk = t.feature_b || t.feature_a, f = featByKey[fk];
    view.append(outcomePanel(fk, r, f ? bulkFeature(f) + (t.feature_b ? '' : '. This cell type is not estimated on its own.') : null));
    if (Object.keys(t.crosswalk).length) view.append(panel('Most common author label in source studies', null,
      el('p', { class: 'hx-facts', text: Object.entries(t.crosswalk).map(([k, v]) => `${k}: ${v}`).join(' · ') })));
  }

  async function lineageView(view, r) {
    const L = P.lineages[linIdx[r.id]];
    if (!L) { view.append(head('Lineage not found')); return; }
    const types = P.types.filter((t) => t.lineage === L.name);
    fileName = `hgsca_lineage_${L.name.replace(/[^A-Za-z0-9]+/g, '_')}`;
    view.append(head(L.long, ['Lineage · ', el('b', { text: nf(L.n_cells) }), ' cells · ', el('b', { text: types.length }), ` cell type${types.length > 1 ? 's' : ''}`]));
    const dim = rgb(css('--dim'));
    const skyBox = skyPanel({
      colourOf: (k, x) => (P.lineages[x.lineage].name === L.name ? [...rgb(typeByName[x.name] ? typeColour(typeByName[x.name]) : L[theme]), 1] : [...dim, 0.3]),
      groupOf: (k, x) => (typeByName[x.name] && typeByName[x.name].lineage === L.name ? x.name : null), onpick: (n) => go('type', n), tip: typeTip });
    const table = el('table', { class: 'hx-table' },
      el('tr', {}, el('th', { text: 'Cell type' }), el('th', { class: 'r', text: 'Cells' }), el('th', { class: 'r', text: 'Donors' }), el('th', { text: 'Higher than in the rest of the lineage' })),
      types.map((t) => skyFollow(el('tr', { class: 'row', onclick: () => go('type', t.name) },
        el('td', {}, dotSpan(typeColour(t)), short(t.name)),
        el('td', { class: 'r num', text: nf(t.n_cells) }), el('td', { class: 'r num', text: t.n_patients }),
        el('td', {}, geneList(t.sib_up.slice(0, 3).map((m) => m[0])))), skyBox, t.name)));
    view.append(panel('Cell types', null, el('div', { class: 'hx-cols wide-right' }, el('div', {}, skyBox), el('div', {}, table))));
    const genes = [...new Set(types.flatMap((t) => t.sib_up.slice(0, 2).map((m) => m[0])))];
    const hm = await heatmap(genes.slice(0, 14), types.map((t) => t.name), null, `Marker expression across ${linNoun(L.name)}`);
    if (hm) view.append(panel('Marker expression across the lineage', null, hm));
    const comp = P.abundance.some((a) => a[2] === L.name && a[1] === 'L1_immune') ? 'immune cells' : 'non-immune cells';
    view.append(panel('Abundance by site, treatment and genotype', null, abundance(L.name, ['L1_immune', 'L1_nonimmune'], comp, 'Abundance contrasts'), el('div', { class: 'hx-legend' }, SIG_LEGEND())));
    const fk = P.lineage_feature[L.name], f = featByKey[fk];
    view.append(outcomePanel(fk, r, f ? bulkFeature(f) : null));
  }

  /* Every program view has the same five panels in the same order. Where a program was not tested, the panel says so. */
  async function programView(view, r) {
    const p = P.programs.find((x) => x.key === r.id);
    if (!p) { view.append(head('Program not found')); return; }
    fileName = `hgsca_program_${p.key}`;
    const bio = p.role === 'biological';
    const untested = () => el('p', { class: 'hx-empty', text: 'Not tested for the covariate programs (cell cycle and stress).' });
    view.append(head(progName(p),
      ['Malignant-cell program in ', el('button', { type: 'button', text: 'epithelial cells', onclick: () => go('lineage', 'Epithelial') }),
        ' · recovered in ', el('b', { text: p.n_patients }), ' patients from ', el('b', { text: p.n_studies }), ` studies · ${bio ? 'biological program' : 'covariate (cell cycle or stress)'}`,
        p.pct_dominant != null ? [' · dominant program in ', el('b', { text: `${f1(p.pct_dominant)}%` }), ' of malignant cells'] : null,
        ` · closest published program: ${p.published} (`, el('i', { text: 'r' }), ` = ${f2(p.published_r)})`]));

    view.append(panel('Program genes, in rank order', null, el('div', { class: 'hx-genes' }, p.genes.map(geneButton))));

    const an = 'Pathway and regulator activity';
    view.append(panel(an, null, activityHeat(p.key, an)));

    const tn = 'Cell types that vary with the program';
    if (bio) {
      const rows = p.tme.map(([feature, lineage, denom, n, rho, fdr]) => {
        const open = typeByName[feature] ? () => go('type', feature) : linIdx[feature] != null ? () => go('lineage', feature) : null;
        return { label: typeByName[feature] ? short(feature) : linIdx[feature] != null ? P.lineages[linIdx[feature]].long : feature, sub: `share of ${denom}, ${n} patients`, right: `FDR ${pText(fdr)}`, onclick: open,
          points: [{ x: rho, fill: fdr < 0.05, colour: linIdx[lineage] != null ? linVar(lineage) : 'var(--ink-2)', r: 6, onclick: open,
            tip: `<b>${feature}</b>ρ = <span class="num">${signed(rho)}</span> · FDR <span class="num">${pText(fdr)}</span><br>Share of ${denom}, ${n} patients` }] };
      });
      view.append(panel(tn, null, rowsChart(rows, { label: tn, axis: 'Spearman ρ across patients, program activity against cell-type share', min: 0.6, rightW: 110, rowH: 42 }), el('div', { class: 'hx-legend' }, SIG_LEGEND())));
    } else view.append(panel(tn, null, untested()));

    const cn = 'Program score by site, treatment and genotype';
    if (bio) {
      const rows = p.assoc.map(([contrast, design, n1, n2, eff, lo, hi, fdr]) => ({ label: contrast, sub: `${n1} and ${n2} · ${design.split(' (')[0]}`, right: `FDR ${pText(fdr)}`,
        points: [{ x: eff, lo, hi, fill: fdr < 0.05, colour: fdr < 0.05 ? 'var(--rust)' : 'var(--ink-3)', r: 6, tip: `<b>${contrast}</b>${design.split(' (')[0]}<br>Difference <span class="num">${signed(eff)}</span> (<span class="num">${f2(lo)}</span> to <span class="num">${f2(hi)}</span>) · FDR <span class="num">${pText(fdr)}</span>` }] }));
      view.append(panel(cn, null, rowsChart(rows, { label: cn, axis: 'Standardized difference, first group against second (95% CI)', min: 1, rightW: 110, rowH: 50 }), el('div', { class: 'hx-legend' }, SIG_LEGEND())));
    } else view.append(panel(cn, null, untested()));

    const f = featByKey[p.key];
    view.append(outcomePanel(f ? p.key : null, r, null));
  }

  // ------------------------------------------------------------------ search
  function suggestions(text) {
    const q = text.trim().toUpperCase(), out = [];
    if (!q) return out;
    let lo = 0, hi = U.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (U[mid] < q) lo = mid + 1; else hi = mid; }
    const genes = [];
    for (let i = lo; i < U.length && U[i].startsWith(q) && genes.length < 7; i++) genes.push({ group: 'Genes', label: GENES.sym[i], italic: true, note: GENES.ens[i], go: () => go('gene', geneKey(i)) });
    if (!genes.length && ensIdx.has(q)) genes.push({ group: 'Genes', label: GENES.sym[ensIdx.get(q)], italic: true, note: q, go: () => go('gene', q) });
    out.push(...genes);
    const has = (s) => s.toUpperCase().includes(q), rest = [];
    P.lineages.forEach((l) => { if (has(l.long) || has(l.name)) rest.push({ group: 'Lineages', label: l.long, note: `${nf(l.n_cells)} cells`, go: () => go('lineage', l.name) }); });
    P.types.forEach((t) => { if (has(t.name)) rest.push({ group: 'Cell types', label: short(t.name), note: linLabel(t.lineage), go: () => go('type', t.name) }); });
    P.programs.forEach((p) => { if (has(progName(p))) rest.push({ group: 'Malignant-cell programs', label: progName(p), note: '', go: () => go('program', p.key) }); });
    out.push(...rest.slice(0, 9));
    return out;
  }
  const searches = [];
  function attachSearch(input, box) {
    let items = [], sel = 0;
    const close = () => { box.hidden = true; input.setAttribute('aria-expanded', 'false'); };
    const pick = (it) => { close(); input.value = ''; input.blur(); it.go(); };
    const draw = () => {
      items = suggestions(input.value);
      sel = 0;
      if (!input.value.trim()) return close();
      box.replaceChildren();
      if (!items.length) box.append(el('h4', { text: 'No gene, cell type or program matches' }));
      let group = null;
      items.forEach((it, k) => {
        if (it.group !== group) { group = it.group; box.append(el('h4', { text: group })); }
        box.append(el('button', { type: 'button', class: 'hx-opt', role: 'option', 'aria-selected': String(k === sel), onclick: () => pick(it) }, el('span', {}, it.italic ? el('i', { text: it.label }) : it.label), el('span', { text: it.note })));
      });
      box.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    };
    input.addEventListener('input', draw);
    input.addEventListener('focus', draw);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') return close();
      if (e.key === 'Enter' && items[sel]) return pick(items[sel]);
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      sel = (sel + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % Math.max(1, items.length);
      box.querySelectorAll('.hx-opt').forEach((o, k) => { o.setAttribute('aria-selected', String(k === sel)); if (k === sel) o.scrollIntoView({ block: 'nearest' }); });
    });
    for (let k = searches.length - 1; k >= 0; k--) if (!searches[k].input.isConnected && searches[k].input !== input && searches[k].input.id !== 'q') searches.splice(k, 1);
    searches.push({ input, close });
  }
  function initSearch() {
    attachSearch($('#q'), $('#suggest'));
    document.addEventListener('click', (e) => searches.forEach((s) => { if (!s.input.parentNode || !s.input.parentNode.contains(e.target)) s.close(); }));
    addEventListener('hashchange', () => searches.forEach((s) => s.close()));
    document.addEventListener('keydown', (e) => {
      const a = document.activeElement;
      if (e.key !== '/' || (a && /^(INPUT|TEXTAREA)$/.test(a.tagName))) return;
      e.preventDefault();
      ($('#q-home') || $('#q')).focus();
    });
  }

  // ------------------------------------------------------------------ export
  /* PNG of the current view. The view is copied with the computed style of every element written out, placed in an SVG
     <foreignObject> with the page fonts embedded, and that SVG is drawn on a canvas. Controls that only make sense on screen
     are left out. */
  const SNAP_OMIT = '.hx-back, .hx-search-lg, .hx-eg, .hx-filter, .hx-count';
  const SNAP_INHERIT = new Set(('color font-family font-size font-weight font-style font-variant-numeric letter-spacing line-height text-align text-indent text-transform text-shadow '
    + 'white-space text-wrap visibility border-collapse border-spacing fill fill-opacity stroke stroke-width stroke-opacity stroke-dasharray stroke-dashoffset stroke-linecap '
    + 'stroke-linejoin text-anchor text-underline-offset').split(' '));
  const SNAP_INITIAL = { position: 'static', top: 'auto', right: 'auto', bottom: 'auto', left: 'auto', float: 'none', 'box-sizing': 'content-box', width: 'auto', height: 'auto',
    'min-width': '0px auto', 'max-width': 'none', 'min-height': '0px auto', 'margin-top': '0px', 'margin-right': '0px', 'margin-bottom': '0px', 'margin-left': '0px',
    'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px',
    'border-top-left-radius': '0px', 'border-top-right-radius': '0px', 'border-bottom-left-radius': '0px', 'border-bottom-right-radius': '0px',
    'background-color': 'rgba(0, 0, 0, 0)', 'background-image': 'none', 'text-decoration-line': 'none', 'vertical-align': 'baseline', opacity: '1', 'overflow-x': 'visible',
    'overflow-y': 'visible', 'grid-template-columns': 'none', 'column-gap': 'normal', 'row-gap': 'normal', 'align-items': 'normal', 'justify-content': 'normal', 'flex-direction': 'row',
    'flex-wrap': 'nowrap', 'flex-grow': '0', 'flex-shrink': '1', 'flex-basis': 'auto', transform: 'none', translate: 'none', 'aspect-ratio': 'auto', 'box-shadow': 'none',
    'table-layout': 'auto', filter: 'none', 'dominant-baseline': 'auto' };
  const SNAP_PROPS = ['display', ...Object.keys(SNAP_INITIAL), ...SNAP_INHERIT];
  const XHTML = 'http://www.w3.org/1999/xhtml';

  /* The @font-face rules of the page, with each font file that covers a character of `text` inlined as a data URL. */
  async function embeddedFonts(text) {
    const used = new Set(Array.from(text, (c) => c.codePointAt(0)));
    const covers = (range) => range.split(',').some((part) => {
      const m = /U\+([0-9A-F?]+)(?:-([0-9A-F]+))?/i.exec(part);
      if (!m) return false;
      const lo = parseInt(m[1].replace(/\?/g, '0'), 16), hi = parseInt(m[2] || m[1].replace(/\?/g, 'F'), 16);
      for (const c of used) if (c >= lo && c <= hi) return true;
      return false;
    });
    let cssText = '';
    for (const sheet of document.styleSheets) {
      let rules = null;
      try { rules = sheet.cssRules; } catch (e) { /* a stylesheet from another origin: read its text instead */ }
      if (rules) { for (const r of rules) if (r.constructor.name === 'CSSFontFaceRule') cssText += r.cssText.replace(/url\((["']?)(?!data:|https?:)([^"')]+)\1\)/g, (m, q, u) => `url("${new URL(u, sheet.href || location.href).href}")`) + '\n'; }
      else if (sheet.href) { try { cssText += await (await fetch(sheet.href)).text(); } catch (e) { /* offline: the image falls back to system fonts */ } }
    }
    const files = new Map(), out = [];
    for (const face of cssText.match(/@font-face\s*{[^}]*}/g) || []) {
      const family = /font-family:\s*["']?([^;"']+)/.exec(face), range = /unicode-range:\s*([^;}]+)/.exec(face), url = /url\(["']?([^"')]+)["']?\)/.exec(face);
      if (!family || !url || !/Instrument Sans|IBM Plex Sans/.test(family[1]) || (range && !covers(range[1]))) continue;
      if (!files.has(url[1])) {
        files.set(url[1], fetch(url[1]).then((r) => r.blob()).then((b) => new Promise((done) => { const fr = new FileReader(); fr.onload = () => done(fr.result); fr.readAsDataURL(b); })).catch(() => null));
      }
      const data = await files.get(url[1]);
      if (data) out.push(face.replace(/url\([^)]+\)/, `url("${data}")`));
    }
    return out.join('\n');
  }

  async function viewPNG() {
    const src = $('#view').firstElementChild, pad = 36, W = Math.ceil(src.getBoundingClientRect().width) + 2 * pad;
    const styles = new Map();
    function copy(s, parent) {                                      // a copy of s with its computed style as a class; null for what is left out
      if (s.nodeType === 3) return document.createTextNode(s.data);
      if (s.nodeType !== 1 || s.matches(SNAP_OMIT)) return null;
      const cs = getComputedStyle(s);
      if (cs.display === 'none') return null;
      const html = s.namespaceURI === XHTML, canvas = s.tagName === 'CANVAS', d = canvas ? document.createElement('img') : s.cloneNode(false);
      if (canvas) d.src = s.toDataURL();
      for (const a of ['class', 'style', 'id', 'hidden']) d.removeAttribute(a);
      const sized = !html || canvas || !s.childNodes.length || cs.aspectRatio !== 'auto' || cs.position === 'absolute';
      let text = '';
      for (const side of ['top', 'right', 'bottom', 'left']) {        // a border counts only where it has both a width and a style
        const w = cs.getPropertyValue(`border-${side}-width`), line = cs.getPropertyValue(`border-${side}-style`);
        if (w !== '0px' && line !== 'none') text += `border-${side}:${w} ${line} ${cs.getPropertyValue(`border-${side}-color`)};`;
      }
      if (cs.textDecorationLine !== 'none') text += `text-decoration-color:${cs.textDecorationColor};`;
      for (const p of SNAP_PROPS) {
        const v = cs.getPropertyValue(p);
        if (!v || (p === 'height' && !sized)) continue;
        if (SNAP_INHERIT.has(p)) { if (parent && parent.getPropertyValue(p) === v) continue; }
        else if (p in SNAP_INITIAL && SNAP_INITIAL[p].split(' ').includes(v) && !(!html && p.startsWith('overflow'))) continue;
        text += `${p}:${v};`;
      }
      if (!styles.has(text)) styles.set(text, `k${styles.size}`);
      d.setAttribute('class', styles.get(text));
      for (const c of s.childNodes) { const k = copy(c, cs); if (k) d.append(k); }
      return d;
    }
    const frame = el('div', { class: 'hx-snap', style: `display:block;box-sizing:border-box;width:${W}px;padding:${pad}px;background:${css('--ground')}` }, copy(src, null),
      el('p', { style: `display:block;margin-top:28px;padding-top:10px;border-top:1px solid ${css('--hair-2')};font:400 12px/1.4 ${css('--font-sans')};color:${css('--ink-4')}`,
        text: `High-Grade Serous Ovarian Carcinoma Atlas · Cook Lab · ${location.host}${location.pathname}${location.hash}` }));
    const rules = `@namespace h url(${XHTML});\n:where(.hx-snap) h|*{all:unset}\n` + [...styles].map(([text, k]) => `.${k}{${text}}`).join('\n');

    // Lay the copy out off screen to learn its height (it is shorter than the view by what was left out).
    const sheet = el('style', { text: rules }), host = el('div', { style: 'position:absolute;left:-99999px;top:0' }, sheet, frame);
    document.body.append(host);
    const H = Math.ceil(frame.getBoundingClientRect().height);
    host.remove();

    const fonts = await embeddedFonts(frame.textContent);
    const scale = Math.max(1, Math.min(2, Math.sqrt(36e6 / (W * H))));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W * scale)}" height="${Math.round(H * scale)}" viewBox="0 0 ${W} ${H}"><style><![CDATA[${rules.replace('\n', `\n${fonts}\n`)}]]></style>`
      + `<foreignObject x="0" y="0" width="${W}" height="${H}">${new XMLSerializer().serializeToString(frame)}</foreignObject></svg>`;
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    if (/^((?!chrome|android).)*safari/i.test(navigator.userAgent)) await new Promise((r) => setTimeout(r, 350));   // Safari decodes embedded fonts and images late
    const out = el('canvas', { width: Math.round(W * scale), height: Math.round(H * scale) });
    out.getContext('2d').drawImage(img, 0, 0, out.width, out.height);
    const blob = await new Promise((done) => out.toBlob(done, 'image/png'));
    if (!blob) throw new Error('no image');
    const a = el('a', { href: URL.createObjectURL(blob), download: `${fileName}.png` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  function initExport() {
    const btn = $('#btn-export'), menu = $('#menu-export'), label = btn.textContent;
    const toggle = (open) => { menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
    const say = (text, ms = 1800) => { btn.textContent = text; if (ms) setTimeout(() => { btn.textContent = label; }, ms); };
    btn.addEventListener('click', (e) => { e.stopPropagation(); toggle(menu.hidden); });
    document.addEventListener('click', () => toggle(false));
    menu.addEventListener('click', async (e) => {
      const act = e.target.dataset.act;
      if (act === 'pdf') print();
      if (act === 'link') navigator.clipboard?.writeText(location.href).then(() => say('Link copied'));
      if (act === 'png') {
        say('Preparing…', 0);
        try { await viewPNG(); say(label, 0); } catch (err) { console.error(err); say('Image failed', 2600); }
      }
    });
    let before = null;                                            // the report is always printed in the light theme
    addEventListener('beforeprint', () => { before = theme; if (theme !== 'light') { applyTheme('light'); route(true); } });
    addEventListener('afterprint', () => { if (before && before !== theme) { applyTheme(before); route(true); } before = null; });
  }

  // ------------------------------------------------------------------ start
  (async () => {
    await load();
    applyTheme(theme);
    initSearch();
    initExport();
    $('#btn-back').addEventListener('click', goBack);
    $('#btn-theme').addEventListener('click', () => { applyTheme(theme === 'dark' ? 'light' : 'dark', true); route(true); });
    addEventListener('hashchange', () => route());
    let rz = 0, lastW = innerWidth;                               // redraw when the width changes; a change of height alone (an on-screen keyboard) is ignored
    if (document.fonts) document.fonts.ready.then(() => skyJobs.forEach(skyLabels));      // label widths change when the web fonts arrive
    addEventListener('resize', () => { if (innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rz); rz = setTimeout(() => route(true), 180); });
    route();
  })();
})();
