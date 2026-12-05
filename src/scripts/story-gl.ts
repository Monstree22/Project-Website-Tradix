// Visual 3D untuk cerita scroll di beranda (three.js).
//   0 · market 24/7   : candle 3D tercetak satu per satu mengikuti scroll, tren naik, cincin jam 24 titik
//   1 · tanpa arah    : candle hijau besar (FOMO) lalu candle merah panjang (panik), dengan penanda
//   2 · 8 minggu      : tangga bertingkat 8 anak tangga; tiap minggu menyala dan bola "kamu" naik
//   3 · giliranmu     : poster event asli terbuka seperti kipas di depan cincin cahaya
// Label teks memakai HTML (bukan teks di kanvas) supaya tajam dan tidak menabrak tepi layar.

export type StoryState = { idx: number; local: number };

const C = 20; // jumlah candle
const W = 6; // lebar area grafik (unit dunia)
const STEPS = 8;

const GREEN = [0.12, 0.78, 0.49];
const RED = [0.95, 0.33, 0.37];

const rand = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

type Candle = { o: number; c: number; h: number; l: number };

// rangkaian harga penutupan -> candle (open = close sebelumnya), lalu dinormalkan ke [-1.5, 1.5]
function toCandles(closes: number[], start: number, wickSeed: number, wick: number[] = []): Candle[] {
  let prev = start;
  const raw = closes.map((c, i) => {
    const o = prev;
    prev = c;
    const extra = wick[i] ?? 0;
    return {
      o,
      c,
      h: Math.max(o, c) + 0.03 + rand(i + wickSeed) * 0.1 + extra,
      l: Math.min(o, c) - 0.03 - rand(i + wickSeed + 40) * 0.1,
    };
  });
  const lo = Math.min(...raw.map((k) => k.l));
  const hi = Math.max(...raw.map((k) => k.h));
  const f = (v: number) => -1.5 + ((v - lo) / (hi - lo)) * 3;
  return raw.map((k) => ({ o: f(k.o), c: f(k.c), h: f(k.h), l: f(k.l) }));
}

function series() {
  // 0: tren naik dengan koreksi kecil
  const s0: number[] = [];
  let p = 0;
  for (let i = 0; i < C; i++) {
    p += 0.22 + (rand(i + 7) - 0.42) * 1.1;
    s0.push(p);
  }
  const c0 = toCandles(s0, -0.1, 100);

  // 1: naik pelan, pump FOMO, puncak, dump panik, lalu datar di bawah
  const PEAK = Math.round(0.54 * (C - 1));
  const s1: number[] = [];
  const wick1: number[] = [];
  for (let i = 0; i < C; i++) {
    const t = i / (C - 1);
    let v: number;
    if (t < 0.32) v = t * 0.9 + (rand(i + 300) - 0.5) * 0.12;
    else if (i < PEAK) v = 0.29 + Math.pow((t - 0.32) / (0.54 - 0.32), 1.6) * 2.6;
    else if (i === PEAK) v = 2.85;
    else {
      const k = (t - 0.54) / 0.28;
      v = k < 1 ? 2.85 - smooth(k) * 3.05 : -0.2 + (rand(i + 500) - 0.5) * 0.14;
    }
    s1.push(v);
    wick1.push(i === PEAK ? 0.45 : 0);
  }
  const c1 = toCandles(s1, -0.05, 200, wick1);
  let low = PEAK + 1;
  for (let i = PEAK + 1; i < C; i++) if (c1[i].l < c1[low].l) low = i;
  return { sets: [c0, c1], peak: PEAK, low };
}

export async function initStoryGL(story: HTMLElement, state: StoryState, posters: string[]) {
  const canvas = story.querySelector<HTMLCanvasElement>('[data-story-canvas]');
  const labelsBox = story.querySelector<HTMLElement>('[data-story-labels]');
  if (!canvas || !labelsBox) return false;
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return false;

  const THREE = await import('three');
  type V3 = InstanceType<typeof THREE.Vector3>;
  const mobileQ = matchMedia('(max-width: 900px)');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 10);
  const world = new THREE.Group(); // posisi & skala menyesuaikan layar
  const tilt = new THREE.Group(); // goyang pelan / ikut pointer
  world.add(tilt);
  scene.add(world);

  // cahaya: candle & tangga berupa balok 3D yang ber-shading
  scene.add(new THREE.HemisphereLight(0xbcd2ff, 0x0b1430, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.8);
  key.position.set(4, 6, 8);
  const back = new THREE.PointLight(0x2f7bff, 25, 30);
  back.position.set(-4, 2, -4);
  scene.add(key, back);

  const haloTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const mkHalo = (color: number, size: number) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: haloTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    s.scale.setScalar(size);
    return s;
  };

  // ---------- candle (instanced: badan + sumbu) ----------
  const { sets, peak, low } = series();
  const cur: Candle[] = sets[0].map((k) => ({ ...k }));
  let from: Candle[] = cur.map((k) => ({ ...k }));
  let target = 0;
  let morph = 1;

  const box = new THREE.BoxGeometry(1, 1, 1);
  const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.15 });
  const wickMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const bodies = new THREE.InstancedMesh(box, bodyMat, C);
  const wicks = new THREE.InstancedMesh(box, wickMat, C);
  bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wicks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const col = new THREE.Color();
  for (let i = 0; i < C; i++) {
    bodies.setColorAt(i, col.setRGB(GREEN[0], GREEN[1], GREEN[2]));
    wicks.setColorAt(i, col);
  }
  tilt.add(bodies, wicks);
  const step = W / C;
  const bw = step * 0.66;
  const xOf = (i: number) => -W / 2 + (i + 0.5) * step;
  const lastGlow = mkHalo(0x1fc77e, 1.0);
  tilt.add(lastGlow);

  const dummy = new THREE.Object3D();
  const candleColor = (k: Candle) => (k.c >= k.o ? GREEN : RED);

  // ---------- adegan 0: cincin jam 24 titik ----------
  const clock = new THREE.Group();
  const tickGeo = new THREE.BoxGeometry(0.05, 0.26, 0.02);
  const tickMats = [0.55, 0.22].map(
    (o) => new THREE.MeshBasicMaterial({ color: 0x5b9bff, transparent: true, opacity: o, depthWrite: false, toneMapped: false }),
  );
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const m = new THREE.Mesh(tickGeo, tickMats[i % 6 ? 1 : 0]);
    m.position.set(Math.sin(a) * 2.9, Math.cos(a) * 2.9, 0);
    m.rotation.z = -a;
    if (!(i % 6)) m.scale.set(1.4, 1.6, 1);
    clock.add(m);
  }
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x5b9bff, transparent: true, opacity: 0.18, depthWrite: false, toneMapped: false });
  clock.add(new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.012, 8, 160), ringMat));
  clock.position.set(0, 0.05, -1.6);
  tilt.add(clock);

  // ---------- adegan 1: penanda FOMO & panik ----------
  const markGeo = new THREE.TorusGeometry(0.17, 0.035, 12, 48);
  const mkMark = (color: number) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(markGeo, new THREE.MeshBasicMaterial({ color, toneMapped: false })), mkHalo(color, 1.2));
    tilt.add(g);
    return g;
  };
  const markPeak = mkMark(0x1fc77e);
  const markLow = mkMark(0xf2555f);
  markPeak.position.set(xOf(peak), sets[1][peak].h + 0.22, 0.3);
  markLow.position.set(xOf(low), sets[1][low].l - 0.22, 0.3);

  // ---------- adegan 2: tangga bertingkat 8 minggu ----------
  const stairs = new THREE.Group();
  tilt.add(stairs);
  const sw = W / STEPS;
  const baseY = -1.75;
  const rise = 0.42;
  const stepMeshes = Array.from({ length: STEPS }, (_, k) => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x16233f,
      roughness: 0.4,
      metalness: 0.2,
      emissive: 0x000000,
      transparent: true,
    });
    const m = new THREE.Mesh(box, mat);
    const h = (k + 1) * rise;
    m.userData = { h, x: -W / 2 + (k + 0.5) * sw };
    // garis tepi atas yang menyala
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(sw * 0.94, 0.035, 1.24),
      new THREE.MeshBasicMaterial({ color: 0x5b9bff, transparent: true, toneMapped: false }),
    );
    stairs.add(m, edge);
    return { m, mat, edge, h, x: m.userData.x as number };
  });
  const climber = new THREE.Mesh(new THREE.SphereGeometry(0.15, 24, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  const climberGlow = mkHalo(0x1fc77e, 1.2);
  stairs.add(climber, climberGlow);
  const climbPos = new THREE.Vector3(stepMeshes[0].x, baseY + rise + 0.16, 0.1);

  // ---------- adegan 3: poster event asli + cincin cahaya ----------
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(2.55, 0.035, 12, 200),
    new THREE.MeshBasicMaterial({ color: 0x5bd6c0, transparent: true, opacity: 0, toneMapped: false }),
  );
  halo.position.set(0, 0.1, -1.4);
  const haloGlow = new THREE.Mesh(
    new THREE.TorusGeometry(2.55, 0.16, 12, 200),
    new THREE.MeshBasicMaterial({ color: 0x2f7bff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  haloGlow.position.copy(halo.position);
  tilt.add(halo, haloGlow);
  const posterGroup = new THREE.Group();
  posterGroup.position.z = -0.2;
  tilt.add(posterGroup);
  const loader = new THREE.TextureLoader();
  const posterMeshes = posters.map((src, i) => {
    const tex = loader.load(src);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const h = 2.5;
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(h * 0.8, h),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, toneMapped: false }),
    );
    const frame = new THREE.Mesh(
      new THREE.PlaneGeometry(h * 0.8 + 0.06, h + 0.06),
      new THREE.MeshBasicMaterial({ color: 0x5b9bff, transparent: true, opacity: 0, toneMapped: false }),
    );
    frame.position.z = -0.01;
    const g = new THREE.Group();
    g.add(frame, m);
    posterGroup.add(g);
    return { g, m, frame, i };
  });

  // ---------- lantai grid (desktop) & partikel ----------
  const grid = new THREE.GridHelper(16, 32, 0x2f7bff, 0x2f7bff);
  const gm = grid.material as InstanceType<typeof THREE.LineBasicMaterial>;
  gm.transparent = true;
  gm.opacity = 0.08;
  gm.depthWrite = false;
  grid.position.y = -2.1;
  tilt.add(grid);

  const pCount = mobileQ.matches ? 140 : 260;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (rand(i) - 0.5) * 14;
    pPos[i * 3 + 1] = (rand(i + 900) - 0.5) * 8;
    pPos[i * 3 + 2] = -1 - rand(i + 1800) * 5;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const particles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({ color: 0x7fa9ff, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  scene.add(particles);

  // ---------- label HTML ----------
  const mkLabel = (text: string, cls: string) => {
    const el = document.createElement('span');
    el.className = `gl-label ${cls}`;
    el.textContent = text;
    labelsBox.appendChild(el);
    return el;
  };
  const lClock = mkLabel('24 jam · 7 hari · tanpa libur', 'lab-clock');
  const lFomo = mkLabel('Beli karena FOMO', 'lab-up');
  const lPanic = mkLabel('Jual karena panik', 'lab-down');
  const lWeeks = stepMeshes.map((_, k) => mkLabel(`M${k + 1}`, 'lab-week'));
  const weekAnchors = stepMeshes.map((s) => {
    const o = new THREE.Object3D();
    o.position.set(s.x, baseY + s.h, 0.62);
    stairs.add(o);
    return o;
  });

  // ---------- ukuran & tata letak ----------
  let vw = 1;
  let vh = 1;
  const pin = story.querySelector<HTMLElement>('.story-pin')!;
  const layout = () => {
    const r = pin.getBoundingClientRect();
    vw = Math.max(1, r.width);
    vh = Math.max(1, r.height);
    const mobile = mobileQ.matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.6 : 2));
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;
    camera.updateProjectionMatrix();
    const visH = 2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360);
    const visW = visH * camera.aspect;
    grid.visible = !mobile;
    if (mobile) {
      // HP: visual mengisi ruang antara header dan teks
      const text = story.querySelector<HTMLElement>('.story-text');
      const top = 84;
      const bottom = text ? text.getBoundingClientRect().top - r.top - 8 : vh * 0.5;
      const regionH = Math.max(120, bottom - top);
      const s = Math.min(1, (visW * 0.9) / (W + 0.4), ((regionH / vh) * visH) / 4.4);
      world.scale.setScalar(s);
      world.position.set(0, visH * (0.5 - (top + regionH / 2) / vh), 0);
    } else {
      // desktop: visual di kolom kanan
      const s = Math.min(1, (visW * 0.42) / (W + 0.8), (visH * 0.7) / 5.6);
      world.scale.setScalar(s);
      world.position.set(visW * 0.22, -0.1, 0);
    }
  };
  layout();
  new ResizeObserver(layout).observe(pin);

  // ---------- pointer (desktop) ----------
  const pointer = { x: 0, y: 0 };
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    story.addEventListener('pointermove', (e) => {
      pointer.x = (e.clientX / innerWidth - 0.5) * 2;
      pointer.y = (e.clientY / innerHeight - 0.5) * 2;
    });
  }

  // ---------- loop ----------
  const mix = [1, 0, 0, 0];
  let drawn = 0;
  let last = performance.now();
  let running = false;
  let raf = 0;
  const tmp = new THREE.Vector3();

  const place = (el: HTMLElement, obj: { getWorldPosition: (v: V3) => unknown }, op: number, dy: number) => {
    obj.getWorldPosition(tmp);
    tmp.project(camera);
    const w = el.offsetWidth;
    let x = (tmp.x * 0.5 + 0.5) * vw - w / 2;
    x = Math.max(12, Math.min(vw - w - 30, x));
    const y = (-tmp.y * 0.5 + 0.5) * vh + dy;
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    el.style.opacity = op.toFixed(3);
  };
  const anchor = new THREE.Object3D();
  anchor.position.set(0, 3.35, -1.6);
  tilt.add(anchor);

  const frame = (now: number) => {
    raf = running ? requestAnimationFrame(frame) : 0;
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    const t = now / 1000;
    const idx = state.idx;
    const local = state.local;
    const mobile = mobileQ.matches;

    // candle berubah bentuk antara adegan 0 dan 1
    const want = Math.min(1, idx > 1 ? 0 : idx);
    if (idx <= 1 && want !== target) {
      from = cur.map((k) => ({ ...k }));
      target = want;
      morph = 0;
    }
    if (morph < 1) {
      morph = Math.min(1, morph + dt / 0.8);
      const e = smooth(morph);
      sets[target].forEach((k, i) => {
        const f = from[i];
        cur[i] = { o: f.o + (k.o - f.o) * e, c: f.c + (k.c - f.c) * e, h: f.h + (k.h - f.h) * e, l: f.l + (k.l - f.l) * e };
      });
    }

    // progres cetak mengikuti scroll di dalam adegan
    const goal = idx === 3 ? 1 : Math.min(1, 0.1 + local * 1.5);
    drawn = clamp01(drawn + (goal - drawn) * Math.min(1, dt * 7));
    for (let k = 0; k < 4; k++) mix[k] += ((k === idx ? 1 : 0) - mix[k]) * Math.min(1, dt * 5);
    const pulse = 1 + Math.sin(t * 4) * 0.12;

    // ---- candle ----
    const cVis = clamp01(mix[0] + mix[1]);
    const shown = drawn * C;
    let lastI = -1;
    for (let i = 0; i < C; i++) {
      const k = cur[i];
      const a = smooth(clamp01(shown - i)) * cVis;
      const cc = k.o + (k.c - k.o) * a;
      const bh = Math.max(0.025, Math.abs(cc - k.o));
      const x = xOf(i);
      dummy.position.set(x, (k.o + cc) / 2, 0);
      const on = a > 0.001 ? 1 : 0.0001;
      dummy.scale.set(bw * on * (0.4 + 0.6 * cVis), bh * on, 0.4 * on * (0.4 + 0.6 * cVis));
      dummy.updateMatrix();
      bodies.setMatrixAt(i, dummy.matrix);
      const mid = (k.o + cc) / 2;
      const hh = mid + (k.h - mid) * a;
      const ll = mid + (k.l - mid) * a;
      dummy.position.set(x, (hh + ll) / 2, 0);
      dummy.scale.set(0.045 * on, Math.max(0.0001, hh - ll), 0.045 * on);
      dummy.updateMatrix();
      wicks.setMatrixAt(i, dummy.matrix);
      const rgb = candleColor({ ...k, c: cc === k.o ? k.c : cc });
      col.setRGB(rgb[0], rgb[1], rgb[2]);
      bodies.setColorAt(i, col);
      wicks.setColorAt(i, col);
      if (a > 0.5) lastI = i;
    }
    bodies.visible = wicks.visible = cVis > 0.02;
    bodies.instanceMatrix.needsUpdate = true;
    wicks.instanceMatrix.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    if (wicks.instanceColor) wicks.instanceColor.needsUpdate = true;
    lastGlow.visible = lastI >= 0 && cVis > 0.05;
    if (lastI >= 0) {
      const k = cur[lastI];
      lastGlow.position.set(xOf(lastI), k.c, 0.3);
      const rgb = candleColor(k);
      (lastGlow.material as InstanceType<typeof THREE.SpriteMaterial>).color.setRGB(rgb[0], rgb[1], rgb[2]);
      lastGlow.scale.setScalar(0.9 * pulse * cVis);
    }

    // ---- adegan 0 ----
    clock.rotation.z = -t * 0.12;
    tickMats[0].opacity = 0.55 * mix[0];
    tickMats[1].opacity = 0.22 * mix[0];
    ringMat.opacity = 0.18 * mix[0];
    clock.scale.setScalar(0.85 + 0.15 * mix[0]);

    // ---- adegan 1 ----
    const showPeak = mix[1] * (shown > peak + 1 ? 1 : 0);
    const showLow = mix[1] * (shown > low + 1 ? 1 : 0);
    markPeak.scale.setScalar(0.001 + showPeak * pulse);
    markLow.scale.setScalar(0.001 + showLow * pulse);
    markPeak.visible = showPeak > 0.01;
    markLow.visible = showLow > 0.01;

    // ---- adegan 2: tangga ----
    const sVis = mix[2];
    stairs.visible = sVis > 0.01;
    const reached = Math.min(STEPS - 1, Math.floor(drawn * STEPS * 1.02));
    stepMeshes.forEach((s, k) => {
      const grow = smooth(clamp01(sVis * 1.6 - k * 0.07));
      const h = Math.max(0.001, s.h * grow);
      s.m.position.set(s.x, baseY + h / 2, 0);
      s.m.scale.set(sw * 0.94, h, 1.2);
      s.edge.position.set(s.x, baseY + h, 0);
      s.edge.visible = grow > 0.05;
      const lit = k <= reached && sVis > 0.5;
      const tgt = lit ? 1 : 0;
      const cur = (s.m.userData.lit as number | undefined) ?? 0;
      const lv = cur + (tgt - cur) * Math.min(1, dt * 6);
      s.m.userData.lit = lv;
      // dari navy gelap ke biru-hijau menyala sesuai urutan minggu
      const g = k / (STEPS - 1);
      s.mat.color.setRGB(0.09 + lv * (0.18 - 0.05 * g), 0.14 + lv * (0.42 + 0.25 * g), 0.25 + lv * (0.75 - 0.35 * g));
      s.mat.emissive.setRGB(lv * 0.03, lv * (0.08 + 0.06 * g), lv * (0.16 - 0.06 * g));
      s.mat.opacity = Math.min(1, sVis * 1.5);
      (s.edge.material as InstanceType<typeof THREE.MeshBasicMaterial>).opacity = sVis * (0.25 + lv * 0.75);
    });
    const tgtStep = stepMeshes[reached];
    climbPos.set(tgtStep.x, baseY + tgtStep.h + 0.17, 0.1);
    climber.position.lerp(climbPos, Math.min(1, dt * 6));
    // lompatan kecil saat berpindah anak tangga
    const hop = Math.abs(climber.position.x - climbPos.x) > 0.05 ? 0.18 : 0;
    climber.position.y += hop * Math.min(1, dt * 6);
    climberGlow.position.copy(climber.position);
    climber.scale.setScalar(sVis > 0.4 ? 1 : 0.001);
    climberGlow.scale.setScalar(1.2 * pulse * sVis);

    // ---- adegan 3: poster ----
    const n = posterMeshes.length;
    posterMeshes.forEach(({ g, m, frame: fr, i }) => {
      const o = smooth(clamp01(mix[3] * 1.4 - i * 0.12));
      const off = i - (n - 1) / 2;
      g.position.set(off * 1.25 * o, -0.15 - Math.abs(off) * 0.18 * o + (1 - o) * -0.8, off * -0.05 + Math.sin(t * 0.8 + i) * 0.05);
      g.rotation.set(0, off * -0.22 * o, off * -0.11 * o);
      g.scale.setScalar(0.85 + 0.15 * o);
      (m.material as InstanceType<typeof THREE.MeshBasicMaterial>).opacity = o;
      (fr.material as InstanceType<typeof THREE.MeshBasicMaterial>).opacity = o * 0.35;
      g.visible = o > 0.01;
    });
    (halo.material as InstanceType<typeof THREE.MeshBasicMaterial>).opacity = mix[3] * 0.9;
    (haloGlow.material as InstanceType<typeof THREE.MeshBasicMaterial>).opacity = mix[3] * 0.18;
    halo.scale.setScalar(0.8 + 0.2 * mix[3]);
    haloGlow.scale.copy(halo.scale);
    halo.visible = haloGlow.visible = mix[3] > 0.01;

    // ---- kamera halus ----
    const yaw = idx === 2 ? -0.32 : 0; // tangga sedikit menyamping supaya terlihat 3D
    tilt.rotation.y += (yaw + Math.sin(t * 0.35) * 0.12 + pointer.x * 0.2 - tilt.rotation.y) * Math.min(1, dt * 3);
    tilt.rotation.x += ((idx === 2 ? 0.28 : 0.12) + pointer.y * 0.08 - tilt.rotation.x) * Math.min(1, dt * 3);
    particles.rotation.y = t * 0.02;

    renderer.render(scene, camera);

    // ---- label HTML ----
    place(lClock, anchor, mix[0] > 0.5 && !mobile ? mix[0] : 0, -12);
    place(lFomo, markPeak, showPeak > 0.5 ? showPeak : 0, -46);
    place(lPanic, markLow, showLow > 0.5 ? showLow : 0, 22);
    lWeeks.forEach((el, k) => {
      el.classList.toggle('lit', k <= reached);
      const show = sVis > 0.6 && (!mobile || k % 2 === 0 || k === STEPS - 1);
      place(el, weekAnchors[k], show ? sVis : 0, 8);
    });
  };

  const start = () => {
    if (running) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
  let inView = true;
  new IntersectionObserver((es) => {
    inView = es[0].isIntersecting;
    if (inView && !document.hidden) start();
    else stop();
  }).observe(story);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : inView && start()));
  story.classList.add('gl');
  start();
  return true;
}
