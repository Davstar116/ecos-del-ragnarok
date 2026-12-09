import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { asset, getBeast, getCard, getClass, getForge, getPact } from '../data/db';
import { computeNetwork, getEffectiveCost, getEffectiveStats, getValidAttackTargets } from '../engine/grid';
import { isMuted, setMuted } from '../engine/sound';
import { CORE_CELL, cellName, type CardInst, type PlayerId } from '../engine/types';
import type { AnyCard } from '../engine/cardTypes';
import { useGameStore } from '../store/gameStore';
import { GameCard, type CardLive } from '../components/card/GameCard';
import { CardBack } from '../components/card/CardBack';
import { InspectModal } from '../components/card/InspectModal';
import { BoardGrid } from '../components/game/BoardGrid';
import { ArbiterDrawer } from '../components/game/ArbiterDrawer';
import { PendingModal } from '../components/game/PendingModal';

function uidCardId(uid: string) {
  return uid.split('#')[0];
}

export default function BattleTable({ onExit }: { onExit: () => void }) {
  const { mode, state, meId, lobby, onlineConnected, toast, setToast, recentFx, sendAction, leaveGame } =
    useGameStore();

  const [selectedHandUid, setSelectedHandUid] = useState<string | null>(null);
  const [playMode, setPlayMode] = useState<'none' | 'chooseCell' | 'chooseSacrifices'>('none');
  const [targetCell, setTargetCell] = useState<number | undefined>(undefined);
  const [sacrifices, setSacrifices] = useState<string[]>([]);
  const [useRevenant, setUseRevenant] = useState(false);

  const [attackerCell, setAttackerCell] = useState<number | null>(null);
  const [viewingRivalId, setViewingRivalId] = useState<PlayerId | null>(null);
  const [classAbilityMode, setClassAbilityMode] = useState<null | 'cazador' | 'tejedora'>(null);
  const [cazadorFirst, setCazadorFirst] = useState<number | null>(null);
  const [freyaMode, setFreyaMode] = useState(false);
  const [freyaDiscards, setFreyaDiscards] = useState<string[]>([]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [muted, setMutedState] = useState(isMuted());
  const [banner, setBanner] = useState<{ title: string; sub?: string; tone: 'sky' | 'gold' | 'rose' } | null>(null);
  const [inspect, setInspect] = useState<{
    card: AnyCard;
    face?: 'front' | 'trophy';
    live?: CardLive & { base?: { dur?: number; atk?: number; vid?: number } };
  } | null>(null);

  const [curtainFor, setCurtainFor] = useState<PlayerId | null>(null);
  const [lastRevealedTurn, setLastRevealedTurn] = useState<number>(0);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast, setToast]);

  // Show cinematic non-blocking banner on major FX events (TCG Pocket style)
  useEffect(() => {
    if (!recentFx.length) return;
    const major = [...recentFx]
      .reverse()
      .find((f) => ['cataclysm', 'resonance', 'beastDefeated', 'turn', 'eliminated'].includes(f.type));
    if (!major) return;

    if (major.type === 'cataclysm') {
      setBanner({ title: '🔥 CATACLISMO', sub: major.text, tone: 'rose' });
    } else if (major.type === 'resonance') {
      setBanner({ title: '✦ RESONANCIA TOTAL', sub: major.text, tone: 'gold' });
    } else if (major.type === 'beastDefeated') {
      setBanner({ title: '🏆 BESTIA DERROTADA', sub: major.text, tone: 'gold' });
    } else if (major.type === 'eliminated') {
      setBanner({ title: '💀 NÚCLEO DESTRUIDO', sub: major.text, tone: 'rose' });
    } else if (major.type === 'turn') {
      setBanner({ title: major.text || 'NUEVO TURNO', sub: `Ronda ${state?.round ?? 1}`, tone: 'sky' });
    }
    const t = window.setTimeout(() => setBanner(null), 1650);
    return () => window.clearTimeout(t);
  }, [recentFx, state?.round]);

  useEffect(() => {
    setSelectedHandUid(null);
    setPlayMode('none');
    setTargetCell(undefined);
    setSacrifices([]);
    setAttackerCell(null);
    setClassAbilityMode(null);
    setCazadorFirst(null);
    setFreyaMode(false);
    setFreyaDiscards([]);
  }, [state?.active, state?.phase, state?.turnCount]);

  useEffect(() => {
    if (!state || mode !== 'local') return;
    const humans = state.players.filter((p) => !p.isBot && p.alive);
    const activeP = state.players.find((p) => p.id === state.active);
    if (humans.length >= 2 && activeP && !activeP.isBot && state.turnCount !== lastRevealedTurn) {
      setCurtainFor(activeP.id);
    }
  }, [state, mode, lastRevealedTurn]);

  const viewer = useMemo(() => {
    if (!state) return null;
    if (mode === 'online' && meId) {
      return state.players.find((p) => p.id === meId) ?? state.players[0];
    }
    const activeP = state.players.find((p) => p.id === state.active);
    if (activeP && !activeP.isBot) return activeP;
    return state.players.find((p) => !p.isBot) ?? state.players[0];
  }, [state, mode, meId]);

  const activePlayer = useMemo(
    () => state?.players.find((p) => p.id === state.active) ?? null,
    [state],
  );

  const isMyTurn = Boolean(state && viewer && state.active === viewer.id && !viewer.isBot && state.phase !== 'over');
  const canArbiter = Boolean(
    state &&
      (mode === 'local' || state.settings.arbiterAll || (meId && state.settings.hostId === meId)),
  );

  const validTargets = useMemo(() => {
    if (!state || !viewer || attackerCell === null || !isMyTurn) return [];
    return getValidAttackTargets(state, viewer, attackerCell);
  }, [state, viewer, attackerCell, isMyTurn]);

  const canAttackBeast = validTargets.some((t) => t.kind === 'beast');
  const validAttackCellsForRival = useMemo(() => {
    const s = new Set<number>();
    if (!viewingRivalId) return s;
    for (const t of validTargets) {
      if (t.kind === 'card' && t.player === viewingRivalId) s.add(t.cell);
    }
    return s;
  }, [validTargets, viewingRivalId]);

  if (!state || !viewer || !activePlayer) return null;

  const rivals = state.players.filter((p) => p.id !== viewer.id);
  const viewingRival = rivals.find((r) => r.id === viewingRivalId) ?? null;
  const beastCard = state.beast ? getBeast(state.beast.cardId) : null;
  const viewerPact = getPact(viewer.pactId);
  const viewerClass = getClass(viewer.classId);

  const selectedForge = selectedHandUid ? getForge(uidCardId(selectedHandUid)) : null;
  const neededSacrifices =
    selectedForge && playMode === 'chooseSacrifices'
      ? getEffectiveCost(
          state,
          viewer,
          selectedForge.id,
          targetCell !== undefined && viewer.board[targetCell] !== null,
          useRevenant,
        )
      : 0;

  const cancelAction = () => {
    setSelectedHandUid(null);
    setPlayMode('none');
    setTargetCell(undefined);
    setSacrifices([]);
    setUseRevenant(false);
    setAttackerCell(null);
    setClassAbilityMode(null);
    setCazadorFirst(null);
    setFreyaMode(false);
    setFreyaDiscards([]);
  };

  const handleStartPlayCard = (uid: string) => {
    if (!isMyTurn) return;
    const f = getForge(uidCardId(uid));
    if (f.tipo !== 'RE' && state.phase !== 'main') {
      setToast('Solo puedes desplegar cartas en Fase de Despliegue.');
      return;
    }
    setAttackerCell(null);
    setSelectedHandUid(uid);
    setSacrifices([]);
    setUseRevenant(false);
    if (f.tipo === 'RE') {
      setTargetCell(undefined);
      const cost = getEffectiveCost(state, viewer, f.id, false);
      if (cost === 0) {
        sendAction({ type: 'PLAY_CARD', uid, sacrifices: [] });
        cancelAction();
      } else {
        setPlayMode('chooseSacrifices');
      }
    } else {
      setViewingRivalId(null);
      setPlayMode('chooseCell');
    }
  };

  const handleOwnCellClick = (cell: number, inst: CardInst | null) => {
    if (playMode === 'chooseCell' && selectedHandUid && selectedForge) {
      if (cell === CORE_CELL) {
        setToast('No puedes reemplazar tu Núcleo.');
        return;
      }
      const isReforge = inst !== null;
      const cost = getEffectiveCost(state, viewer, selectedForge.id, isReforge);
      if (viewer.hand.length - 1 < cost) {
        setToast(`Necesitas ${cost} carta(s) en mano para sacrificar.`);
        return;
      }
      setTargetCell(cell);
      if (cost === 0) {
        sendAction({ type: 'PLAY_CARD', uid: selectedHandUid, cell, sacrifices: [] });
        cancelAction();
      } else {
        setPlayMode('chooseSacrifices');
      }
      return;
    }

    if (classAbilityMode === 'tejedora' && inst) {
      sendAction({ type: 'CLASS_ABILITY', cells: [cell] });
      cancelAction();
      return;
    }
    if (classAbilityMode === 'cazador') {
      if (cell === CORE_CELL) return;
      if (cazadorFirst === null) {
        setCazadorFirst(cell);
        setToast(`Primera casilla: ${cellName(cell)}. Toca una adyacente.`);
      } else {
        sendAction({ type: 'CLASS_ABILITY', cells: [cazadorFirst, cell] });
        cancelAction();
      }
      return;
    }

    if (isMyTurn && state.phase === 'combat' && inst) {
      const stats = getEffectiveStats(state, viewer, cell);
      if (stats.canAttack) {
        setAttackerCell(attackerCell === cell ? null : cell);
        if (attackerCell !== cell && rivals.length === 1 && rivals[0].alive) {
          setViewingRivalId(rivals[0].id);
        }
        return;
      }
    }

    if (inst) {
      const c = getCard(inst.cardId);
      if (c) openInspectForCell(viewer.id, cell, c, inst.src === 'trofeo' ? 'trophy' : 'front');
    }
  };

  const handleRivalCellClick = (cell: number, inst: CardInst | null) => {
    if (!viewingRival) return;
    if (attackerCell !== null && validAttackCellsForRival.has(cell)) {
      sendAction({
        type: 'ATTACK',
        cell: attackerCell,
        target: { kind: 'card', player: viewingRival.id, cell },
      });
      setAttackerCell(null);
      return;
    }
    if (inst) {
      const c = getCard(inst.cardId);
      if (c) openInspectForCell(viewingRival.id, cell, c, inst.src === 'trofeo' ? 'trophy' : 'front');
    }
  };

  const openInspectForCell = (playerId: PlayerId, cell: number, card: AnyCard, face: 'front' | 'trophy') => {
    const p = state.players.find((x) => x.id === playerId);
    const inst = p?.board[cell];
    if (!p || !inst) {
      setInspect({ card, face });
      return;
    }
    const net = computeNetwork(p.board);
    const st = getEffectiveStats(state, p, cell, net);
    setInspect({
      card,
      face,
      live: {
        dur: st.dur,
        atk: st.atk,
        vid: st.vid,
        damage: inst.fichas,
        poison: inst.poison,
        exhausted: inst.exhausted,
        resonance: net.resonance[cell],
        connected: net.connected[cell],
        base: { dur: st.baseDur, atk: st.baseAtk, vid: st.baseVid },
      },
    });
  };

  const toggleSacrifice = (uid: string) => {
    if (uid === selectedHandUid) return;
    setSacrifices((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : prev.length < neededSacrifices ? [...prev, uid] : prev,
    );
  };

  const confirmPlay = () => {
    if (!selectedHandUid) return;
    sendAction({
      type: 'PLAY_CARD',
      uid: selectedHandUid,
      cell: targetCell,
      sacrifices,
      revenant: useRevenant,
    });
    cancelAction();
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
  };

  const beastMaxVid = beastCard && state.beast ? beastCard.vid + state.beast.vidBonus : 1;
  const beastCurVid = beastCard && state.beast ? Math.max(0, beastMaxVid - state.beast.fichas) : 0;

  return (
    <div
      className={`min-h-screen flex flex-col text-slate-100 transition-colors duration-700 ${
        state.phase === 'combat' ? 'arena-bg-combat' : 'arena-bg'
      }`}
    >
      {/* TOP HUD BAR: Rivals + Beast Boss Bar + Quick Controls */}
      <header className="sticky top-0 z-30 border-b border-slate-700/40 bg-[#060a12]/80 backdrop-blur-md px-2.5 py-2">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          {/* Left: Exit + Round Badge */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (window.confirm('¿Salir de la partida actual?')) {
                  leaveGame();
                  onExit();
                }
              }}
              className="btn-ghost px-2.5 py-1.5 text-xs rounded-full"
            >
              ←
            </button>
            <div className="rounded-full bg-slate-900/90 border border-slate-700/60 px-3 py-1 flex items-center gap-2 text-xs">
              <span className="font-epic font-bold text-amber-300">R{state.round}</span>
              <span className="h-3 w-px bg-slate-700" />
              <span className={state.phase === 'combat' ? 'text-rose-400 font-bold' : 'text-sky-400 font-bold'}>
                {state.phase === 'main' ? 'DESPLIEGUE' : state.phase === 'combat' ? 'COMBATE' : 'FIN'}
              </span>
              {mode === 'online' && lobby && (
                <>
                  <span className="h-3 w-px bg-slate-700" />
                  <span className="text-[11px] font-bold text-sky-300">
                    {lobby.code} {onlineConnected ? '🟢' : '🔴'}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Center: Rivals Medallions */}
          <div className="flex items-center gap-2 flex-wrap justify-center">
            {rivals.map((r) => {
              const core = r.board[CORE_CELL];
              const rClass = getClass(r.classId);
              const hp = core ? Math.max(0, rClass.vid - core.fichas) : 0;
              const isSelected = viewingRivalId === r.id;
              const avatarUrl = asset(rClass.arte);
              return (
                <button
                  key={r.id}
                  onClick={() => setViewingRivalId(isSelected ? null : r.id)}
                  className={`flex items-center gap-2 rounded-full pl-1 pr-3 py-1 border transition ${
                    !r.alive
                      ? 'bg-slate-950/50 border-slate-800 opacity-50 line-through'
                      : isSelected
                        ? 'bg-rose-950/75 border-rose-400 shadow-[0_0_16px_rgba(244,63,94,0.45)]'
                        : r.id === state.active
                          ? 'bg-amber-950/50 border-amber-400/70'
                          : 'bg-slate-900/80 border-slate-700/60 hover:border-sky-400/60'
                  }`}
                >
                  <div className="relative h-8 w-8 rounded-full overflow-hidden border border-slate-500/60 bg-slate-800 shrink-0">
                    {avatarUrl && <img src={avatarUrl} alt="" className="h-full w-full object-cover object-top" />}
                    <span className="absolute -bottom-0.5 -right-0.5 text-[9px]">
                      {r.conn === 'bot' ? '🤖' : r.conn === 'offline' ? '🔴' : '🟢'}
                    </span>
                  </div>
                  <div className="text-left leading-tight">
                    <div className="text-[11px] font-bold text-white max-w-[82px] truncate">{r.name}</div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-300">
                      <span className="text-rose-300 font-bold">❤{hp}/{rClass.vid}</span>
                      <span className="text-slate-400">🃏{r.handCount ?? r.hand.length}</span>
                      {r.trophies > 0 && <span className="text-amber-300">🏆{r.trophies}</span>}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Arbiter & Sound */}
          <div className="flex items-center gap-1.5">
            <button onClick={() => setDrawerOpen(true)} className="btn-ghost px-3 py-1.5 text-xs rounded-full">
              ⚖️ Log / Árbitro
            </button>
            <button onClick={toggleMute} className="btn-ghost px-2.5 py-1.5 text-xs rounded-full" title="Sonido">
              {muted ? '🔇' : '🔊'}
            </button>
          </div>
        </div>
      </header>

      {/* ACTIVE BEAST BOSS PEDESTAL */}
      {beastCard && state.beast && (
        <div className="max-w-5xl w-full mx-auto px-3 pt-2.5">
          <div
            onClick={() => {
              if (attackerCell !== null && canAttackBeast) {
                sendAction({ type: 'ATTACK', cell: attackerCell, target: { kind: 'beast' } });
                setAttackerCell(null);
              } else {
                setInspect({
                  card: beastCard,
                  face: 'front',
                  live: {
                    dur: beastCard.dur,
                    vid: beastMaxVid,
                    damage: state.beast!.fichas,
                    poison: state.beast!.poison,
                  },
                });
              }
            }}
            className={`relative flex items-center justify-between gap-3 rounded-2xl px-3 py-2 border cursor-pointer transition-all ${
              attackerCell !== null && canAttackBeast
                ? 'bg-gradient-to-r from-rose-950/90 via-rose-900/75 to-rose-950/90 border-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.55)]'
                : 'bg-gradient-to-r from-slate-950/85 via-slate-900/80 to-slate-950/85 border-rose-500/35 hover:border-rose-400/70'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 shrink-0 drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)]">
                <GameCard card={beastCard} detail="compact" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-epic text-xs sm:text-sm font-bold text-rose-100 truncate">
                    {beastCard.nombre}
                  </span>
                  <span className="rounded-full bg-rose-500/25 border border-rose-400/40 px-2 py-0.5 text-[9px] font-black uppercase text-rose-200">
                    Tier {beastCard.tier} · {beastCard.nivel}
                  </span>
                  <span className="text-[10px] text-slate-400 hidden sm:inline">
                    Agro: {beastCard.agro}
                  </span>
                </div>
                {/* Segmented HP Bar */}
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="flex gap-1">
                    {Array.from({ length: beastMaxVid }).map((_, i) => (
                      <span
                        key={i}
                        className={`h-2 w-5 sm:w-7 rounded-full transition-colors ${
                          i < beastCurVid
                            ? 'bg-gradient-to-r from-rose-500 to-amber-400 shadow-[0_0_8px_rgba(244,63,94,0.65)]'
                            : 'bg-slate-800 border border-slate-700'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[10px] font-bold text-slate-300">
                    🛡 DUR {beastCard.dur} · ❤ {beastCurVid}/{beastMaxVid}
                  </span>
                  {state.beast.turnDmg > 0 && (
                    <span className="rounded bg-rose-600/90 px-1.5 py-0.5 text-[9px] font-black text-white">
                      {state.beast.turnDmg}/{beastCard.dur}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {attackerCell !== null && canAttackBeast ? (
              <span className="btn-danger text-xs px-4 py-2 rounded-full shrink-0 animate-pulse">
                ⚔️ ATACAR
              </span>
            ) : (
              <span className="text-[10px] text-slate-400 hidden md:inline shrink-0">
                Toca para inspeccionar 🔍
              </span>
            )}
          </div>
        </div>
      )}

      {/* CONTEXT INSTRUCTION BAR (only when choosing cell / sacrifices / attacker) */}
      <AnimatePresence>
        {(playMode !== 'none' || attackerCell !== null || classAbilityMode || freyaMode) && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="max-w-5xl w-full mx-auto px-3 pt-2"
          >
            <div className="rounded-xl bg-sky-950/90 border border-sky-400/50 px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2 shadow-lg">
              <div className="font-semibold text-sky-100">
                {playMode === 'chooseCell' && selectedForge && (
                  <span>
                    Toca una casilla del tapete para desplegar <strong className="text-amber-300">{selectedForge.nombre}</strong>
                  </span>
                )}
                {playMode === 'chooseSacrifices' && selectedForge && (
                  <span>
                    Toca <strong className="text-amber-300">{neededSacrifices}</strong> carta(s) en tu mano como sacrificio ({sacrifices.length}/{neededSacrifices})
                  </span>
                )}
                {attackerCell !== null && (
                  <span>
                    Atacando desde <strong>{cellName(attackerCell)}</strong>: toca la <strong className="text-rose-300">Bestia</strong> o un objetivo rival en rojo.
                  </span>
                )}
                {classAbilityMode === 'cazador' && (
                  <span>Cazador Alfar: toca 2 cartas adyacentes en tu red para intercambiarlas (+1 daño).</span>
                )}
                {classAbilityMode === 'tejedora' && (
                  <span>Tejedora Norna: toca 1 carta Conectada al Núcleo para reactivar su Despliegue.</span>
                )}
                {freyaMode && (
                  <span>Pacto de Freya: selecciona 2 cartas de tu mano para descartar ({freyaDiscards.length}/2).</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {playMode === 'chooseSacrifices' &&
                  viewer.classId === 'CL-09' &&
                  !viewer.flags.revenantUsed &&
                  viewer.graveyard.length >= 2 && (
                    <button
                      onClick={() => setUseRevenant((v) => !v)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                        useRevenant ? 'bg-sky-400 text-slate-950 border-sky-300' : 'bg-slate-900 text-sky-300 border-sky-500/40'
                      }`}
                    >
                      Revenant (-1 coste)
                    </button>
                  )}
                {playMode === 'chooseSacrifices' && (
                  <button
                    disabled={sacrifices.length < neededSacrifices}
                    onClick={confirmPlay}
                    className="btn-gold text-xs py-1 px-3 rounded-lg"
                  >
                    Confirmar ({sacrifices.length}/{neededSacrifices})
                  </button>
                )}
                {freyaMode && (
                  <button
                    disabled={freyaDiscards.length < 2}
                    onClick={() => {
                      sendAction({ type: 'PACT_ABILITY', discards: freyaDiscards, mode: 'core' });
                      cancelAction();
                    }}
                    className="btn-gold text-xs py-1 px-3 rounded-lg"
                  >
                    Curar Núcleo
                  </button>
                )}
                <button onClick={cancelAction} className="btn-ghost text-xs py-1 px-2.5 rounded-lg">
                  Cancelar
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MAIN DUEL ARENA */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-2 sm:px-4 py-2.5 grid grid-cols-1 lg:grid-cols-[150px_1fr_165px] gap-3 items-center">
        {/* LEFT WING: Pacto Divino Pedestal + Class Info */}
        <aside className="hidden lg:flex flex-col items-center gap-3">
          <div className="w-28 drop-shadow-[0_12px_24px_rgba(0,0,0,0.85)] transition-transform hover:scale-105">
            <GameCard card={viewerPact} detail="compact" onClick={() => setInspect({ card: viewerPact })} />
          </div>
          <div className="text-center">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Pacto Divino</div>
            <div className="font-epic text-xs font-bold text-white">{viewerPact.nombre}</div>
          </div>

          {isMyTurn && viewer.pactId === 'PD-04' && !viewer.flags.pactUsed && (
            <button
              onClick={() => {
                cancelAction();
                setFreyaMode(true);
              }}
              className="btn-ghost w-full text-[11px] py-1.5 border-emerald-400/50 text-emerald-300 rounded-full"
            >
              ✨ Activar Freya
            </button>
          )}
          {isMyTurn && viewer.pactId === 'PD-03' && !viewer.flags.pactUsed && (
            <button
              onClick={() => sendAction({ type: 'PACT_ABILITY', discards: [] })}
              className="btn-ghost w-full text-[11px] py-1.5 border-amber-400/50 text-amber-300 rounded-full"
            >
              ✨ Activar Loki
            </button>
          )}
          {isMyTurn && (viewer.classId === 'CL-05' || viewer.classId === 'CL-10') && !viewer.flags.classUsed && (
            <button
              onClick={() => {
                cancelAction();
                setClassAbilityMode(viewer.classId === 'CL-05' ? 'cazador' : 'tejedora');
              }}
              className="btn-ghost w-full text-[11px] py-1.5 border-sky-400/50 text-sky-200 rounded-full"
            >
              ✨ {viewerClass.nombre}
            </button>
          )}
        </aside>

        {/* CENTER STAGE: Rival Board (collapsible) + Own 4×5 Playmat */}
        <div className="space-y-3">
          <AnimatePresence>
            {viewingRival && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="flex items-center justify-between px-2 mb-1">
                  <span className="text-xs font-bold text-rose-300">
                    Objetivo: {viewingRival.name} ({getClass(viewingRival.classId).nombre})
                  </span>
                  <button
                    onClick={() => setViewingRivalId(null)}
                    className="text-xs text-slate-400 hover:text-white"
                  >
                    Ocultar ✕
                  </button>
                </div>
                <BoardGrid
                  state={state}
                  player={viewingRival}
                  isOwn={false}
                  validAttackCells={validAttackCellsForRival}
                  onCellClick={handleRivalCellClick}
                  onCardInspect={(card, face, cell) => openInspectForCell(viewingRival.id, cell, card, face)}
                  compact
                />
              </motion.div>
            )}
          </AnimatePresence>

          <BoardGrid
            state={state}
            player={viewer}
            isOwn={true}
            placingCardId={playMode === 'chooseCell' && selectedForge ? selectedForge.id : null}
            selectedCell={attackerCell ?? cazadorFirst}
            onCellClick={handleOwnCellClick}
            onCardInspect={(card, face, cell) => openInspectForCell(viewer.id, cell, card, face)}
          />
        </div>

        {/* RIGHT WING: TCG Pocket Style Phase Button + Physical 3D Deck & Graveyard */}
        <aside className="flex lg:flex-col items-center justify-between lg:justify-center gap-3 px-2">
          {/* Primary Phase / End Turn Button */}
          <div className="flex-1 lg:flex-none lg:w-full">
            {isMyTurn ? (
              state.phase === 'main' ? (
                <button
                  onClick={() => sendAction({ type: 'NEXT_PHASE' })}
                  className="btn-primary w-full py-3.5 px-4 rounded-full text-xs sm:text-sm font-black tracking-wide uppercase"
                >
                  ⚔️ Combate →
                </button>
              ) : (
                <button
                  onClick={() => sendAction({ type: 'END_TURN' })}
                  className="btn-gold w-full py-3.5 px-4 rounded-full text-xs sm:text-sm font-black tracking-wide uppercase"
                >
                  ✓ Fin Turno
                </button>
              )
            ) : (
              <div className="rounded-full bg-slate-900/80 border border-slate-700/60 px-4 py-2.5 text-center text-xs text-slate-400">
                {state.phase === 'over' ? 'Fin' : `Turno: ${activePlayer.name}`}
              </div>
            )}
            {isMyTurn && state.phase === 'main' && (
              <button
                onClick={() => sendAction({ type: 'END_TURN' })}
                className="mt-1.5 w-full text-[11px] text-slate-400 hover:text-amber-300 font-semibold py-1"
              >
                Pasar Turno directo
              </button>
            )}
          </div>

          {/* Mobile Pacto quick icon */}
          <button
            onClick={() => setInspect({ card: viewerPact })}
            className="lg:hidden flex flex-col items-center"
            title={`Pacto: ${viewerPact.nombre}`}
          >
            <div className="w-10">
              <GameCard card={viewerPact} detail="compact" />
            </div>
            <span className="mt-0.5 text-[9px] text-slate-300 font-bold">{viewerPact.nombre}</span>
          </button>

          {/* 3D Deck Stack & Graveyard */}
          <div className="flex lg:flex-col items-center gap-3">
            <div className="flex flex-col items-center">
              <div className="w-11 sm:w-14 rounded-md deck-stack">
                <CardBack deck="forja" />
              </div>
              <span className="mt-2 text-[10px] font-bold text-slate-300">
                Forja · {state.deckCount ?? state.deck.length}
              </span>
            </div>

            <button onClick={() => setDrawerOpen(true)} className="flex flex-col items-center group">
              <div className="w-11 sm:w-14 aspect-[63/88] rounded-md border border-slate-600/60 bg-slate-950/85 flex items-center justify-center text-lg group-hover:border-sky-400/60 transition">
                🪦
              </div>
              <span className="mt-1 text-[10px] font-bold text-slate-400">
                Cem. · {viewer.graveyard.length}
              </span>
            </button>
          </div>
        </aside>
      </main>

      {/* BOTTOM CURVED ARC HAND (Pokémon TCG Pocket Fan) */}
      <section className="sticky bottom-0 z-20 pt-2 pb-2.5 px-2 bg-gradient-to-t from-[#05080f] via-[#060b14]/95 to-transparent">
        <div className="max-w-5xl mx-auto relative">
          {/* Floating Action Pill above selected card (doesn't shift layout) */}
          <AnimatePresence>
            {selectedHandUid && playMode === 'none' && selectedForge && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.95 }}
                className="mb-2 mx-auto w-fit flex flex-wrap items-center gap-2 rounded-full bg-slate-900/95 border border-sky-400/60 px-3.5 py-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.85)] text-xs"
              >
                <span className="font-bold text-white">{selectedForge.nombre}</span>
                <span className="text-[11px] text-amber-300 font-bold">
                  Coste {getEffectiveCost(state, viewer, selectedForge.id, false)}
                </span>
                <button
                  onClick={() => setInspect({ card: selectedForge })}
                  className="btn-ghost text-[11px] py-1 px-2.5 rounded-full"
                >
                  🔍 Ver
                </button>
                {isMyTurn && (
                  <button
                    onClick={() => handleStartPlayCard(selectedHandUid)}
                    className="btn-primary text-[11px] py-1 px-3.5 rounded-full"
                  >
                    {selectedForge.tipo === 'RE' ? '⚡ Lanzar' : '⬇ Desplegar'}
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Curved Fan Container */}
          <div className="flex items-end justify-center overflow-x-auto pb-1 pt-5 px-4">
            {viewer.hand.length === 0 ? (
              <div className="text-xs text-slate-500 py-5">Sin cartas en mano</div>
            ) : (
              <div className="flex items-end justify-center">
                {viewer.hand.map((uid, idx) => {
                  const f = getForge(uidCardId(uid));
                  const total = viewer.hand.length;
                  const mid = (total - 1) / 2;
                  const offset = idx - mid;
                  const isSel = selectedHandUid === uid;
                  const isSac = sacrifices.includes(uid) || freyaDiscards.includes(uid);
                  const angle = isSel ? 0 : offset * Math.min(4.2, 26 / Math.max(total, 1));
                  const arcY = isSel ? -22 : isSac ? -14 : Math.abs(offset) * Math.abs(offset) * 1.4;

                  return (
                    <motion.div
                      key={uid}
                      layout
                      animate={{
                        rotate: angle,
                        y: arcY,
                        scale: isSel ? 1.14 : 1,
                        zIndex: isSel ? 30 : idx + 1,
                      }}
                      whileHover={{ y: -18, scale: 1.08, rotate: 0, zIndex: 25 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                      className="w-[74px] sm:w-[92px] shrink-0 relative -ml-3 first:ml-0 origin-bottom"
                    >
                      <GameCard
                        card={f}
                        detail="compact"
                        selected={isSel}
                        highlight={isSac ? 'red' : null}
                        className="shadow-[0_10px_22px_rgba(0,0,0,0.8)]"
                        onClick={() => {
                          if (playMode === 'chooseSacrifices') {
                            toggleSacrifice(uid);
                          } else if (freyaMode) {
                            setFreyaDiscards((prev) =>
                              prev.includes(uid) ? prev.filter((x) => x !== uid) : prev.length < 2 ? [...prev, uid] : prev,
                            );
                          } else {
                            setSelectedHandUid(isSel ? null : uid);
                          }
                        }}
                        onLongPress={() => setInspect({ card: f })}
                      />
                      {isSac && (
                        <div className="pointer-events-none absolute inset-0 rounded-[5.5%] bg-rose-600/40 flex items-center justify-center">
                          <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[8px] font-black text-white shadow">
                            SACRIFICIO
                          </span>
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* CINEMATIC NON-BLOCKING FX BANNER */}
      <AnimatePresence>
        {banner && (
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.06 }}
            transition={{ duration: 0.25 }}
            className="pointer-events-none fixed inset-x-0 top-1/3 z-40 flex justify-center px-4"
          >
            <div
              className={`rounded-2xl px-8 py-3.5 text-center backdrop-blur-md border shadow-2xl ${
                banner.tone === 'rose'
                  ? 'bg-rose-950/90 border-rose-400/70 text-rose-100'
                  : banner.tone === 'gold'
                    ? 'bg-amber-950/90 border-amber-400/70 text-amber-100'
                    : 'bg-sky-950/90 border-sky-400/70 text-sky-100'
              }`}
            >
              <div className="font-epic text-xl sm:text-2xl font-bold tracking-wider">{banner.title}</div>
              {banner.sub && <div className="text-xs opacity-90 mt-0.5">{banner.sub}</div>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TOAST */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-full bg-amber-400 text-slate-950 font-bold text-xs px-4 py-2 shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* PENDING CHOICE MODAL */}
      {state.pending && (
        <PendingModal
          pending={state.pending}
          isMine={mode === 'local' || state.pending.playerId === viewer.id}
          playerName={state.players.find((p) => p.id === state.pending!.playerId)?.name ?? ''}
          onChoose={(idx) => sendAction({ type: 'CHOOSE', index: idx })}
        />
      )}

      {/* PASS & PLAY PRIVACY CURTAIN */}
      {curtainFor && mode === 'local' && state.phase !== 'over' && (
        <div
          onClick={() => {
            setLastRevealedTurn(state.turnCount);
            setCurtainFor(null);
          }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060a12]/97 backdrop-blur-xl p-6 text-center cursor-pointer"
        >
          <img src="/assets/ui/logo.webp" alt="Ecos del Ragnarök" className="w-44 mb-5 opacity-95" />
          <div className="text-xs uppercase tracking-widest text-amber-400 font-bold">
            Ronda {state.round} · Pass & Play
          </div>
          <h2 className="font-epic text-3xl font-bold text-white mt-2">
            Turno de {state.players.find((p) => p.id === curtainFor)?.name}
          </h2>
          <p className="text-sm text-slate-400 mt-2">Pasa el dispositivo y toca para revelar tu mano.</p>
          <button className="btn-primary mt-6 px-8 py-3 rounded-full text-base">Revelar Mano</button>
        </div>
      )}

      {/* VICTORY OVERLAY */}
      {state.phase === 'over' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/88 backdrop-blur-md p-6 text-center">
          <div className="panel p-8 max-w-md w-full space-y-4 border-amber-400/60">
            <div className="text-5xl">🏆</div>
            <h2 className="font-epic text-3xl font-bold text-amber-300">
              {state.winner
                ? `¡${state.players.find((p) => p.id === state.winner)?.name} Gana!`
                : 'Fin del Ragnarök'}
            </h2>
            <p className="text-sm text-slate-300">
              Ronda {state.round} · Bestias derrotadas: {state.kills[1] + state.kills[2] + state.kills[3]}.
            </p>
            <button
              onClick={() => {
                leaveGame();
                onExit();
              }}
              className="btn-gold px-7 py-2.5 rounded-full"
            >
              Volver al Menú
            </button>
          </div>
        </div>
      )}

      <InspectModal
        card={inspect?.card ?? null}
        face={inspect?.face}
        live={inspect?.live}
        onClose={() => setInspect(null)}
      />

      <ArbiterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        state={state}
        canArbiter={canArbiter}
        onArbiter={(arb) => sendAction({ type: 'ARBITER', arb })}
      />
    </div>
  );
}
