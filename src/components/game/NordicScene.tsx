import React, { useMemo } from 'react';

/** Escena nórdica: cielo con aurora boreal, luna, montañas nevadas, Yggdrasil y nevada suave. */
export const NordicBackdrop: React.FC<{ combat: boolean }> = React.memo(({ combat }) => {
  const flakes = useMemo(
    () =>
      Array.from({ length: 26 }).map((_, i) => ({
        left: (i * 37 + 11) % 100,
        size: 2 + (i % 3),
        dur: 8 + (i % 5) * 1.8,
        delay: -((i * 0.97) % 9),
        drift: ((i % 7) - 3) * 8,
      })),
    [],
  );

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {/* Cielo */}
      <div
        className="absolute inset-0 transition-all duration-1000"
        style={{
          background: combat
            ? 'linear-gradient(180deg,#14070f 0%,#2b0e1c 36%,#150a14 70%,#07060c 100%)'
            : 'linear-gradient(180deg,#030814 0%,#08172e 38%,#0a2036 66%,#060d18 100%)',
        }}
      />
      <div className="stars absolute inset-0 opacity-70" />

      {/* Aurora boreal */}
      <div
        className="aurora absolute -top-10 left-[-10%] h-[46%] w-[70%] rounded-full"
        style={{
          background: combat
            ? 'radial-gradient(ellipse, rgba(244,63,94,0.34), rgba(168,85,247,0.16) 55%, transparent 72%)'
            : 'radial-gradient(ellipse, rgba(52,211,153,0.34), rgba(56,189,248,0.16) 55%, transparent 72%)',
        }}
      />
      <div
        className="aurora aurora-b absolute -top-6 right-[-12%] h-[42%] w-[62%] rounded-full"
        style={{
          background: combat
            ? 'radial-gradient(ellipse, rgba(251,146,60,0.3), rgba(244,63,94,0.14) 55%, transparent 72%)'
            : 'radial-gradient(ellipse, rgba(129,140,248,0.32), rgba(56,189,248,0.14) 55%, transparent 72%)',
        }}
      />

      {/* Luna */}
      <div
        className="absolute right-[9%] top-[7%] h-14 w-14 rounded-full sm:h-20 sm:w-20"
        style={{
          background: 'radial-gradient(circle at 35% 35%, #f8fafc, #cbd5e1 55%, #94a3b8)',
          boxShadow: combat
            ? '0 0 60px 18px rgba(251,113,133,0.35)'
            : '0 0 60px 18px rgba(186,230,253,0.28)',
          opacity: 0.9,
        }}
      />

      {/* Montañas nevadas + Yggdrasil */}
      <svg
        viewBox="0 0 1200 400"
        preserveAspectRatio="xMidYMax slice"
        className="absolute bottom-0 left-0 h-[58%] w-full"
      >
        <defs>
          <linearGradient id="mtnFar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={combat ? '#3a1a2e' : '#1d3552'} />
            <stop offset="1" stopColor={combat ? '#1a0c18' : '#0b1626'} />
          </linearGradient>
          <linearGradient id="mtnNear" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={combat ? '#24101f' : '#10213a'} />
            <stop offset="1" stopColor="#05080f" />
          </linearGradient>
        </defs>
        <path
          d="M0 260 L110 150 L190 230 L300 110 L400 240 L520 140 L620 250 L740 120 L860 245 L980 160 L1090 235 L1200 150 L1200 400 L0 400Z"
          fill="url(#mtnFar)"
          opacity="0.85"
        />
        {/* cimas nevadas */}
        <path d="M300 110 L270 150 L300 140 L325 156Z M740 120 L712 160 L742 148 L768 164Z M110 150 L88 182 L110 174 L130 186Z M520 140 L496 176 L522 168 L544 180Z" fill="#e2e8f0" opacity="0.55" />
        <path
          d="M0 330 L130 235 L230 310 L350 215 L470 320 L600 245 L720 330 L850 230 L980 320 L1100 255 L1200 320 L1200 400 L0 400Z"
          fill="url(#mtnNear)"
        />
        {/* Yggdrasil */}
        <g opacity="0.55" fill="#050a12" transform="translate(95 40)">
          <path d="M60 330 C58 270 52 240 40 205 C28 170 36 140 58 118 C50 100 52 80 70 64 C88 50 118 58 128 82 C150 86 168 108 160 132 C182 150 184 184 166 206 C158 232 150 262 146 330Z" />
          <path d="M96 225 C80 190 58 170 28 160 M106 205 C122 175 150 160 184 156 M100 150 C98 120 86 100 70 86" stroke="#050a12" strokeWidth="6" fill="none" />
        </g>
      </svg>

      {/* Niebla baja */}
      <div className="absolute inset-x-0 bottom-0 h-[30%] bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />

      {/* Nevada */}
      {flakes.map((f, i) => (
        <span
          key={i}
          className="snow absolute top-0 rounded-full bg-white/80"
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            ['--dur' as string]: `${f.dur}s`,
            ['--delay' as string]: `${f.delay}s`,
            ['--drift' as string]: `${f.drift}px`,
          }}
        />
      ))}
    </div>
  );
});
NordicBackdrop.displayName = 'NordicBackdrop';

/** Losa de piedra rúnica que sirve de mesa (se inclina en 3D desde el padre). */
export const StoneSlab: React.FC<{ combat: boolean }> = ({ combat }) => (
  <div className="pointer-events-none absolute inset-0 -z-0" aria-hidden>
    <div
      className="stone-slab absolute inset-0 rounded-[26px] sm:rounded-[34px]"
      style={{
        boxShadow: combat
          ? 'inset 0 0 60px rgba(244,63,94,0.18), 0 30px 70px rgba(0,0,0,0.75), 0 0 0 2px rgba(120,53,75,0.55)'
          : 'inset 0 0 60px rgba(56,189,248,0.12), 0 30px 70px rgba(0,0,0,0.75), 0 0 0 2px rgba(51,78,110,0.6)',
      }}
    />
    {/* Círculo rúnico central */}
    <svg viewBox="0 0 400 400" className="absolute left-1/2 top-1/2 h-[92%] w-auto -translate-x-1/2 -translate-y-1/2 opacity-[0.16]">
      <circle cx="200" cy="200" r="190" fill="none" stroke={combat ? '#fb7185' : '#7dd3fc'} strokeWidth="2" strokeDasharray="3 9" />
      <circle cx="200" cy="200" r="168" fill="none" stroke="#f59e0b" strokeWidth="1.4" />
      <circle cx="200" cy="200" r="120" fill="none" stroke={combat ? '#fb7185' : '#7dd3fc'} strokeWidth="1" strokeDasharray="10 6" />
      {/* Valknut */}
      <g fill="none" stroke="#f59e0b" strokeWidth="2">
        <polygon points="200,92 264,206 136,206" />
        <polygon points="150,160 214,274 86,274" transform="translate(50 -6)" />
        <polygon points="250,160 314,274 186,274" transform="translate(-50 -6)" />
      </g>
      {Array.from({ length: 24 }).map((_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return (
          <line
            key={i}
            x1={200 + Math.cos(a) * 168}
            y1={200 + Math.sin(a) * 168}
            x2={200 + Math.cos(a) * 184}
            y2={200 + Math.sin(a) * 184}
            stroke="#f59e0b"
            strokeWidth="2"
          />
        );
      })}
    </svg>
    {/* Antorchas */}
    <div className="torch absolute left-[1.5%] top-[40%] h-24 w-24 -translate-y-1/2 rounded-full" />
    <div className="torch torch-b absolute right-[1.5%] top-[40%] h-24 w-24 -translate-y-1/2 rounded-full" />
  </div>
);

