import React from 'react';
import { motion } from 'framer-motion';
import { DB } from '../data/db';
import { GameCard } from '../components/card/GameCard';

interface HomeProps {
  hasSaved: boolean;
  onNewLocal: () => void;
  onContinue: () => void;
  onOnline: () => void;
  onGallery: () => void;
  onRules: () => void;
}

const EMBERS = [
  { left: '12%', dur: '7s', delay: '0s', size: 4 },
  { left: '26%', dur: '5.5s', delay: '1.2s', size: 3 },
  { left: '44%', dur: '8s', delay: '2.4s', size: 5 },
  { left: '61%', dur: '6.2s', delay: '0.6s', size: 3 },
  { left: '78%', dur: '7.4s', delay: '1.8s', size: 4 },
  { left: '89%', dur: '5.8s', delay: '3.1s', size: 3 },
];

export default function Home({
  hasSaved,
  onNewLocal,
  onContinue,
  onOnline,
  onGallery,
  onRules,
}: HomeProps) {
  const heroLeft = DB.clases[0]; // Valquiria
  const heroCenter = DB.pactos[0]; // Odín
  const heroRight = DB.clases[1]; // Berserker

  return (
    <div className="min-h-screen arena-bg flex flex-col items-center justify-center p-5 relative overflow-hidden">
      {/* Ambient Nordic glow */}
      <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-96 w-[760px] rounded-full bg-sky-500/15 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 h-64 w-[520px] rounded-full bg-amber-500/10 blur-3xl" />

      {/* Rising Embers */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-56 overflow-hidden">
        {EMBERS.map((e, i) => (
          <span
            key={i}
            className="ember absolute bottom-0 rounded-full bg-amber-300/80 shadow-[0_0_10px_#F59E0B]"
            style={{
              left: e.left,
              width: e.size,
              height: e.size,
              ['--dur' as string]: e.dur,
              ['--delay' as string]: e.delay,
            }}
          />
        ))}
      </div>

      {/* 3D Floating Showcase Cards (Pokémon TCG Pocket vibe) */}
      <div className="pointer-events-none relative z-10 flex items-center justify-center mb-3 mt-2">
        <motion.div
          initial={{ opacity: 0, x: -30, rotate: -18 }}
          animate={{ opacity: 0.92, x: 0, rotate: -13 }}
          transition={{ duration: 0.6 }}
          className="w-24 sm:w-28 -mr-7 translate-y-3 shadow-[0_18px_40px_rgba(0,0,0,0.85)]"
        >
          <GameCard card={heroLeft} detail="compact" />
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55 }}
          className="w-28 sm:w-32 z-10 float-slow shadow-[0_22px_50px_rgba(56,189,248,0.3)]"
        >
          <GameCard card={heroCenter} detail="compact" />
        </motion.div>
        <motion.div
          initial={{ opacity: 0, x: 30, rotate: 18 }}
          animate={{ opacity: 0.92, x: 0, rotate: 13 }}
          transition={{ duration: 0.6 }}
          className="w-24 sm:w-28 -ml-7 translate-y-3 shadow-[0_18px_40px_rgba(0,0,0,0.85)]"
        >
          <GameCard card={heroRight} detail="compact" />
        </motion.div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
        className="relative z-10 flex flex-col items-center max-w-md w-full text-center"
      >
        <img
          src="/assets/ui/logo.webp"
          alt="Ecos del Ragnarök"
          className="w-60 sm:w-72 -mt-4 drop-shadow-[0_12px_32px_rgba(0,0,0,0.95)]"
        />

        <div className="mt-1 inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-slate-900/70 px-3.5 py-1 text-[11px] uppercase tracking-[0.2em] text-sky-300 font-semibold">
          <span>Balance v2.1</span>
          <span className="text-slate-600">·</span>
          <span>415 Cartas</span>
        </div>

        <div className="mt-6 w-full flex flex-col gap-2.5">
          {hasSaved && (
            <button onClick={onContinue} className="btn-gold w-full py-3.5 text-base rounded-2xl">
              ▶ Continuar Partida Guardada
            </button>
          )}

          <button onClick={onOnline} className="btn-primary w-full py-3.5 text-base rounded-2xl">
            🌐 Jugar en Línea (2–4 Jugadores)
          </button>

          <button onClick={onNewLocal} className="btn-ghost w-full py-3.5 text-sm rounded-2xl border-amber-400/35 text-amber-100">
            ⚔️ Partida Local (Pass & Play / Solitario vs Bots)
          </button>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button onClick={onGallery} className="btn-ghost py-3 text-xs sm:text-sm rounded-2xl">
              🃏 Enciclopedia
            </button>
            <button onClick={onRules} className="btn-ghost py-3 text-xs sm:text-sm rounded-2xl">
              📖 Reglas v2.1
            </button>
          </div>
        </div>

        <p className="mt-6 text-[11px] text-slate-500">
          PWA Instalable · Offline-First · Ecos del Ragnarök® 2026
        </p>
      </motion.div>
    </div>
  );
}
