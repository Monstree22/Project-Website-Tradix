// Video promo Tradix Community (±20 detik, 30 fps).
// Satu komponen untuk 16:9 (landing page) dan 9:16 (Reels/TikTok): tata letak menyesuaikan rasio.
// Render: npm run render  /  npm run render:vertical
import React from 'react';
import { AbsoluteFill, Easing, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { loadFont } from '@remotion/fonts';

// Font disimpan lokal di public/fonts (dari paket @fontsource), jadi render tidak butuh internet.
const DISPLAY = 'Bricolage Grotesque';
const BODY = 'Instrument Sans';
const MONO = 'JetBrains Mono';
const font = (family: string, file: string, weight: string) => loadFont({ family, url: staticFile(`fonts/${file}`), weight });
font(DISPLAY, 'bricolage-grotesque-latin-700-normal.woff2', '700');
font(DISPLAY, 'bricolage-grotesque-latin-800-normal.woff2', '800');
font(BODY, 'instrument-sans-latin-500-normal.woff2', '500');
font(BODY, 'instrument-sans-latin-600-normal.woff2', '600');
font(MONO, 'jetbrains-mono-latin-500-normal.woff2', '500');

const C = {
  bg: '#070b14',
  ink: '#eef2f8',
  ink2: '#c3ccdb',
  muted: '#8b97ad',
  accent: '#2f7bff',
  accent2: '#5b9bff',
  up: '#1fc77e',
  down: '#f2555f',
  line: '#1d2a40',
};

// durasi adegan (frame @30fps)
const S = { intro: 90, market: 120, roadmap: 135, stats: 105, cta: 150 };
export const PROMO_FRAMES = S.intro + S.market + S.roadmap + S.stats + S.cta;

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const easeOut = Easing.bezier(0.2, 0.8, 0.2, 1);

const useLayout = () => {
  const { width, height } = useVideoConfig();
  const vertical = height > width;
  const u = Math.min(width, height) / 1080; // 1 unit = 1px di 1080
  return { width, height, vertical, u };
};

// ---------- latar: grid + cahaya ----------
const Background: React.FC = () => {
  const f = useCurrentFrame();
  const { u } = useLayout();
  const shift = (f * 0.6) % (60 * u);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <AbsoluteFill
        style={{
          backgroundImage: `linear-gradient(${C.line} 1px, transparent 1px), linear-gradient(90deg, ${C.line} 1px, transparent 1px)`,
          backgroundSize: `${60 * u}px ${60 * u}px`,
          backgroundPosition: `0 ${shift}px`,
          opacity: 0.45,
          maskImage: 'radial-gradient(ellipse at center, #000 20%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(ellipse at center, #000 20%, transparent 75%)',
        }}
      />
      <AbsoluteFill
        style={{
          background: `radial-gradient(45% 40% at ${50 + Math.sin(f / 60) * 12}% ${45 + Math.cos(f / 70) * 8}%, rgba(47,123,255,0.28), transparent 70%)`,
        }}
      />
    </AbsoluteFill>
  );
};

// ---------- teks kinetic: kata muncul satu per satu ----------
const Words: React.FC<{ text: string; size: number; start?: number; highlight?: string[]; align?: 'left' | 'center' }> = ({
  text,
  size,
  start = 0,
  highlight = [],
  align = 'center',
}) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div
      style={{
        fontFamily: DISPLAY,
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1.04,
        letterSpacing: '-0.035em',
        color: C.ink,
        textAlign: align,
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: align === 'center' ? 'center' : 'flex-start',
        gap: `0 ${size * 0.24}px`,
      }}
    >
      {text.split(' ').map((w, i) => {
        const s = spring({ frame: f - start - i * 3, fps, config: { damping: 16, mass: 0.6 } });
        const hl = highlight.includes(w.replace(/[.,:]/g, ''));
        return (
          <span
            key={i}
            style={{
              display: 'inline-block',
              opacity: s,
              transform: `translateY(${(1 - s) * size * 0.55}px) rotate(${(1 - s) * 5}deg)`,
              filter: `blur(${(1 - s) * 8}px)`,
              ...(hl
                ? {
                    backgroundImage: `linear-gradient(90deg, ${C.accent2}, ${C.up})`,
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                  }
                : {}),
            }}
          >
            {w}
          </span>
        );
      })}
    </div>
  );
};

const Kicker: React.FC<{ children: React.ReactNode; start?: number }> = ({ children, start = 0 }) => {
  const f = useCurrentFrame();
  const { u } = useLayout();
  const o = interpolate(f - start, [0, 12], [0, 1], clamp);
  return (
    <div
      style={{
        fontFamily: MONO,
        fontSize: 26 * u,
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
        color: C.accent2,
        opacity: o,
        transform: `translateY(${(1 - o) * 12}px)`,
        display: 'flex',
        alignItems: 'center',
        gap: 14 * u,
      }}
    >
      <span style={{ width: 34 * u, height: 2, background: C.accent2 }} />
      {children}
    </div>
  );
};

// keluar: fade + naik sedikit di akhir adegan
const Exit: React.FC<{ dur: number; children: React.ReactNode }> = ({ dur, children }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [dur - 12, dur], [1, 0], clamp);
  return <AbsoluteFill style={{ opacity: o, transform: `translateY(${(1 - o) * -30}px)` }}>{children}</AbsoluteFill>;
};

// ---------- 1. intro: logo ----------
const Intro: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u } = useLayout();
  const s = spring({ frame: f, fps, config: { damping: 12 } });
  const ring = interpolate(f, [0, 40], [0, 1], { ...clamp, easing: easeOut });
  return (
    <Exit dur={S.intro}>
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', gap: 46 * u, flexDirection: 'column' }}>
        <div style={{ position: 'relative', width: 230 * u, height: 230 * u }}>
          <div
            style={{
              position: 'absolute',
              inset: -30 * u,
              borderRadius: '50%',
              border: `3px solid ${C.accent2}`,
              opacity: 1 - ring,
              transform: `scale(${0.7 + ring * 0.8})`,
            }}
          />
          <Img
            src={staticFile('logo.png')}
            style={{
              width: '100%',
              height: '100%',
              borderRadius: 44 * u,
              transform: `scale(${s}) rotate(${(1 - s) * -12}deg)`,
              boxShadow: `0 0 ${80 * u}px rgba(47,123,255,${0.55 * s})`,
            }}
          />
        </div>
        <Words text="Tradix Community" size={110 * u} start={12} highlight={['Tradix']} />
        <div style={{ fontFamily: BODY, fontSize: 34 * u, color: C.ink2, opacity: interpolate(f, [34, 50], [0, 1], clamp) }}>
          Belajar Trading Bersama. Bertumbuh Bersama.
        </div>
      </AbsoluteFill>
    </Exit>
  );
};

// ---------- 2. market: chart candle tumbuh ----------
let seed = 5;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const CANDLES = (() => {
  const out: { o: number; c: number; h: number; l: number }[] = [];
  let p = 100;
  for (let i = 0; i < 34; i++) {
    const o = p;
    const c = o + (rnd() - 0.42) * 7 + Math.sin(i / 4) * 2;
    out.push({ o, c, h: Math.max(o, c) + rnd() * 3, l: Math.min(o, c) - rnd() * 3 });
    p = c;
  }
  return out;
})();

const Market: React.FC = () => {
  const f = useCurrentFrame();
  const { vertical, u, width } = useLayout();
  const W = vertical ? width * 0.9 : 1100 * u;
  const H = vertical ? 620 * u : 560 * u;
  const lo = Math.min(...CANDLES.map((k) => k.l));
  const hi = Math.max(...CANDLES.map((k) => k.h));
  const y = (p: number) => H - ((p - lo) / (hi - lo)) * H;
  const step = W / CANDLES.length;
  const shown = interpolate(f, [8, 80], [0, CANDLES.length], clamp);
  const ma = CANDLES.map((_, i) => {
    const a = CANDLES.slice(Math.max(0, i - 5), i + 1);
    return a.reduce((s, k) => s + k.c, 0) / a.length;
  });
  const maLen = interpolate(f, [30, 100], [0, 1], { ...clamp, easing: easeOut });
  const chart = (
    <svg width={W} height={H} style={{ overflow: 'visible' }}>
      {CANDLES.map((k, i) => {
        const g = interpolate(shown - i, [0, 1], [0, 1], clamp);
        const up = k.c >= k.o;
        const col = up ? C.up : C.down;
        const x = step * (i + 0.5);
        const top = y(Math.max(k.o, k.c));
        const bh = Math.max(3, Math.abs(y(k.o) - y(k.c)));
        return (
          <g key={i} opacity={g} transform={`translate(0 ${(1 - g) * 40})`}>
            <line x1={x} x2={x} y1={y(k.h)} y2={y(k.l)} stroke={col} strokeWidth={2.5 * u} />
            <rect x={x - step * 0.32} y={top} width={step * 0.64} height={bh} fill={col} rx={3} />
          </g>
        );
      })}
      <path
        d={ma.map((m, i) => `${i ? 'L' : 'M'}${step * (i + 0.5)} ${y(m)}`).join(' ')}
        fill="none"
        stroke={C.accent2}
        strokeWidth={6 * u}
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={1 - maLen}
        style={{ filter: `drop-shadow(0 0 ${14 * u}px ${C.accent2})` }}
      />
    </svg>
  );
  return (
    <Exit dur={S.market}>
      <AbsoluteFill
        style={{
          padding: vertical ? `${200 * u}px ${60 * u}px` : `0 ${120 * u}px`,
          flexDirection: vertical ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: vertical ? 'center' : 'space-between',
          gap: 60 * u,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 * u, maxWidth: vertical ? '100%' : 640 * u }}>
          <Kicker>01 · Market</Kicker>
          <Words text="Market bergerak 24 jam, 7 hari seminggu." size={(vertical ? 92 : 84) * u} start={4} highlight={['24', 'jam']} align={vertical ? 'center' : 'left'} />
        </div>
        {chart}
      </AbsoluteFill>
    </Exit>
  );
};

// ---------- 3. roadmap 8 minggu ----------
const WEEKS = ['Basic Trading', 'Candlestick', 'Support & Resistance', 'Market Structure', 'Risk Management', 'Fundamental', 'Crypto Macro', 'Psychology'];

const Roadmap: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical, u } = useLayout();
  const cols = vertical ? 2 : 4;
  return (
    <Exit dur={S.roadmap}>
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 60 * u, padding: `0 ${70 * u}px` }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24 * u }}>
          <Kicker>02 · Materi</Kicker>
          <Words text="Roadmap belajar 8 minggu." size={(vertical ? 96 : 90) * u} start={4} highlight={['8', 'minggu']} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, ${(vertical ? 465 : 380) * u}px)`, gap: (vertical ? 28 : 22) * u, perspective: 1200 }}>
          {WEEKS.map((w, i) => {
            const s = spring({ frame: f - 22 - i * 5, fps, config: { damping: 14 } });
            const lit = f > 40 + i * 9;
            return (
              <div
                key={w}
                style={{
                  opacity: s,
                  transform: `rotateX(${(1 - s) * -70}deg) translateY(${(1 - s) * 40}px)`,
                  transformOrigin: 'top center',
                  border: `2px solid ${lit ? C.accent : C.line}`,
                  background: lit ? 'rgba(47,123,255,0.14)' : 'rgba(15,23,38,0.9)',
                  borderRadius: 20 * u,
                  padding: `${24 * u}px ${26 * u}px`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8 * u,
                  boxShadow: lit ? `0 0 ${40 * u}px rgba(47,123,255,0.35)` : 'none',
                }}
              >
                <span style={{ fontFamily: MONO, fontSize: (vertical ? 28 : 22) * u, color: lit ? C.accent2 : C.muted }}>MINGGU {String(i + 1).padStart(2, '0')}</span>
                <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: (vertical ? 44 : 34) * u, color: C.ink }}>{w}</span>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </Exit>
  );
};

// ---------- 4. angka komunitas ----------
const STATS = [
  { v: 350, s: '+', l: 'member aktif' },
  { v: 20, s: '+', l: 'webinar' },
  { v: 200, s: '+', l: 'peserta event' },
  { v: 10, s: '+', l: 'speaker' },
];
const Stats: React.FC = () => {
  const f = useCurrentFrame();
  const { vertical, u } = useLayout();
  return (
    <Exit dur={S.stats}>
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 70 * u }}>
        <Kicker>03 · Komunitas</Kicker>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${vertical ? 2 : 4}, auto)`, gap: `${60 * u}px ${110 * u}px` }}>
          {STATS.map((st, i) => {
            const p = interpolate(f, [10 + i * 6, 60 + i * 6], [0, 1], { ...clamp, easing: easeOut });
            return (
              <div key={st.l} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 * u, opacity: interpolate(p, [0, 0.15], [0, 1], clamp) }}>
                <span
                  style={{
                    fontFamily: DISPLAY,
                    fontWeight: 800,
                    fontSize: 150 * u,
                    letterSpacing: '-0.04em',
                    lineHeight: 1,
                    fontVariantNumeric: 'tabular-nums',
                    backgroundImage: `linear-gradient(180deg, #fff, ${C.accent2})`,
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                  }}
                >
                  {Math.round(st.v * p)}
                  {st.s}
                </span>
                <span style={{ fontFamily: BODY, fontSize: 32 * u, color: C.ink2 }}>{st.l}</span>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </Exit>
  );
};

// ---------- 5. ajakan gabung ----------
const Cta: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { u } = useLayout();
  const b = spring({ frame: f - 30, fps, config: { damping: 11 } });
  const pulse = 1 + Math.sin(f / 7) * 0.025 * b;
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 48 * u, padding: `0 ${80 * u}px` }}>
      <Words text="Gratis. Tanpa sinyal. Belajar bareng." size={100 * u} start={0} highlight={['Gratis', 'bareng']} />
      <div
        style={{
          transform: `scale(${b * pulse})`,
          opacity: b,
          fontFamily: BODY,
          fontWeight: 600,
          fontSize: 44 * u,
          color: '#fff',
          background: C.accent,
          padding: `${26 * u}px ${56 * u}px`,
          borderRadius: 999,
          boxShadow: `0 ${20 * u}px ${70 * u}px rgba(47,123,255,0.65)`,
        }}
      >
        Gabung WhatsApp Community
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 * u, opacity: interpolate(f, [50, 70], [0, 1], clamp) }}>
        <Img src={staticFile('logo.png')} style={{ width: 70 * u, height: 70 * u, borderRadius: 16 * u }} />
        <span style={{ fontFamily: MONO, fontSize: 32 * u, color: C.ink2 }}>tradix-community.vercel.app</span>
      </div>
      <div style={{ fontFamily: BODY, fontSize: 22 * u, color: C.muted, opacity: interpolate(f, [70, 90], [0, 1], clamp) }}>
        Materi edukasi, bukan saran finansial. Trading berisiko tinggi.
      </div>
    </AbsoluteFill>
  );
};

export const Promo: React.FC = () => {
  let t = 0;
  const at = (d: number) => {
    const from = t;
    t += d;
    return from;
  };
  return (
    <AbsoluteFill>
      <Background />
      <Sequence from={at(S.intro)} durationInFrames={S.intro}>
        <Intro />
      </Sequence>
      <Sequence from={at(S.market)} durationInFrames={S.market}>
        <Market />
      </Sequence>
      <Sequence from={at(S.roadmap)} durationInFrames={S.roadmap}>
        <Roadmap />
      </Sequence>
      <Sequence from={at(S.stats)} durationInFrames={S.stats}>
        <Stats />
      </Sequence>
      <Sequence from={at(S.cta)} durationInFrames={S.cta}>
        <Cta />
      </Sequence>
    </AbsoluteFill>
  );
};
