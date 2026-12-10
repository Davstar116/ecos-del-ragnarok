import React from 'react';
import { getBeast } from '../../data/db';
import type { GameState } from '../../engine/types';
import type { BeastCard } from '../../engine/cardTypes';
import { GameCard } from '../card/GameCard';
import { CardBack } from '../card/CardBack';

interface CenterTableProps {
  state: GameState;
  compact: boolean; // true for mobile, false for desktop
  canAttackBeast: boolean;
  onBeastClick: () => void;
  onInspectBeast: (beast: BeastCard) => void;
}

export const CenterTable: React.FC<CenterTableProps> = ({
  state,
  compact,
  canAttackBeast,
  onBeastClick,
  onInspectBeast,
}) => {
  const beastCard = state.beast ? getBeast(state.beast.cardId) : null;
  const beastMaxVid = beastCard && state.beast ? beastCard.vid + state.beast.vidBonus : 1;
  const beastCurVid = beastCard && state.beast ? Math.max(0, beastMaxVid - state.beast.fichas) : 0;

  const bCounts = state.beastDeckCounts ?? {
    1: state.beastDecks[1].length,
    2: state.beastDecks[2].length,
    3: state.beastDecks[3].length,
  };
  const totalBeastsLeft = bCounts[1] + bCounts[2] + bCounts[3];
  const forgeLeft = state.deckCount ?? state.deck.length;

  return (
    <div
      className={`relative rounded-2xl border border-amber-500/25 bg-gradient-to-r from-[#0a101d]/90 via-[#121827]/92 to-[#0a101d]/90 shadow-[0_12px_36px_rgba(0,0,0,0.65)] ${
        compact ? 'px-2.5 py-2' : 'px-5 py-3'
      }`}
    >
      <div className="flex items-center justify-between gap-2 sm:gap-5">
        {/* LEFT: Mazo de Bestias */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex flex-col items-center">
            <div className={`${compact ? 'w-9' : 'w-14'} rounded-md deck-stack relative`}>
              <CardBack deck="bestia" />
              <span className="absolute -bottom-1.5 -right-1.5 rounded-full bg-rose-600 border border-rose-200/70 px-1.5 py-0.5 text-[9px] font-black text-white shadow">
                {totalBeastsLeft}
              </span>
            </div>
            <span className="mt-1.5 text-[9px] font-bold uppercase tracking-wider text-rose-300">
              Bestias
            </span>
          </div>

          {!compact && (
            <div className="text-[10px] text-slate-400 space-y-0.5 leading-tight">
              <div className="font-bold text-slate-200">Nivel Activo: T{state.tier}</div>
              <div>T1 Básicas: <strong className="text-amber-300">{bCounts[1]}</strong></div>
              <div>T2 Interm.: <strong className="text-orange-300">{bCounts[2]}</strong></div>
              <div>T3 Jefes: <strong className="text-rose-400">{bCounts[3]}</strong></div>
            </div>
          )}
        </div>

        {/* CENTER: Bestia Activa del Ragnarök */}
        <div className="flex-1 min-w-0 flex justify-center">
          {beastCard && state.beast ? (
            <div
              onClick={canAttackBeast ? onBeastClick : () => onInspectBeast(beastCard)}
              className={`w-full max-w-md flex items-center justify-between gap-2.5 rounded-xl border cursor-pointer transition-all ${
                compact ? 'px-2 py-1.5' : 'px-3.5 py-2'
              } ${
                canAttackBeast
                  ? 'bg-gradient-to-r from-rose-950/90 via-rose-900/70 to-rose-950/90 border-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.6)]'
                  : 'bg-slate-950/75 border-rose-500/35 hover:border-rose-400/75'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`${compact ? 'w-10' : 'w-14'} shrink-0 drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]`}>
                  <GameCard
                    card={beastCard}
                    detail="compact"
                    live={{
                      dur: beastCard.dur,
                      vid: beastMaxVid,
                      damage: state.beast.fichas,
                      poison: state.beast.poison,
                    }}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`font-epic font-bold text-rose-100 truncate ${compact ? 'text-[11px]' : 'text-sm'}`}>
                      {beastCard.nombre}
                    </span>
                    <span className="rounded-full bg-rose-500/25 border border-rose-400/40 px-1.5 py-0.5 text-[8px] font-black uppercase text-rose-200 shrink-0">
                      T{beastCard.tier}
                    </span>
                  </div>

                  {!compact && (
                    <div className="text-[10px] text-amber-200/80 truncate mt-0.5">
                      Agro: {beastCard.agro}
                    </div>
                  )}

                  {/* HP Segments */}
                  <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                    <div className="flex gap-0.5">
                      {Array.from({ length: beastMaxVid }).map((_, i) => (
                        <span
                          key={i}
                          className={`${compact ? 'h-1.5 w-3.5' : 'h-2 w-6'} rounded-full ${
                            i < beastCurVid
                              ? 'bg-gradient-to-r from-rose-500 to-amber-400 shadow-[0_0_6px_rgba(244,63,94,0.7)]'
                              : 'bg-slate-800 border border-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[10px] font-bold text-slate-200">
                      🛡{beastCard.dur} · ❤{beastCurVid}/{beastMaxVid}
                    </span>
                    {state.beast.turnDmg > 0 && (
                      <span className="rounded bg-rose-600 px-1 text-[9px] font-black text-white">
                        {state.beast.turnDmg}/{beastCard.dur}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {canAttackBeast ? (
                <span className="btn-danger text-[10px] sm:text-xs px-2.5 sm:px-3.5 py-1.5 rounded-full shrink-0 animate-pulse">
                  ⚔️ ATACAR
                </span>
              ) : (
                !compact && (
                  <span className="text-[10px] text-slate-400 shrink-0">🔍 Ver</span>
                )
              )}
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-3">Sin Bestia activa</div>
          )}
        </div>

        {/* RIGHT: Mazo de la Forja */}
        <div className="flex items-center gap-2.5 shrink-0">
          {!compact && (
            <div className="text-right text-[10px] text-slate-400 space-y-0.5 leading-tight">
              <div className="font-bold text-sky-200">Mazo de la Forja</div>
              <div>Restantes: <strong className="text-sky-300">{forgeLeft}</strong></div>
              <div>Derrotadas: <strong className="text-amber-300">{state.kills[1] + state.kills[2] + state.kills[3]}</strong></div>
            </div>
          )}

          <div className="flex flex-col items-center">
            <div className={`${compact ? 'w-9' : 'w-14'} rounded-md deck-stack relative`}>
              <CardBack deck="forja" />
              <span className="absolute -bottom-1.5 -right-1.5 rounded-full bg-sky-500 border border-sky-200/80 px-1.5 py-0.5 text-[9px] font-black text-slate-950 shadow">
                {forgeLeft}
              </span>
            </div>
            <span className="mt-1.5 text-[9px] font-bold uppercase tracking-wider text-sky-300">
              Forja
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

