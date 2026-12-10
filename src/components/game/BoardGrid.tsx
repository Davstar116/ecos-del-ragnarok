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
  size?: 'full' | 'compact' | 'mini';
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
  size = 'full',
}) => {
  const net = useMemo(() => computeNetwork(player.board), [player.board]);
  const isMini = size === 'mini';
  const isCompact = size === 'compact' || isMini;

  const previews = useMemo(() => {
    if (!placingCardId || !isOwn) return null;
    const map = new Map<number, { links: number; resonance: boolean; connected: boolean }>();
    for (let i = 0; i < ROWS * 5; i++) {
      if (i === CORE_CELL) continue;
      map.set(i, previewPlacement(player.board, placingCardId, i, 'forja'));
    }
    return map;
  }, [placingCardId, isOwn, player.board]);

  const maxW = isMini ? 'max-w-[190px]' : size === 'compact' ? 'max-w-[340px]' : 'max-w-[520px]';

  return (
    <div
      className={`relative w-full mx-auto ${maxW}`}
      style={{ perspective: size === 'full' ? 1200 : undefined }}
    >
      <div
        className={`relative playmat-frame border transition-colors duration-500 ${
          isMini ? 'rounded-xl p-1' : size === 'compact' ? 'rounded-2xl p-1.5' : 'rounded-[22px] p-2 sm:p-2.5'
        } ${
          isOwn
            ? state.phase === 'combat' && state.active === player.id
              ? 'border-rose-400/45'
              : 'border-sky-400/35'
            : validAttackCells && validAttackCells.size > 0
              ? 'border-rose-400/65 shadow-[0_0_20px_rgba(244,63,94,0.22)]'
              : 'border-slate-700/60'
        }`}
        style={{
          transform: size === 'full' ? 'rotateX(3deg)' : undefined,
          transformOrigin: 'center bottom',
        }}
      >
        {/* Subtle engraved runic circle watermark */}
        {!isMini && (
          <svg
            viewBox="0 0 400 320"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.08]"
            preserveAspectRatio="xMidYMid slice"
          >
            <circle cx="200" cy="175" r="135" fill="none" stroke="#38BDF8" strokeWidth="1.2" strokeDasharray="6 6" />
            <circle cx="200" cy="175" r="95" fill="none" stroke="#F59E0B" strokeWidth="0.9" />
            <line x1="200" y1="10" x2="200" y2="310" stroke="#38BDF8" strokeWidth="0.7" strokeDasharray="3 5" />
          </svg>
        )}

        <div className={`relative grid grid-cols-5 ${isMini ? 'gap-0.5' : size === 'compact' ? 'gap-1' : 'gap-1.5 sm:gap-2'}`}>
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
                className={`relative aspect-[63/88] transition-all flex items-center justify-center ${
                  isMini ? 'rounded-[4px]' : 'rounded-lg sm:rounded-xl'
                } ${
                  inst
                    ? ''
                    : placingCardId && !isCore
                      ? prev?.resonance
                        ? 'border-2 border-amber-400 bg-amber-500/22 shadow-[0_0_18px_rgba(245,158,11,0.45)] cursor-pointer'
                        : (prev?.links ?? 0) > 0
                          ? 'border-2 border-emerald-400/90 bg-emerald-500/18 shadow-[0_0_14px_rgba(52,211,153,0.35)] cursor-pointer'
                          : 'border border-dashed border-sky-400/55 bg-sky-500/10 hover:bg-sky-500/20 cursor-pointer'
                      : isCore
                        ? 'playmat-slot border border-amber-400/40'
                        : isC3
                          ? 'playmat-slot border border-sky-400/28'
                          : r === 0
                            ? 'playmat-slot border border-slate-600/40'
                            : 'playmat-slot border border-slate-700/30'
                } ${isHighlighted && !inst ? 'ring-2 ring-amber-400 bg-amber-500/20 cursor-pointer' : ''}`}
              >
                {!inst ? (
                  !isMini && (
                    <div className="flex flex-col items-center justify-center text-center pointer-events-none px-0.5">
                      <span className={`${size === 'compact' ? 'text-[7px]' : 'text-[9px]'} font-bold tracking-wider text-slate-500/75`}>
                        {cellName(idx)}
                      </span>
                      {size === 'full' && r === 0 && !prev && (
                        <span className="text-[7px] uppercase tracking-wider text-slate-500/70">Vang.</span>
                      )}
                      {size === 'full' && isC3 && !prev && r < 3 && (
                        <span className="text-[7px] uppercase tracking-wider text-sky-400/60">Guardia</span>
                      )}
                      {prev && (prev.resonance || prev.links > 0) && (
                        <span
                          className={`mt-0.5 rounded-md px-1 py-0.5 text-[8px] font-black shadow ${
                            prev.resonance ? 'bg-amber-400 text-slate-950' : 'bg-emerald-400 text-slate-950'
                          }`}
                        >
                          {prev.resonance ? '✦ RES' : `+${prev.links}◈`}
                        </span>
                      )}
                    </div>
                  )
                ) : (
                  cardObj && (
                    <motion.div
                      layout={!isMini}
                      initial={isMini ? false : { scale: 0.78, opacity: 0, y: -8 }}
                      animate={{
                        scale: selectedCell === idx ? 1.06 : 1,
                        opacity: 1,
                        y: selectedCell === idx ? -4 : 0,
                      }}
                      transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                      className={`relative w-full h-full ${isAttackTarget ? 'cursor-crosshair' : ''}`}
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
                          <span className="rounded bg-slate-950/90 px-1 py-0.5 text-[8px] font-black text-amber-300">
                            REFORJAR
                          </span>
                        </div>
                      )}

                      {!isMini && inst.turnDmg > 0 && (
                        <span className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 rounded-full bg-rose-600 px-1.5 py-0.5 text-[8px] font-black text-white shadow-md border border-rose-200/70">
                          {inst.turnDmg}/{stats?.dur}
                        </span>
                      )}

                      {!isCompact && (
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
                <g key={idx} className="rune-pulse">
                  <line
                    x1={mx - dx}
                    y1={my - dy}
                    x2={mx + dx}
                    y2={my + dy}
                    stroke={color}
                    strokeWidth={isMini ? '10' : '7'}
                    strokeLinecap="round"
                    opacity="0.9"
                  />
                  <line
                    x1={mx - dx}
                    y1={my - dy}
                    x2={mx + dx}
                    y2={my + dy}
                    stroke="#FFFFFF"
                    strokeWidth={isMini ? '3.5' : '2.2'}
                    strokeLinecap="round"
                  />
                  <circle cx={mx} cy={my} r={isMini ? '6.5' : '5'} fill="#FFFFFF" stroke={color} strokeWidth="2.4" />
                </g>
              );
            })}
          </svg>
        </div>

        {/* Network summary footer strip */}
        {!isMini && (
          <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] text-slate-400">
            <div className="flex items-center gap-2">
              <span>
                ◈ <strong className="text-sky-300">{net.totalLinks}</strong>
              </span>
              <span>
                ● <strong className="text-sky-300">{net.connected.filter(Boolean).length}</strong>
              </span>
              <span>
                ✦ <strong className="text-amber-300">{net.resonance.filter(Boolean).length}</strong>
              </span>
            </div>
            <span className="text-[9px] uppercase tracking-wider text-slate-500 font-semibold">
              {isOwn ? 'Tu Red Rúnica' : player.name}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
