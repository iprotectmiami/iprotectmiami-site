/* iProtect Spill Lab — WebGL liquid on real marble, bare vs. film-protected. */
(function () {
'use strict';

const MAXB = 48;
const LIQ = {
  wine:   { name: 'Red wine',    ph: '3.4', sigma: [34, 200, 150], scatter: 0.00, tint: [0.62, 0.36, 0.47], stain: 1.00, etch: 0.40, stream: '#5b0716' },
  lemon:  { name: 'Lemon juice', ph: '2.2', sigma: [0.5, 1.2, 9], scatter: 0.12, tint: [0.97, 0.94, 0.80], stain: 0.20, etch: 1.00, stream: '#efe2a2' },
  coffee: { name: 'Coffee',      ph: '5.0', sigma: [85, 130, 170], scatter: 0.22, tint: [0.80, 0.64, 0.50], stain: 0.85, etch: 0.07, stream: '#3a2213' },
};

const VS = `attribute vec2 a; varying vec2 vUv;
void main(){ vUv = vec2(a.x*0.5+0.5, 0.5-a.y*0.5); gl_Position = vec4(a,0.0,1.0); }`;

const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D uStone, uStain, uEtch, uNoise, uScr;
uniform float uAspect, uProt, uMode, uTime, uEdge;
uniform vec2 uCam;
uniform vec4 uB[${MAXB}];
uniform vec4 uS[${MAXB}];
uniform int uN;

float noiseT(vec2 p){ return texture2D(uNoise, p).r; }
float box(vec2 q, vec2 b, float s){ vec2 d = abs(q)-b; float o = length(max(d,0.0))+min(max(d.x,d.y),0.0); return 1.0-smoothstep(-s, s, o); }

vec3 env(vec3 R, float rough){
  vec2 w = R.xy/(R.z+1.0);
  float s = 0.004 + rough*0.30;
  vec2 q = w - vec2(-0.26, -0.30);
  float win = box(q, vec2(0.17,0.12), s);
  float mul = box(vec2(q.x,0.0), vec2(0.007,1.0), s*0.5) + box(vec2(0.0,q.y+0.02), vec2(1.0,0.006), s*0.5);
  win *= 1.0 - clamp(mul,0.0,1.0)*0.9*(1.0-rough);
  vec3 sky = mix(vec3(1.0,0.97,0.92), vec3(0.78,0.87,1.0), clamp(-q.y*2.2+0.5,0.0,1.0));
  float lamp = box(w - vec2(0.16,0.12), vec2(0.045,0.045), s*0.8);
  vec3 ceil = vec3(0.16,0.15,0.14) * (1.0 - 0.6*clamp(length(w),0.0,1.0));
  float k = 1.0 - rough*0.75;
  return ceil + sky*win*3.6*k + vec3(1.0,0.95,0.88)*lamp*5.0*k;
}

void main(){
  vec2 uv = vUv;
  vec2 p = vec2(uv.x*uAspect, uv.y);
  float edgeY = 0.94;
  vec3 V = normalize(vec3((p - uCam)*0.55, 1.0));

  // ---------- slab front edge (bartop profile) ----------
  if (uEdge > 0.5 && uv.y > edgeY) {
    float e = (uv.y - edgeY)/(1.0-edgeY);
    vec3 st = pow(texture2D(uStone, vec2(uv.x, edgeY - e*0.25)).rgb, vec3(2.2));
    vec3 c = st * mix(0.11, 0.015, e);
    float lip = exp(-e*18.0);
    c += vec3(0.9,0.92,0.95) * lip * mix(0.05, 0.14, uProt);
    c *= 1.0 - smoothstep(0.85,1.0,e)*0.7;
    gl_FragColor = vec4(pow(c, vec3(1.0/2.2)), 1.0);
    return;
  }

  // ---------- liquid field ----------
  float f = 0.0; vec2 g = vec2(0.0); vec3 sig = vec3(0.0); float sca = 0.0; float hm = 0.0; float fs = 0.0;
  vec2 ps = p + vec2(0.010, 0.016);
  for (int i = 0; i < ${MAXB}; i++) {
    if (i >= uN) break;
    vec4 b = uB[i]; vec2 d = p - b.xy; float r2 = b.z*b.z; float k = dot(d,d) + r2*0.08;
    float w = r2/k;
    f += w; g += -2.0*r2*d/(k*k);
    sig += uS[i].rgb*w; sca += uS[i].a*w; hm += b.w*w;
    vec2 d2 = ps - b.xy; fs += r2/(dot(d2,d2) + r2*0.08);
  }
  float fr = max(f, 1e-5);
  sig /= fr; sca /= fr; hm /= fr;
  float nz = noiseT(p*1.1)*0.6 + noiseT(p*3.4)*0.4;
  float irr = mix(0.46, 0.06, uProt);
  float m = 1.0 + irr*(nz-0.5);
  f *= m; fs *= m;
  float kk = mix(3.4, 7.0, uProt);
  float ex = max(f - 1.0, 0.0);
  float ee = exp(-ex*kk);
  float h = hm*(1.0 - ee);
  vec2 dh = hm*kk*ee*g*m;
  float a = smoothstep(0.0, 0.014, ex);
  if (uMode > 0.5) { a = 0.0; h = 0.0; dh = vec2(0.0); fs = 0.0; }
  vec3 N = normalize(vec3(-dh, 1.0));

  // ---------- stone ----------
  vec2 refr = -N.xy * h * 1.8 * a;
  vec2 suv = clamp(uv + refr, 0.0, 1.0);
  vec3 stone = pow(texture2D(uStone, suv).rgb, vec3(2.2));
  vec3 stn = pow(texture2D(uStain, suv).rgb, vec3(2.2));
  stone *= stn;
  float etch = clamp(texture2D(uEtch, suv).r*1.3, 0.0, 1.0);
  float scr = clamp(texture2D(uScr, suv).g, 0.0, 1.0);
  float rough = mix(0.07, 0.03, uProt);
  if (uMode > 0.5) {
    float left = step(uv.x, 0.5);
    rough = mix(0.36, 0.015, left);
    stone *= mix(0.97, 1.0, left);
  }
  rough = mix(rough, 0.65, etch);
  stone = mix(stone, stone*0.70 + vec3(0.20), etch*0.80);
  stone = mix(stone, vec3(0.80,0.79,0.77), etch*0.26);
  stone = mix(stone, vec3(0.85), scr*0.55);

  // liquid shadow (colored, soft) outside the liquid
  float sh = smoothstep(1.0, 2.6, fs) * (1.0 - a);
  stone *= 1.0 - sh*0.30*(vec3(1.0) - exp(-sig*0.004));
  stone *= 1.0 - sh*0.10;

  vec3 Nf = vec3(0.0,0.0,1.0);
  vec3 Rf = reflect(-V, Nf);
  float Ff = 0.04 + 0.96*pow(1.0 - max(dot(Nf,V),0.0), 5.0);
  float gl = mix(1.0, 1.45, uProt);
  if (uMode > 0.5) gl = 1.3;
  vec3 base = stone*(1.0-Ff) + env(Rf, rough)*Ff*gl;
  // film: faint clear-coat bloom so the protected side reads a touch richer
  base += uProt * 0.006 * vec3(0.9,0.95,1.0);

  // ---------- liquid ----------
  vec3 R = reflect(-V, N);
  float Fl = 0.02 + 0.98*pow(1.0 - max(dot(N,V),0.0), 5.0);
  vec3 trans = exp(-sig * h * 2.0);
  vec3 body = stone*trans;
  vec3 alb = exp(-sig*0.010)*0.60;
  body = mix(body, alb, (1.0 - exp(-sca*h*70.0)));
  body *= 1.0 + smoothstep(1.3, 5.0, f)*0.30;
  float rim = smoothstep(0.0,0.03,ex)*(1.0 - smoothstep(0.03,0.30,ex));
  body *= 1.0 - rim*0.45;
  vec3 liq = body*(1.0-Fl) + env(R, 0.0)*Fl*0.8;

  vec3 col = mix(base, liq, a);
  // divider for finish demo
  if (uMode > 0.5) { float dv = 1.0 - smoothstep(0.0, 0.0025, abs(uv.x-0.5)); col = mix(col, vec3(0.9), dv*0.7); }
  col = col/(1.0 + col*0.08);
  gl_FragColor = vec4(pow(col, vec3(1.0/2.2)), 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

// ---- shared tileable noise (identical on GPU and CPU, so stains match the puddle outline exactly)
const NS = 256;
const NOISE = (() => {
  let seed = 424242; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const w = new Float32Array(NS * NS); for (let i = 0; i < w.length; i++) w[i] = rnd();
  const blur = (src, r) => { const t = new Float32Array(src.length), o = new Float32Array(src.length), n = 2 * r + 1;
    for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) { let a = 0; for (let k = -r; k <= r; k++) a += src[y * NS + ((x + k + NS) % NS)]; t[y * NS + x] = a / n; }
    for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) { let a = 0; for (let k = -r; k <= r; k++) a += t[((y + k + NS) % NS) * NS + x]; o[y * NS + x] = a / n; }
    return o; };
  const norm = a => { let lo = 1e9, hi = -1e9; for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return a.map(v => (v - lo) / (hi - lo)); };
  const A = norm(blur(blur(w, 7), 7)), B = norm(blur(blur(w, 2), 2));
  const u8 = new Uint8Array(NS * NS); for (let i = 0; i < u8.length; i++) u8[i] = Math.round(255 * (A[i] * 0.72 + B[i] * 0.28));
  return u8;
})();
function nzs(x, y) { // bilinear REPEAT sample, matching GPU LINEAR filtering
  const u = x * NS - 0.5, v = y * NS - 0.5, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  const I = ((i % NS) + NS) % NS, J = ((j % NS) + NS) % NS, I1 = (I + 1) % NS, J1 = (J + 1) % NS;
  const a = NOISE[J * NS + I], b = NOISE[J * NS + I1], c = NOISE[J1 * NS + I], d = NOISE[J1 * NS + I1];
  return ((a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv) / 255;
}
const GW = 256, GH = 192;

class Slab {
  constructor(canvas, stoneImg, opt) {
    this.canvas = canvas; this.prot = !!opt.protected; this.mode = opt.mode || 0; this.edge = opt.edge !== false;
    this.aspect = 4 / 3;
    this.blobs = [];
    this.cam = [this.aspect * 0.5, 0.5]; this.camT = this.cam.slice();
    this.hEq = this.prot ? 0.024 : 0.0115;
    this.spread = this.prot ? 3.2 : 1.1;
    this.irr = this.prot ? 0.06 : 0.46;
    this.absR = new Float32Array(GW * GH); this.absG = new Float32Array(GW * GH); this.absB = new Float32Array(GW * GH); this.etch = new Float32Array(GW * GH);
    this.mapC = document.createElement('canvas'); this.mapC.width = GW; this.mapC.height = GH; this.mx = this.mapC.getContext('2d');
    this.stainImg = this.mx.createImageData(GW, GH); this.etchImg = this.mx.createImageData(GW, GH);
    this.scrC = document.createElement('canvas'); this.scrC.width = 512; this.scrC.height = 384; this.sc = this.scrC.getContext('2d');
    this.scratchLen = 0;
    // porosity from stone luminance (white calcite shows staining most)
    const pc = document.createElement('canvas'); pc.width = GW; pc.height = GH; const px = pc.getContext('2d');
    px.drawImage(stoneImg, 0, 0, GW, GH); const d = px.getImageData(0, 0, GW, GH).data;
    this.por = new Float32Array(GW * GH); for (let i = 0; i < GW * GH; i++) this.por[i] = 0.18 + 1.05 * Math.pow((0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255, 1.6);

    const gl = this.gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL unavailable');
    const pr = gl.createProgram();
    gl.attachShader(pr, compile(gl, gl.VERTEX_SHADER, VS)); gl.attachShader(pr, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr); this.pr = pr;
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    ['uStone', 'uStain', 'uEtch', 'uNoise', 'uScr', 'uAspect', 'uProt', 'uMode', 'uTime', 'uEdge', 'uCam', 'uB', 'uS', 'uN'].forEach(n => this.u[n] = gl.getUniformLocation(pr, n));
    this.tex = [0, 1, 2, 3, 4].map(i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      const wrap = i === 3 ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); return t; });
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex[0]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, stoneImg);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.tex[3]);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, NS, NS, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, NOISE);
    ['uStone', 'uStain', 'uEtch', 'uNoise', 'uScr'].forEach((n, i) => gl.uniform1i(this.u[n], i));
    this.bArr = new Float32Array(MAXB * 4); this.sArr = new Float32Array(MAXB * 4);
    this.clearMaps();
    this.resize();
  }
  clearMaps() {
    this.absR.fill(0); this.absG.fill(0); this.absB.fill(0); this.etch.fill(0);
    this.sc.globalCompositeOperation = 'source-over'; this.sc.fillStyle = '#000'; this.sc.fillRect(0, 0, 512, 384);
    this.scratchLen = 0; this.glint = 0;
    this.flushMaps(); this.scrDirty = true;
  }
  flushMaps() {
    const S = this.stainImg.data, E = this.etchImg.data;
    for (let i = 0, k = 0; i < GW * GH; i++, k += 4) {
      S[k] = 255 * Math.exp(-this.absR[i]); S[k + 1] = 255 * Math.exp(-this.absG[i]); S[k + 2] = 255 * Math.exp(-this.absB[i]); S[k + 3] = 255;
      E[k] = Math.min(255, this.etch[i] * 255); E[k + 1] = 0; E[k + 2] = 0; E[k + 3] = 255;
    }
    this.mapsDirty = true;
  }
  resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.gl.viewport(0, 0, w, h);
  }
  reset() { this.blobs = []; this.clearMaps(); }
  addLiquid(x, y, vol, liq) {
    const px = x * this.aspect, py = Math.min(y, 0.9);
    let best = null, bd = 1e9;
    for (const b of this.blobs) { const d = Math.hypot(b.x - px, b.y - py); if (d < bd) { bd = d; best = b; } }
    if (best && bd < Math.max(0.012, best.r * 0.28) && best.liq === liq) { best.vol += vol; return; }
    if (this.blobs.length >= MAXB) this.mergeClosest();
    this.blobs.push({ x: px, y: py, vol, r: Math.sqrt(vol / (Math.PI * this.hEq)) * 0.4, liq, age: 0 });
  }
  splash(x, y, seeds, liq) {
    for (const s of seeds) {
      if (this.blobs.length >= MAXB) break;
      const ang = s[0] * Math.PI * 2, dist = 0.035 + s[1] * 0.12, v = 1.0e-6 + s[2] * 4.5e-6;
      this.blobs.push({ x: x * this.aspect + Math.cos(ang) * dist, y: Math.min(0.9, y + Math.sin(ang) * dist * 0.85), vol: v, r: 0.002, liq, age: 0 });
    }
  }
  mergeClosest() {
    let bi = 0, bj = 1, bd = 1e9;
    for (let i = 0; i < this.blobs.length; i++) for (let j = i + 1; j < this.blobs.length; j++) {
      const a = this.blobs[i], b = this.blobs[j]; const d = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r; if (d < bd) { bd = d; bi = i; bj = j; }
    }
    this.merge(bi, bj);
  }
  merge(i, j) {
    const a = this.blobs[i], b = this.blobs[j], v = a.vol + b.vol;
    a.x = (a.x * a.vol + b.x * b.vol) / v; a.y = (a.y * a.vol + b.y * b.vol) / v;
    a.r = Math.sqrt(a.r * a.r + b.r * b.r); if (b.vol > a.vol) a.liq = b.liq; a.vol = v;
    this.blobs.splice(j, 1);
  }
  step(dt) {
    const B = this.blobs;
    for (const b of B) {
      const req = Math.sqrt(b.vol / (Math.PI * this.hEq));
      b.r += (req - b.r) * Math.min(1, dt * this.spread * (b.r < req ? 1 : 3));
      b.age += dt;
    }
    // only fully-overlapping blobs merge; partial overlaps stay as a metaball union (keeps the puddle's shape)
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < Math.abs(a.r - b.r) * 0.9 || d < (a.r + b.r) * 0.12) { this.merge(i, j); j--; continue; }
      if (this.prot && d < (a.r + b.r) * 0.9) { // surface tension on film: neighbouring liquid pulls into a rounder bead
        const k = Math.min(0.3, dt * 0.5), wa = b.vol / (a.vol + b.vol), wb = 1 - wa;
        const dx = (b.x - a.x) * k, dy = (b.y - a.y) * k; a.x += dx * wa; a.y += dy * wa; b.x -= dx * wb; b.y -= dy * wb;
      }
    }
  }
  // CPU copy of the shader's liquid field at p (for stains that follow the exact outline)
  fieldInfo(px, py) {
    let f = 0, kr = 0, kg = 0, kb = 0, st = 0, et = 0;
    for (const b of this.blobs) {
      const dx = px - b.x, dy = py - b.y, r2 = b.r * b.r, w = r2 / (dx * dx + dy * dy + r2 * 0.08);
      if (w < 1e-4) continue;
      const L = LIQ[b.liq]; f += w;
      kr += w * L.k[0]; kg += w * L.k[1]; kb += w * L.k[2]; st += w * L.stain; et += w * L.etch;
    }
    if (f <= 0) return null;
    const m = 1 + this.irr * ((nzs(px * 1.1, py * 1.1) * 0.6 + nzs(px * 3.4, py * 3.4) * 0.4) - 0.5);
    const ex = f * m - 1; if (ex <= 0) return null;
    return { ex, kr: kr / f, kg: kg / f, kb: kb / f, st: st / f, et: et / f };
  }
  bounds(pad) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const b of this.blobs) { const R = b.r * (2.6 + pad) + 0.03; x0 = Math.min(x0, b.x - R); y0 = Math.min(y0, b.y - R); x1 = Math.max(x1, b.x + R); y1 = Math.max(y1, b.y + R); }
    return [Math.max(0, Math.floor(x0 / this.aspect * GW)), Math.max(0, Math.floor(y0 * GH)), Math.min(GW - 1, Math.ceil(x1 / this.aspect * GW)), Math.min(GH - 1, Math.ceil(y1 * GH))];
  }
  absorb(minutes) {
    if (this.prot || !this.blobs.length || minutes <= 0) return false;
    const [i0, j0, i1, j1] = this.bounds(0);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = (i + 0.5) / GW * this.aspect, py = (j + 0.5) / GH;
      const q = this.fieldInfo(px, py); if (!q) continue;
      const n = j * GW + i, ring = 0.25 + 2.2 * Math.exp(-q.ex * 13), por = this.por[n];
      const mott = 0.65 + 0.7 * nzs(px * 3.1, py * 3.1);
      const s = 0.021 * q.st * minutes * ring * por * mott;
      this.absR[n] += q.kr * s; this.absG[n] += q.kg * s; this.absB[n] += q.kb * s;
      this.etch[n] = Math.min(1.2, this.etch[n] + 0.030 * q.et * minutes * (0.75 + 0.5 * Math.exp(-q.ex * 7)));
    }
    this.flushMaps(); return true;
  }
  wipe(x0, y0, x1, y1, rad) {
    const A = this.aspect, ax = x0 * A, ay = y0, bx = x1 * A, by = y1;
    const mx = bx - ax, my = by - ay, len = Math.hypot(mx, my);
    let hit = 0;
    if (!this.prot && this.blobs.length) { // smear: wet stone under the cloth picks up a light stain along the stroke
      const [i0, j0, i1, j1] = this.bounds(0);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = (i + 0.5) / GW * A, py = (j + 0.5) / GH;
        const t = len > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * mx + (py - ay) * my) / (len * len))) : 0;
        if (Math.hypot(px - (ax + mx * t), py - (ay + my * t)) > rad) continue;
        const q = this.fieldInfo(px, py); if (!q) continue;
        const n = j * GW + i, s = 0.10 * q.st * this.por[n];
        this.absR[n] += q.kr * s; this.absG[n] += q.kg * s; this.absB[n] += q.kb * s;
      }
      this.flushMaps();
    }
    for (let i = this.blobs.length - 1; i >= 0; i--) {
      const b = this.blobs[i];
      const t = len > 1e-6 ? Math.max(0, Math.min(1, ((b.x - ax) * mx + (b.y - ay) * my) / (len * len))) : 0;
      const d = Math.hypot(b.x - (ax + mx * t), b.y - (ay + my * t));
      if (d < rad + b.r * 0.7) {
        const keep = Math.exp(-len * (this.prot ? 30 : 16));
        b.vol *= keep; b.x += mx * 0.6; b.y = Math.min(0.9, b.y + my * 0.6);
        b.r = Math.min(b.r, Math.sqrt(b.vol / (Math.PI * this.hEq)) * 1.25);
        hit++;
        if (b.vol < (this.prot ? 7e-6 : 1.5e-6)) this.blobs.splice(i, 1);
      }
    }
    return hit;
  }
  scratch(x0, y0, x1, y1, seed) {
    const c = this.sc; c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (this.prot) { c.strokeStyle = 'rgba(0,90,0,1)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x0 * 512, y0 * 384); c.lineTo(x1 * 512, y1 * 384); c.stroke(); this.glint = 1; this.scrDirty = true; return; }
    const nx = -(y1 - y0), ny = (x1 - x0), nl = Math.hypot(nx, ny) || 1;
    for (let k = 0; k < 3; k++) {
      const o = (k - 1) * 2.4 + seed[k] * 1.6;
      c.strokeStyle = `rgba(0,${140 + Math.round(seed[k] * 100)},0,1)`; c.lineWidth = 0.6 + seed[(k + 1) % 3] * 1.0;
      c.beginPath(); c.moveTo(x0 * 512 + nx / nl * o, y0 * 384 + ny / nl * o); c.lineTo(x1 * 512 + nx / nl * o, y1 * 384 + ny / nl * o); c.stroke();
    }
    this.scratchLen += len; this.scrDirty = true;
  }
  fadeGlint() {
    if (!this.prot || !this.glint) return false;
    this.sc.globalCompositeOperation = 'source-over'; this.sc.fillStyle = 'rgba(0,0,0,0.14)'; this.sc.fillRect(0, 0, 512, 384);
    this.glint *= 0.88; if (this.glint < 0.02) { this.glint = 0; this.sc.fillStyle = '#000'; this.sc.fillRect(0, 0, 512, 384); }
    this.scrDirty = true; return true;
  }
  measure() {
    if (this.prot) return { stain: 0, etch: 0, scratch: 0 };
    let st = 0, et = 0; const n = GW * GH;
    for (let i = 0; i < n; i++) { if (this.absR[i] + this.absG[i] + this.absB[i] > 0.12) st++; if (this.etch[i] > 0.12) et++; }
    return { stain: st / n, etch: et / n, scratch: Math.min(1, this.scratchLen / 3) };
  }
  hasLiquid() { let v = 0; for (const b of this.blobs) v += b.vol; return v > 4e-5; }
  setCam(x, y) { this.camT = [x * this.aspect, y]; }
  render(time) {
    const gl = this.gl;
    this.cam[0] += (this.camT[0] - this.cam[0]) * 0.08; this.cam[1] += (this.camT[1] - this.cam[1]) * 0.08;
    if (this.mapsDirty) {
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex[1]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.stainImg);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.tex[2]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.etchImg);
      this.mapsDirty = false;
    }
    if (this.scrDirty) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.tex[4]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, this.scrC); this.scrDirty = false; }
    const n = this.blobs.length;
    for (let i = 0; i < n; i++) {
      const b = this.blobs[i], L = LIQ[b.liq];
      const hmax = this.hEq * (this.prot ? 1.25 : 1.05) * Math.min(1, 0.55 + b.r * 9);
      this.bArr.set([b.x, b.y, b.r, hmax], i * 4);
      this.sArr.set([L.sigma[0], L.sigma[1], L.sigma[2], L.scatter], i * 4);
    }
    gl.uniform4fv(this.u.uB, this.bArr); gl.uniform4fv(this.u.uS, this.sArr); gl.uniform1i(this.u.uN, n);
    gl.uniform1f(this.u.uAspect, this.aspect); gl.uniform1f(this.u.uProt, this.prot ? 1 : 0); gl.uniform1f(this.u.uMode, this.mode);
    gl.uniform1f(this.u.uTime, time); gl.uniform1f(this.u.uEdge, this.edge ? 1 : 0); gl.uniform2f(this.u.uCam, this.cam[0], this.cam[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
for (const k in LIQ) LIQ[k].k = LIQ[k].tint.map(t => -Math.log(t));

window.IPLab = { Slab, LIQ };
})();
