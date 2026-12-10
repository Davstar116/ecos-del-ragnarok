import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { getCard } from '../../data/db';
import { computeNetwork, getEffectiveStats, previewPlacement } from '../../engine/grid';
import {
  CORE_CELL,
  cellName,
  colOf,
  rowOf,
  type CardInst,
  type GameState,
  type PlayerState,
} from '../../engine/types';
import type { AnyCard, Rune } from '../../engine/cardTypes';
import { GameCard } from '../card/GameCard';
import { useElementSize } from '../../hooks/useElementSize';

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
  /** Tablero enemigo: se dibuja rotado 180° (espejo) pero con las cartas derechas. */
  mirrored?: boolean;
  placingCardId?: string | null;
  selectedCell?: number | null;
  validAttackCells?: Set<number>;
  highlightCells?: Set<number>;
  onCellClick: (cell: number, inst: CardInst | null) => void;
  onCardInspect: (card: AnyCard, face: 'front' | 'trophy', cell: number) => void;
  /** Si las casillas son demasiado pequeñas, un toque en el tablero llama a esto (abre zoom). */
  onBoardTap?: () => void;
}

// Rotación de 180° de la red 4×5 (es su propia inversa).
const mirrorIdx = (i: number) => (3 - Math.floor(i / 5)) * 5 + (4 - (i % 5));

/**
 * Tablero 4×5 que se ajusta solo al espacio del contenedor padre (el padre debe ser `relative`
 * y tener tamaño definido). Nunca genera scroll: calcula el tamaño exacto de cada carta.
 */
export const BoardGrid: React.FC<BoardGridProps> = ({
  state,
  player,
  isOwn,
  mirrored = false,
  placingCardId = null,
  selectedCell = null,
  validAttackCells,
  highlightCells,
  onCellClick,
  onCardInspect,
  onBoardTap,
}) => {
  const [wrapRef, box] = useElementSize<HTMLDivElement>();
  const net = useMemo(() => computeNetwork(player.board), [player.board]);

  const previews = useMemo(() => {
    if (!placingCardId || !isOwn) return null;
    const map = new Map<number, { links: number; resonance: boolean; connected: boolean }>();
    for (let i = 0; i < 20; i++) {
      if (i === CORE_CELL) continue;
      map.set(i, previewPlacement(player.board, placingCardId, i, 'forja'));
    }
    return map;
  }, [placingCardId, isOwn, player.board]);

  // ---- Cálculo de tamaños exactos (px) ----
  const g = box.w < 220 ? 1 : Math.max(2, Math.min(4, Math.round(box.w * 0.006)));
  const pad = g + 1;
  const cellW = Math.max(
    0,
    Math.floor(Math.min((box.w - 2 * pad - 4 * g) / 5, ((box.h - 2 * pad - 3 * g) * 63) / (88 * 4))),
  );
  const cellH = Math.round((cellW * 88) / 63);
  const gridW = cellW * 5 + 4 * g;
  const gridH = cellH * 4 + 3 * g;
  const frameW = gridW + 2 * pad;
  const frameH = gridH + 2 * pad;

  const tiny = cellW < 32;
  const small = cellW < 50;
  const tapMode = tiny && Boolean(onBoardTap);

  const anyAttack = (validAttackCells?.size ?? 0) > 0;
  const sw = Math.max(2, cellW * 0.09);

  return (
    <div ref={wrapRef} className="absolute inset-0 flex items-center justify-center">
      {cellW > 6 && (
        <div
          onClick={tapMode ? onBoardTap : undefined}
          className={`relative playmat-frame border ${tapMode ? 'cursor-pointer' : ''} ${
            tiny ? 'rounded-lg' : 'rounded-2xl'
          } ${
            isOwn
              ? state.phase === 'combat' && state.active === player.id
                ? 'border-rose-400/55'
                : 'border-sky-400/40'
              : anyAttack
                ? 'border-rose-400/80 shadow-[0_0_22px_rgba(244,63,94,0.35)]'
                : state.active === player.id
                  ? 'border-amber-400/60'
                  : 'border-slate-600/55'
          }`}
          style={{ width: frameW, height: frameH, padding: pad }}
        >
          {!tiny && (
            <svg
              viewBox="0 0 400 320"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]"
              preserveAspectRatio="xMidYMid slice"
            >
              <circle cx="200" cy="160" r="130" fill="none" stroke="#38BDF8" strokeWidth="1.2" strokeDasharray="6 6" />
              <circle cx="200" cy="160" r="92" fill="none" stroke="#F59E0B" strokeWidth="0.9" />
            </svg>
          )}

          <div
            className={`relative ${tapMode ? 'pointer-events-none' : ''}`}
            style={{
              width: gridW,
              height: gridH,
              display: 'grid',
              gridTemplateColumns: `repeat(5, ${cellW}px)`,
              gridTemplateRows: `repeat(4, ${cellH}px)`,
              gap: g,
            }}
          >
            {Array.from({ length: 20 }).map((_, d) => {
              const idx = mirrored ? mirrorIdx(d) : d;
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
                  key={d}
                  onClick={() => onCellClick(idx, inst)}
                  style={{ width: cellW, height: cellH }}
                  className={`relative flex items-center justify-center ${tiny ? 'rounded-[3px]' : 'rounded-lg'} ${
                    inst
                      ? ''
                      : placingCardId && !isCore
                        ? prev?.resonance
                          ? 'border-2 border-amber-400 bg-amber-500/22 shadow-[0_0_16px_rgba(245,158,11,0.45)] cursor-pointer'
                          : (prev?.links ?? 0) > 0
                            ? 'border-2 border-emerald-400/90 bg-emerald-500/18 shadow-[0_0_12px_rgba(52,211,153,0.35)] cursor-pointer'
                            : 'border border-dashed border-sky-400/55 bg-sky-500/10 hover:bg-sky-500/20 cursor-pointer'
                        : isCore
                          ? 'playmat-slot border border-amber-400/45'
                          : isC3
                            ? 'playmat-slot border border-sky-400/25'
                            : r === 0
                              ? 'playmat-slot border border-slate-600/40'
                              : 'playmat-slot border border-slate-700/30'
                  } ${isHighlighted && !inst ? 'ring-2 ring-amber-400 bg-amber-500/20 cursor-pointer' : ''}`}
                >
                  {!inst ? (
                    !tiny && (
                      <div className="flex flex-col items-center justify-center text-center pointer-events-none">
                        <span className={`${small ? 'text-[7px]' : 'text-[9px]'} font-bold tracking-wider text-slate-500/70`}>
                          {cellName(idx)}
                        </span>
                        {!small && r === 0 && !prev && (
                          <span className="text-[7px] uppercase tracking-wider text-slate-500/65">Vang.</span>
                        )}
                        {!small && isC3 && !prev && r < 3 && (
                          <span className="text-[7px] uppercase tracking-wider text-sky-400/55">Guardia</span>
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
                        initial={tiny ? false : { scale: 0.78, opacity: 0, y: -8 }}
                        animate={{
                          scale: selectedCell === idx ? 1.07 : 1,
                          opacity: 1,
                          y: selectedCell === idx ? -3 : 0,
                        }}
                        transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                        className={`relative w-full h-full ${isAttackTarget ? 'cursor-crosshair' : ''} ${
                          isCore ? 'drop-shadow-[0_0_10px_rgba(245,158,11,0.4)]' : 'drop-shadow-[0_5px_7px_rgba(0,0,0,0.7)]'
                        }`}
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

                        {placingCardId && isOwn && !isCore && !tiny && (
                          <div className="pointer-events-none absolute inset-0 rounded-[5.5%] bg-amber-500/20 border-2 border-amber-400/80 flex items-center justify-center">
                            <span className="rounded bg-slate-950/90 px-1 py-0.5 text-[8px] font-black text-amber-300">
                              REFORJAR
                            </span>
                          </div>
                        )}

                        {!small && inst.turnDmg > 0 && (
                          <span className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 rounded-full bg-rose-600 px-1.5 py-0.5 text-[8px] font-black text-white shadow-md border border-rose-200/70">
                            {inst.turnDmg}/{stats?.dur}
                          </span>
                        )}

                        {!small && (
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

            {/* Enlaces rúnicos luminosos (en coordenadas de pantalla, respetan el espejo) */}
            <svg
              width={gridW}
              height={gridH}
              viewBox={`0 0 ${gridW} ${gridH}`}
              className="pointer-events-none absolute left-0 top-0 z-20 overflow-visible"
            >
              {net.links.map((lk, i) => {
                const da = mirrored ? mirrorIdx(lk.a) : lk.a;
                const db = mirrored ? mirrorIdx(lk.b) : lk.b;
                const ax = (da % 5) * (cellW + g) + cellW / 2;
                const ay = Math.floor(da / 5) * (cellH + g) + cellH / 2;
                const bx = (db % 5) * (cellW + g) + cellW / 2;
                const by = Math.floor(db / 5) * (cellH + g) + cellH / 2;
                const mx = (ax + bx) / 2;
                const my = (ay + by) / 2;
                const horiz = Math.abs(ax - bx) > Math.abs(ay - by);
                const L = (horiz ? cellW : cellH) * 0.17;
                const color = RUNE_HEX[lk.color];
                return (
                  <g key={i} className="rune-pulse">
                    <line
                      x1={mx - (horiz ? L : 0)}
                      y1={my - (horiz ? 0 : L)}
                      x2={mx + (horiz ? L : 0)}
                      y2={my + (horiz ? 0 : L)}
                      stroke={color}
                      strokeWidth={sw * 1.6}
                      strokeLinecap="round"
                      opacity="0.85"
                    />
                    <line
                      x1={mx - (horiz ? L : 0)}
                      y1={my - (horiz ? 0 : L)}
                      x2={mx + (horiz ? L : 0)}
                      y2={my + (horiz ? 0 : L)}
                      stroke="#FFFFFF"
                      strokeWidth={sw * 0.6}
                      strokeLinecap="round"
                    />
                    <circle cx={mx} cy={my} r={sw * 1.1} fill="#FFFFFF" stroke={color} strokeWidth={sw * 0.5} />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}
    </div>
  );
};
