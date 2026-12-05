// Visual 3D untuk cerita scroll di beranda (three.js).
// Satu garis harga 3D bercahaya yang berubah bentuk di tiap adegan, mengikuti scroll:
//   0 · market 24/7     : garis naik-turun terus, dengan cincin jam 24 titik di belakang
//   1 · tanpa arah      : naik tajam (FOMO) lalu jatuh (panik), dengan penanda di puncak & dasar
//   2 · 8 minggu        : garis menanjak bertahap melewati 8 titik minggu yang menyala
//   3 · giliranmu       : garis melingkar jadi halo di belakang poster event asli yang terbuka
// Label teks memakai HTML (bukan teks di kanvas) supaya tajam dan tidak menabrak tepi layar.

export type StoryState = { idx: number; local: number };

const N = 96; // titik kontrol per bentuk
const TUBE = 320; // segmen tabung
const RAD = 8; // sisi tabung
const W = 6; // lebar grafik (unit dunia)

const GREEN = [0.12, 0.78, 0.49];
const RED = [0.95, 0.33, 0.37];
const BLUE = [0.36, 0.61, 1];

const rand = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const smooth = (t: number) => t * t * (3 - 2 * t);

// ---------- bentuk tiap adegan (x, y, z) + warna per titik ----------
function shapes() {
  const s0: number[][] = [];
  const s1: number[][] = [];
  const s2: number[][] = [];
  const s3: number[][] = [];
  const c0: number[][] = [];
  const c1: number[][] = [];
  const c2: number[][] = [];
  const c3: number[][] = [];
  const PEAK = 0.47;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const x = -W / 2 + t * W;
    // 0: tren naik dengan zig-zag
    const zig = (Math.floor(t * 16) % 2 ? -1 : 1) * (0.18 + rand(i) * 0.12) * ((t * 16) % 1);
    s0.push([x, -1.25 + 2.3 * t + zig * 0.9, Math.sin(t * Math.PI * 2) * 0.5]);
    c0.push(GREEN);
    // 1: pump lalu dump
    let y: number;
    if (t <= PEAK) y = -1.2 + 2.75 * Math.pow(t / PEAK, 2.4);
    else {
      const k = (t - PEAK) / (1 - PEAK);
      y = 1.55 - 2.95 * smooth(Math.min(1, k * 1.5)) + Math.sin(k * 9) * 0.06 * (1 - k);
    }
    s1.push([x, y + (rand(i + 50) - 0.5) * 0.06, Math.sin(t * Math.PI) * 0.6]);
    const red = smooth(Math.min(1, Math.max(0, (t - PEAK) / 0.04)));
    c1.push(GREEN.map((g, j) => g + (RED[j] - g) * red));
    // 2: tangga 8 minggu
    const f = t * 8;
    const step = Math.floor(Math.min(7.999, f));
    const inStep = f - step;
    const rise = smooth(Math.min(1, Math.max(0, (inStep - 0.62) / 0.38)));
    s2.push([x, -1.35 + ((step + rise) / 8) * 2.7, -0.3 + t * 0.6]);
    c2.push(BLUE.map((b, j) => b + (GREEN[j] - b) * t));
    // 3: halo melingkar di belakang poster
    const a = Math.PI / 2 - t * Math.PI * 2;
    s3.push([Math.cos(a) * 2.55, Math.sin(a) * 2.55 + 0.1, -1.4]);
    c3.push(BLUE.map((b, j) => b + (GREEN[j] - b) * (0.5 + 0.5 * Math.sin(t * Math.PI * 2))));
  }
  // posisi titik minggu (tengah tiap anak tangga)
  const nodes = Array.from({ length: 8 }, (_, k) => {
    const t = (k + 0.3) / 8;
    return { t, p: [-W / 2 + t * W, -1.35 + (k / 8) * 2.7, -0.3 + t * 0.6] };
  });
  const peakI = Math.round(PEAK * (N - 1));
  const lowT = 0.8;
  return {
    pts: [s0, s1, s2, s3],
    cols: [c0, c1, c2, c3],
    nodes,
    marks: { peakT: PEAK, lowT, peak: s1[peakI], low: s1[Math.round(lowT * (N - 1))] },
  };
}

export async function initStoryGL(story: HTMLElement, state: StoryState, posters: string[]) {
  const canvas = story.querySelector<HTMLCanvasElement>('[data-story-canvas]');
  const labelsBox = story.querySelector<HTMLElement>('[data-story-labels]');
  if (!canvas || !labelsBox) return false;
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return false;

  const THREE = await import('three');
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

  const { pts, cols, nodes, marks } = shapes();
  const V = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);

  // ---------- garis harga (tabung + cahaya) ----------
  let cur = pts[0].map(V);
  let curCol = cols[0].map((c) => [...c]);
  let fromPts = cur.map((v) => v.clone());
  let fromCol = curCol.map((c) => [...c]);
  let morph = 1;
  let target = 0;

  const coreMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const glowMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const core = new THREE.Mesh(new THREE.BufferGeometry(), coreMat);
  const glow = new THREE.Mesh(new THREE.BufferGeometry(), glowMat);
  tilt.add(glow, core);
  let curve = new THREE.CatmullRomCurve3(cur);

  const colorize = (geo: InstanceType<typeof THREE.BufferGeometry>) => {
    const uv = geo.getAttribute('uv');
    const out = new Float32Array(uv.count * 3);
    for (let i = 0; i < uv.count; i++) {
      const f = uv.getX(i) * (N - 1);
      const a = Math.floor(f);
      const b = Math.min(N - 1, a + 1);
      const k = f - a;
      for (let j = 0; j < 3; j++) out[i * 3 + j] = curCol[a][j] + (curCol[b][j] - curCol[a][j]) * k;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
  };
  const rebuild = () => {
    curve = new THREE.CatmullRomCurve3(cur);
    const g1 = new THREE.TubeGeometry(curve, TUBE, 0.045, RAD, false);
    const g2 = new THREE.TubeGeometry(curve, TUBE, 0.16, RAD, false);
    colorize(g1);
    colorize(g2);
    core.geometry.dispose();
    glow.geometry.dispose();
    core.geometry = g1;
    glow.geometry = g2;
  };
  rebuild();

  // kepala garis
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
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
  const headGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: haloTex, color: 0x1fc77e, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  headGlow.scale.setScalar(1.1);
  tilt.add(head, headGlow);

  // ---------- lantai grid untuk kedalaman ----------
  const grid = new THREE.GridHelper(16, 32, 0x2f7bff, 0x2f7bff);
  const gm = grid.material as InstanceType<typeof THREE.LineBasicMaterial>;
  gm.transparent = true;
  gm.opacity = 0.09;
  gm.depthWrite = false;
  grid.position.y = -2.1;
  tilt.add(grid);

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
  const markGeo = new THREE.TorusGeometry(0.16, 0.035, 12, 48);
  const mkMark = (color: number) => {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(markGeo, new THREE.MeshBasicMaterial({ color, transparent: true, toneMapped: false }));
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: haloTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    halo.scale.setScalar(1.3);
    g.add(ring, halo);
    tilt.add(g);
    return g;
  };
  const markPeak = mkMark(0x1fc77e);
  const markLow = mkMark(0xf2555f);
  markPeak.position.copy(V(marks.peak));
  markLow.position.copy(V(marks.low));

  // ---------- adegan 2: 8 titik minggu ----------
  const nodeGeo = new THREE.SphereGeometry(0.13, 20, 20);
  const nodeMeshes = nodes.map((n) => {
    const m = new THREE.Mesh(nodeGeo, new THREE.MeshBasicMaterial({ color: 0x1b2a4a, transparent: true, toneMapped: false }));
    m.position.copy(V(n.p));
    tilt.add(m);
    return m;
  });

  // ---------- adegan 3: poster event asli ----------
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

  // ---------- partikel ----------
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
  const lWeeks = nodes.map((_, k) => mkLabel(`M${k + 1}`, 'lab-week'));

  // ---------- ukuran & tata letak ----------
  let vw = 1;
  let vh = 1;
  const layout = () => {
    const r = story.querySelector<HTMLElement>('.story-pin')!.getBoundingClientRect();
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
  const ro = new ResizeObserver(layout);
  ro.observe(story.querySelector('.story-pin')!);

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

  const place = (el: HTMLElement, obj: { getWorldPosition: (v: InstanceType<typeof THREE.Vector3>) => unknown }, op: number, dy: number) => {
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
  tilt.add(anchor);

  const frame = (now: number) => {
    raf = running ? requestAnimationFrame(frame) : 0;
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    const t = now / 1000;
    const idx = state.idx;
    const local = state.local;

    // ganti bentuk saat adegan berubah
    if (idx !== target) {
      fromPts = cur.map((v) => v.clone());
      fromCol = curCol.map((c) => [...c]);
      target = idx;
      morph = 0;
    }
    if (morph < 1) {
      morph = Math.min(1, morph + dt / 0.85);
      const e = smooth(morph);
      const tp = pts[target];
      const tc = cols[target];
      for (let i = 0; i < N; i++) {
        cur[i].set(
          fromPts[i].x + (tp[i][0] - fromPts[i].x) * e,
          fromPts[i].y + (tp[i][1] - fromPts[i].y) * e,
          fromPts[i].z + (tp[i][2] - fromPts[i].z) * e,
        );
        for (let j = 0; j < 3; j++) curCol[i][j] = fromCol[i][j] + (tc[i][j] - fromCol[i][j]) * e;
      }
      rebuild();
    }

    // panjang garis mengikuti scroll di dalam adegan
    const want = idx === 3 ? 1 : Math.min(1, 0.12 + local * 1.5);
    drawn = Math.max(0, Math.min(1, drawn + (want - drawn) * Math.min(1, dt * 7)));
    const segs = Math.max(1, Math.round(drawn * TUBE));
    core.geometry.setDrawRange(0, segs * RAD * 6);
    glow.geometry.setDrawRange(0, segs * RAD * 6);
    curve.getPointAt(Math.min(1, segs / TUBE), head.position);
    headGlow.position.copy(head.position);
    const hc = curCol[Math.min(N - 1, Math.round(drawn * (N - 1)))];
    (headGlow.material as InstanceType<typeof THREE.SpriteMaterial>).color.setRGB(hc[0], hc[1], hc[2]);
    head.visible = headGlow.visible = idx !== 3;
    const pulse = 1 + Math.sin(t * 4) * 0.12;
    headGlow.scale.setScalar(1.1 * pulse);

    for (let k = 0; k < 4; k++) mix[k] += ((k === idx ? 1 : 0) - mix[k]) * Math.min(1, dt * 5);

    // adegan 0
    clock.rotation.z = -t * 0.12;
    tickMats[0].opacity = 0.55 * mix[0];
    tickMats[1].opacity = 0.22 * mix[0];
    ringMat.opacity = 0.18 * mix[0] + 0.1 * mix[3];
    clock.scale.setScalar(0.85 + 0.15 * mix[0]);

    // adegan 1
    const showPeak = mix[1] * (drawn > marks.peakT ? 1 : 0);
    const showLow = mix[1] * (drawn > marks.lowT ? 1 : 0);
    [
      [markPeak, showPeak],
      [markLow, showLow],
    ].forEach(([g, o]) => {
      const grp = g as InstanceType<typeof THREE.Group>;
      grp.scale.setScalar(0.001 + (o as number) * pulse);
      grp.visible = (o as number) > 0.01;
    });

    // adegan 2
    nodeMeshes.forEach((m, k) => {
      const lit = drawn > nodes[k].t ? 1 : 0;
      const mat = m.material as InstanceType<typeof THREE.MeshBasicMaterial>;
      mat.color.setRGB(0.11 + lit * 0.25, 0.17 + lit * 0.45, 0.29 + lit * 0.71);
      mat.opacity = mix[2];
      m.scale.setScalar(0.001 + mix[2] * (lit ? 1.15 : 0.85));
      m.visible = mix[2] > 0.01;
    });

    // adegan 3: poster terbuka seperti kipas
    const n = posterMeshes.length;
    posterMeshes.forEach(({ g, m, frame: fr, i }) => {
      const o = smooth(Math.min(1, Math.max(0, mix[3] * 1.4 - i * 0.12)));
      const off = i - (n - 1) / 2;
      g.position.set(off * 1.25 * o, -0.15 - Math.abs(off) * 0.18 * o + (1 - o) * -0.8, off * -0.05 + Math.sin(t * 0.8 + i) * 0.05);
      g.rotation.set(0, off * -0.22 * o, off * -0.11 * o);
      g.scale.setScalar(0.85 + 0.15 * o);
      (m.material as InstanceType<typeof THREE.MeshBasicMaterial>).opacity = o;
      (fr.material as InstanceType<typeof THREE.MeshBasicMaterial>).opacity = o * 0.35;
      g.visible = o > 0.01;
    });
    glowMat.opacity = 0.16 - 0.06 * mix[3];

    // gerak kamera halus
    tilt.rotation.y += (Math.sin(t * 0.35) * 0.18 + pointer.x * 0.2 - tilt.rotation.y) * Math.min(1, dt * 3);
    tilt.rotation.x += (0.12 + pointer.y * 0.08 - tilt.rotation.x) * Math.min(1, dt * 3);
    particles.rotation.y = t * 0.02;

    renderer.render(scene, camera);

    // label HTML
    anchor.position.set(0, 3.35, -1.6);
    place(lClock, anchor, mix[0] > 0.5 && !mobileQ.matches ? mix[0] : 0, -12);
    place(lFomo, markPeak, showPeak > 0.5 ? showPeak : 0, -46);
    place(lPanic, markLow, showLow > 0.5 ? showLow : 0, 22);
    const mobile = mobileQ.matches;
    lWeeks.forEach((el, k) => {
      const lit = drawn > nodes[k].t;
      el.classList.toggle('lit', lit);
      const show = mix[2] > 0.5 && (!mobile || k % 2 === 0 || k === 7);
      place(el, nodeMeshes[k], show ? mix[2] : 0, k % 2 ? 18 : -40);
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
