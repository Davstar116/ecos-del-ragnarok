import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { AnyCard, BeastCard } from '../../engine/cardTypes';
import { GameCard, type CardLive } from './GameCard';

export interface InspectModalProps {
  card: AnyCard | null;
  face?: 'front' | 'trophy';
  live?: CardLive & { base?: { dur?: number; atk?: number; vid?: number } };
  onClose: () => void;
  extra?: React.ReactNode;
}

function isFoilCard(card: AnyCard): boolean {
  if (card.kind === 'clase' || card.kind === 'pacto') return true;
  if (card.kind === 'forja') return ['Épica', 'Legendaria', 'Absoluta'].includes(card.rareza);
  if (card.kind === 'bestia') return card.tier >= 2;
  return false;
}

export const InspectModal: React.FC<InspectModalProps> = ({
  card,
  face: initialFace = 'front',
  live,
  onClose,
  extra,
}) => {
  const [face, setFace] = useState<'front' | 'trophy'>(initialFace);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });

  useEffect(() => {
    setFace(initialFace);
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
  }, [card, initialFace]);

  useEffect(() => {
    if (!card) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, onClose]);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - y) * 22,
      ry: (x - 0.5) * 22,
      gx: x * 100,
      gy: y * 100,
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });

  return (
    <AnimatePresence>
      {card && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/88 backdrop-blur-md p-4 overflow-y-auto"
        >
          <motion.div
            initial={{ scale: 0.88, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative flex flex-col md:flex-row items-center gap-5 max-w-4xl w-full justify-center"
          >
            {/* Close button */}
            <button
              onClick={onClose}
              className="fixed top-4 right-4 z-50 h-10 w-10 rounded-full bg-slate-800/90 border border-slate-600/60 text-slate-100 hover:bg-slate-700 flex items-center justify-center text-lg font-bold shadow-lg"
              aria-label="Cerrar"
            >
              ✕
            </button>

            {/* 3D Interactive Card */}
            <div
              onPointerMove={handleMove}
              onPointerLeave={resetTilt}
              style={{ perspective: 1100 }}
              className="relative w-[min(80vw,360px)] md:w-[min(48vh,380px)] shrink-0 touch-none"
            >
              <div
                className="relative transition-transform duration-150 ease-out"
                style={{
                  transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                  transformStyle: 'preserve-3d',
                }}
              >
                <GameCard card={card} face={face} detail="full" live={live} className="shadow-[0_24px_60px_rgba(0,0,0,0.85)]" />

                {/* Foil / Holographic Sheen */}
                {isFoilCard(card) && (
                  <div
                    className="pointer-events-none absolute inset-0 rounded-[5.5%] opacity-55 mix-blend-color-dodge transition-opacity"
                    style={{
                      background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.55) 0%, rgba(56,189,248,0.22) 28%, rgba(245,158,11,0.16) 52%, transparent 74%)`,
                    }}
                  />
                )}
              </div>
            </div>

            {/* Info & Actions Panel */}
            <div className="panel p-4 w-full max-w-xs flex flex-col gap-3 text-sm">
              <div>
                <div className="text-xs uppercase tracking-wider text-sky-400 font-semibold">
                  {card.id} · {card.kind === 'forja' ? `${card.rareza} · Coste ${card.coste}` : card.kind === 'bestia' ? (face === 'trophy' ? 'Cara Trofeo' : `Bestia Tier ${(card as BeastCard).tier}`) : card.kind.toUpperCase()}
                </div>
                <h3 className="font-epic text-xl font-bold text-white mt-0.5">
                  {card.kind === 'bestia' && face === 'trophy' ? card.trofeo.nombre : card.nombre}
                </h3>
                {'sinergia' in card && card.sinergia && (
                  <p className="text-xs text-slate-400 mt-1">Sinergia: {card.sinergia}</p>
                )}
              </div>

              {live && (
                <div className="rounded-xl bg-slate-950/70 border border-slate-700/60 p-2.5 grid grid-cols-3 gap-2 text-center">
                  {live.dur !== undefined && (
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase">DUR</div>
                      <div className="font-bold text-base text-sky-300">
                        {live.dur}
                        {live.base?.dur !== undefined && live.base.dur !== live.dur && (
                          <span className="text-[10px] text-slate-400 ml-1">({live.base.dur})</span>
                        )}
                      </div>
                    </div>
                  )}
                  {live.atk !== undefined && live.atk > 0 && (
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase">ATK</div>
                      <div className="font-bold text-base text-amber-300">
                        {live.atk}
                        {live.base?.atk !== undefined && live.base.atk !== live.atk && (
                          <span className="text-[10px] text-slate-400 ml-1">({live.base.atk})</span>
                        )}
                      </div>
                    </div>
                  )}
                  {live.vid !== undefined && (
                    <div>
                      <div className="text-[10px] text-slate-400 uppercase">VID</div>
                      <div className="font-bold text-base text-rose-300">
                        {Math.max(0, live.vid - (live.damage ?? 0))}/{live.vid}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {live && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {live.connected && <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">Conectada al Núcleo</span>}
                  {live.resonance && <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">✦ Resonancia Total</span>}
                  {(live.poison ?? 0) > 0 && <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">☠ Veneno ({live.poison})</span>}
                  {live.exhausted && <span className="px-2 py-0.5 rounded-full bg-slate-700/70 text-slate-300">Agotada</span>}
                </div>
              )}

              {card.kind === 'bestia' && (
                <button
                  onClick={() => setFace((f) => (f === 'front' ? 'trophy' : 'front'))}
                  className="btn-gold w-full text-xs py-2"
                >
                  ↻ Voltear a {face === 'front' ? 'Cara Trofeo' : 'Cara Bestia'}
                </button>
              )}

              {extra && <div className="flex flex-col gap-2 pt-1">{extra}</div>}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

