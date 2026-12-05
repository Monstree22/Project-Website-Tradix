// Perjalanan 3D: kamera terbang di atas jalan raya kota malam; ketinggiannya mengikuti pergerakan harga ilustrasi.
// Data harga di sini ILUSTRASI (dibuat dari seed tetap), bukan data market asli.
import type * as T from 'three';

type Candle = { o: number; h: number; l: number; c: number };

// ---------- data ilustrasi ----------
function rng(seed: number) {
  let s = seed % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const PEAK = 126; // indeks candle pucuk (bab 02)
export const LOW = 141; // indeks candle dasar
const N = 268;
// bab 03: 8 papan modul, satu tiap STEP candle setelah dasar
const MOD0 = LOW + 25;
const STEP = 11;

function buildSeries(): Candle[] {
  const r = rng(11);
  const closes: number[] = [];
  let p = 10;
  for (let i = 0; i < N; i++) {
    if (i < 92) p += (r() - 0.5) * 2.4 + (10 - p) * 0.12; // sideways, naik-turun terus
    else if (i < 102) p += (r() - 0.5) * 0.8 + (11 - p) * 0.25;
    else if (i <= PEAK) p = 11 + Math.pow((i - 102) / (PEAK - 102), 2.4) * 24 + (r() - 0.5) * 0.7; // dipompa
    else if (i <= LOW) p = 35 - Math.pow((i - PEAK) / (LOW - PEAK), 0.65) * 29.5 + (r() - 0.5) * 0.8; // dibuang
    else p += (r() - 0.5) * 0.8 + ((i < LOW + 14 ? 6 : 7.5) - p) * 0.25; // tenang lagi
    closes.push(p);
  }
  return closes.map((c, i) => {
    const o = i ? closes[i - 1] : c - 0.4;
    let h = Math.max(o, c) + r() * 0.9 + 0.1;
    let l = Math.min(o, c) - r() * 0.9 - 0.1;
    if (i === PEAK) h += 5;
    if (i === LOW) l -= 3;
    return { o, h, l, c };
  });
}

// ---------- GLSL bersama ----------
const noiseGlsl = /* glsl */ `
  float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float h31(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float n2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
  }
  float n3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  float fbm(vec3 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      s += a * n3(p);
      p *= 2.03;
      a *= 0.5;
    }
    return s;
  }
`;

// ---------- langit malam: atmosfer, bintang, bima sakti, bulan, awan ----------
const skyVert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`;
const skyFrag = /* glsl */ `
  uniform vec3 uMoonDir;
  uniform float uTime;
  uniform float uHot;
  uniform float uCold;
  uniform float uStars;
  varying vec3 vDir;
  ${noiseGlsl}
  float starLayer(vec3 d, float scale, float th, out vec3 tint) {
    vec3 p = d * scale;
    vec3 id = floor(p);
    vec3 f = fract(p) - 0.5;
    float h = h31(id);
    tint = vec3(1.0);
    if (h < th) return 0.0;
    vec3 o = (vec3(h31(id + 11.0), h31(id + 23.0), h31(id + 37.0)) - 0.5) * 0.55;
    float px = max(max(fwidth(p.x), fwidth(p.y)), fwidth(p.z));
    float s = smoothstep(px * 1.4, 0.0, length(f - o));
    float k = h31(id + 5.0);
    tint = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.86, 0.7), k);
    float tw = 0.7 + 0.3 * sin(uTime * (1.3 + h * 3.0) + h * 40.0);
    return s * pow(max((h - th) / (1.0 - th), 0.0), 1.6) * tw;
  }
  void main() {
    vec3 d = normalize(vDir);
    float up = max(d.y, 0.0);
    // atmosfer + polusi cahaya kota di cakrawala
    vec3 zen = vec3(0.0035, 0.006, 0.016);
    vec3 hor = vec3(0.026, 0.034, 0.058);
    vec3 col = mix(hor, zen, pow(smoothstep(0.0, 0.75, up), 0.55));
    col += vec3(0.34, 0.21, 0.12) * exp(-up * 11.0) * 0.12;
    col += vec3(0.12, 0.16, 0.3) * exp(-up * 4.0) * 0.05;
    // bima sakti tipis
    vec3 bn = normalize(vec3(0.35, 0.82, 0.45));
    // pow() dengan basis negatif = NaN di GPU Apple; satu piksel NaN menyebar lewat bloom jadi layar hitam. Pakai x * x
    float bd = dot(d, bn) * 3.4;
    float band = exp(-bd * bd);
    float mw = band * smoothstep(0.35, 0.8, fbm(d * 4.0)) * (0.55 + 0.45 * fbm(d * 11.0));
    col += vec3(0.07, 0.075, 0.1) * mw * 0.55 * smoothstep(0.05, 0.4, up) * uStars;
    // bintang
    vec3 t1;
    vec3 t2;
    float s1 = starLayer(d, 210.0, 0.982, t1);
    float s2 = starLayer(d, 520.0, 0.955, t2);
    float vis = smoothstep(0.02, 0.32, up) * uStars;
    // bulan
    float md = acos(clamp(dot(d, uMoonDir), -1.0, 1.0));
    float halo = exp(-md * 16.0) * 0.1 + exp(-md * 4.5) * 0.025;
    vis *= 1.0 - exp(-md * 7.0) * 0.9;
    col += (t1 * s1 * 2.4 + t2 * s2 * 0.9) * vis;
    const float R = 0.042;
    if (md < R * 1.02) {
      vec3 a1 = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
      vec3 a2 = cross(a1, uMoonDir);
      vec2 q = vec2(dot(d, a1), dot(d, a2)) / R;
      float z = sqrt(max(1e-4, 1.0 - dot(q, q)));
      vec3 nrm = vec3(q, z);
      vec3 sunL = normalize(vec3(0.62, 0.28, 0.73));
      float lam = smoothstep(-0.05, 0.25, dot(nrm, sunL));
      float mare = smoothstep(0.42, 0.62, fbm(vec3(q * 1.6, 3.0)));
      float crat = fbm(vec3(q * 7.0, 7.0));
      float pits = smoothstep(0.62, 0.7, n3(vec3(q * 18.0, 1.0))) * 0.25;
      vec3 alb = vec3(0.86, 0.85, 0.82) * (1.0 - mare * 0.38) * (0.82 + 0.34 * crat) * (1.0 - pits);
      float limb = 0.55 + 0.45 * sqrt(max(z, 1e-4)); // sqrt(0) bisa NaN di sebagian GPU
      vec3 moon = alb * (lam * 3.4 * limb + 0.025);
      float aa = fwidth(md) * 1.5;
      col = mix(col, moon, smoothstep(R + aa, R - aa, md));
    }
    col += vec3(0.62, 0.72, 0.95) * halo;
    // awan tipis yang tersinari bulan
    if (d.y > 0.0) {
      vec2 cp = d.xz / (d.y + 0.14) * 1.2 + vec2(uTime * 0.005, uTime * 0.002);
      float c = fbm(vec3(cp, 1.7));
      c = smoothstep(0.52, 0.86, c) * smoothstep(0.015, 0.22, d.y) * 0.6;
      vec3 cc = vec3(0.028, 0.032, 0.046) + vec3(0.42, 0.45, 0.52) * exp(-md * 3.0) * 0.5 + vec3(0.16, 0.1, 0.06) * exp(-d.y * 7.0) * 0.45;
      col = mix(col, cc, c);
    }
    // suasana bab 02: langit memerah saat FOMO, lalu dingin setelah jatuh
    vec3 red = col * vec3(2.3, 0.42, 0.48) + vec3(0.11, 0.004, 0.012) * exp(-up * 4.5);
    col = mix(col, red, uHot * 0.55);
    float lum = dot(col, vec3(0.3, 0.59, 0.11));
    col = mix(col, vec3(lum) * vec3(0.85, 0.92, 1.1), uCold * 0.6);
    gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(64.0)), 1.0); // buang NaN/inf sebelum bloom
  }
`;

// ---------- fasad gedung: disuntik ke MeshStandardMaterial ----------
const towerVertHead = /* glsl */ `
  attribute float aKind;
  attribute float aSeed;
  attribute float aLit;
  varying vec3 vLoc;
  varying vec3 vSz;
  varying vec3 vObjN;
  varying vec3 vWp;
  varying float vKind;
  varying float vSeed;
  varying float vLit;
`;
const towerVertBody = /* glsl */ `
  vec3 sz = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vSz = sz;
  vLoc = position * sz;
  vObjN = normal;
  vWp = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
  vKind = aKind;
  vSeed = aSeed;
  vLit = aLit;
`;
const towerFragHead = /* glsl */ `
  uniform float uWinK;
  uniform float uLitAdd;
  varying vec3 vLoc;
  varying vec3 vSz;
  varying vec3 vObjN;
  varying vec3 vWp;
  varying float vKind;
  varying float vSeed;
  varying float vLit;
  float th21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float fGlass = 0.0;
  vec3 fEmis = vec3(0.0);
  vec3 fAlb = vec3(0.2);

  // ruangan palsu di balik jendela (interior mapping): sinar pandang dipotongkan ke kotak ruangan
  // sehingga dinding, lantai, plafon dan perabot terlihat punya kedalaman dan bergeser mengikuti kamera
  vec3 room(vec2 f, vec2 id, float cw, float ch, vec3 d, vec3 lamp, float lit) {
    d = sign(d) * max(abs(d), vec3(1e-4));
    float D = 0.55 + 0.5 * th21(id + 5.1); // kedalaman ruangan
    vec3 p = vec3((f.x - 0.5) * cw, (f.y - 0.5) * ch, 0.0);
    float tx = ((d.x > 0.0 ? 0.5 : -0.5) * cw - p.x) / d.x;
    float ty = ((d.y > 0.0 ? 0.5 : -0.5) * ch - p.y) / d.y;
    float tz = (-D - p.z) / d.z;
    float t = min(min(tx, ty), tz);
    vec3 h = p + d * t;
    float r1 = th21(id + 1.7);
    float r2 = th21(id + 9.3);
    vec3 wall = r1 < 0.35 ? vec3(0.78, 0.72, 0.62) : (r1 < 0.7 ? vec3(0.86, 0.86, 0.84) : vec3(0.62, 0.68, 0.74));
    vec3 floorC = r2 < 0.5 ? vec3(0.36, 0.25, 0.16) : vec3(0.28, 0.28, 0.3);
    float yN = h.y / ch + 0.5; // 0 = lantai, 1 = plafon
    float depth = -h.z / D; // 0 = jendela, 1 = dinding belakang
    vec3 c;
    if (t == tz) {
      c = wall;
      // perabot di dinding belakang: sofa / lemari / meja kerja
      float fx = h.x / cw + 0.5;
      float kind = th21(id + 3.3);
      if (kind < 0.4 && yN < 0.34 && abs(fx - 0.45) < 0.28) c = vec3(0.12, 0.11, 0.12);
      else if (kind < 0.65 && yN < 0.8 && abs(fx - 0.25) < 0.14) c = vec3(0.2, 0.14, 0.09) * (0.7 + 0.3 * step(0.5, fract(yN * 5.0)));
      else if (kind < 0.85 && yN > 0.45 && yN < 0.7 && abs(fx - 0.6) < 0.12) c = vec3(0.3, 0.42, 0.55); // lukisan / layar
    } else if (t == ty) {
      c = d.y < 0.0 ? floorC : wall * 1.05;
    } else {
      c = wall * 0.82;
    }
    // lampu plafon di tengah ruangan, makin redup ke belakang
    vec2 lp = vec2(h.x / cw, -h.z / D - 0.45);
    float spot = exp(-dot(lp, lp) * 3.0);
    float light = (0.35 + 0.9 * spot) * (1.0 - 0.45 * depth) * mix(0.75, 1.2, yN);
    vec3 litC = c * lamp * light;
    // ruangan gelap: hanya sedikit cahaya kota, kadang cahaya biru TV
    float tv = step(0.86, th21(id + 6.6));
    vec3 darkC = c * (vec3(0.012, 0.014, 0.02) + vec3(0.05, 0.09, 0.16) * tv * (1.0 - depth * 0.5));
    return mix(darkC, litC, lit);
  }

  // 0 = kaca, 1 = beton jendela berlubang, 2 = kantor jendela memanjang, 3 = unit atap / antena / tiang
  void facade() {
    vec3 hs = vSz * 0.5;
    bool side = abs(vObjN.y) < 0.5;
    float tone = 0.11 + 0.11 * vSeed;
    vec3 concrete = vec3(tone, tone * 0.97, tone * 0.93);
    float ao = mix(0.35, 1.0, smoothstep(0.0, 4.0, vWp.y));
    if (vKind > 2.5 || !side) {
      fAlb = concrete * (side ? 0.6 : 0.45) * ao;
      return;
    }
    bool xf = abs(vObjN.x) > 0.5;
    float faceW = xf ? vSz.z : vSz.x;
    float u = (xf ? vLoc.z : vLoc.x) + faceW * 0.5;
    float yb = vLoc.y + hs.y;
    float colW = vKind < 0.5 ? 0.42 : (vKind < 1.5 ? 0.62 : 1.15);
    float flH = vKind < 0.5 ? 0.5 : 0.58;
    float cols = max(1.0, floor(faceW / colW));
    vec2 g = vec2(u / faceW * cols, yb / flH);
    vec2 id = floor(g);
    vec2 f = fract(g);
    vec2 fw = fwidth(g) * 1.2 + 0.001;
    vec4 win; // kiri, kanan, bawah, atas bukaan jendela di dalam sel
    if (vKind < 0.5) win = vec4(0.04, 0.96, 0.16, 0.97);
    else if (vKind < 1.5) win = vec4(0.22, 0.78, 0.26, 0.86);
    else win = vec4(0.03, 0.97, 0.34, 0.9);
    float m = smoothstep(win.x, win.x + fw.x, f.x) * smoothstep(win.y, win.y - fw.x, f.x) * smoothstep(win.z, win.z + fw.y, f.y) * smoothstep(win.w, win.w - fw.y, f.y);
    m *= smoothstep(0.0, 0.1, min(u, faceW - u));
    float px = max(fwidth(g.x), fwidth(g.y));
    float near = 1.0 - smoothstep(0.45, 1.0, px);
    float glassAvg = vKind < 0.5 ? 0.82 : (vKind < 1.5 ? 0.27 : 0.52);
    float gm = mix(glassAvg, m, near);
    fGlass = gm;

    // dinding: pelat lantai, kolom, noda cuaca
    float slab = 1.0 - smoothstep(0.0, 0.06 + fw.y, abs(f.y - 0.03));
    float grime = 0.85 + 0.3 * th21(floor(vec2(u * 3.0, yb * 2.0)) + vSeed);
    vec3 frame = vKind < 0.5 ? vec3(0.07, 0.08, 0.09) : concrete * grime;
    frame = mix(frame, concrete * 1.35, slab * near * step(0.5, vKind));
    fAlb = mix(frame, vec3(0.012, 0.016, 0.022), gm) * ao;

    // lampu ruangan
    float lit = step(th21(id + vSeed * 57.0), vLit + uLitAdd) * step(0.95, yb);
    float temp = th21(id * 1.31 + vSeed * 9.0);
    vec3 lamp = temp < 0.5 ? vec3(1.0, 0.7, 0.42) : (temp < 0.85 ? vec3(1.0, 0.88, 0.74) : vec3(0.8, 0.9, 1.0));
    lamp *= 0.55 + 0.6 * th21(id + 7.7);
    vec3 nearE = vec3(0.0);
    if (near > 0.01 && m > 0.0) {
      vec3 T = xf ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
      vec3 V = normalize(vWp - cameraPosition);
      vec3 rd = vec3(dot(V, T), V.y, dot(V, vObjN));
      vec2 wf = vec2((f.x - win.x) / (win.y - win.x), (f.y - win.z) / (win.w - win.z));
      vec3 inside = room(wf, id + vSeed * 31.0, faceW / cols * (win.y - win.x), flH * (win.w - win.z), rd, lamp, lit);
      // tirai: sebagian jendela tertutup separuh, kain tembus cahaya
      float cur = step(0.7, th21(id + 4.4));
      float drop = 0.35 + 0.6 * th21(id + 8.8);
      float cover = cur * step(1.0 - drop, wf.y);
      vec3 fabric = lamp * (0.45 + 0.1 * sin(wf.x * 60.0)) * lit + vec3(0.02) * (1.0 - lit);
      nearE = mix(inside, fabric, cover * 0.9) * m;
    }
    vec3 farE = vec3(1.0, 0.86, 0.68) * min(1.0, vLit + uLitAdd) * glassAvg * 0.3;
    fEmis = mix(farE, nearE, near) * uWinK;
    // lobi dan toko di lantai dasar
    float shop = step(yb, 0.95) * (1.0 - step(0.5, vKind) * step(vKind, 1.5));
    fEmis += vec3(1.0, 0.8, 0.55) * shop * m * 0.9;
    // cahaya lampu jalan yang menyiram dinding dari bawah (hanya sisi yang menghadap jalan)
    float facing = step(0.5, -vObjN.x * sign(vWp.x));
    fEmis += vec3(1.0, 0.6, 0.3) * 0.05 * exp(-yb / 2.5) * facing * (1.0 - gm);
  }
`;

// ---------- jalan raya: aspal basah, marka, genangan cahaya lampu jalan ----------
const roadVertRefl = /* glsl */ `
  uniform mat4 textureMatrix;
  varying vec4 vUv;
  varying vec3 vW;
  varying float vDepth;
  void main() {
    vUv = textureMatrix * vec4(position, 1.0);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz;
    vec4 mv = viewMatrix * wp;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const roadVertPlain = /* glsl */ `
  varying vec3 vW;
  varying float vDepth;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz;
    vec4 mv = viewMatrix * wp;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const roadFrag = /* glsl */ `
  uniform vec3 uFog;
  uniform float uNear;
  uniform float uFar;
  #ifdef HAS_REFL
  uniform vec3 color;
  uniform sampler2D tDiffuse;
  varying vec4 vUv;
  #endif
  varying vec3 vW;
  varying float vDepth;
  ${noiseGlsl}
  float stripe(float v, float w) {
    float fw = fwidth(v);
    return 1.0 - smoothstep(w - fw, w + fw, abs(v));
  }
  void main() {
    float ax = abs(vW.x);
    float road = 1.0 - step(6.0, ax);
    float walk = step(6.0, ax) * (1.0 - step(8.0, ax));
    float n = n2(vW.xz * 0.28) * 0.65 + n2(vW.xz * 1.1) * 0.35;
    float wet = road > 0.5 ? smoothstep(0.36, 0.6, n) : smoothstep(0.55, 0.72, n) * 0.5;
    vec3 base = road > 0.5 ? vec3(0.016, 0.017, 0.02) : (walk > 0.5 ? vec3(0.05, 0.05, 0.052) : vec3(0.026, 0.026, 0.03));
    base *= 0.7 + 0.6 * n2(vW.xz * 7.0);
    float dash = step(0.45, fract(vW.z / 3.2));
    base += vec3(0.42) * stripe(ax - 2.9, 0.06) * dash * road * 0.5;
    base += vec3(0.42) * stripe(ax - 5.75, 0.05) * 0.4;
    base += vec3(0.55, 0.42, 0.1) * stripe(ax - 0.12, 0.04) * 0.45;
    base += vec3(0.07) * stripe(ax - 6.0, 0.05);
    // genangan cahaya lampu jalan (tiang di x = +-6.6, tiap 14 unit)
    float zl = mod(vW.z, 14.0) - 7.0;
    float dx = ax - 6.0;
    float pool = exp(-zl * zl / 9.0) * exp(-dx * dx / 7.0);
    vec3 col = base + vec3(1.0, 0.6, 0.28) * pool * (0.05 + 0.16 * wet);
    #ifdef HAS_REFL
    vec2 st = vUv.xy / vUv.w;
    vec2 jit = (vec2(n2(vW.xz * 3.0), n2(vW.zx * 3.0 + 7.0)) - 0.5) * mix(0.02, 0.003, wet);
    float bl = mix(0.009, 0.002, wet);
    vec3 refl = texture2D(tDiffuse, st + jit).rgb * 0.4;
    refl += texture2D(tDiffuse, st + jit + vec2(bl, 0.0)).rgb * 0.15;
    refl += texture2D(tDiffuse, st + jit - vec2(bl, 0.0)).rgb * 0.15;
    refl += texture2D(tDiffuse, st + jit + vec2(0.0, bl * 2.0)).rgb * 0.15;
    refl += texture2D(tDiffuse, st + jit - vec2(0.0, bl * 2.0)).rgb * 0.15;
    col += refl * mix(0.16, 0.8, wet);
    #endif
    col = mix(col, uFog, smoothstep(uNear * 0.6, uFar, vDepth));
    gl_FragColor = vec4(min(max(col, vec3(0.0)), vec3(64.0)), 1.0);
  }
`;

// ---------- titik bercahaya (partikel data, lampu jalan, lampu antena) ----------
const dotVert = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aBlink;
  uniform float uPx;
  uniform float uTime;
  varying vec3 vC;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float on = aBlink < 0.0 ? 1.0 : step(0.55, fract(uTime * 0.6 + aBlink));
    vC = aColor * on * smoothstep(2.5, 7.0, -mv.z); // titik dekat kamera tidak jadi gumpalan putih
    gl_PointSize = min(aSize * uPx / -mv.z, 48.0);
    gl_Position = projectionMatrix * mv;
  }
`;
const dotFrag = /* glsl */ `
  varying vec3 vC;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vC * a * a, a);
  }
`;

// ---------- lensa: aberasi warna halus di tepi, vignette, grain film ----------
const cineShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.028 }, uVig: { value: 0.45 }, uCA: { value: 0.0009 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrain;
    uniform float uVig;
    uniform float uCA;
    varying vec2 vUv;
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec2 dir = c * uCA * (1.0 + r2 * 4.0);
      vec3 col = vec3(texture2D(tDiffuse, vUv + dir).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - dir).b);
      col *= 1.0 - uVig * smoothstep(0.08, 0.6, r2 * 2.0);
      col += (h(vUv * 917.0 + fract(uTime) * 37.0) - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

// ---------- utilitas ----------
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// teks bab, penghitung, progress bar: dipakai juga sebelum 3D siap (atau bila 3D gagal) supaya layar tidak kosong
export function createHud(root: HTMLElement) {
  const chapters = [...root.querySelectorAll<HTMLElement>('[data-j-chapter]')];
  const counter = root.querySelector<HTMLElement>('[data-j-count]');
  const bar = root.querySelector<HTMLElement>('[data-j-bar]');
  const hint = root.querySelector<HTMLElement>('[data-j-hint]');
  return (cur: number) => {
    chapters.forEach((el, i) => {
      const s0 = i * 0.25;
      const fadeIn = i === 0 ? smooth(0.01, 0.05, cur) : smooth(s0 + 0.015, s0 + 0.06, cur);
      const fadeOut = i === chapters.length - 1 ? 1 : 1 - smooth(s0 + 0.2, s0 + 0.24, cur);
      const a = fadeIn * fadeOut;
      el.style.opacity = a.toFixed(3);
      el.style.visibility = a < 0.02 ? 'hidden' : 'visible';
      el.style.transform = `translate3d(0, ${((1 - a) * 18).toFixed(1)}px, 0)`;
    });
    if (counter) counter.textContent = String(Math.min(chapters.length, Math.floor(cur * 4) + 1)).padStart(2, '0');
    if (bar) bar.style.setProperty('--jp', cur.toFixed(4));
    if (hint) hint.style.opacity = (1 - smooth(0.01, 0.05, cur)).toFixed(3);
  };
}

export function scrollProgress(root: HTMLElement) {
  const rect = root.getBoundingClientRect();
  return clamp(-rect.top / Math.max(1, root.offsetHeight - innerHeight));
}

export type JourneyApi = {
  setProgress: (p: number, immediate?: boolean) => void;
  renderAt: (time: number) => void;
};

// onFail dipanggil bila 3D berhenti di tengah jalan (konteks WebGL hilang, error, atau hasil render hitam)
export async function initJourney(root: HTMLElement, onFail: () => void = () => {}): Promise<JourneyApi | null> {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-j-canvas]')!;
  const stage = root.querySelector<HTMLElement>('[data-j-stage]')!;
  const hud = createHud(root);
  const params = new URLSearchParams(location.search);
  const capture = params.has('capture');

  const probe = document.createElement('canvas');
  if (!probe.getContext('webgl2')) {
    root.classList.add('j-nogl');
    return null;
  }

  const [THREE, { EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }, { ShaderPass }, { Reflector }] = await Promise.all([
    import('three'),
    import('three/examples/jsm/postprocessing/EffectComposer.js'),
    import('three/examples/jsm/postprocessing/RenderPass.js'),
    import('three/examples/jsm/postprocessing/UnrealBloomPass.js'),
    import('three/examples/jsm/postprocessing/OutputPass.js'),
    import('three/examples/jsm/postprocessing/ShaderPass.js'),
    import('three/examples/jsm/objects/Reflector.js'),
  ]);

  const small = matchMedia('(max-width: 760px)').matches;
  const lowPower = !params.has('hq') && (small || (navigator.hardwareConcurrency || 8) < 4);

  // ---------- renderer ----------
  let renderer: T.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    if (!renderer.getContext()) throw new Error('no context');
  } catch {
    root.classList.add('j-nogl');
    return null;
  }
  let dpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 320);

  // ---------- suasana ----------
  const lin = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b);
  const C = {
    fogCalm: lin(0.03, 0.034, 0.052),
    fogHot: lin(0.05, 0.014, 0.02),
    fogCold: lin(0.022, 0.026, 0.036),
    up: new THREE.Color('#1fc77e'),
    down: new THREE.Color('#f2555f'),
    holo: new THREE.Color('#8fd3ff'),
    hot: new THREE.Color('#ff4655'),
  };
  const FOG_NEAR = 22;
  const FOG_FAR = small ? 120 : 165;
  scene.fog = new THREE.Fog(C.fogCalm.clone(), FOG_NEAR, FOG_FAR);
  const moonDir = new THREE.Vector3(-0.42, 0.21, -1).normalize();

  // ---------- langit ----------
  const skyU = {
    uMoonDir: { value: moonDir },
    uTime: { value: 0 },
    uHot: { value: 0 },
    uCold: { value: 0 },
    uStars: { value: 1 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(100, 48, 24),
    new THREE.ShaderMaterial({
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      uniforms: skyU,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  // pantulan lingkungan: langit malam + bulan + cahaya kota di kejauhan
  {
    const env = new THREE.Scene();
    env.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(50, 32, 16),
        new THREE.ShaderMaterial({
          vertexShader: skyVert,
          fragmentShader: skyFrag,
          // bulan disembunyikan di pantulan agar tidak jadi titik silau di permukaan mengkilap
          uniforms: { uMoonDir: { value: new THREE.Vector3(0, -1, 0) }, uTime: { value: 0 }, uHot: { value: 0 }, uCold: { value: 0 }, uStars: { value: 0 } },
          side: THREE.BackSide,
          depthWrite: false,
        }),
      ),
    );
    const er = rng(5);
    for (let i = 0; i < 70; i++) {
      const a = er() * Math.PI * 2;
      const warm = er() < 0.6;
      const pm = new THREE.Mesh(
        new THREE.PlaneGeometry(0.6 + er() * 2.5, 0.3 + er() * 1.2),
        new THREE.MeshBasicMaterial({
          color: (warm ? lin(1, 0.7, 0.42) : lin(0.75, 0.86, 1)).multiplyScalar(0.6 + er() * 1.6),
          side: THREE.DoubleSide,
        }),
      );
      pm.position.set(Math.cos(a) * 40, -1 + er() * 9, Math.sin(a) * 40);
      pm.lookAt(0, pm.position.y, 0);
      env.add(pm);
    }
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(env, 0.02).texture;
    pmrem.dispose();
  }
  const moon = new THREE.DirectionalLight(lin(0.62, 0.7, 0.95), 1.1);
  moon.position.copy(moonDir).multiplyScalar(100);
  const hemi = new THREE.HemisphereLight(lin(0.1, 0.13, 0.22), lin(0.09, 0.06, 0.04), 1.5);
  scene.add(moon, moon.target, hemi);

  // ---------- data ----------
  const series = buildSeries();
  const DZ = 1.7; // jarak antar candle
  const Y = (v: number) => 3.2 + v * 0.7; // tinggi kamera mengikuti harga
  const Zi = (i: number) => -i * DZ;
  const zStart = 30;
  const zEnd = Zi(N) - 40;

  // ---------- kota ----------
  const r = rng(29);
  type Box = { x: number; y: number; z: number; w: number; h: number; d: number; kind: number; seed: number; lit: number };
  const boxes: Box[] = [];
  const beacons: number[] = [];
  const cell = small ? 4.6 : 3.7;
  const reach = small ? 38 : 64;
  for (let z = zStart; z > zEnd; z -= cell) {
    for (let x = 8.8; x < reach; x += cell) {
      for (const side of [-1, 1]) {
        if (r() < 0.08) continue;
        const near = x < 22;
        const w = cell * (0.62 + r() * 0.3);
        const d = cell * (0.62 + r() * 0.3);
        const h = near ? 6 + Math.pow(r(), 1.25) * 28 : 4 + Math.pow(r(), 1.6) * 24;
        const kr = r();
        const kind = kr < 0.4 ? 0 : kr < 0.72 ? 1 : 2;
        const seed = r();
        const lit = 0.14 + r() * 0.36;
        const cx = side * (x + w / 2 + (r() - 0.5) * 0.3);
        const cz = z - d / 2;
        boxes.push({ x: cx, y: 0, z: cz, w, h, d, kind, seed, lit });
        let topY = h;
        let tw = w;
        let td = d;
        // tingkat mundur di gedung tinggi
        if (h > 15 && r() < 0.55) {
          tw = w * (0.6 + r() * 0.18);
          td = d * (0.6 + r() * 0.18);
          const h2 = h * (0.14 + r() * 0.22);
          boxes.push({ x: cx, y: topY, z: cz, w: tw, h: h2, d: td, kind, seed, lit });
          topY += h2;
        }
        // unit AC / tangki di atap
        const units = 1 + Math.floor(r() * 3);
        for (let k = 0; k < units; k++) {
          const uw = 0.3 + r() * 0.5;
          boxes.push({
            x: cx + (r() - 0.5) * (tw - uw) * 0.8,
            y: topY,
            z: cz + (r() - 0.5) * (td - uw) * 0.8,
            w: uw,
            h: 0.2 + r() * 0.45,
            d: uw * (0.7 + r() * 0.6),
            kind: 3,
            seed: r(),
            lit: 0,
          });
        }
        // antena + lampu merah penerbangan di gedung tertinggi
        if (topY > 24 && r() < 0.6) {
          const ah = 1.5 + r() * 3;
          boxes.push({ x: cx, y: topY, z: cz, w: 0.07, h: ah, d: 0.07, kind: 3, seed: 0.5, lit: 0 });
          beacons.push(cx, topY + ah + 0.05, cz);
        }
      }
    }
  }
  // tiang lampu jalan (ikut material gedung, tipe 3)
  const poleZ: number[] = [];
  for (let z = 7; z > zEnd; z -= 14) poleZ.push(z);
  for (const z of poleZ)
    for (const s of [-1, 1]) {
      boxes.push({ x: s * 6.6, y: 0, z, w: 0.07, h: 2.6, d: 0.07, kind: 3, seed: 0.2, lit: 0 });
      boxes.push({ x: s * 6.25, y: 2.56, z, w: 0.75, h: 0.05, d: 0.06, kind: 3, seed: 0.2, lit: 0 });
    }

  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  const nb = boxes.length;
  const aKind = new Float32Array(nb);
  const aSeed = new Float32Array(nb);
  const aLit = new Float32Array(nb);
  const towerU = { uWinK: { value: 1 }, uLitAdd: { value: 0 } };
  const towerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, metalness: 0, envMapIntensity: 0.7 });
  towerMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, towerU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + towerVertHead)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + towerVertBody);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + towerFragHead)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfacade();\ndiffuseColor.rgb = fAlb;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.82, 0.05, fGlass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += fEmis;');
  };
  const towers = new THREE.InstancedMesh(bGeo, towerMat, nb);
  const m4 = new THREE.Matrix4();
  boxes.forEach((b, i) => {
    m4.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y + b.h / 2, b.z);
    towers.setMatrixAt(i, m4);
    aKind[i] = b.kind;
    aSeed[i] = b.seed;
    aLit[i] = b.lit;
  });
  bGeo.setAttribute('aKind', new THREE.InstancedBufferAttribute(aKind, 1));
  bGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 1));
  bGeo.setAttribute('aLit', new THREE.InstancedBufferAttribute(aLit, 1));
  scene.add(towers);

  // ---------- jalan ----------
  const roadGeo = new THREE.PlaneGeometry(2 * reach + 40, zStart - zEnd + 80);
  const roadU = { uFog: { value: C.fogCalm.clone() }, uNear: { value: FOG_NEAR }, uFar: { value: FOG_FAR } };
  let wet: T.Mesh | null = null;
  let wetU: Record<string, T.IUniform> | null = null;
  if (!lowPower) {
    wet = new Reflector(roadGeo, {
      clipBias: 0.003,
      textureWidth: 1024,
      textureHeight: 1024,
      color: 0x0a0f1a,
      shader: {
        name: 'WetRoad',
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, ...roadU },
        vertexShader: roadVertRefl,
        fragmentShader: '#define HAS_REFL\n' + roadFrag,
      },
    });
    wetU = (wet.material as T.ShaderMaterial).uniforms;
  }
  const plain = new THREE.Mesh(roadGeo, new THREE.ShaderMaterial({ vertexShader: roadVertPlain, fragmentShader: roadFrag, uniforms: roadU }));
  plain.visible = !wet;
  for (const g of wet ? [wet, plain] : [plain]) {
    g.rotation.x = -Math.PI / 2;
    g.position.set(0, 0, (zStart + zEnd) / 2);
    scene.add(g);
  }

  // ---------- titik cahaya: kepala lampu jalan, lampu antena, partikel data ----------
  const dotPx = { value: 600 };
  const dotTime = { value: 0 };
  function dots(pos: number[], color: T.Color, size: number, blink: boolean) {
    const n = pos.length / 3;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) color.toArray(c, i * 3);
    g.setAttribute('aColor', new THREE.BufferAttribute(c, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n).fill(size), 1));
    g.setAttribute('aBlink', new THREE.BufferAttribute(new Float32Array(n).map(() => (blink ? Math.random() : -1)), 1));
    const p = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        vertexShader: dotVert,
        fragmentShader: dotFrag,
        uniforms: { uPx: dotPx, uTime: dotTime },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    p.frustumCulled = false;
    scene.add(p);
    return p;
  }
  const lampPos: number[] = [];
  for (const z of poleZ) for (const s of [-1, 1]) lampPos.push(s * 5.9, 2.5, z);
  dots(lampPos, lin(3.2, 1.7, 0.75), 0.32, false);
  if (beacons.length) dots(beacons, lin(4, 0.15, 0.1), 0.45, true);

  // ---------- lalu lintas: mobil 3D (bodi, kabin kaca, roda, lampu depan & belakang) ----------
  // skala: 1 unit ~ 4 m, jadi sedan ~4,6 m = 1,15 unit
  const lanes = [
    { x: -1.45, dir: -1 },
    { x: -4.35, dir: -1 },
    { x: 1.45, dir: 1 },
    { x: 4.35, dir: 1 },
  ];
  const perLane = small ? 28 : 55;
  const L = zStart - zEnd;
  const tr = rng(77);
  const cars = lanes.flatMap((ln) =>
    Array.from({ length: perLane }, () => ({ x: ln.x + (tr() - 0.5) * 0.3, dir: ln.dir, base: tr() * L, speed: 2.4 + tr() * 2.2, s: 1.18 + tr() * 0.3 })),
  );
  const carGeo = (() => {
    const parts: T.BufferGeometry[] = [];
    const part = (w: number, h: number, d: number, x: number, y: number, z: number, col: number, glow: [number, number, number]) => {
      const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
      g.translate(x, y, z);
      const n = g.attributes.position.count;
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(col), 3));
      const gl = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) gl.set(glow, i * 3);
      g.setAttribute('aGlow', new THREE.BufferAttribute(gl, 3));
      parts.push(g);
    };
    // depan mobil = -z
    part(0.48, 0.17, 1.15, 0, 0.15, 0, 1, [0, 0, 0]); // bodi
    part(0.42, 0.15, 0.6, 0, 0.305, 0.06, 0.07, [0, 0, 0]); // kabin kaca gelap
    for (const wx of [-0.2, 0.2]) for (const wz of [-0.38, 0.38]) part(0.09, 0.13, 0.2, wx, 0.065, wz, 0.03, [0, 0, 0]); // roda
    for (const lx of [-0.16, 0.16]) {
      part(0.11, 0.05, 0.02, lx, 0.18, -0.58, 1, [9, 8.3, 7]); // lampu depan
      part(0.12, 0.045, 0.02, lx, 0.19, 0.58, 1, [6, 0.2, 0.1]); // lampu belakang
    }
    const n = parts.reduce((a, g) => a + g.attributes.position.count, 0);
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const glw = new Float32Array(n * 3);
    let o = 0;
    for (const g of parts) {
      pos.set(g.attributes.position.array as Float32Array, o);
      nor.set(g.attributes.normal.array as Float32Array, o);
      col.set(g.attributes.color.array as Float32Array, o);
      glw.set(g.attributes.aGlow.array as Float32Array, o);
      o += g.attributes.position.count * 3;
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aGlow', new THREE.BufferAttribute(glw, 3));
    return geo;
  })();
  const carMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.55, envMapIntensity: 1.4 });
  carMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aGlow;\nvarying vec3 vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;');
  };
  const carMesh = new THREE.InstancedMesh(carGeo, carMat, cars.length);
  carMesh.frustumCulled = false;
  const paints = ['#15171c', '#d9dbe0', '#8a8f98', '#5b0f14', '#0f2a4a', '#2b2f36', '#eceff3', '#3a3d24'];
  cars.forEach((_, i) => carMesh.setColorAt(i, new THREE.Color(paints[Math.floor(tr() * paints.length)])));
  scene.add(carMesh);
  const carM = new THREE.Matrix4();
  const carQ = [new THREE.Quaternion(), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)];
  const carP = new THREE.Vector3();
  const carS = new THREE.Vector3();
  function updateCars(t: number) {
    cars.forEach((c, i) => {
      const s = (c.base + c.speed * t) % L;
      carP.set(c.x, 0, c.dir < 0 ? zStart - s : zEnd + s);
      carS.setScalar(c.s);
      carM.compose(carP, carQ[c.dir < 0 ? 0 : 1], carS);
      carMesh.setMatrixAt(i, carM);
    });
    carMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------- post ----------
  const composer = new EffectComposer(
    renderer,
    // sebagian GPU HP tidak bisa render ke HalfFloat: tanpa cek ini hasilnya layar hitam
    new THREE.WebGLRenderTarget(1, 1, {
      type: renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
      samples: lowPower ? 0 : 4,
    }),
  );
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), small ? 0.38 : 0.42, 0.45, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const cine = new ShaderPass(cineShader);
  if (small) cine.uniforms.uCA.value = 0.0005;
  composer.addPass(cine);
  const heat = new THREE.PointLight('#ff3a48', 0, 90, 1.3);
  heat.position.set(0, Y(series[PEAK].h) + 4, Zi(PEAK));
  scene.add(heat);
  let useBloom = true;

  // ---------- bab 03: papan hologram 8 modul, naik seperti anak tangga ----------
  const modules = [...root.querySelectorAll<HTMLElement>('[data-j-module]')].map((el) => el.textContent?.trim() || '');
  await document.fonts?.ready;
  const font = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
  const panels = modules.map((title, k) => {
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 384;
    const g = cv.getContext('2d')!;
    const grd = g.createLinearGradient(0, 0, 1024, 0);
    grd.addColorStop(0, 'rgba(60,140,255,0.34)');
    grd.addColorStop(1, 'rgba(30,200,140,0.14)');
    g.fillStyle = grd;
    g.beginPath();
    if (g.roundRect) g.roundRect(8, 8, 1008, 368, 36);
    else g.rect(8, 8, 1008, 368); // Safari lama belum punya roundRect
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(160,215,255,0.85)';
    g.stroke();
    g.fillStyle = 'rgba(150,205,255,0.95)';
    g.font = `600 52px ui-monospace, SFMono-Regular, Menlo, monospace`;
    g.fillText(`MODUL ${String(k + 1).padStart(2, '0')}`, 64, 120);
    g.fillStyle = '#ffffff';
    let size = 104;
    g.font = `700 ${size}px ${font}`;
    while (g.measureText(title).width > 900 && size > 56) g.font = `700 ${(size -= 4)}px ${font}`;
    g.fillText(title, 64, 270);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(small ? 4.4 : 5.6, small ? 1.65 : 2.1),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0, fog: false }),
    );
    const at = MOD0 + k * STEP;
    m.position.set(small ? -0.4 : 0.4, Y(7.5) + (small ? 6 : 2.4) + k * 0.85, Zi(at));
    m.rotation.y = small ? 0.18 : 0.42;
    scene.add(m);
    return { m, at };
  });

  function resize() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    bloom.resolution.set(w * (lowPower ? 0.5 : 1), h * (lowPower ? 0.5 : 1));
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 68 : 50;
    camera.updateProjectionMatrix();
    dotPx.value = h * dpr * 0.9;
  }
  resize();
  addEventListener('resize', resize);

  // ---------- kamera mengikuti harga ----------
  const smoothY = series.map((_, i) => {
    let s = 0;
    let w = 0;
    for (let j = -5; j <= 5; j++) {
      const k = series[Math.min(N - 1, Math.max(0, i + j))];
      const wt = 1 - Math.abs(j) / 6;
      s += Y(Math.max(k.o, k.c)) * wt;
      w += wt;
    }
    return s / w;
  });
  const sampleY = (f: number) => {
    const i = Math.max(0, Math.min(N - 2, Math.floor(f)));
    const t = clamp(f - i);
    return smoothY[i] + (smoothY[i + 1] - smoothY[i]) * t;
  };
  const clearY = (a: number, b: number) => {
    let mx = 0;
    for (let i = Math.max(0, Math.floor(a)); i <= Math.min(N - 1, Math.ceil(b)); i++) mx = Math.max(mx, Y(series[i].h));
    return mx;
  };
  // progres 0..1 -> posisi candle; tiap bab dapat seperempat scroll
  const MODEND = MOD0 + (modules.length - 1) * STEP + 6;
  const keys = [3, 100, LOW + 17, MODEND, MODEND + 8];
  const fAt = (p: number) => {
    const s4 = clamp(p) * 4;
    const i = Math.min(3, Math.floor(s4));
    return keys[i] + (keys[i + 1] - keys[i]) * (s4 - i);
  };
  // anak tangga modul yang sudah dilewati kamera
  const stairLift = (f: number) => clamp((f - MOD0 + STEP * 0.6) / STEP, 0, modules.length - 1) * 0.85;

  const look = new THREE.Vector3();
  const fog = scene.fog as T.Fog;
  let camYs = 0;
  let snap = true;
  let target = 0;
  let cur = 0;
  let time = 0;

  function frame(dt: number) {
    time += dt;
    cur += (target - cur) * (1 - Math.exp(-dt * 3.2));
    const f = fAt(cur);
    const ahead = small ? 8 : 7;
    const sideX = small ? 2.2 : 4.6;
    const lift = stairLift(f);
    const camYTarget = Math.max(clearY(f - 1, f + 1) - 4, sampleY(f)) + (small ? 3.4 : 3.2) + lift;
    camYs = snap ? camYTarget : camYs + (camYTarget - camYs) * (1 - Math.exp(-dt * 2.6));
    snap = false;
    camera.position.set(sideX + Math.sin(time * 0.25) * 0.2, camYs + Math.sin(time * 0.4) * 0.1, Zi(f) + 7);
    look.set(small ? 0.4 : sideX * 0.6, Math.min(camYs + (small ? 1.2 : 0.6), Math.max(sampleY(f + ahead) + 4.5 + lift, camYs - 9)), Zi(f + ahead));
    // bab 04: kamera naik tinggi, melihat seluruh kota di bawah bulan
    const crane = smooth(0.76, 0.98, cur);
    if (crane > 0) {
      camera.position.x += crane * (small ? 6 : 14);
      camera.position.y += crane * (small ? 48 : 40);
      camera.position.z += crane * 30;
      look.x += crane * (small ? -6 : -10);
      look.y += crane * (small ? 34 : 30);
      look.z -= crane * 70;
    }
    camera.lookAt(look);
    sky.position.copy(camera.position);

    // suasana: tenang -> merah saat dipompa -> dingin setelah jatuh
    const hot = smooth(108, PEAK, f) * (1 - smooth(PEAK + 2, LOW, f));
    const cold = smooth(PEAK + 4, LOW + 4, f) * (1 - smooth(LOW + 10, MOD0, f));
    skyU.uHot.value = hot;
    skyU.uCold.value = cold;
    skyU.uTime.value = time;
    dotTime.value = time;
    fog.color.copy(C.fogCalm).lerp(C.fogHot, hot).lerp(C.fogCold, cold * 0.8);
    roadU.uFog.value.copy(fog.color);
    if (wetU) (wetU.uFog.value as T.Color).copy(fog.color);
    heat.intensity = hot * 260;
    hemi.color.setRGB(0.1, 0.13, 0.22).lerp(lin(0.3, 0.03, 0.05), hot * 0.3);
    towerU.uWinK.value = 1 - cold * 0.35;
    towerU.uLitAdd.value = smooth(0.8, 1, cur) * 0.45; // lampu kota menyala satu per satu
    fog.far = FOG_FAR + crane * 90;
    panels.forEach(({ m, at }) => {
      const mat = m.material as T.MeshBasicMaterial;
      mat.opacity = smooth(at - 19, at - 13, f) * (1 - smooth(at - 7.5, at - 5, f)) * (1 - crane);
      m.position.y += Math.sin(time * 0.9 + at) * 0.002;
    });
    cine.uniforms.uTime.value = time;

    updateCars(time);

    hud(cur);

    bloom.enabled = useBloom;
    composer.render(dt);
  }

  // ---------- scroll ----------
  function readScroll() {
    target = scrollProgress(root);
  }
  readScroll();
  cur = target;
  if (!capture) addEventListener('scroll', readScroll, { passive: true });

  // ---------- loop + penurunan kualitas bertahap ----------
  let running = false;
  let last = 0;
  let raf = 0;
  let slow = 0;
  let samples = 0;
  let dead = false;
  function fail() {
    if (dead) return;
    dead = true;
    running = false;
    cancelAnimationFrame(raf);
    io.disconnect();
    root.classList.remove('j-live');
    onFail();
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    fail();
  });
  // cek hasil render pertama: bila seluruh layar hitam, kembali ke tampilan tanpa 3D
  const gl = renderer.getContext();
  function looksBlack() {
    const px = new Uint8Array(4);
    let max = 0;
    for (let i = 1; i < 6; i++)
      for (let j = 1; j < 6; j++) {
        gl.readPixels(Math.floor((gl.drawingBufferWidth * i) / 6), Math.floor((gl.drawingBufferHeight * j) / 6), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        max = Math.max(max, px[0], px[1], px[2]);
      }
    return max < 6;
  }
  let checked = 0;
  function loop(now: number) {
    if (dead) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    try {
      frame(dt);
    } catch (err) {
      console.error(err);
      return fail();
    }
    if (checked < 3) {
      // diperiksa di frame ke-3 (frame awal bisa masih menyiapkan shader)
      if (++checked === 3) {
        if (looksBlack()) return fail();
        root.classList.add('j-live');
      }
    }
    samples++;
    if (dt > 0.028) slow++;
    if (samples === 90) {
      // berat: matikan pantulan jalan dulu, lalu bloom, lalu turunkan resolusi
      if (slow > 45 && wet?.visible) {
        wet.visible = false;
        plain.visible = true;
      } else if (slow > 45 && useBloom) useBloom = false;
      else if (slow > 45 && dpr > 1) {
        dpr = 1;
        resize();
      }
      samples = 0;
      slow = 0;
    }
    if (running) raf = requestAnimationFrame(loop);
  }
  const io = new IntersectionObserver(
    ([e]) => {
      if (capture) return;
      if (e.isIntersecting && !running) {
        running = true;
        last = 0;
        raf = requestAnimationFrame(loop);
      } else if (!e.isIntersecting && running) {
        running = false;
        cancelAnimationFrame(raf);
      }
    },
    { rootMargin: '100px' },
  );
  io.observe(root);
  root.classList.add('j-ready');
  if (capture) root.classList.add('j-live');

  return {
    setProgress(p: number, immediate = false) {
      target = clamp(p);
      if (immediate) {
        cur = target;
        snap = true;
      }
    },
    renderAt(t: number) {
      frame(t);
    },
  };
}
