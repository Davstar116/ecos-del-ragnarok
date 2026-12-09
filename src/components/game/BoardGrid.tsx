import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { getCard } from '../../data/db';
import { computeNetwork, getEffectiveStats, previewPlacement } from '../../engine/grid';
import {
  CORE_CELL,
  ROWS,
  cellName,
  colOf,
  rowOf,
  type CardInst,
  type GameState,
  type PlayerState,
} from '../../engine/types';
import type { AnyCard, Rune } from '../../engine/cardTypes';
import { GameCard } from '../card/GameCard';

const RUNE_HEX: Record<Rune, string> = {
  R: '#F43F5E',
  Az: '#38BDF8',
  V: '#34D399',
  Am: '#FBBF24',
  Pr: '#E879F9',
};

interface BoardGridProps {
  state: GameState;
  player: PlayerState;
  isOwn: boolean;
  placingCardId?: string | null;
  selectedCell?: number | null;
  validAttackCells?: Set<number>;
  highlightCells?: Set<number>;
  onCellClick: (cell: number, inst: CardInst | null) => void;
  onCardInspect: (card: AnyCard, face: 'front' | 'trophy', cell: number) => void;
  compact?: boolean;
}

export const BoardGrid: React.FC<BoardGridProps> = ({
  state,
  player,
  isOwn,
  placingCardId = null,
  selectedCell = null,
  validAttackCells,
  highlightCells,
  onCellClick,
  onCardInspect,
  compact = false,
}) => {
  const net = useMemo(() => computeNetwork(player.board), [player.board]);

  const previews = useMemo(() => {
    if (!placingCardId || !isOwn) return null;
    const map = new Map<number, { links: number; resonance: boolean; connected: boolean }>();
    for (let i = 0; i < ROWS * 5; i++) {
      if (i === CORE_CELL) continue;
      map.set(i, previewPlacement(player.board, placingCardId, i, 'forja'));
    }
    return map;
  }, [placingCardId, isOwn, player.board]);

  return (
    <div
      className={`relative w-full mx-auto ${compact ? 'max-w-[420px]' : 'max-w-[530px]'}`}
      style={{ perspective: compact ? undefined : 1200 }}
    >
      {/* Playmat Surface with Subtle 3D Tilt on Desktop */}
      <div
        className={`relative playmat-frame rounded-[22px] border p-2 sm:p-3 transition-colors duration-500 ${
          isOwn
            ? state.phase === 'combat' && state.active === player.id
              ? 'border-rose-400/40'
              : 'border-sky-400/30'
            : 'border-rose-500/35'
        }`}
        style={{
          transform: compact ? undefined : 'rotateX(3.5deg)',
          transformOrigin: 'center bottom',
        }}
      >
        {/* Subtle engraved runic circle watermark on the playmat */}
        <svg
          viewBox="0 0 400 320"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.09]"
          preserveAspectRatio="xMidYMid slice"
        >
          <circle cx="200" cy="175" r="135" fill="none" stroke="#38BDF8" strokeWidth="1.2" strokeDasharray="6 6" />
          <circle cx="200" cy="175" r="95" fill="none" stroke="#F59E0B" strokeWidth="0.9" />
          <line x1="200" y1="10" x2="200" y2="310" stroke="#38BDF8" strokeWidth="0.7" strokeDasharray="3 5" />
          <line x1="20" y1="85" x2="380" y2="85" stroke="#94A3B8" strokeWidth="0.7" />
        </svg>

        <div className="relative grid grid-cols-5 gap-1.5 sm:gap-2">
          {Array.from({ length: ROWS * 5 }).map((_, idx) => {
            const inst = player.board[idx];
            const r = rowOf(idx);
            const c = colOf(idx);
            const isCore = idx === CORE_CELL;
            const isC3 = c === 2;
            const isAttackTarget = validAttackCells?.has(idx) ?? false;
            const isHighlighted = highlightCells?.has(idx) ?? false;
            const prev = previews?.get(idx);

            let cardObj: AnyCard | null = null;
            let face: 'front' | 'trophy' = 'front';
            if (inst) {
              cardObj = getCard(inst.cardId) ?? null;
              if (inst.src === 'trofeo') face = 'trophy';
            }

            const stats = inst ? getEffectiveStats(state, player, idx, net) : null;
            const canClickToAttack = isOwn && stats?.canAttack;

            let cardHighlight: 'green' | 'gold' | 'red' | null = null;
            if (isAttackTarget) cardHighlight = 'red';
            else if (isHighlighted) cardHighlight = 'gold';
            else if (canClickToAttack) cardHighlight = 'green';

            return (
              <div
                key={idx}
                onClick={() => onCellClick(idx, inst)}
                className={`relative aspect-[63/88] rounded-xl transition-all flex items-center justify-center ${
                  inst
                    ? ''
                    : placingCardId && !isCore
                      ? prev?.resonance
                        ? 'border-2 border-amber-400 bg-amber-500/22 shadow-[0_0_20px_rgba(245,158,11,0.45)] cursor-pointer'
                        : (prev?.links ?? 0) > 0
                          ? 'border-2 border-emerald-400/90 bg-emerald-500/18 shadow-[0_0_16px_rgba(52,211,153,0.35)] cursor-pointer'
                          : 'border border-dashed border-sky-400/55 bg-sky-500/10 hover:bg-sky-500/20 cursor-pointer'
                      : isCore
                        ? 'playmat-slot border border-amber-400/40'
                        : isC3
                          ? 'playmat-slot border border-sky-400/28'
                          : r === 0
                            ? 'playmat-slot border border-slate-600/45'
                            : 'playmat-slot border border-slate-700/35'
                } ${isHighlighted && !inst ? 'ring-2 ring-amber-400 bg-amber-500/20 cursor-pointer' : ''}`}
              >
                {!inst ? (
                  <div className="flex flex-col items-center justify-center text-center pointer-events-none px-1">
                    <span className="text-[9px] font-bold tracking-wider text-slate-500/80">
                      {cellName(idx)}
                    </span>
                    {r === 0 && !prev && (
                      <span className="text-[7px] uppercase tracking-wider text-slate-500/75">Vang.</span>
                    )}
                    {isC3 && !prev && r < 3 && (
                      <span className="text-[7px] uppercase tracking-wider text-sky-400/65">Guardia</span>
                    )}
                    {prev && (prev.resonance || prev.links > 0) && (
                      <span
                        className={`mt-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-black shadow ${
                          prev.resonance
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-emerald-400 text-slate-950'
                        }`}
                      >
                        {prev.resonance ? '✦ RES' : `+${prev.links}◈`}
                      </span>
                    )}
                  </div>
                ) : (
                  cardObj && (
                    <motion.div
                      layout
                      initial={{ scale: 0.75, opacity: 0, y: -10 }}
                      animate={{
                        scale: selectedCell === idx ? 1.06 : 1,
                        opacity: 1,
                        y: selectedCell === idx ? -4 : 0,
                      }}
                      transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                      className={`relative w-full h-full ${isCore ? 'drop-shadow-[0_0_14px_rgba(245,158,11,0.35)]' : 'drop-shadow-[0_8px_12px_rgba(0,0,0,0.75)]'}`}
                    >
                      <GameCard
                        card={cardObj}
                        face={face}
                        detail="compact"
                        selected={selectedCell === idx}
                        highlight={cardHighlight}
                        live={{
                          dur: stats?.dur,
                          atk: stats?.atk,
                          vid: stats?.vid,
                          damage: inst.fichas,
                          poison: inst.poison,
                          exhausted: inst.exhausted,
                          chained: inst.chained,
                          resonance: net.resonance[idx],
                          connected: net.connected[idx],
                        }}
                        onLongPress={() => onCardInspect(cardObj!, face, idx)}
                      />

                      {placingCardId && isOwn && !isCore && (
                        <div className="pointer-events-none absolute inset-0 rounded-[5.5%] bg-amber-500/20 border-2 border-amber-400/80 flex items-center justify-center">
                          <span className="rounded bg-slate-950/90 px-1.5 py-0.5 text-[8px] font-black text-amber-300">
                            REFORJAR
                          </span>
                        </div>
                      )}

                      {inst.turnDmg > 0 && (
                        <span className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 rounded-full bg-rose-600 px-1.5 py-0.5 text-[8px] font-black text-white shadow-md border border-rose-200/70">
                          {inst.turnDmg}/{stats?.dur}
                        </span>
                      )}

                      {!compact && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCardInspect(cardObj!, face, idx);
                          }}
                          className="absolute bottom-0.5 right-0.5 z-10 h-4 w-4 rounded-full bg-slate-950/85 text-[9px] text-sky-300 hover:bg-sky-400 hover:text-slate-950 flex items-center justify-center border border-slate-500/60"
                          title="Inspeccionar"
                        >
                          🔍
                        </button>
                      )}
                    </motion.div>
                  )
                )}
              </div>
            );
          })}

          {/* Glowing Runic Link Overlay (SVG) */}
          <svg
            viewBox="0 0 500 400"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full z-20 overflow-visible"
          >
            <defs>
              <filter id="runeGlow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="3.2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            {net.links.map((lk, idx) => {
              const r1 = rowOf(lk.a);
              const c1 = colOf(lk.a);
              const r2 = rowOf(lk.b);
              const c2 = colOf(lk.b);
              const mx = ((c1 + c2) * 100 + 100) / 2;
              const my = ((r1 + r2) * 100 + 100) / 2;
              const dx = lk.dir === 'h' ? 16 : 0;
              const dy = lk.dir === 'v' ? 16 : 0;
              const color = RUNE_HEX[lk.color];
              return (
                <g key={idx} filter="url(#runeGlow)" className="rune-pulse">
                  <line
                    x1={mx - dx}
                    y1={my - dy}
                    x2={mx + dx}
                    y2={my + dy}
                    stroke={color}
                    strokeWidth="7"
                    strokeLinecap="round"
                    opacity="0.85"
                  />
                  <line
                    x1={mx - dx}
                    y1={my - dy}
                    x2={mx + dx}
                    y2={my + dy}
                    stroke="#FFFFFF"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <circle cx={mx} cy={my} r="5" fill="#FFFFFF" stroke={color} strokeWidth="2.4" />
                </g>
              );
            })}
          </svg>
        </div>

        {/* Network summary footer strip */}
        <div className="mt-2 flex items-center justify-between px-1 text-[10px] text-slate-400">
          <div className="flex items-center gap-2.5">
            <span>
              ◈ Enlaces: <strong className="text-sky-300">{net.totalLinks}</strong>
            </span>
            <span>
              ● Red: <strong className="text-sky-300">{net.connected.filter(Boolean).length}</strong>
            </span>
            <span>
              ✦ Resonancia: <strong className="text-amber-300">{net.resonance.filter(Boolean).length}</strong>
            </span>
          </div>
          <span className="text-[9px] uppercase tracking-wider text-slate-500 font-semibold">
            {isOwn ? 'Tu Red Rúnica' : `Red de ${player.name}`}
          </span>
        </div>
      </div>
    </div>
  );
};
