(function () {
  'use strict';
  const THREE_REF = window.THREE;
  function showFallback(msg) {
    const el = document.getElementById('fallback-msg');
    const r = el && el.querySelector('.reason');
    if (r && msg) r.textContent = msg;
    if (el) el.classList.add('show');
    const c = document.getElementById('gl');
    if (c) c.style.display = 'none';
  }
  if (!THREE_REF) { showFallback('Three.js failed to load.'); return; }
  const hasWebGL = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl') || c.getContext('experimental-webgl')); } catch (e) { return false; } })();
  if (!hasWebGL) { showFallback('WebGL is not available in this browser. Open this page in Chrome/Edge/Firefox/Safari with hardware acceleration enabled.'); return; }

  const THREE = THREE_REF;
  const DEG = Math.PI / 180;
  const GOLDEN = 137.50776 * DEG;
  const clamp = THREE.MathUtils.clamp;
  const smooth = THREE.MathUtils.smoothstep;
  const lerp = THREE.MathUtils.lerp;
  const v3 = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
  // ---------- fonts (adapted from source utils/fonts.js) ----------
  async function loadFonts() {
    let manifest = [];
    try { manifest = await (await fetch('./src/fonts/manifest.json')).json(); } catch (e) { console.warn('font manifest failed', e); }
    const stacks = {};
    await Promise.all(manifest.map(async (m) => {
      const url = './src/fonts/' + m.file;
      (stacks[m.key] ||= []).push(m.family);
      try {
        const face = new FontFace(m.family, `url(${url})`, { weight: '600', style: 'normal' });
        await face.load();
        document.fonts.add(face);
      } catch (e) { console.warn('font failed', m.family, e); }
    }));
    const FALLBACK = '"Nirmala UI","Noto Sans","Segoe UI","Yu Gothic","Malgun Gothic","Microsoft YaHei","Leelawadee UI",serif';
    for (const k in stacks) {
      stacks[k] = stacks[k].sort().map((f) => `"${f}"`).join(',') + ',' + FALLBACK;
    }
    return stacks;
  }

  // ---------- text atlas (adapted from source utils/textAtlas.js) ----------
  const FONT_PX = 84;
  const CELL = 128;
  const PAD = 16;
  const ATLAS_W = 4096;
  const SIZE = { latin: 1.18, greek: 1.06, urdu: 0.78, jp: 0.95, kr: 0.95, sc: 0.95, tc: 0.95, arabic: 1.1, hebrew: 1.05 };

  function buildAtlas(phrases, stacks) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const measured = phrases.map((p) => {
      let px = FONT_PX * (SIZE[p.font] || 1);
      let m;
      for (let i = 0; i < 6; i++) {
        ctx.font = `600 ${px}px ${stacks[p.font] || 'serif'}`;
        ctx.direction = p.rtl ? 'rtl' : 'ltr';
        m = ctx.measureText(p.text);
        const ink = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
        if (ink <= CELL - PAD * 1.5) break;
        px *= (CELL - PAD * 1.5) / ink;
      }
      const inkW = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
      return { ...p, px, m, w: inkW + PAD * 2 };
    });
    let x = 0, y = 0;
    for (const e of measured) {
      if (x + e.w > ATLAS_W) { x = 0; y += CELL; }
      e.x = x; e.y = y; x += e.w;
    }
    const H = THREE.MathUtils.ceilPowerOfTwo(y + CELL);
    canvas.width = ATLAS_W;
    canvas.height = H;
    ctx.clearRect(0, 0, ATLAS_W, H);
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'alphabetic';
    const entries = measured.map((e, i) => {
      ctx.font = `600 ${e.px}px ${stacks[e.font] || 'serif'}`;
      ctx.direction = e.rtl ? 'rtl' : 'ltr';
      ctx.textAlign = 'left';
      const m = ctx.measureText(e.text);
      const left = e.x + PAD + (e.rtl ? m.actualBoundingBoxLeft : m.actualBoundingBoxLeft);
      const base = e.y + CELL / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      ctx.fillText(e.text, e.rtl ? e.x + PAD + m.actualBoundingBoxLeft : left, base);
      return { id: i, lang: e.lang, text: e.text, aspect: e.w / CELL, uv: [e.x / ATLAS_W, 1 - (e.y + CELL) / H, (e.x + e.w) / ATLAS_W, 1 - e.y / H] };
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    return { texture, entries, canvas };
  }
  // ---------- typography placement (from source utils/typographyPlacement.js) ----------
  const COMP = { STEM: 0, LEAF: 1, CENTRE: 2, PETAL: 3, SEPAL: 4 };
  function rng32(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  class Picker {
    constructor(entries, rnd) { this.entries = entries; this.rnd = rnd; this.bag = []; }
    refill() {
      const b = this.entries.slice();
      for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
      this.bag.push(...b);
    }
    next(maxAspect = Infinity) {
      if (this.bag.length < 24) this.refill();
      for (let i = 0; i < 24; i++) { if (this.bag[i].aspect <= maxAspect) return this.bag.splice(i, 1)[0]; }
      return null;
    }
  }
  const lerpColor = (stops, t) => {
    t = clamp(t, 0, 1);
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        const [t0, c0] = stops[i - 1], [t1, c1] = stops[i];
        return new THREE.Color(c0).lerp(new THREE.Color(c1), (t - t0) / (t1 - t0));
      }
    }
    return new THREE.Color(stops[stops.length - 1][1]);
  };
  const E = 1e-3;
  function layLine(ctx, { S, line, next, t0, t1, fill = 1.3, minH = 0.012, maxH = 1, gap = 0.2, hScale = () => 1, decorate }) {
    const { picker, rnd } = ctx;
    const at = (t, pose = 1) => S(...line(t), pose);
    const speed = (t) => at(t).distanceTo(at(t + E)) / E;
    const heightAt = (t) => {
      if (!next) return hScale(t);
      const P = at(t), T = at(t + E).sub(at(t - E)).normalize();
      const d = S(...next(t), 1).sub(P);
      d.addScaledVector(T, -d.dot(T));
      return Math.min(maxH, d.length() * fill * hScale(t));
    };
    let t = t0 + rnd() * 0.05 * (t1 - t0);
    let guard = 0;
    while (t < t1 && guard++ < 500) {
      const sp = speed(t);
      if (sp < 1e-5) break;
      const h = heightAt(t) * (0.84 + rnd() * 0.3);
      if (h < minH) { t += (minH * 2.5) / sp; continue; }
      const ph = picker.next(((t1 - t) * sp) / h);
      if (!ph) break;
      const len = ph.aspect * h;
      let dt = len / sp;
      dt = len / speed(t + dt / 2);
      if (t + dt > t1) break;
      pushWord(ctx, { S, line, ta: t, tb: t + dt, h, ph, decorate });
      t += dt + (gap * h) / sp;
    }
  }
  function pushWord(ctx, { S, line, ta, tb, h, ph, decorate }) {
    const tc = (ta + tb) / 2;
    const [ac, bc] = line(tc);
    const poses = [0, 1].map((pose) => {
      const Pa = S(...line(ta), pose), Pb = S(...line(tb), pose);
      const P = S(ac, bc, pose);
      const Su = S(ac + E, bc, pose).sub(S(ac - E, bc, pose)).multiplyScalar(1 / (2 * E));
      const Sv = S(ac, bc + E, pose).sub(S(ac, bc - E, pose)).multiplyScalar(1 / (2 * E));
      const T = Pb.clone().sub(Pa).normalize();
      if (!isFinite(T.x) || T.lengthSq() < 0.5) T.set(1, 0, 0);
      const N = Su.clone().cross(Sv);
      if (N.lengthSq() < 1e-14) N.set(0, 0, 1);
      N.normalize().addScaledVector(T, -N.dot(T)).normalize();
      const cx = N.dot(Pa.clone().add(Pb).multiplyScalar(0.5).sub(P));
      const qa = Sv.dot(T), qb = -Su.dot(T);
      const Wq = Su.clone().multiplyScalar(qa).addScaledVector(Sv, qb);
      let cy = 0;
      if (Wq.length() > 1e-9) {
        const s = h / 2 / Wq.length();
        const Pl = S(ac + qa * s, bc + qb * s, pose);
        const Pr = S(ac - qa * s, bc - qb * s, pose);
        cy = N.dot(Pl.add(Pr).multiplyScalar(0.5).sub(P));
      }
      return { P, T, N, cx, cy, len: Pa.distanceTo(Pb) };
    });
    const w = { pose: poses, h, ph, tc, ab: [ac, bc] };
    decorate(w);
    ctx.out.push(w);
  }
  function pack(words, rnd) {
    const n = words.length;
    const A = (k) => new Float32Array(n * k);
    const at = {
      iPos0: A(3), iPos1: A(3), iTan0: A(3), iTan1: A(3), iNrm0: A(3), iNrm1: A(3), iHinge: A(3),
      iUV: A(4), iShape: A(4), iFrom: A(4), iColor: A(4), iMeta: A(4),
    };
    words.forEach((w, i) => {
      const [p0, p1] = w.pose;
      p0.P.toArray(at.iPos0, i * 3); p1.P.toArray(at.iPos1, i * 3);
      p0.T.toArray(at.iTan0, i * 3); p1.T.toArray(at.iTan1, i * 3);
      p0.N.toArray(at.iNrm0, i * 3); p1.N.toArray(at.iNrm1, i * 3);
      w.hinge.toArray(at.iHinge, i * 3);
      at.iUV.set(w.ph.uv, i * 4);
      at.iShape.set([p1.len, w.h, p1.cx, p1.cy], i * 4);
      const a = rnd() * Math.PI * 2, el = (rnd() - 0.35) * 1.1, rad = 1.4 + rnd() * 2.8;
      at.iFrom.set([Math.cos(a) * Math.cos(el) * rad, Math.sin(el) * rad, Math.sin(a) * Math.cos(el) * rad, w.delay], i * 4);
      at.iColor.set([w.color.r, w.color.g, w.color.b, rnd()], i * 4);
      at.iMeta.set([w.comp, w.open ?? 0, w.sway ?? 0, w.aux ?? 0], i * 4);
    });
    return at;
  }
  // ---------- rose coordinates (adapted from source concept, redesigned for a rose) ----------
  const STEM = {
    P0: v3(0, 0, 0),
    P1: v3(0.55, 2.1, -0.25),
    P2: v3(-0.35, 4.2, 0.35),
    P3: v3(0.05, 5.9, 0.1),
  };

  const PAL = {
    petal: [[0, '#4a0618'], [0.18, '#8f1238'], [0.42, '#d12b5e'], [0.68, '#ef5f88'], [0.86, '#f7a8bf'], [1, '#fde0e8']],
    innerPetal: [[0, '#5a0822'], [0.35, '#a31243'], [0.7, '#dc3f72'], [1, '#f39ab4']],
    edge: [[0, '#f6a9bf'], [0.6, '#ffd1dc'], [1, '#f3d3a2']],
    centre: [[0, '#7a1233'], [0.5, '#c63a64'], [1, '#f0a0b8']],
    stem: [[0, '#103a27'], [0.5, '#2a7a50'], [1, '#66b07a']],
    leaf: [[0, '#143f2a'], [0.45, '#3f9a5d'], [1, '#b8e3bf']],
    sepal: [[0, '#1a4f34'], [1, '#8fcf9b']],
  };

  function buildRose(entries, { seed = 21, density = 1 } = {}) {
    const rnd = rng32(seed);
    const ctx = { rnd, picker: new Picker(entries, rnd), out: [] };
    const sp = (x) => x / Math.sqrt(density);

    const stemCurve = new THREE.CubicBezierCurve3(STEM.P0, STEM.P1, STEM.P2, STEM.P3);
    const headBase = STEM.P3.clone();
    const axis = STEM.P3.clone().sub(STEM.P2).normalize().lerp(v3(0, 1, 0), 0.55).normalize();
    const headQ = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), axis);
    const headM = new THREE.Matrix4().compose(headBase, headQ, v3(1, 1, 1));
    const toWorld = (p) => p.applyMatrix4(headM);
    const sway = (P) => clamp(P.y / headBase.y, 0, 1.3);

    // stem
    const SEG = 260;
    const frames = { normals: [], binormals: [] };
    {
      let Nn = v3(1, 0, 0);
      for (let i = 0; i <= SEG; i++) {
        const T = stemCurve.getTangent(i / SEG).normalize();
        Nn = Nn.clone().addScaledVector(T, -Nn.dot(T)).normalize();
        frames.normals.push(Nn);
        frames.binormals.push(T.clone().cross(Nn).normalize());
      }
    }
    const stemR = (t) => 0.065 + 0.04 * Math.pow(1 - t, 1.4) + 0.05 * Math.pow(1 - smooth(t, 0, 0.05), 2);
    const stemS = (rScale) => (t, ang) => {
      const tt = clamp(t, 0, 1);
      const C = stemCurve.getPoint(tt);
      const i = Math.round(tt * SEG);
      const r = stemR(tt) * rScale;
      return C.addScaledVector(frames.normals[i], Math.cos(ang) * r).addScaledVector(frames.binormals[i], Math.sin(ang) * r);
    };
    for (const L of [{ n: 8, r: 1, tw: 1.6, c: 1 }, { n: 6, r: 0.7, tw: -1.1, c: 0.62 }]) {
      const S = stemS(L.r);
      for (let s = 0; s < L.n; s++) {
        const a0 = (s / L.n) * Math.PI * 2 + rnd() * 0.25;
        layLine(ctx, {
          S, line: (t) => [t, a0 + L.tw * Math.PI * 2 * t],
          next: (t) => [t, a0 + (Math.PI * 2) / L.n + L.tw * Math.PI * 2 * t],
          t0: 0.004, t1: 0.995, fill: 1.25, maxH: 0.14,
          decorate: (w) => {
            const c = lerpColor(PAL.stem, w.tc + (rnd() - 0.5) * 0.18).multiplyScalar(L.c * (1 - 0.45 * smooth(w.tc, 0.85, 1)));
            Object.assign(w, { comp: COMP.STEM, color: c, delay: w.tc, hinge: w.pose[1].P.clone(), sway: sway(w.pose[1].P) });
          },
        });
      }
    }

    // leaves (reuse source-style approach)
    const leaves = [
      { t: 0.28, az: 210, L: 2.1, W: 0.58, elev: [78, 24], droop: [5, 48], fold: [1.1, 0.30], twist: 0.35 },
      { t: 0.50, az: 30, L: 1.8, W: 0.50, elev: [82, 30], droop: [5, 42], fold: [1.1, 0.28], twist: -0.35 },
    ];
    leaves.forEach((lf, li) => {
      const base = stemCurve.getPoint(lf.t);
      const D = v3(Math.cos(lf.az * DEG), 0, Math.sin(lf.az * DEG));
      base.addScaledVector(D, stemR(lf.t) * 0.8);
      const up = v3(0, 1, 0), Lt = D.clone().cross(up).normalize();
      const N = 72;
      const mid = [0, 1].map((pose) => {
        const arr = [];
        let x = 0, y = 0;
        for (let i = 0; i <= N; i++) {
          const e = (lf.elev[pose] - lf.droop[pose] * Math.pow(i / N, 1.4)) * DEG;
          arr.push([x, y, e]);
          x += (Math.cos(e) * lf.L) / N;
          y += (Math.sin(e) * lf.L) / N;
        }
        return arr;
      });
      const shape = (u) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.62))), 0.85);
      const S = (u, v, pose) => {
        const f = clamp(u, 0, 1) * N, i = Math.min(N - 1, Math.floor(f)), k = f - i;
        const A = mid[pose][i], B = mid[pose][i + 1];
        const x = A[0] + (B[0] - A[0]) * k, y = A[1] + (B[1] - A[1]) * k, e = A[2] + (B[2] - A[2]) * k;
        const nUp = D.clone().multiplyScalar(-Math.sin(e)).addScaledVector(up, Math.cos(e));
        const tw = lf.twist * u;
        const lat = Lt.clone().multiplyScalar(Math.cos(tw)).addScaledVector(nUp, Math.sin(tw));
        const nn = Lt.clone().multiplyScalar(-Math.sin(tw)).addScaledVector(nUp, Math.cos(tw));
        const w = lf.W * shape(u) * (pose === 0 ? 0.4 : 1);
        return base.clone().addScaledVector(D, x).addScaledVector(up, y).addScaledVector(lat, v * w)
          .addScaledVector(nn, lf.fold[pose] * Math.abs(v) * w * 0.8 + 0.04 * lf.W * Math.sin(u * 11 + v * 3) * v * v);
      };
      const hinge = S(0, 0, 1);
      const deco = (kind) => (w) => {
        const [u, v] = w.ab;
        const tone = kind === 'rib' ? 0.92 : kind === 'edge' ? 0.85 : 0.38 + 0.5 * Math.abs(v);
        const c = lerpColor(PAL.leaf, tone + (rnd() - 0.5) * 0.1);
        if (kind === 'rib') c.multiplyScalar(1.1);
        Object.assign(w, { comp: COMP.LEAF, color: c, hinge, sway: sway(hinge), delay: clamp(li * 0.14 + u * 0.5 + Math.abs(v) * 0.16 + rnd() * 0.08, 0, 1), open: li * 0.2 });
      };
      layLine(ctx, { S, line: (t) => [t, 0], t0: 0.02, t1: 0.97, hScale: (t) => 0.035 + 0.045 * Math.sin(Math.PI * Math.min(1, t * 1.2)), decorate: deco('rib') });
      const veins = Math.round(26 * Math.sqrt(density)), kk = 0.38, du = 0.98 / veins;
      for (const side of [-1, 1]) {
        for (let j = 0; j < veins; j++) {
          const u0 = j * du + 0.02;
          layLine(ctx, { S, line: (t) => [u0 + kk * t, side * t], next: (t) => [u0 + du + kk * t, side * t], t0: 0.07, t1: Math.min(0.93, (0.995 - u0) / kk), fill: 1.6, minH: 0.014, maxH: 0.12, decorate: deco('vein') });
        }
        layLine(ctx, { S, line: (t) => [t, side * 0.985], t0: 0.03, t1: 0.985, hScale: () => 0.045, gap: 0.12, decorate: deco('edge') });
      }
    });
    // ----- rose head -----
    // petal surface: cupped rose petal (narrow base, wide round top, curled edges)
    function petalSurface({ L, W, cup, curl, tip, twist }) {
      const N = 90;
      const prof = [];
      let x = 0, y = 0, ang = 0.35;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        ang = 0.35 + 0.55 * Math.pow(t, 0.8) - 1.15 * Math.pow(t, 2.2) * tip;
        prof.push([x, y, ang]);
        x += Math.cos(ang) * L / N;
        y += Math.sin(ang) * L / N;
      }
      const shapeW = (u) => Math.pow(Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.72)), 0.78);
      return (u, v, pose) => {
        const uu = clamp(u, 0, 1);
        const f = uu * N, i = Math.min(N - 1, Math.floor(f)), k = f - i;
        const A = prof[i], B = prof[i + 1];
        const px = A[0] + (B[0] - A[0]) * k;
        const py = A[1] + (B[1] - A[1]) * k;
        const pa = A[2] + (B[2] - A[2]) * k;
        const nUp = v3(-Math.sin(pa), Math.cos(pa), 0);
        const tan = v3(Math.cos(pa), Math.sin(pa), 0);
        const side = v3(0, 0, 1);
        const w = W * shapeW(uu) * (pose === 0 ? (0.35 + 0.25 * uu) : 1);
        const edgeCurl = curl * Math.pow(Math.abs(v), 1.8) * (0.25 + 0.75 * uu);
        const cupDip = cup * (1 - v * v) * Math.pow(uu, 0.7);
        const tipBack = tip * Math.pow(uu, 2.4) * 0.35;
        const tw = twist * uu * v;
        const p = v3(px, py, 0)
          .addScaledVector(side, v * w)
          .addScaledVector(nUp, cupDip - edgeCurl - tipBack)
          .addScaledVector(side, tw * 0.08);
        return p;
      };
    }

    function placePetal({ az, tilt, roll, rise, L, W, cup, curl, tip, twist, comp, delay, open, colorStops, edgeTint, rows, minH=0.018, maxH=0.16 }) {
      const surf = petalSurface({ L, W, cup, curl, tip, twist });
      const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, az, roll, 'YXZ'));
      const origin = headBase.clone().add(new THREE.Vector3(0, rise, 0));
      const M = new THREE.Matrix4().compose(origin, headQ.clone().multiply(rot), v3(1,1,1));
      const S = (u, v, pose) => surf(u, v, pose).applyMatrix4(M);
      const hinge = S(0, 0, 1);
      const pal = colorStops || PAL.petal;
      const rib = Math.max(2, rows || 7);
      for (let r = 0; r < rib; r++) {
        const v0 = -0.92 + (r / (rib - 1)) * 1.84;
        const v1 = -0.92 + ((r + 1) / (rib - 1)) * 1.84;
        layLine(ctx, {
          S,
          line: (t) => [t, v0],
          next: (r < rib - 1) ? (t) => [t, v1] : null,
          t0: 0.03, t1: 0.985, fill: 1.25, minH, maxH,
          decorate: (w) => {
            const [u, vv] = w.ab;
            const edge = smooth(0.72, 1.0, Math.abs(vv));
            const tipGlow = smooth(0.75, 1.0, u);
            const tone = 0.18 + 0.62 * u + (rnd() - 0.5) * 0.08 - edge * 0.05;
            const c = lerpColor(pal, tone);
            if (edgeTint) c.lerp(new THREE.Color(edgeTint), edge * 0.35 + tipGlow * 0.15);
            Object.assign(w, { comp, color: c, hinge, sway: sway(hinge), delay: delay + u * 0.18 + Math.abs(vv) * 0.05 + rnd()*0.04, open });
          }
        });
      }
      // edge contour
      for (const side of [-1, 1]) {
        layLine(ctx, {
          S, line: (t) => [t, side * 0.97], t0: 0.04, t1: 0.98, hScale: () => 0.05, gap: 0.12,
          decorate: (w) => {
            const c = lerpColor(PAL.edge, 0.35 + w.tc * 0.5);
            Object.assign(w, { comp, color: c, hinge, sway: sway(hinge), delay: delay + w.tc*0.2, open });
          }
        });
      }
    }

    // sepals
    for (let i = 0; i < 5; i++) {
      const az = i * (Math.PI * 2 / 5) + 0.2;
      placePetal({
        az, tilt: -0.15, roll: 0, rise: -0.02,
        L: 1.0, W: 0.34, cup: 0.02, curl: 0.06, tip: 0.25, twist: 0.2,
        comp: COMP.SEPAL, delay: 0.05 + i*0.02, open: 0.05 + i*0.03,
        colorStops: PAL.sepal, rows: 5, minH:0.02, maxH:0.14
      });
    }

    // outer petals (open wide)
    const outer = 10;
    for (let i = 0; i < outer; i++) {
      const a = i / outer;
      placePetal({
        az: i * GOLDEN,
        tilt: 0.55 + a * 0.15,
        roll: (rnd()-0.5)*0.2,
        rise: 0.02 + a*0.05,
        L: 1.45, W: 1.05, cup: 0.22, curl: 0.22, tip: 0.28, twist: 0.35,
        comp: COMP.PETAL, delay: 0.18 + a * 0.12, open: 0.18 + a * 0.15,
        colorStops: PAL.petal, edgeTint: '#ffd7e4', rows: 8, maxH:0.17
      });
    }
    // middle petals
    const midCount = 10;
    for (let i = 0; i < midCount; i++) {
      const a = i / midCount;
      placePetal({
        az: i * GOLDEN + 0.4,
        tilt: 0.25 + a * 0.18,
        roll: (rnd()-0.5)*0.18,
        rise: 0.08 + a*0.04,
        L: 1.15, W: 0.82, cup: 0.28, curl: 0.18, tip: 0.22, twist: 0.28,
        comp: COMP.PETAL, delay: 0.36 + a * 0.12, open: 0.42 + a * 0.14,
        colorStops: PAL.innerPetal, edgeTint: '#ffdbe7', rows: 7, maxH:0.15
      });
    }
    // inner petals (tight cup)
    const inner = 8;
    for (let i = 0; i < inner; i++) {
      const a = i / inner;
      placePetal({
        az: i * GOLDEN + 1.1,
        tilt: 0.05 + a * 0.12,
        roll: (rnd()-0.5)*0.12,
        rise: 0.12 + a*0.03,
        L: 0.82, W: 0.56, cup: 0.34, curl: 0.12, tip: 0.14, twist: 0.18,
        comp: COMP.PETAL, delay: 0.56 + a * 0.12, open: 0.68 + a * 0.12,
        colorStops: PAL.innerPetal, edgeTint: '#ffcddd', rows: 6, maxH:0.13
      });
    }

    // center spiral / bud core
    for (let i = 0; i < 70; i++) {
      const t = i / 70;
      const ang = i * GOLDEN;
      const rad = 0.05 + t * 0.22;
      const y = 0.18 - t * 0.08;
      const p = headBase.clone().add(new THREE.Vector3(Math.cos(ang)*rad, y, Math.sin(ang)*rad).applyQuaternion(headQ));
      // tiny text quads placed as center details
      const ph = ctx.picker.next(2.2);
      if (!ph) break;
      const h = 0.045 + (1-t)*0.02;
      const len = ph.aspect * h;
      const T = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang)).applyQuaternion(headQ).normalize();
      const N = new THREE.Vector3(Math.cos(ang), 0.25, Math.sin(ang)).applyQuaternion(headQ).normalize();
      const B = N.clone().cross(T).normalize();
      const P = p.clone();
      const Pa = P.clone().addScaledVector(T, -len/2);
      const Pb = P.clone().addScaledVector(T, len/2);
      const pose = { P, T, N, cx:0, cy:0, len };
      const w = { pose:[pose,pose], h, ph, tc:t, ab:[t,0], hinge:P.clone(), comp:COMP.CENTRE, color: lerpColor(PAL.centre, t), delay:0.72 + t*0.2, open:0.9, sway:sway(P) };
      ctx.out.push(w);
    }

    return { attributes: pack(ctx.out, rnd), count: ctx.out.length, headBase };
  }

  // ---------- shaders (from source shaders/wordShaders.js) ----------
  const vertex = `
  attribute vec3 iPos0, iPos1, iTan0, iTan1, iNrm0, iNrm1, iHinge;
  attribute vec4 iUV, iShape, iFrom, iColor, iMeta;
  uniform float uTime, uGrow, uAssemble, uBudScale, uBloom, uLeaf, uLeafOpen, uSway;
  uniform vec3 uB0, uB1, uB2, uB3, uHeadBase;
  varying vec2 vUv;
  varying vec4 vRect;
  varying vec3 vColor;
  varying float vVis, vFly;
  vec3 bez(float t) {
    float s = 1.0 - t;
    return s*s*s*uB0 + 3.0*s*s*t*uB1 + 3.0*s*t*t*uB2 + t*t*t*uB3;
  }
  mat3 rotZX(float az, float ax) {
    float cz = cos(az), sz = sin(az), cx = cos(ax), sx = sin(ax);
    return mat3(cz, sz, 0., -sz, cz, 0., 0., 0., 1.) * mat3(1., 0., 0., 0., cx, sx, 0., -sx, cx);
  }
  void main() {
    float comp = iMeta.x;
    float seed = iColor.w;
    vUv = uv;
    vRect = iUV;
    vec2 p = position.xy;
    float len = iShape.x, h = iShape.y;
    float local, uo;
    if (comp < 0.5) {
      local = clamp((uGrow * 1.07 - iFrom.w) / 0.07, 0.0, 1.0);
      uo = 1.0;
    } else if (comp < 1.5) {
      local = clamp((uLeaf - iFrom.w * 0.72) / 0.28, 0.0, 1.0);
      uo = smoothstep(0.0, 1.0, clamp((uLeafOpen - iMeta.y * 0.6) / 0.4, 0.0, 1.0));
    } else {
      local = clamp((uAssemble - iFrom.w * 0.94) / 0.06, 0.0, 1.0);
      uo = comp < 2.5 ? 1.0 : smoothstep(0.0, 1.0, clamp((uBloom - iMeta.y) / 0.26, 0.0, 1.0));
    }
    vec3 d0 = iPos0 - iHinge, d1 = iPos1 - iHinge;
    vec3 target = iHinge + normalize(mix(d0, d1, uo) + 1e-6) * mix(length(d0), length(d1), uo);
    vec3 T = normalize(mix(iTan0, iTan1, uo));
    vec3 N = normalize(mix(iNrm0, iNrm1, uo));
    N = normalize(N - dot(N, T) * T);
    float scale = 1.0;
    if (comp > 1.5) {
      target = bez(uGrow) + uBudScale * (target - uHeadBase);
      scale = uBudScale;
    }
    float sw = iMeta.z * uSway;
    mat3 R = rotZX(sw * 0.028 * sin(uTime * 0.5), sw * 0.02 * sin(uTime * 0.37 + 1.3));
    target = R * target; T = R * T; N = R * N;
    vec3 Bv = cross(N, T);
    len *= scale; h *= scale;
    vec3 surf = T * (p.x * len) + Bv * (p.y * h)
              + N * (iShape.z * scale * 4.0 * p.x * p.x + iShape.w * scale * 4.0 * p.y * p.y);
    float e = 1.0 - pow(1.0 - local, 3.0);
    vec3 O = target + iFrom.xyz;
    if (O.y < 0.2) O.y = 0.2 + fract(seed * 13.0);
    vec3 swirl = vec3(sin(seed * 81.0), 0.4 + cos(seed * 37.0) * 0.5, cos(seed * 53.0)) * 0.9;
    vec3 Cc = mix(O, target, 0.45) + swirl + cross(normalize(target - O + 1e-5), vec3(0.0, 1.0, 0.0)) * 1.1;
    vec3 pos = (1.0 - e) * (1.0 - e) * O + 2.0 * (1.0 - e) * e * Cc + e * e * target;
    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float settle = smoothstep(0.55, 1.0, local);
    vec3 bill = (camRight * p.x * len + camUp * p.y * h) * mix(0.35, 1.0, e);
    vec3 wp = pos + mix(bill, surf, settle);
    vVis = smoothstep(0.02, 0.45, local);
    vFly = 1.0 - settle;
    vec3 V = normalize(cameraPosition - wp);
    vec3 L = normalize(vec3(0.45, 0.85, 0.55));
    float diff = abs(dot(N, L));
    float rim = pow(1.0 - abs(dot(N, V)), 3.0);
    vec3 base = iColor.rgb;
    vColor = base * (0.28 + 0.8 * diff) * vec3(1.0, 0.95, 0.97)
           + vec3(1.0, 0.86, 0.62) * rim * 0.12 * (0.3 + dot(base, vec3(0.33)));
    if (wp.y < 0.0) vVis = 0.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }`;
  const fragHead = `
  uniform sampler2D uMap;
  uniform vec2 uAtlasSize;
  varying vec2 vUv;
  varying vec4 vRect;
  varying vec3 vColor;
  varying float vVis, vFly;
  vec2 atlasUv() {
    float x = gl_FrontFacing ? vUv.x : 1.0 - vUv.x;
    return vec2(mix(vRect.x, vRect.z, x), mix(vRect.y, vRect.w, vUv.y));
  }`;
  const solidVertex = vertex;
  const solidFragment = fragHead + `
  void main() {
    if (vVis < 0.002) discard;
    vec2 uv = atlasUv();
    float a = texture2D(uMap, uv).a;
    vec2 dx = dFdx(uv * uAtlasSize), dy = dFdy(uv * uAtlasSize);
    float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
    a *= 1.0 + lod * 0.28;
    float th = mix(1.0, 0.42, vVis);
    float cov = smoothstep(th - 0.14, th + 0.14, a);
    if (cov < 0.01) discard;
    vec3 col = vColor * (1.0 + 0.45 * vFly) + vec3(1.0, 0.9, 0.75) * 0.1 * vFly;
    gl_FragColor = vec4(col, cov);
  }`;
  const glowVertex = vertex;
  const glowFragment = fragHead + `
  void main() {
    if (vFly < 0.01 || vVis < 0.01) discard;
    float halo = texture2D(uMap, atlasUv(), 2.5).a;
    gl_FragColor = vec4(vColor * halo * vFly * vVis * 0.35, 1.0);
  }`;

  // ---------- main ----------
  async function main() {
    const canvas = document.getElementById('gl');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.setClearColor(0x070306, 1);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070306, 0.03);

    const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.05, 250);
    camera.position.set(3, 2, 4);

    // lighting (match source)
    scene.add(new THREE.AmbientLight(0xffe6ee, 1));
    const pl1 = new THREE.PointLight(0xffb3c8, 40, 30); pl1.position.set(3,8,5); scene.add(pl1);
    const sl = new THREE.SpotLight(0xffe2b8, 60, 0, 0.5, 1); sl.position.set(-6,10,-4); scene.add(sl);

    // floor (simple glossy mirror-like plane + shadows)
    const floorGeo = new THREE.PlaneGeometry(400, 400);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1a1418, metalness: 0.15, roughness: 0.65 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI/2;
    floor.position.y = 0;
    scene.add(floor);

    // shadow textures
    function makeShadowTexture() {
      const c = document.createElement('canvas'); c.width=c.height=256;
      const g = c.getContext('2d');
      const grd = g.createRadialGradient(128,128,0,128,128,128);
      grd.addColorStop(0,'rgba(0,0,0,0.85)'); grd.addColorStop(0.35,'rgba(0,0,0,0.45)'); grd.addColorStop(1,'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(0,0,256,256);
      return new THREE.CanvasTexture(c);
    }
    const shadowTex = makeShadowTexture();
    const s1 = new THREE.Mesh(new THREE.PlaneGeometry(1.6,1.6), new THREE.MeshBasicMaterial({map:shadowTex, transparent:true, depthWrite:false, toneMapped:false}));
    s1.rotation.x = -Math.PI/2; s1.position.set(0,0.004,0); scene.add(s1);
    const s2 = new THREE.Mesh(new THREE.PlaneGeometry(7,7), new THREE.MeshBasicMaterial({map:shadowTex, transparent:true, opacity:0.45, depthWrite:false, toneMapped:false}));
    s2.rotation.x = -Math.PI/2; s2.position.set(0.05,0.003,0.1); scene.add(s2);

    // load data
    let languages = [];
    try { languages = await (await fetch('./src/languageData.json')).json(); } catch(e) { console.error('languageData load failed', e); showFallback('Failed to load language data.'); return; }
    const stacks = await loadFonts();
    const atlas = buildAtlas(languages, stacks);
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    const t0build = performance.now();
    const rose = buildRose(atlas.entries, { density: small ? 0.6 : 1 });
    console.info('[rose] ' + rose.count + ' words · ' + (performance.now()-t0build|0) + ' ms');

    // uniforms
    const uniforms = {
      uTime: { value: 0 }, uGrow: { value: 0.06 }, uAssemble: { value: 0 }, uBudScale: { value: 0.16 },
      uBloom: { value: 0 }, uLeaf: { value: 0 }, uLeafOpen: { value: 0 }, uSway: { value: 0 }, uDust: { value: 0 },
      uB0: { value: STEM.P0.clone() }, uB1: { value: STEM.P1.clone() }, uB2: { value: STEM.P2.clone() }, uB3: { value: STEM.P3.clone() },
      uHeadBase: { value: rose.headBase.clone() },
      uMap: { value: atlas.texture }, uAtlasSize: { value: new THREE.Vector2(atlas.canvas.width, atlas.canvas.height) }
    };

    // geometry
    const base = new THREE.PlaneGeometry(1, 1, 8, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    g.setAttribute('uv', base.getAttribute('uv'));
    const four = new Set(['iUV','iShape','iFrom','iColor','iMeta']);
    for (const [k, arr] of Object.entries(rose.attributes)) {
      g.setAttribute(k, new THREE.InstancedBufferAttribute(arr, four.has(k)?4:3));
    }
    g.instanceCount = rose.count;

    const solidMat = new THREE.ShaderMaterial({ uniforms, vertexShader: solidVertex, fragmentShader: solidFragment, side: THREE.DoubleSide, alphaToCoverage: true });
    const glowMat = new THREE.ShaderMaterial({ uniforms, vertexShader: glowVertex, fragmentShader: glowFragment, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

    const solidMesh = new THREE.Mesh(g, solidMat); solidMesh.frustumCulled=false; solidMesh.renderOrder=1; scene.add(solidMesh);
    const glowMesh = new THREE.Mesh(g, glowMat); glowMesh.frustumCulled=false; glowMesh.renderOrder=2; scene.add(glowMesh);

    // particles (ported from source)
    const pCount = small ? 350 : 700;
    const pPos = new Float32Array(pCount*3), pSeed = new Float32Array(pCount);
    for (let i=0;i<pCount;i++){ const a=Math.random()*Math.PI*2, r=2+Math.pow(Math.random(),0.7)*16; pPos.set([Math.cos(a)*r, Math.random()*13, Math.sin(a)*r], i*3); pSeed[i]=Math.random(); }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pPos,3));
    pg.setAttribute('seed', new THREE.BufferAttribute(pSeed,1));
    const pm = new THREE.ShaderMaterial({
      uniforms: { uTime: uniforms.uTime, uDust: uniforms.uDust, uPx: { value: Math.min(window.devicePixelRatio,2) } },
      transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
      vertexShader: `
        attribute float seed; uniform float uTime, uDust, uPx; varying float vA; varying float vS;
        void main() {
          vec3 p = position;
          p.y = mod(p.y + uTime * (0.05 + seed * 0.08), 13.0);
          p.x += sin(uTime * 0.21 + seed * 40.0) * 0.35;
          p.z += cos(uTime * 0.17 + seed * 23.0) * 0.35;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_PointSize = (1.2 + seed * 2.4) * uPx * (9.0 / -mv.z);
          vA = uDust * (0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * (0.7 + seed) + seed * 60.0), 2.0)) * smoothstep(0.0, 1.0, p.y);
          vS = seed;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying float vA; varying float vS;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d) * vA * 0.5;
          vec3 c = mix(vec3(1.0, 0.72, 0.82), vec3(1.0, 0.86, 0.62), vS);
          gl_FragColor = vec4(c * a, 1.0);
        }`
    });
    const points = new THREE.Points(pg, pm); points.frustumCulled=false; scene.add(points);

    // quote (canvas texture sprite)
    function makeQuote(){
      const c=document.createElement('canvas'); c.width=2048; c.height=512;
      const ctx=c.getContext('2d');
      ctx.clearRect(0,0,c.width,c.height);
      ctx.fillStyle='#ffe1ec'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.font='italic 72px Georgia, "Times New Roman", serif';
      ctx.fillText('Love has no language,', 1024, 190);
      ctx.fillText('yet every language knows how to express it.', 1024, 300);
      const tex=new THREE.CanvasTexture(c); tex.needsUpdate=true;
      const mat=new THREE.SpriteMaterial({map:tex, transparent:true, opacity:0, depthWrite:false, toneMapped:false});
      const sp=new THREE.Sprite(mat); sp.scale.set(9, 2.25, 1); sp.position.set(0, 0.35, 2.5);
      scene.add(sp); return mat;
    }
    const quoteMat = makeQuote();
    // camera state
    const target = new THREE.Vector3(0, 1.2, 0);
    let free = false;
    const camState = { radius: 4.2, az: 32*Math.PI/180, el: 13*Math.PI/180, ty: 1.2, follow: 1 };
    let isDown=false, btn=0, lastX=0, lastY=0, pinchDist=null;
    function applyCam(){
      const r = camState.radius / Math.min(1, (window.innerWidth/window.innerHeight)*0.95);
      const az = camState.az, el = camState.el;
      camera.position.set(target.x + r*Math.cos(el)*Math.sin(az), Math.max(0.25, target.y + r*Math.sin(el)), target.z + r*Math.cos(el)*Math.cos(az));
      camera.lookAt(target);
    }
    applyCam();
    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', (e)=>{ if(!free) return; isDown=true; btn=e.button; lastX=e.clientX; lastY=e.clientY; dom.setPointerCapture(e.pointerId); });
    window.addEventListener('pointerup', ()=>{ isDown=false; });
    window.addEventListener('pointermove', (e)=>{
      if(!free || !isDown) return;
      const dx=(e.clientX-lastX)/window.innerWidth;
      const dy=(e.clientY-lastY)/window.innerHeight;
      lastX=e.clientX; lastY=e.clientY;
      if(btn===2){ camState.ty += dy*4; target.y = camState.ty; target.x -= dx*4; }
      else { camState.az -= dx*3.2; camState.el = clamp(camState.el + dy*2.0, -0.2, 1.35); }
      applyCam();
    });
    dom.addEventListener('contextmenu', e=>e.preventDefault());
    window.addEventListener('wheel', (e)=>{ if(!free) return; camState.radius = clamp(camState.radius + e.deltaY*0.0035*camState.radius, 2.5, 30); applyCam(); }, {passive:true});
    window.addEventListener('touchmove', (e)=>{
      if(!free) return;
      if(e.touches && e.touches.length===2){
        const dx=e.touches[0].clientX-e.touches[1].clientX;
        const dy=e.touches[0].clientY-e.touches[1].clientY;
        const d=Math.hypot(dx,dy);
        if(pinchDist!=null){ camState.radius = clamp(camState.radius*(pinchDist/d),2.5,30); applyCam(); }
        pinchDist=d;
      }
    }, {passive:true});
    window.addEventListener('touchend', ()=>{ pinchDist=null; }, {passive:true});

    // unique rose animation timeline (spiral unfurl, not the same as source peony)
    let start = performance.now();
    let paused = false;
    let pausedAt = 0;
    function restart(){
      start = performance.now(); paused=false; pausedAt=0; free=false;
      uniforms.uGrow.value=0.06; uniforms.uAssemble.value=0; uniforms.uBudScale.value=0.16; uniforms.uBloom.value=0;
      uniforms.uLeaf.value=0; uniforms.uLeafOpen.value=0; uniforms.uSway.value=0; uniforms.uDust.value=0;
      quoteMat.opacity = 0;
      camState.radius=4.2; camState.az=32*Math.PI/180; camState.el=13*Math.PI/180; camState.ty=1.2; camState.follow=1;
      target.set(0,1.2,0); applyCam();
    }
    window.addEventListener('keydown', (e)=>{
      if (e.key==='r' || e.key==='R') restart();
      if (e.key===' '){ e.preventDefault(); if(!paused){ paused=true; pausedAt=performance.now(); } else { paused=false; start += performance.now()-pausedAt; } }
    });

    function easeInOut(a,b,x){ x=clamp((x-a)/(b-a),0,1); return x*x*(3-2*x); }

    function updateTimeline(t){
      uniforms.uTime.value = t;
      uniforms.uDust.value = easeInOut(0,4,t);
      uniforms.uGrow.value = lerp(0.06, 1.0, easeInOut(0.5, 8.0, t));
      uniforms.uBudScale.value = lerp(0.16, 1.0, easeInOut(1.0, 9.0, t));
      uniforms.uLeaf.value = easeInOut(3.0, 10.0, t);
      uniforms.uLeafOpen.value = easeInOut(6.0, 13.0, t);
      uniforms.uAssemble.value = easeInOut(2.0, 20.0, t);
      const spiral = easeInOut(8.0, 24.0, t);
      const pulse = 0.04*Math.sin(t*1.3) * easeInOut(18,22,t);
      uniforms.uBloom.value = clamp(spiral + pulse, 0, 1);
      uniforms.uSway.value = easeInOut(18.0, 26.0, t);
      quoteMat.opacity = easeInOut(24.0, 28.0, t);

      if (t < 23) {
        free = false;
        const k1 = easeInOut(0,8,t);
        const k2 = easeInOut(8,15,t);
        const k3 = easeInOut(15,23,t);
        camState.az = lerp(32*Math.PI/180, 110*Math.PI/180, k1) + lerp(0, 90*Math.PI/180, k2) + lerp(0, 50*Math.PI/180, k3);
        camState.el = lerp(13*Math.PI/180, 18*Math.PI/180, k1) + lerp(0, 10*Math.PI/180, k2) + lerp(0, -18*Math.PI/180, k3);
        camState.radius = lerp(4.8, 8.5, k1) + lerp(0, 1.2, k2) + lerp(0, 8.5, k3);
        camState.ty = lerp(1.2, 5.2, k2) + lerp(0, -4.0, k3);
        const headY = lerp(STEM.P0.y, STEM.P3.y, uniforms.uGrow.value) + 0.4;
        const follow = lerp(1, 0, easeInOut(16,22,t));
        const fixed = new THREE.Vector3(0, camState.ty, 0);
        const head = new THREE.Vector3(0.05, headY, 0.1);
        target.copy(fixed).lerp(head, follow);
        applyCam();
      } else {
        if (!free) {
          free = true;
          camState.az = Math.atan2(camera.position.x - target.x, camera.position.z - target.z);
          const dx = camera.position.x-target.x, dz=camera.position.z-target.z;
          const flat = Math.hypot(dx,dz);
          camState.el = Math.atan2(camera.position.y-target.y, flat);
          camState.radius = camera.position.distanceTo(target);
          camState.ty = target.y;
        }
        camState.az += 0.0018;
        applyCam();
      }
    }

    function onResize(){
      const w=window.innerWidth, h=window.innerHeight;
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio||1));
      renderer.setSize(w,h,false);
      camera.aspect = w/h; camera.updateProjectionMatrix();
      applyCam();
    }
    window.addEventListener('resize', onResize);

    function frame(now){
      requestAnimationFrame(frame);
      if(paused) return;
      const t = (now - start) / 1000;
      updateTimeline(t);
      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);
  }

  main().catch((err)=>{ console.error(err); showFallback((err && err.message) ? err.message : String(err)); });
})();
