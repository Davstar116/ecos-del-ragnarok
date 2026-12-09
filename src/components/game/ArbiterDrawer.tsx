import React, { useState } from 'react';
import { getBeast, getCard } from '../../data/db';
import { CORE_CELL, cellName, type ArbiterOp, type GameState, type PlayerId } from '../../engine/types';

interface ArbiterDrawerProps {
  open: boolean;
  onClose: () => void;
  state: GameState;
  canArbiter: boolean;
  onArbiter: (arb: ArbiterOp) => void;
}

export const ArbiterDrawer: React.FC<ArbiterDrawerProps> = ({
  open,
  onClose,
  state,
  canArbiter,
  onArbiter,
}) => {
  const [tab, setTab] = useState<'log' | 'arbiter' | 'grave'>('log');
  const [targetPlayer, setTargetPlayer] = useState<PlayerId>(state.active);
  const [selectedCell, setSelectedCell] = useState<number>(CORE_CELL);
  const [swapTo, setSwapTo] = useState<number>(12);

  if (!open) return null;

  const tp = state.players.find((p) => p.id === targetPlayer) ?? state.players[0];
  const occupiedCells = tp.board
    .map((inst, idx) => ({ idx, inst }))
    .filter((x) => x.inst !== null);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/60 backdrop-blur-xs" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-[#0B1220] border-l border-slate-700/60 flex flex-col shadow-2xl"
      >
        {/* Header */}
        <div className="p-3 border-b border-slate-800 flex items-center justify-between">
          <div className="flex gap-1.5">
            {(
              [
                ['log', '📜 Log'],
                ['arbiter', '⚖️ Árbitro'],
                ['grave', '🪦 Cementerio'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                  tab === k ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button onClick={onClose} className="btn-ghost px-2.5 py-1 text-xs">
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 text-xs space-y-3">
          {tab === 'log' && (
            <div className="space-y-1.5">
              {[...state.log].reverse().map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded-lg px-2.5 py-1.5 border ${
                    entry.kind === 'beast'
                      ? 'bg-rose-950/35 border-rose-500/30 text-rose-200'
                      : entry.kind === 'manual'
                        ? 'bg-amber-950/35 border-amber-500/30 text-amber-200'
                        : entry.kind === 'combat'
                          ? 'bg-slate-900/90 border-slate-700/60 text-slate-200'
                          : 'bg-slate-900/50 border-slate-800 text-slate-300'
                  }`}
                >
                  <span className="text-[10px] font-bold text-slate-500 mr-1.5">R{entry.round}</span>
                  {entry.text}
                </div>
              ))}
            </div>
          )}

          {tab === 'grave' && (
            <div className="space-y-3">
              <div className="flex gap-1.5 flex-wrap">
                {state.players.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setTargetPlayer(p.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      tp.id === p.id ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {p.name} ({p.graveyard.length})
                  </button>
                ))}
              </div>
              {tp.graveyard.length === 0 ? (
                <p className="text-slate-500 py-4 text-center">Cementerio vacío.</p>
              ) : (
                <div className="space-y-1.5">
                  {[...tp.graveyard].reverse().map((uid) => {
                    const c = getCard(uid.split('#')[0]);
                    return (
                      <div
                        key={uid}
                        className="flex items-center justify-between rounded-lg bg-slate-900/80 border border-slate-800 px-2.5 py-1.5"
                      >
                        <div>
                          <div className="font-semibold text-slate-200">{c?.nombre ?? uid}</div>
                          <div className="text-[10px] text-slate-400">
                            {c?.kind === 'forja' ? `${c.tipo} · ${c.rareza} · Coste ${c.coste}` : ''}
                          </div>
                        </div>
                        {canArbiter && (
                          <button
                            onClick={() => onArbiter({ op: 'recover', player: tp.id, uid })}
                            className="rounded bg-sky-500/20 hover:bg-sky-500/35 text-sky-300 px-2 py-1 text-[11px] font-semibold"
                          >
                            Recuperar
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'arbiter' && (
            <div className="space-y-4">
              {!canArbiter && (
                <div className="rounded-lg bg-amber-950/50 border border-amber-500/40 p-2.5 text-amber-200">
                  Solo el Host tiene permisos de Árbitro en esta sala.
                </div>
              )}

              {/* Player selector */}
              <div>
                <label className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  Jugador Objetivo
                </label>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {state.players.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setTargetPlayer(p.id)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        tp.id === p.id ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Card on board controls */}
              <div className="panel p-3 space-y-2.5">
                <div className="font-semibold text-sky-300">Carta en Tablero ({tp.name})</div>
                <select
                  value={selectedCell}
                  onChange={(e) => setSelectedCell(Number(e.target.value))}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-slate-100"
                >
                  {occupiedCells.map(({ idx, inst }) => {
                    const c = getCard(inst!.cardId);
                    return (
                      <option key={idx} value={idx}>
                        {cellName(idx)} — {c?.nombre ?? inst!.cardId} ({inst!.fichas} fichas)
                      </option>
                    );
                  })}
                </select>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    disabled={!canArbiter}
                    onClick={() => onArbiter({ op: 'ficha', target: { kind: 'card', player: tp.id, cell: selectedCell }, delta: 1 })}
                    className="btn-danger text-xs py-1.5"
                  >
                    +1 Ficha Daño
                  </button>
                  <button
                    disabled={!canArbiter}
                    onClick={() => onArbiter({ op: 'ficha', target: { kind: 'card', player: tp.id, cell: selectedCell }, delta: -1 })}
                    className="btn-ghost text-xs py-1.5"
                  >
                    -1 Ficha (Curar)
                  </button>
                  <button
                    disabled={!canArbiter}
                    onClick={() => onArbiter({ op: 'poison', target: { kind: 'card', player: tp.id, cell: selectedCell }, delta: 1 })}
                    className="btn-ghost text-xs py-1.5"
                  >
                    +1 ☠ Veneno
                  </button>
                  <button
                    disabled={!canArbiter}
                    onClick={() => onArbiter({ op: 'exhaust', player: tp.id, cell: selectedCell })}
                    className="btn-ghost text-xs py-1.5"
                  >
                    Agotar / Enderezar
                  </button>
                  <button
                    disabled={!canArbiter}
                    onClick={() => onArbiter({ op: 'stat', player: tp.id, cell: selectedCell, stat: 'dur', delta: 1 })}
                    className="btn-ghost text-xs py-1.5"
                  >
                    +1 DUR perm
                  </button>
                  <button
                    disabled={!canArbiter}
                    onClick={() => onArbiter({ op: 'stat', player: tp.id, cell: selectedCell, stat: 'atk', delta: 1 })}
                    className="btn-ghost text-xs py-1.5"
                  >
                    +1 ATK perm
                  </button>
                  <button
                    disabled={!canArbiter || selectedCell === CORE_CELL}
                    onClick={() => onArbiter({ op: 'eco', player: tp.id, cell: selectedCell })}
                    className="btn-gold text-xs py-1.5"
                  >
                    ✨ Activar Eco
                  </button>
                  <button
                    disabled={!canArbiter || selectedCell === CORE_CELL}
                    onClick={() => onArbiter({ op: 'destroy', player: tp.id, cell: selectedCell, to: 'grave' })}
                    className="btn-danger text-xs py-1.5"
                  >
                    Enviar a Cementerio
                  </button>
                </div>

                {/* Move / Swap */}
                {selectedCell !== CORE_CELL && (
                  <div className="flex items-center gap-1.5 pt-1">
                    <select
                      value={swapTo}
                      onChange={(e) => setSwapTo(Number(e.target.value))}
                      className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs text-slate-100"
                    >
                      {Array.from({ length: 20 }).map((_, i) =>
                        i === CORE_CELL ? null : (
                          <option key={i} value={i}>
                            Destino: {cellName(i)}
                          </option>
                        ),
                      )}
                    </select>
                    <button
                      disabled={!canArbiter}
                      onClick={() => onArbiter({ op: 'move', player: tp.id, from: selectedCell, to: swapTo })}
                      className="btn-ghost text-xs py-1 px-2.5"
                    >
                      Mover / Interc.
                    </button>
                  </div>
                )}
              </div>

              {/* Hand & Deck */}
              <div className="panel p-3 space-y-2">
                <div className="font-semibold text-sky-300">Mano y Flujo ({tp.name})</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    disabled={!canArbiter}
                    onClick={() => onArbiter({ op: 'draw', player: tp.id, n: 1 })}
                    className="btn-primary text-xs py-1.5"
                  >
                    + Robar 1 Carta
                  </button>
                  <button
                    disabled={!canArbiter}
                    onClick={() => onArbiter({ op: 'forceEndTurn' })}
                    className="btn-ghost text-xs py-1.5"
                  >
                    ⏭ Pasar Turno
                  </button>
                  {!tp.alive && (
                    <button
                      disabled={!canArbiter}
                      onClick={() => onArbiter({ op: 'reviveCore', player: tp.id })}
                      className="btn-gold text-xs py-1.5 col-span-2"
                    >
                      Restaurar Núcleo
                    </button>
                  )}
                </div>
              </div>

              {/* Beast Controls */}
              <div className="panel p-3 space-y-2">
                <div className="font-semibold text-rose-300">
                  Bestia Activa {state.beast ? `(${getBeast(state.beast.cardId).nombre})` : ''}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    disabled={!canArbiter || !state.beast}
                    onClick={() => onArbiter({ op: 'ficha', target: { kind: 'beast' }, delta: 1 })}
                    className="btn-danger text-xs py-1.5"
                  >
                    +1 Ficha Bestia
                  </button>
                  <button
                    disabled={!canArbiter || !state.beast}
                    onClick={() => onArbiter({ op: 'ficha', target: { kind: 'beast' }, delta: -1 })}
                    className="btn-ghost text-xs py-1.5"
                  >
                    -1 Ficha Bestia
                  </button>
                  <button
                    disabled={!canArbiter || !state.beast}
                    onClick={() => onArbiter({ op: 'claimTrophy', player: tp.id })}
                    className="btn-gold text-xs py-1.5"
                  >
                    🏆 Reclamar Trofeo
                  </button>
                  <button
                    disabled={!canArbiter}
                    onClick={() => onArbiter({ op: 'nextBeast' })}
                    className="btn-ghost text-xs py-1.5"
                  >
                    Siguiente Bestia
                  </button>
                  <button
                    disabled={!canArbiter || !state.beast}
                    onClick={() => onArbiter({ op: 'cataclysm' })}
                    className="btn-danger text-xs py-1.5 col-span-2"
                  >
                    🔥 Disparar Cataclismo
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

