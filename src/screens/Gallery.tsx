import React, { useMemo, useState } from 'react';
import { DB } from '../data/db';
import type { AnyCard, Rarity } from '../engine/cardTypes';
import { GameCard } from '../components/card/GameCard';
import { InspectModal } from '../components/card/InspectModal';

type Tab = 'all' | 'clase' | 'pacto' | 'forja' | 'bestia';

export default function Gallery({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState<Tab>('all');
  const [query, setQuery] = useState('');
  const [rarity, setRarity] = useState<Rarity | 'ALL'>('ALL');
  const [ftype, setFtype] = useState<string>('ALL');
  const [tier, setTier] = useState<number>(0);
  const [selected, setSelected] = useState<AnyCard | null>(null);

  const allCards = useMemo<AnyCard[]>(
    () => [...DB.clases, ...DB.pactos, ...DB.forja, ...DB.bestias],
    [],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allCards.filter((c) => {
      if (tab !== 'all' && c.kind !== tab) return false;
      if (tab === 'forja' || tab === 'all') {
        if (rarity !== 'ALL' && (c.kind !== 'forja' || c.rareza !== rarity)) return false;
        if (ftype !== 'ALL' && (c.kind !== 'forja' || c.tipo !== ftype)) return false;
      }
      if (tab === 'bestia' && tier !== 0 && (c.kind !== 'bestia' || c.tier !== tier)) return false;
      if (!q) return true;
      const hay =
        c.id.toLowerCase() +
        ' ' +
        c.nombre.toLowerCase() +
        ' ' +
        (c.kind === 'forja' ? c.efecto + ' ' + c.sinergia : '') +
        (c.kind === 'clase' ? c.reino + ' ' + c.habilidad : '') +
        (c.kind === 'pacto' ? c.titulo + ' ' + c.efecto : '') +
        (c.kind === 'bestia' ? c.cataclismo + ' ' + c.trofeo.nombre + ' ' + c.trofeo.efecto : '');
      return hay.toLowerCase().includes(q);
    });
  }, [allCards, tab, query, rarity, ftype, tier]);

  const totalCopies = useMemo(() => filtered.reduce((a, c) => a + c.copias, 0), [filtered]);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-[#070B12]/90 backdrop-blur-md px-4 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button onClick={onBack} className="btn-ghost text-sm px-3 py-1.5">
              ← Volver
            </button>
            <div>
              <h1 className="font-epic text-lg md:text-xl font-bold text-white">Enciclopedia del Ragnarök</h1>
              <p className="text-xs text-slate-400">
                Mostrando {filtered.length} diseños · {totalCopies} cartas totales (de 415)
              </p>
            </div>
          </div>

          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar carta, efecto, sinergia..."
            className="w-full sm:w-72 rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
          />
        </div>

        <div className="max-w-7xl mx-auto mt-3 flex flex-wrap items-center gap-2">
          {(
            [
              ['all', 'Todas (415)'],
              ['clase', 'Clases (10)'],
              ['pacto', 'Pactos (15)'],
              ['forja', 'La Forja (300)'],
              ['bestia', 'Bestias (90)'],
            ] as [Tab, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => {
                setTab(k);
                setRarity('ALL');
                setFtype('ALL');
                setTier(0);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === k
                  ? 'bg-sky-500 text-slate-950 shadow-[0_0_12px_rgba(56,189,248,0.4)]'
                  : 'bg-slate-800/70 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {label}
            </button>
          ))}

          {(tab === 'forja' || tab === 'all') && (
            <>
              <select
                value={rarity}
                onChange={(e) => setRarity(e.target.value as Rarity | 'ALL')}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="ALL">Rareza: Todas</option>
                {(['Común', 'Frecuente', 'Rara', 'Épica', 'Legendaria', 'Absoluta'] as Rarity[]).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <select
                value={ftype}
                onChange={(e) => setFtype(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="ALL">Tipo: Todos</option>
                <option value="EQ">Equipo (EQ)</option>
                <option value="ES">Estructura (ES)</option>
                <option value="TE">Técnica (TE)</option>
                <option value="RE">Relámpago (RE)</option>
              </select>
            </>
          )}

          {tab === 'bestia' && (
            <select
              value={tier}
              onChange={(e) => setTier(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value={0}>Nivel: Todos</option>
              <option value={1}>Tier 1 · Básica</option>
              <option value={2}>Tier 2 · Intermedia</option>
              <option value={3}>Tier 3 · Jefe del Ragnarök</option>
            </select>
          )}
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
        {filtered.map((card) => (
          <div key={card.id} className="group flex flex-col gap-1.5">
            <div className="relative transition-transform duration-150 group-hover:-translate-y-1">
              <GameCard
                card={card}
                detail="compact"
                onClick={() => setSelected(card)}
                onLongPress={() => setSelected(card)}
              />
              <span className="pointer-events-none absolute bottom-1.5 right-1.5 rounded-md bg-slate-950/85 border border-slate-600/60 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                ×{card.copias}
              </span>
            </div>
            <div className="px-0.5 flex items-center justify-between text-[11px] text-slate-400">
              <span className="truncate font-medium text-slate-200">{card.nombre}</span>
              <span className="shrink-0 ml-1 text-[10px] text-slate-500">{card.id}</span>
            </div>
          </div>
        ))}
      </main>

      <InspectModal card={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

