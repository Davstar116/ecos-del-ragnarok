import React, { useState } from 'react';
import { DB } from '../data/db';
import type { NewGameConfig, SeatConfig } from '../engine/types';

interface LocalSetupProps {
  onBack: () => void;
  onStart: (config: NewGameConfig) => void;
}

const DEFAULT_NAMES = ['Jugador 1', 'Jugador 2', 'Bot Skadi', 'Bot Thor'];

export default function LocalSetup({ onBack, onStart }: LocalSetupProps) {
  const [count, setCount] = useState(2);
  const [randomOrder, setRandomOrder] = useState(true);
  const [seats, setSeats] = useState<SeatConfig[]>([
    { id: 'p1', name: 'Jugador 1', isBot: false, classId: null, pactId: null },
    { id: 'p2', name: 'Bot Rival', isBot: true, classId: null, pactId: null },
    { id: 'p3', name: 'Bot Skadi', isBot: true, classId: null, pactId: null },
    { id: 'p4', name: 'Bot Thor', isBot: true, classId: null, pactId: null },
  ]);

  const activeSeats = seats.slice(0, count);
  const takenClasses = new Set(activeSeats.map((s) => s.classId).filter(Boolean));
  const takenPacts = new Set(activeSeats.map((s) => s.pactId).filter(Boolean));

  const updateSeat = (idx: number, patch: Partial<SeatConfig>) => {
    setSeats((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const handleStart = () => {
    onStart({
      seats: activeSeats.map((s, i) => ({
        ...s,
        name: s.name.trim() || DEFAULT_NAMES[i],
      })),
      randomOrder,
      online: false,
      arbiterAll: true,
    });
  };

  return (
    <div className="min-h-screen p-4 max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="btn-ghost text-sm px-3 py-1.5">
          ← Volver
        </button>
        <h1 className="font-epic text-xl sm:text-2xl font-bold text-white">Configurar Partida Local</h1>
        <div className="w-16" />
      </div>

      {/* Player count */}
      <div className="panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider text-sky-400 font-bold">Número de Jugadores</div>
          <p className="text-xs text-slate-400">
            {count === 1
              ? 'Modo Solitario: sobrevive y recolecta 5 Trofeos.'
              : count === 4
                ? 'Todos contra todos (4J): las Bestias entran con +1 VID.'
                : `Todos contra todos (${count}J): Último en Pie.`}
          </p>
        </div>
        <div className="flex gap-1.5">
          {[1, 2, 3, 4].map((n) => (
            <button
              key={n}
              onClick={() => setCount(n)}
              className={`h-10 w-10 rounded-xl font-bold text-sm transition ${
                count === n
                  ? 'bg-sky-500 text-slate-950 shadow-[0_0_14px_rgba(56,189,248,0.45)]'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {n}J
            </button>
          ))}
        </div>
      </div>

      {/* Seats */}
      <div className="space-y-3">
        {activeSeats.map((s, idx) => (
          <div key={s.id} className="panel p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2 justify-between">
              <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                <span className="h-7 w-7 rounded-lg bg-slate-800 flex items-center justify-center text-xs font-bold text-sky-300">
                  {idx + 1}
                </span>
                <input
                  value={s.name}
                  onChange={(e) => updateSeat(idx, { name: e.target.value })}
                  className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-sm text-white focus:border-sky-400 focus:outline-none"
                  placeholder={`Jugador ${idx + 1}`}
                />
              </div>

              {idx > 0 && (
                <div className="flex rounded-lg overflow-hidden border border-slate-700 text-xs font-semibold">
                  <button
                    onClick={() => updateSeat(idx, { isBot: false })}
                    className={`px-3 py-1.5 ${!s.isBot ? 'bg-sky-500 text-slate-950' : 'bg-slate-900 text-slate-400'}`}
                  >
                    👤 Humano
                  </button>
                  <button
                    onClick={() => updateSeat(idx, { isBot: true })}
                    className={`px-3 py-1.5 ${s.isBot ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-400'}`}
                  >
                    🤖 Bot IA
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[10px] uppercase text-slate-400 font-semibold">Clase</label>
                <select
                  value={s.classId ?? ''}
                  onChange={(e) => updateSeat(idx, { classId: e.target.value || null })}
                  className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-slate-100"
                >
                  <option value="">🎲 Aleatoria (sin repetir)</option>
                  {DB.clases.map((c) => {
                    const used = takenClasses.has(c.id) && s.classId !== c.id;
                    return (
                      <option key={c.id} value={c.id} disabled={used}>
                        {c.nombre} ({c.reino}) {used ? '— Ocupada' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="text-[10px] uppercase text-slate-400 font-semibold">Pacto Divino</label>
                <select
                  value={s.pactId ?? ''}
                  onChange={(e) => updateSeat(idx, { pactId: e.target.value || null })}
                  className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-slate-100"
                >
                  <option value="">🎲 Aleatorio (sin repetir)</option>
                  {DB.pactos.map((p) => {
                    const used = takenPacts.has(p.id) && s.pactId !== p.id;
                    return (
                      <option key={p.id} value={p.id} disabled={used}>
                        {p.nombre} — {p.titulo} {used ? '(Ocupado)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Options & Start */}
      <div className="panel p-4 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={randomOrder}
            onChange={(e) => setRandomOrder(e.target.checked)}
            className="rounded"
          />
          Sortear Portador del Cuerno al azar
        </label>
        <button onClick={handleStart} className="btn-gold px-8 py-3 text-base">
          ⚔️ Iniciar Batalla
        </button>
      </div>
    </div>
  );
}

