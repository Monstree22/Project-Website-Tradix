// Perjalanan 3D (prototype): kamera terbang menyusuri "kota candlestick" mengikuti scroll.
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
const N = 172;

function buildSeries(): Candle[] {
  const r = rng(11);
  const closes: number[] = [];
  let p = 10;
  for (let i = 0; i < N; i++) {
    if (i < 92) p += (r() - 0.5) * 2.4 + (10 - p) * 0.12; // sideways, naik-turun terus
    else if (i < 102) p += (r() - 0.5) * 0.8 + (11 - p) * 0.25;
    else if (i <= PEAK) p = 11 + Math.pow((i - 102) / (PEAK - 102), 2.4) * 24 + (r() - 0.5) * 0.7; // dipompa
    else if (i <= LOW) p = 35 - Math.pow((i - PEAK) / (LOW - PEAK), 0.65) * 29.5 + (r() - 0.5) * 0.8; // dibuang
    else p += (r() - 0.5) * 0.9 + (6 - p) * 0.25;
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

// ---------- shader ----------
const groundVert = /* glsl */ `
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
const groundFrag = /* glsl */ `
  uniform vec3 uBase;
  uniform vec3 uEdge;
  uniform vec3 uFog;
  uniform float uNear;
  uniform float uFar;
  uniform float uCell;
  varying vec3 vW;
  varying float vDepth;
  void main() {
    vec2 p = vW.xz / uCell;
    vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p);
    float line = 1.0 - min(min(g.x, g.y), 1.0);
    vec3 col = uBase * 0.35 + uEdge * line * 0.22;
    col = mix(col, uFog, smoothstep(uNear * 0.6, uFar, vDepth));
    gl_FragColor = vec4(col, 1.0);
  }
`;
const skyVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;
const skyFrag = /* glsl */ `
  uniform vec3 uFog;
  uniform vec3 uTop;
  uniform vec3 uGlow;
  varying vec2 vUv;
  void main() {
    float y = vUv.y;
    vec3 col = mix(uFog, uTop, smoothstep(0.42, 1.0, y));
    col = mix(uFog, col, smoothstep(0.3, 0.46, y));
    col += uGlow * exp(-pow((y - 0.5) * 5.0, 2.0)) * 0.35;
    gl_FragColor = vec4(col, 1.0);
  }
`;
const flowVert = /* glsl */ `
  attribute float aSize;
  uniform float uPx;
  varying float vA;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vA = aSize;
    gl_PointSize = aSize * uPx / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const flowFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vA;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(uColor * (1.0 + a), a * uOpacity);
  }
`;

// gedung: material PBR + lampu jendela + garis tepi tipis (disuntik ke MeshStandardMaterial)
const towerVertHead = /* glsl */ `
  varying vec3 vLoc;
  varying vec3 vSz;
  varying vec3 vObjN;
  varying vec3 vWp;
  varying float vRnd;
`;
const towerVertBody = /* glsl */ `
  vec3 sz = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vSz = sz;
  vLoc = position * sz;
  vObjN = normal;
  vWp = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
  vRnd = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
`;
const towerFragHead = /* glsl */ `
  uniform vec3 uEdge;
  uniform float uEdgeK;
  uniform vec3 uWinWarm;
  uniform vec3 uWinCool;
  uniform float uWinK;
  varying vec3 vLoc;
  varying vec3 vSz;
  varying vec3 vObjN;
  varying vec3 vWp;
  varying float vRnd;
  float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;
const towerFragBody = /* glsl */ `
  {
    vec3 hs = vSz * 0.5;
    vec3 a = abs(vLoc);
    bool side = abs(vObjN.y) < 0.5;
    float d = abs(vObjN.x) > 0.5 ? hs.z - a.z : (abs(vObjN.z) > 0.5 ? hs.x - a.x : min(hs.x - a.x, hs.z - a.z));
    float edge = 1.0 - smoothstep(0.0, 0.04, d);
    float topE = 1.0 - smoothstep(0.0, 0.05, hs.y - vLoc.y);
    totalEmissiveRadiance += uEdge * (edge * 0.22 + (side ? topE * 0.5 : edge * 0.6)) * uEdgeK;
    if (side && vWp.y > 0.7 && d > 0.1) {
      float u = abs(vObjN.x) > 0.5 ? vLoc.z : vLoc.x;
      vec2 g = vec2(u / 0.4 + vRnd * 13.0 + vObjN.x * 5.0, vWp.y / 0.6);
      vec2 id = floor(g);
      vec2 f = fract(g);
      float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.28, f.y) * step(f.y, 0.78);
      float lit = step(0.66 + vRnd * 0.22, h21(id + vRnd * 31.0));
      vec3 wc = mix(uWinCool, uWinWarm, step(0.55, h21(id * 1.7 + 3.0)));
      float b = 0.35 + 0.65 * h21(id + 9.0);
      float px = max(fwidth(g.x), fwidth(g.y));
      float near = 1.0 - smoothstep(0.3, 0.9, px);
      totalEmissiveRadiance += wc * mix(0.045, win * lit * b, near) * uWinK;
    }
  }
`;
// jalan basah: pantulan kota (Reflector) dikaburkan dan diacak oleh genangan
const wetVert = /* glsl */ `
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
const wetFrag = /* glsl */ `
  uniform vec3 color;
  uniform sampler2D tDiffuse;
  uniform vec3 uFog;
  uniform vec3 uEdge;
  uniform float uNear;
  uniform float uFar;
  uniform float uCell;
  varying vec4 vUv;
  varying vec3 vW;
  varying float vDepth;
  float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    float n = vnoise(vW.xz * 0.28) * 0.65 + vnoise(vW.xz * 1.1) * 0.35;
    float wet = smoothstep(0.42, 0.62, n);
    vec2 st = vUv.xy / vUv.w;
    vec2 jit = (vec2(vnoise(vW.xz * 3.0), vnoise(vW.zx * 3.0 + 7.0)) - 0.5) * mix(0.02, 0.004, wet);
    float bl = mix(0.010, 0.0025, wet);
    vec3 refl = texture2D(tDiffuse, st + jit).rgb * 0.4;
    refl += texture2D(tDiffuse, st + jit + vec2(bl, 0.0)).rgb * 0.15;
    refl += texture2D(tDiffuse, st + jit - vec2(bl, 0.0)).rgb * 0.15;
    refl += texture2D(tDiffuse, st + jit + vec2(0.0, bl * 2.0)).rgb * 0.15;
    refl += texture2D(tDiffuse, st + jit - vec2(0.0, bl * 2.0)).rgb * 0.15;
    vec2 p = vW.xz / uCell;
    vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p);
    float line = 1.0 - min(min(g.x, g.y), 1.0);
    vec3 col = color * (0.55 + 0.45 * n) + refl * mix(0.28, 0.85, wet) + uEdge * line * 0.05;
    col = mix(col, uFog, smoothstep(uNear * 0.6, uFar, vDepth));
    gl_FragColor = vec4(col, 1.0);
  }
`;
// lensa: aberasi warna halus di tepi, vignette dan grain film
const cineShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.03 }, uVig: { value: 0.42 }, uCA: { value: 0.0011 } },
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

export type JourneyApi = {
  setProgress: (p: number, immediate?: boolean) => void;
  renderAt: (time: number) => void;
};

export async function initJourney(root: HTMLElement): Promise<JourneyApi | null> {
  const canvas = root.querySelector<HTMLCanvasElement>('[data-j-canvas]')!;
  const stage = root.querySelector<HTMLElement>('[data-j-stage]')!;
  const chapters = [...root.querySelectorAll<HTMLElement>('[data-j-chapter]')];
  const counter = root.querySelector<HTMLElement>('[data-j-count]');
  const bar = root.querySelector<HTMLElement>('[data-j-bar]');
  const hint = root.querySelector<HTMLElement>('[data-j-hint]');
  const tags = [...root.querySelectorAll<HTMLElement>('[data-j-tag]')];
  const capture = new URLSearchParams(location.search).has('capture');

  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) {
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
  const hq = new URLSearchParams(location.search).has('hq');
  const lowPower = !hq && (small || (navigator.hardwareConcurrency || 8) < 4);

  // ---------- renderer ----------
  let renderer: T.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, powerPreference: 'high-performance' });
  } catch {
    root.classList.add('j-nogl');
    return null;
  }
  let dpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(small ? 68 : 52, 1, 0.1, 260);

  // ---------- warna ----------
  const C = {
    fogCalm: new THREE.Color('#050b17'),
    fogHot: new THREE.Color('#1a0609'),
    fogCold: new THREE.Color('#04070d'),
    topCalm: new THREE.Color('#010205'),
    edgeCalm: new THREE.Color('#3f7dff'),
    edgeHot: new THREE.Color('#ff4655'),
    edgeCold: new THREE.Color('#5b6f99'),
    base: new THREE.Color('#0d1730'),
    up: new THREE.Color('#1fc77e'),
    down: new THREE.Color('#f2555f'),
    line: new THREE.Color('#9cc2ff'),
  };
  const FOG_NEAR = 18;
  const FOG_FAR = small ? 80 : 105;
  scene.fog = new THREE.Fog(C.fogCalm.clone(), FOG_NEAR, FOG_FAR);

  const shared = {
    uBase: { value: C.base.clone() },
    uEdge: { value: C.edgeCalm.clone() },
    uFog: { value: C.fogCalm.clone() },
    uNear: { value: FOG_NEAR },
    uFar: { value: FOG_FAR },
    uEdgeK: { value: 1.3 },
  };

  // ---------- langit ----------
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      uniforms: { uFog: shared.uFog, uTop: { value: C.topCalm }, uGlow: shared.uEdge },
      depthWrite: false,
      depthTest: false,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  // ---------- lingkungan malam (pantulan kaca gedung) ----------
  {
    const env = new THREE.Scene();
    env.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(50, 32, 16),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `varying vec3 vP; void main(){
            float y = vP.y;
            vec3 col = mix(vec3(0.05, 0.08, 0.18), vec3(0.004, 0.007, 0.018), smoothstep(0.0, 0.6, y));
            col = mix(col, vec3(0.01, 0.012, 0.02), smoothstep(0.0, -0.25, y));
            col += vec3(0.3, 0.5, 1.0) * exp(-pow(y * 10.0, 2.0)) * 0.5;
            gl_FragColor = vec4(col, 1.0); }`,
        }),
      ),
    );
    // papan cahaya kota di kejauhan supaya kaca punya kilau
    const er = rng(5);
    for (let i = 0; i < 26; i++) {
      const a = er() * Math.PI * 2;
      const pal = ['#5b9bff', '#1fc77e', '#ffffff', '#ffb36b'][Math.floor(er() * 4)];
      const pm = new THREE.Mesh(
        new THREE.PlaneGeometry(2 + er() * 6, 0.6 + er() * 3),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(pal).multiplyScalar(1.5 + er() * 3), side: THREE.DoubleSide }),
      );
      pm.position.set(Math.cos(a) * 40, 1 + er() * 12, Math.sin(a) * 40);
      pm.lookAt(0, pm.position.y, 0);
      env.add(pm);
    }
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(env, 0.035).texture;
    pmrem.dispose();
  }
  const moon = new THREE.DirectionalLight('#9fb6ff', 0.7);
  moon.position.set(-30, 50, 25);
  const hemi = new THREE.HemisphereLight('#2a3d6b', '#04060b', 0.6);
  scene.add(moon, hemi);

  // ---------- data ----------
  const series = buildSeries();
  const SY = 0.75; // skala harga -> tinggi
  const DZ = 1.7; // jarak antar candle
  const Y = (v: number) => v * SY;
  const Zi = (i: number) => -i * DZ;

  // ---------- kota ----------
  const box = new THREE.BoxGeometry(1, 1, 1);
  const towerU = {
    uEdge: shared.uEdge,
    uEdgeK: shared.uEdgeK,
    uWinWarm: { value: new THREE.Color('#ffcf94').multiplyScalar(1.6) },
    uWinCool: { value: new THREE.Color('#a9ccff').multiplyScalar(1.4) },
    uWinK: { value: 1 },
  };
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#141c2e', roughness: 0.28, metalness: 0.82, envMapIntensity: 1.1 });
  pillarMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, towerU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + towerVertHead)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + towerVertBody);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + towerFragHead)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + towerFragBody);
  };
  const bodyMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const r = rng(29);

  type Tower = { x: number; z: number; w: number; bw: number; o: number; c: number; h: number; l: number; glow: number };
  const towers: Tower[] = [];
  // deret utama = "jalan harga"
  series.forEach((k, i) => {
    towers.push({ x: 0, z: Zi(i), w: 0.72, bw: 0.72, o: Y(k.o), c: Y(k.c), h: Y(k.h), l: Y(k.l), glow: 2.1 });
  });
  // kota di kiri-kanan
  const cell = small ? 4.4 : 3.4;
  const reach = small ? 34 : 58;
  for (let z = 26; z > Zi(N) - 30; z -= cell) {
    for (let x = 8.5; x < reach; x += cell) {
      for (const side of [-1, 1]) {
        if (r() < 0.18) continue;
        const far = (x - 8) / reach;
        const top = 3 + Math.pow(r(), 1.4) * 17 + far * r() * 16;
        const w = 1.4 + r() * 1.6;
        const bh = 0.3 + r() * 1.1;
        const upc = r() < 0.55;
        const o = upc ? top : top + bh;
        const c = upc ? top + bh : top;
        towers.push({
          x: side * (x + (r() - 0.5) * cell * 0.5),
          z: z + (r() - 0.5) * cell * 0.5,
          w,
          bw: w * (0.32 + r() * 0.12),
          o,
          c,
          h: top + bh + r() * 1.2,
          l: top - r() * 0.8,
          glow: 0.45 + r() * 0.45,
        });
      }
    }
  }

  const n = towers.length;
  const pillars = new THREE.InstancedMesh(box, pillarMat, n);
  const bodies = new THREE.InstancedMesh(box, bodyMat, n);
  const wicks = new THREE.InstancedMesh(box, bodyMat, n);
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  towers.forEach((t, i) => {
    const lo = Math.min(t.o, t.c);
    const hi = Math.max(t.o, t.c);
    const bodyH = Math.max(0.14, hi - lo);
    const pillarTop = Math.max(0.05, t.x === 0 ? t.l - 0.35 : lo);
    m.makeScale(t.w, pillarTop, t.w).setPosition(t.x, pillarTop / 2, t.z);
    pillars.setMatrixAt(i, m);
    m.makeScale(t.bw, bodyH, t.bw).setPosition(t.x, lo + bodyH / 2, t.z);
    bodies.setMatrixAt(i, m);
    const ww = Math.max(0.06, t.bw * 0.12);
    m.makeScale(ww, t.h - t.l, ww).setPosition(t.x, (t.h + t.l) / 2, t.z);
    wicks.setMatrixAt(i, m);
    col.copy(t.c >= t.o ? C.up : C.down).multiplyScalar(t.c >= t.o ? t.glow : t.glow * 0.8);
    bodies.setColorAt(i, col);
    wicks.setColorAt(i, col.multiplyScalar(0.8));
  });
  scene.add(pillars, bodies, wicks);

  // ---------- tanah ----------
  // desktop: jalan basah yang memantulkan kota; HP: tanah biasa (lebih ringan)
  const groundGeo = new THREE.PlaneGeometry(260, 420);
  let wetU: Record<string, T.IUniform> | null = null;
  let wet: T.Mesh | null = null;
  if (!lowPower) {
    const refl = new Reflector(groundGeo, {
      clipBias: 0.003,
      textureWidth: 1024,
      textureHeight: 1024,
      color: 0x0a0f1a,
      shader: {
        name: 'WetStreet',
        uniforms: {
          color: { value: null },
          tDiffuse: { value: null },
          textureMatrix: { value: null },
          uFog: { value: new THREE.Color() },
          uEdge: { value: new THREE.Color() },
          uNear: { value: FOG_NEAR },
          uFar: { value: FOG_FAR },
          uCell: { value: cell },
        },
        vertexShader: wetVert,
        fragmentShader: wetFrag,
      },
    });
    wetU = (refl.material as T.ShaderMaterial).uniforms;
    wet = refl;
  }
  // tanah biasa: dipakai di HP, atau menggantikan jalan basah kalau perangkat ternyata berat
  const plain = new THREE.Mesh(
    groundGeo,
    new THREE.ShaderMaterial({ vertexShader: groundVert, fragmentShader: groundFrag, uniforms: { ...shared, uCell: { value: cell } } }),
  );
  plain.visible = !wet;
  for (const g of wet ? [wet, plain] : [plain]) {
    g.rotation.x = -Math.PI / 2;
    g.position.set(0, 0, Zi(N / 2));
    scene.add(g);
  }

  // ---------- garis harga ----------
  const pts = series.map((k, i) => new THREE.Vector3(0, Y(k.c) + 0.02, Zi(i)));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const lineMat = new THREE.MeshBasicMaterial({ color: C.line.clone().multiplyScalar(2.2) });
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, N * 6, 0.055, 6, false), lineMat);
  scene.add(tube);

  // partikel data mengalir di sepanjang garis
  const FLOW = small ? 120 : 220;
  const flowU = new Float32Array(FLOW).map(() => Math.random());
  const flowSpeed = new Float32Array(FLOW).map(() => 0.004 + Math.random() * 0.006);
  const flowPos = new Float32Array(FLOW * 3);
  const flowGeo = new THREE.BufferGeometry();
  flowGeo.setAttribute('position', new THREE.BufferAttribute(flowPos, 3));
  flowGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(FLOW).map(() => 0.12 + Math.random() * 0.22), 1));
  const flowMat = new THREE.ShaderMaterial({
    vertexShader: flowVert,
    fragmentShader: flowFrag,
    uniforms: { uColor: { value: C.line.clone() }, uOpacity: { value: 1 }, uPx: { value: 600 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const flow = new THREE.Points(flowGeo, flowMat);
  flow.frustumCulled = false;
  scene.add(flow);
  const tmpV = new THREE.Vector3();

  // debu melayang
  const DUST = small ? 1400 : 3200;
  const dustPos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 90;
    dustPos[i * 3 + 1] = Math.random() * 36;
    dustPos[i * 3 + 2] = 20 - Math.random() * (N * DZ + 60);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(DUST).map(() => 0.05 + Math.random() * 0.09), 1));
  const dustMat = new THREE.ShaderMaterial({
    vertexShader: flowVert,
    fragmentShader: flowFrag,
    uniforms: { uColor: { value: new THREE.Color('#6d8fd6') }, uOpacity: { value: 0.55 }, uPx: flowMat.uniforms.uPx },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);

  // ---------- post ----------
  const composer = new EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: lowPower ? 0 : 4 }),
  );
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), small ? 0.5 : 0.6, 0.4, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const cine = new ShaderPass(cineShader);
  if (small) cine.uniforms.uCA.value = 0.0006;
  composer.addPass(cine);
  const heat = new THREE.PointLight('#ff3a48', 0, 80, 1.4);
  heat.position.set(0, Y(series[PEAK].h) + 4, Zi(PEAK));
  scene.add(heat);
  let useBloom = true;

  function resize() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    bloom.resolution.set(w * (lowPower ? 0.5 : 1), h * (lowPower ? 0.5 : 1));
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 70 : 52;
    camera.updateProjectionMatrix();
    flowMat.uniforms.uPx.value = h * dpr * 0.9;
  }
  resize();
  addEventListener('resize', resize);

  // ---------- kamera mengikuti harga ----------
  // jalur kamera dihaluskan supaya tidak ikut bergetar setiap candle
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
  // progres 0..1 -> posisi candle; bab 01 = 0..0.5, bab 02 = 0.5..1
  const CH2 = 100;
  const fAt = (p: number) => (p < 0.5 ? 3 + (p / 0.5) * (CH2 - 3) : CH2 + ((p - 0.5) / 0.5) * (N - 14 - CH2));

  const look = new THREE.Vector3();
  const tagPos = [
    new THREE.Vector3(0, Y(series[PEAK].h) + 0.6, Zi(PEAK)),
    new THREE.Vector3(0, Y(series[LOW].l) - 0.6, Zi(LOW)),
  ];
  const fog = scene.fog as T.Fog;

  // puncak (high) tertinggi dalam rentang candle, untuk jarak aman kamera
  const clearY = (a: number, b: number) => {
    let mx = 0;
    for (let i = Math.max(0, Math.floor(a)); i <= Math.min(N - 1, Math.ceil(b)); i++) mx = Math.max(mx, Y(series[i].h));
    return mx;
  };
  let camYs = 0;
  let snap = true;
  let target = 0;
  let cur = 0;
  let time = 0;

  function frame(dt: number) {
    time += dt;
    cur += (target - cur) * (1 - Math.exp(-dt * 3.2));
    const f = fAt(cur);
    const ahead = small ? 7 : 6;
    const sideX = small ? 2.4 : 5;
    // tinggi kamera = puncak tertinggi di sekitar posisi kamera + jarak aman, supaya tidak menabrak candle
    const back = 7 / DZ;
    const camYTarget = Math.max(clearY(f - back - 1, f + 2), sampleY(f)) + (small ? 3.2 : 3.2);
    camYs = snap ? camYTarget : camYs + (camYTarget - camYs) * (1 - Math.exp(-dt * 2.6));
    snap = false;
    camera.position.set(sideX + Math.sin(time * 0.25) * 0.25, camYs + Math.sin(time * 0.4) * 0.12, Zi(f) + 7);
    look.set(small ? 0.4 : sideX * 0.62, Math.max(sampleY(f + ahead), camYs - 5) + 0.4, Zi(f + ahead));
    camera.lookAt(look);

    // suasana: biru tenang -> merah saat dipompa -> dingin setelah jatuh
    const hot = smooth(108, PEAK, f) * (1 - smooth(PEAK + 2, LOW, f));
    const cold = smooth(PEAK + 4, LOW + 4, f);
    shared.uEdge.value.copy(C.edgeCalm).lerp(C.edgeHot, hot).lerp(C.edgeCold, cold * 0.7);
    shared.uFog.value.copy(C.fogCalm).lerp(C.fogHot, hot).lerp(C.fogCold, cold * 0.8);
    shared.uEdgeK.value = 1.3 + hot * 0.9 - cold * 0.5;
    fog.color.copy(shared.uFog.value);
    heat.intensity = hot * 900;
    hemi.color.set('#2a3d6b').lerp(C.edgeHot, hot * 0.5);
    towerU.uWinK.value = 1 - cold * 0.45;
    if (wetU) {
      (wetU.uFog.value as T.Color).copy(shared.uFog.value);
      (wetU.uEdge.value as T.Color).copy(shared.uEdge.value);
    }
    cine.uniforms.uTime.value = time;
    flowMat.uniforms.uColor.value.copy(C.line).lerp(C.edgeHot, hot);
    lineMat.color.copy(C.line).lerp(C.edgeHot, hot * 0.8).multiplyScalar(2.2 - cold * 1.2);

    // partikel mengalir
    for (let i = 0; i < FLOW; i++) {
      flowU[i] = (flowU[i] + flowSpeed[i] * dt * (1 + hot * 2)) % 1;
      curve.getPointAt(flowU[i], tmpV);
      flowPos[i * 3] = tmpV.x + Math.sin(i * 7.1 + time) * 0.08;
      flowPos[i * 3 + 1] = tmpV.y + 0.05;
      flowPos[i * 3 + 2] = tmpV.z;
    }
    flowGeo.attributes.position.needsUpdate = true;
    dust.position.y = Math.sin(time * 0.1) * 0.6;

    // teks per bab
    chapters.forEach((el, i) => {
      const a = i === 0 ? smooth(0.03, 0.1, cur) * (1 - smooth(0.4, 0.48, cur)) : smooth(0.56, 0.64, cur) * (1 - smooth(0.93, 0.99, cur));
      el.style.opacity = a.toFixed(3);
      el.style.transform = `translate3d(0, ${((1 - a) * 18).toFixed(1)}px, 0)`;
      el.toggleAttribute('data-on', a > 0.5);
    });
    if (counter) counter.textContent = cur < 0.5 ? '01' : '02';
    if (bar) bar.style.setProperty('--jp', cur.toFixed(4));
    if (hint) hint.style.opacity = (1 - smooth(0.01, 0.05, cur)).toFixed(3);

    // label FOMO / panik mengikuti posisi 3D
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    tags.forEach((el, i) => {
      const at = i === 0 ? PEAK : LOW;
      const vis = smooth(at - 16, at - 8, f) * (1 - smooth(at + 3, at + 7, f));
      tmpV.copy(tagPos[i]).project(camera);
      const inFront = tmpV.z < 1;
      el.style.opacity = inFront ? vis.toFixed(3) : '0';
      el.style.transform = `translate3d(${((tmpV.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-tmpV.y * 0.5 + 0.5) * h).toFixed(1)}px, 0) translate(-50%, ${i === 0 ? '-120%' : '20%'})`;
    });

    bloom.enabled = useBloom;
    composer.render(dt);
  }

  // ---------- scroll ----------
  function readScroll() {
    const rect = root.getBoundingClientRect();
    const total = root.offsetHeight - innerHeight;
    target = clamp(-rect.top / Math.max(1, total));
  }
  readScroll();
  cur = target;
  addEventListener('scroll', readScroll, { passive: true });

  // ---------- loop + penurunan kualitas otomatis ----------
  let running = false;
  let last = 0;
  let raf = 0;
  let slow = 0;
  let samples = 0;
  function loop(now: number) {
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    frame(dt);
    // kalau berat (rata-rata > 28 ms per frame), matikan bloom lalu turunkan resolusi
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

  if (!capture) frame(0.016);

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
