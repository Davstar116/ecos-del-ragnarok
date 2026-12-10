import React from 'react';
import { getBeast } from '../../data/db';
import type { GameState } from '../../engine/types';
import type { BeastCard } from '../../engine/cardTypes';
import { GameCard } from '../card/GameCard';
import { CardBack } from '../card/CardBack';
import { useElementSize } from '../../hooks/useElementSize';

interface CenterTableProps {
  state: GameState;
  canAttackBeast: boolean;
  onBeastClick: () => void;
  onInspectBeast: (beast: BeastCard) => void;
}

const Stack: React.FC<{
  cardW: number;
  deck: 'bestia' | 'forja';
  count: number;
  tag: string;
  tone: 'rose' | 'sky';
}> = ({ cardW, deck, count, tag, tone }) => (
  <div style={{ width: cardW }} className="relative shrink-0 rounded-md deck-stack">
    <CardBack deck={deck} />
    <span
      className={`pointer-events-none absolute -top-1.5 -right-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-black shadow border leading-none ${
        tone === 'rose'
          ? 'bg-rose-600 border-rose-200/80 text-white'
          : 'bg-sky-400 border-sky-100/90 text-slate-950'
      }`}
    >
      {count}
    </span>
    <span
      className={`pointer-events-none absolute inset-x-0.5 bottom-0.5 rounded bg-slate-950/85 py-[1px] text-center text-[7px] sm:text-[8px] font-extrabold uppercase tracking-wider ${
        tone === 'rose' ? 'text-rose-200' : 'text-sky-200'
      }`}
    >
      {tag}
    </span>
  </div>
);

/** Franja central de la mesa: Mazo de Bestias · Bestia activa · Mazo de la Forja. */
export const CenterTable: React.FC<CenterTableProps> = ({
  state,
  canAttackBeast,
  onBeastClick,
  onInspectBeast,
}) => {
  const [ref, size] = useElementSize<HTMLDivElement>();
  // Aprovechar casi toda la altura disponible para las cartas centrales
  const cardW = Math.max(34, Math.min(Math.floor((size.h - 6) * (63 / 88)), 96));
  const dense = size.w < 540;

  const beastCard = state.beast ? getBeast(state.beast.cardId) : null;
  const maxVid = beastCard && state.beast ? beastCard.vid + state.beast.vidBonus : 1;
  const curVid = beastCard && state.beast ? Math.max(0, maxVid - state.beast.fichas) : 0;

  const bc = state.beastDeckCounts ?? {
    1: state.beastDecks[1].length,
    2: state.beastDecks[2].length,
    3: state.beastDecks[3].length,
  };
  const beastsLeft = bc[1] + bc[2] + bc[3];
  const forgeLeft = state.deckCount ?? state.deck.length;

  return (
    <div ref={ref} className="absolute inset-0 flex items-center justify-center gap-2 sm:gap-5 px-1">
      {/* LEFT: Mazo de Bestias */}
      <div className="flex items-center gap-2 shrink-0">
        {!dense && size.w >= 760 && (
          <div className="text-right text-[10px] text-slate-300 space-y-0.5 leading-tight">
            <div className="font-bold text-rose-200">Mazo Bestias</div>
            <div>T1: <strong className="text-amber-300">{bc[1]}</strong> · T2: <strong className="text-orange-300">{bc[2]}</strong> · T3: <strong className="text-rose-400">{bc[3]}</strong></div>
          </div>
        )}
        <Stack cardW={cardW} deck="bestia" count={beastsLeft} tag="Bestias" tone="rose" />
      </div>

      {/* CENTER: Bestia Activa */}
      <div className="flex-1 min-w-0 flex justify-center h-full items-center">
        {beastCard && state.beast ? (
          <div
            onClick={canAttackBeast ? onBeastClick : () => onInspectBeast(beastCard)}
            className={`flex min-w-0 w-full max-w-[430px] items-center gap-2 sm:gap-3 rounded-xl border px-1.5 sm:px-2.5 py-0.5 cursor-pointer transition-all ${
              canAttackBeast
                ? 'bg-gradient-to-r from-rose-950/90 via-rose-900/70 to-rose-950/90 border-rose-400 shadow-[0_0_22px_rgba(244,63,94,0.6)]'
                : 'bg-slate-950/70 border-rose-500/35 hover:border-rose-400/75'
            }`}
          >
            <div style={{ width: cardW }} className="shrink-0 drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]">
              <GameCard
                card={beastCard}
                detail="compact"
                live={{
                  dur: beastCard.dur,
                  vid: maxVid,
                  damage: state.beast.fichas,
                  poison: state.beast.poison,
                }}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-epic truncate text-[11px] sm:text-sm font-bold text-rose-100">
                  {beastCard.nombre}
                </span>
                <span className="shrink-0 rounded-full border border-rose-400/40 bg-rose-500/25 px-1.5 text-[8px] font-black uppercase text-rose-200">
                  T{beastCard.tier}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1">
                <div className="flex gap-0.5">
                  {Array.from({ length: maxVid }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-1.5 sm:h-2 rounded-full ${dense ? 'w-2.5' : 'w-5'} ${
                        i < curVid
                          ? 'bg-gradient-to-r from-rose-500 to-amber-400 shadow-[0_0_6px_rgba(244,63,94,0.7)]'
                          : 'bg-slate-800 border border-slate-700'
                      }`}
                    />
                  ))}
                </div>
                {state.beast.turnDmg > 0 && (
                  <span className="rounded bg-rose-600 px-1 text-[8px] font-black text-white">
                    {state.beast.turnDmg}/{beastCard.dur}
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-[10px] sm:text-xs font-bold text-slate-200">
                🛡{beastCard.dur} · ❤{curVid}/{maxVid}
              </div>
              {!dense && size.h >= 86 && (
                <div className="truncate text-[10px] text-amber-200/80">Agro: {beastCard.agro}</div>
              )}
            </div>
            {canAttackBeast && (
              <span className="btn-danger shrink-0 rounded-full px-2.5 py-1 text-[10px] sm:text-xs animate-pulse">
                ⚔️<span className="hidden sm:inline"> ATACAR</span>
              </span>
            )}
          </div>
        ) : (
          <div className="text-xs text-slate-500">Sin Bestia activa</div>
        )}
      </div>

      {/* RIGHT: Mazo de la Forja */}
      <div className="flex items-center gap-2 shrink-0">
        <Stack cardW={cardW} deck="forja" count={forgeLeft} tag="Forja" tone="sky" />
        {!dense && size.w >= 760 && (
          <div className="text-left text-[10px] text-slate-300 space-y-0.5 leading-tight">
            <div className="font-bold text-sky-200">Mazo Forja</div>
            <div>Caídas: <strong className="text-amber-300">{state.kills[1] + state.kills[2] + state.kills[3]}</strong></div>
          </div>
        )}
      </div>
    </div>
  );
};
