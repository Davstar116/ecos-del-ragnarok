import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { getCard, getClass, getForge, getPact } from '../data/db';
import { computeNetwork, getEffectiveCost, getEffectiveStats, getValidAttackTargets } from '../engine/grid';
import { isMuted, setMuted } from '../engine/sound';
import { CORE_CELL, cellName, type CardInst, type PlayerId } from '../engine/types';
import type { AnyCard } from '../engine/cardTypes';
import { useGameStore } from '../store/gameStore';
import { GameCard, type CardLive } from '../components/card/GameCard';
import { InspectModal } from '../components/card/InspectModal';
import { BoardGrid } from '../components/game/BoardGrid';
import { CenterTable } from '../components/game/CenterTable';
import { PlayerPlate } from '../components/game/PlayerPlate';
import { NordicBackdrop, StoneSlab } from '../components/game/NordicScene';
import { ArbiterDrawer } from '../components/game/ArbiterDrawer';
import { PendingModal } from '../components/game/PendingModal';

function uidCardId(uid: string) {
  return uid.split('#')[0];
}

function useViewport() {
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    return () => {
      window.removeEventListener('resize', on);
      window.removeEventListener('orientationchange', on);
    };
  }, []);
  return vp;
}

export default function BattleTable({ onExit }: { onExit: () => void }) {
  const { mode, state, meId, lobby, onlineConnected, toast, setToast, recentFx, sendAction, leaveGame } =
    useGameStore();

  const vp = useViewport();
  const [viewMode, setViewMode] = useState<'auto' | 'desktop' | 'mobile'>('auto');
  const autoDesktop = vp.w >= 1024 || (vp.w >= 700 && vp.w / vp.h > 1.25);
  const isDesktop = viewMode === 'desktop' ? true : viewMode === 'mobile' ? false : autoDesktop;

  const [selectedHandUid, setSelectedHandUid] = useState<string | null>(null);
  const [playMode, setPlayMode] = useState<'none' | 'chooseCell' | 'chooseSacrifices'>('none');
  const [targetCell, setTargetCell] = useState<number | undefined>(undefined);
  const [sacrifices, setSacrifices] = useState<string[]>([]);
  const [useRevenant, setUseRevenant] = useState(false);

  const [attackerCell, setAttackerCell] = useState<number | null>(null);
  const [zoomRivalId, setZoomRivalId] = useState<PlayerId | null>(null);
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

  useEffect(() => {
    if (!recentFx.length) return;
    const major = [...recentFx]
      .reverse()
      .find((f) => ['cataclysm', 'resonance', 'beastDefeated', 'turn', 'eliminated'].includes(f.type));
    if (!major) return;
    if (major.type === 'cataclysm') setBanner({ title: '🔥 CATACLISMO', sub: major.text, tone: 'rose' });
    else if (major.type === 'resonance') setBanner({ title: '✦ RESONANCIA TOTAL', sub: major.text, tone: 'gold' });
    else if (major.type === 'beastDefeated') setBanner({ title: '🏆 BESTIA DERROTADA', sub: major.text, tone: 'gold' });
    else if (major.type === 'eliminated') setBanner({ title: '💀 NÚCLEO DESTRUIDO', sub: major.text, tone: 'rose' });
    else if (major.type === 'turn') setBanner({ title: major.text || 'NUEVO TURNO', sub: `Ronda ${state?.round ?? 1}`, tone: 'sky' });
    const t = window.setTimeout(() => setBanner(null), 1600);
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
    if (mode === 'online' && meId) return state.players.find((p) => p.id === meId) ?? state.players[0];
    const activeP = state.players.find((p) => p.id === state.active);
    if (activeP && !activeP.isBot) return activeP;
    return state.players.find((p) => !p.isBot) ?? state.players[0];
  }, [state, mode, meId]);

  const activePlayer = useMemo(() => state?.players.find((p) => p.id === state.active) ?? null, [state]);

  const isMyTurn = Boolean(state && viewer && state.active === viewer.id && !viewer.isBot && state.phase !== 'over');
  const canArbiter = Boolean(
    state && (mode === 'local' || state.settings.arbiterAll || (meId && state.settings.hostId === meId)),
  );

  const validTargets = useMemo(() => {
    if (!state || !viewer || attackerCell === null || !isMyTurn) return [];
    return getValidAttackTargets(state, viewer, attackerCell);
  }, [state, viewer, attackerCell, isMyTurn]);

  const canAttackBeast = validTargets.some((t) => t.kind === 'beast');

  const attackCellsByRival = useMemo(() => {
    const map = new Map<PlayerId, Set<number>>();
    for (const t of validTargets) {
      if (t.kind === 'card') {
        if (!map.has(t.player)) map.set(t.player, new Set());
        map.get(t.player)!.add(t.cell);
      }
    }
    return map;
  }, [validTargets]);

  if (!state || !viewer || !activePlayer) return null;

  const rivals = state.players.filter((p) => p.id !== viewer.id);
  const zoomRival = rivals.find((r) => r.id === zoomRivalId) ?? null;
  const viewerPact = getPact(viewer.pactId);
  const viewerClass = getClass(viewer.classId);
  const combat = state.phase === 'combat';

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
      setZoomRivalId(null);
      setPlayMode('chooseCell');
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
        return;
      }
    }

    if (inst) {
      const c = getCard(inst.cardId);
      if (c) openInspectForCell(viewer.id, cell, c, inst.src === 'trofeo' ? 'trophy' : 'front');
    }
  };

  const handleRivalCellClick = (rivalId: PlayerId, cell: number, inst: CardInst | null) => {
    const validSet = attackCellsByRival.get(rivalId);
    if (attackerCell !== null && validSet?.has(cell)) {
      sendAction({ type: 'ATTACK', cell: attackerCell, target: { kind: 'card', player: rivalId, cell } });
      setAttackerCell(null);
      setZoomRivalId(null);
      return;
    }
    if (inst) {
      const c = getCard(inst.cardId);
      if (c) openInspectForCell(rivalId, cell, c, inst.src === 'trofeo' ? 'trophy' : 'front');
    }
  };

  const toggleSacrifice = (uid: string) => {
    if (uid === selectedHandUid) return;
    setSacrifices((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : prev.length < neededSacrifices ? [...prev, uid] : prev,
    );
  };

  const confirmPlay = () => {
    if (!selectedHandUid) return;
    sendAction({ type: 'PLAY_CARD', uid: selectedHandUid, cell: targetCell, sacrifices, revenant: useRevenant });
    cancelAction();
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
  };

  const cycleView = () =>
    setViewMode((v) => (v === 'auto' ? (autoDesktop ? 'mobile' : 'desktop') : v === 'desktop' ? 'mobile' : 'auto'));

  // ---- Proporciones verticales de la mesa según nº de rivales / dispositivo ----
  const nRiv = rivals.length;
  const ratios = isDesktop
    ? nRiv === 0
      ? { e: 0, c: 15, m: 85 }
      : { e: 36, c: 14, m: 50 }
    : nRiv === 0
      ? { e: 0, c: 14, m: 86 }
      : nRiv === 1
        ? { e: 38, c: 13, m: 49 }
        : nRiv === 2
          ? { e: 30, c: 13, m: 57 }
          : { e: 25, c: 13, m: 62 };

  // ---- Mano: tamaño y solapamiento calculados para no necesitar scroll ----
  const handH = isDesktop ? Math.round(vp.h * 0.2) : Math.round(vp.h * 0.15);
  const handCardW = Math.min(Math.floor((handH - 26) * (63 / 88)), isDesktop ? 104 : 72);
  const nHand = viewer.hand.length;
  const availW = vp.w - 24;
  const step =
    nHand <= 1 ? handCardW : Math.min(handCardW * 0.92, Math.max(handCardW * 0.38, (availW - handCardW) / (nHand - 1)));
  const handMargin = step - handCardW;

  const tilt = isDesktop ? 14 : 9;

  const abilityButtons = (compact: boolean) => (
    <>
      {isMyTurn && viewer.pactId === 'PD-04' && !viewer.flags.pactUsed && (
        <button
          onClick={() => {
            cancelAction();
            setFreyaMode(true);
          }}
          className={`btn-ghost border-emerald-400/50 text-emerald-300 rounded-full ${compact ? 'text-[10px] py-1.5 px-2.5' : 'w-full text-[11px] py-1.5'}`}
        >
          ✨ Freya
        </button>
      )}
      {isMyTurn && viewer.pactId === 'PD-03' && !viewer.flags.pactUsed && (
        <button
          onClick={() => sendAction({ type: 'PACT_ABILITY', discards: [] })}
          className={`btn-ghost border-amber-400/50 text-amber-300 rounded-full ${compact ? 'text-[10px] py-1.5 px-2.5' : 'w-full text-[11px] py-1.5'}`}
        >
          ✨ Loki
        </button>
      )}
      {isMyTurn && (viewer.classId === 'CL-05' || viewer.classId === 'CL-10') && !viewer.flags.classUsed && (
        <button
          onClick={() => {
            cancelAction();
            setClassAbilityMode(viewer.classId === 'CL-05' ? 'cazador' : 'tejedora');
          }}
          className={`btn-ghost border-sky-400/50 text-sky-200 rounded-full ${compact ? 'text-[10px] py-1.5 px-2.5' : 'w-full text-[11px] py-1.5'}`}
        >
          ✨ {compact ? 'Clase' : viewerClass.nombre}
        </button>
      )}
    </>
  );

  const phaseButton = (big: boolean) =>
    isMyTurn ? (
      state.phase === 'main' ? (
        <button
          onClick={() => sendAction({ type: 'NEXT_PHASE' })}
          className={`btn-primary rounded-full font-black uppercase tracking-wide ${big ? 'w-full py-3.5 text-sm' : 'px-4 py-2.5 text-xs'}`}
        >
          ⚔️ Combate →
        </button>
      ) : (
        <button
          onClick={() => sendAction({ type: 'END_TURN' })}
          className={`btn-gold rounded-full font-black uppercase tracking-wide ${big ? 'w-full py-3.5 text-sm' : 'px-4 py-2.5 text-xs'}`}
        >
          ✓ Fin Turno
        </button>
      )
    ) : (
      <div className="rounded-full border border-slate-700/60 bg-slate-900/80 px-3 py-2 text-center text-[11px] text-slate-400">
        {state.phase === 'over' ? 'Fin' : `Turno: ${activePlayer.name}`}
      </div>
    );

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden flex flex-col text-slate-100">
      <NordicBackdrop combat={combat} />

      {/* BARRA SUPERIOR */}
      <header className="relative z-30 flex h-10 shrink-0 items-center justify-between gap-2 border-b border-slate-700/40 bg-[#060a12]/75 px-2 backdrop-blur-md">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              if (window.confirm('¿Salir de la partida actual?')) {
                leaveGame();
                onExit();
              }
            }}
            className="btn-ghost rounded-full px-2.5 py-0.5 text-xs"
          >
            ←
          </button>
          <div className="flex items-center gap-1.5 rounded-full border border-slate-700/60 bg-slate-900/90 px-2.5 py-0.5 text-[11px] sm:text-xs">
            <span className="font-epic font-bold text-amber-300">R{state.round}</span>
            <span className="h-3 w-px bg-slate-700" />
            <span className={combat ? 'font-bold text-rose-400' : 'font-bold text-sky-400'}>
              {state.phase === 'main' ? 'DESPLIEGUE' : combat ? 'COMBATE' : 'FIN'}
            </span>
            <span className="hidden sm:inline text-slate-300">
              · Turno: <strong className="text-white">{activePlayer.name}</strong>
            </span>
            {mode === 'online' && lobby && (
              <>
                <span className="h-3 w-px bg-slate-700" />
                <span className="font-bold text-sky-300">
                  {lobby.code} {onlineConnected ? '🟢' : '🔴'}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={cycleView} className="btn-ghost rounded-full px-2.5 py-0.5 text-[11px]" title="Vista PC / Móvil">
            {viewMode === 'auto' ? (isDesktop ? '💻 PC' : '📱 Móvil') : viewMode === 'desktop' ? '💻 PC•' : '📱 Móvil•'}
          </button>
          <button onClick={() => setDrawerOpen(true)} className="btn-ghost rounded-full px-2.5 py-0.5 text-[11px]">
            ⚖️ <span className="hidden sm:inline">Log / Árbitro</span>
          </button>
          <button onClick={toggleMute} className="btn-ghost rounded-full px-2 py-0.5 text-xs">
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      {/* BARRA DE CONTEXTO (flotante, no empuja el diseño) */}
      <AnimatePresence>
        {(playMode !== 'none' || attackerCell !== null || classAbilityMode || freyaMode) && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="absolute inset-x-2 top-11 z-30 mx-auto max-w-3xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/55 bg-sky-950/95 px-3 py-1.5 text-[11px] sm:text-xs shadow-lg">
              <div className="font-semibold text-sky-100">
                {playMode === 'chooseCell' && selectedForge && (
                  <span>
                    Toca una casilla de tu red para desplegar <strong className="text-amber-300">{selectedForge.nombre}</strong>
                  </span>
                )}
                {playMode === 'chooseSacrifices' && selectedForge && (
                  <span>
                    Elige <strong className="text-amber-300">{neededSacrifices}</strong> carta(s) de tu mano como sacrificio ({sacrifices.length}/{neededSacrifices})
                  </span>
                )}
                {attackerCell !== null && (
                  <span>
                    Atacando desde <strong>{cellName(attackerCell)}</strong>: toca la <strong className="text-rose-300">Bestia</strong> o un objetivo <strong className="text-rose-300">rival en rojo</strong>.
                  </span>
                )}
                {classAbilityMode === 'cazador' && <span>Cazador Alfar: toca 2 cartas adyacentes para intercambiarlas.</span>}
                {classAbilityMode === 'tejedora' && <span>Tejedora Norna: toca 1 carta Conectada al Núcleo.</span>}
                {freyaMode && <span>Pacto de Freya: elige 2 cartas de tu mano para descartar ({freyaDiscards.length}/2).</span>}
              </div>
              <div className="flex items-center gap-2">
                {playMode === 'chooseSacrifices' &&
                  viewer.classId === 'CL-09' &&
                  !viewer.flags.revenantUsed &&
                  viewer.graveyard.length >= 2 && (
                    <button
                      onClick={() => setUseRevenant((v) => !v)}
                      className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${
                        useRevenant ? 'border-sky-300 bg-sky-400 text-slate-950' : 'border-sky-500/40 bg-slate-900 text-sky-300'
                      }`}
                    >
                      Revenant (-1)
                    </button>
                  )}
                {playMode === 'chooseSacrifices' && (
                  <button
                    disabled={sacrifices.length < neededSacrifices}
                    onClick={confirmPlay}
                    className="btn-gold rounded-lg px-3 py-0.5 text-xs"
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
                    className="btn-gold rounded-lg px-3 py-0.5 text-xs"
                  >
                    Curar Núcleo
                  </button>
                )}
                <button onClick={cancelAction} className="btn-ghost rounded-lg px-2.5 py-0.5 text-xs">
                  Cancelar
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ===== MESA 3D (una sola pantalla, sin scroll) ===== */}
      <main className="relative z-10 min-h-0 flex-1 px-1.5 pb-1 pt-1.5 sm:px-4">
        <div
          className="relative mx-auto flex h-full w-full max-w-[1500px] flex-col gap-1 p-1.5 sm:p-2.5"
          style={{
            transform: `perspective(1250px) rotateX(${tilt}deg)`,
            transformOrigin: '50% 100%',
          }}
        >
          <StoneSlab combat={combat} />

          {/* 1. RIVALES: tableros en espejo (180°) con cartas derechas */}
          {nRiv > 0 && (
            <section className="relative z-10 flex min-h-0 gap-1.5 sm:gap-3" style={{ flex: ratios.e }}>
              {rivals.map((r) => {
                const rValid = attackCellsByRival.get(r.id);
                return (
                  <div key={r.id} className="flex min-h-0 min-w-0 flex-1 flex-col items-center gap-0.5">
                    <PlayerPlate
                      state={state}
                      player={r}
                      dense={nRiv >= 3 && !isDesktop}
                      onClick={() => setZoomRivalId(r.id)}
                    />
                    <div className="relative min-h-0 w-full flex-1">
                      <BoardGrid
                        state={state}
                        player={r}
                        isOwn={false}
                        mirrored
                        validAttackCells={rValid}
                        onCellClick={(cell, inst) => handleRivalCellClick(r.id, cell, inst)}
                        onCardInspect={(card, face, cell) => openInspectForCell(r.id, cell, card, face)}
                        onBoardTap={() => setZoomRivalId(r.id)}
                      />
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* 2. CENTRO: Mazo de Bestias · Bestia activa · Mazo de la Forja */}
          <section className="relative z-10 min-h-0" style={{ flex: ratios.c }}>
            <CenterTable
              state={state}
              canAttackBeast={attackerCell !== null && canAttackBeast}
              onBeastClick={() => {
                if (attackerCell !== null && canAttackBeast) {
                  sendAction({ type: 'ATTACK', cell: attackerCell, target: { kind: 'beast' } });
                  setAttackerCell(null);
                }
              }}
              onInspectBeast={(b) =>
                setInspect({
                  card: b,
                  face: 'front',
                  live: state.beast
                    ? { dur: b.dur, vid: b.vid + state.beast.vidBonus, damage: state.beast.fichas, poison: state.beast.poison }
                    : undefined,
                })
              }
            />
          </section>

          {/* 3. TU ZONA */}
          <section className="relative z-10 flex min-h-0 gap-2" style={{ flex: ratios.m }}>
            {isDesktop && (
              <aside className="flex w-[150px] shrink-0 flex-col items-center justify-center gap-2">
                <div className="w-20 drop-shadow-[0_10px_20px_rgba(0,0,0,0.85)] transition-transform hover:scale-105">
                  <GameCard card={viewerPact} detail="compact" onClick={() => setInspect({ card: viewerPact })} />
                </div>
                <div className="text-center leading-tight">
                  <div className="text-[9px] uppercase tracking-wider text-slate-400">Pacto Divino</div>
                  <div className="font-epic text-xs font-bold text-white">{viewerPact.nombre}</div>
                  <div className="mt-0.5 text-[10px] font-semibold text-amber-300">🏆 {viewer.trophies}</div>
                </div>
                {abilityButtons(false)}
              </aside>
            )}

            <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center gap-0.5">
              <PlayerPlate state={state} player={viewer} isMe onClick={() => setInspect({ card: viewerClass })} />
              <div className="relative min-h-0 w-full flex-1">
                <BoardGrid
                  state={state}
                  player={viewer}
                  isOwn
                  placingCardId={playMode === 'chooseCell' && selectedForge ? selectedForge.id : null}
                  selectedCell={attackerCell ?? cazadorFirst}
                  onCellClick={handleOwnCellClick}
                  onCardInspect={(card, face, cell) => openInspectForCell(viewer.id, cell, card, face)}
                />
              </div>
            </div>

            {isDesktop && (
              <aside className="flex w-[160px] shrink-0 flex-col items-center justify-center gap-3">
                <div className="w-full">{phaseButton(true)}</div>
                {isMyTurn && state.phase === 'main' && (
                  <button
                    onClick={() => sendAction({ type: 'END_TURN' })}
                    className="text-[11px] font-semibold text-slate-400 hover:text-amber-300"
                  >
                    Pasar turno directo
                  </button>
                )}
                <button
                  onClick={() => setDrawerOpen(true)}
                  className="panel flex w-full items-center justify-center gap-2 p-2 transition hover:border-sky-400/50"
                >
                  <span className="text-lg">🪦</span>
                  <div className="text-left leading-tight">
                    <div className="text-[9px] uppercase text-slate-400">Cementerio</div>
                    <div className="text-xs font-bold text-slate-200">{viewer.graveyard.length}</div>
                  </div>
                </button>
              </aside>
            )}
          </section>
        </div>
      </main>

      {/* BARRA TÁCTICA MÓVIL */}
      {!isDesktop && (
        <div className="relative z-20 flex shrink-0 items-center justify-between gap-2 px-2 pb-1">
          <button
            onClick={() => setInspect({ card: viewerPact })}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-900/90 px-2 py-1"
          >
            <div className="w-6 shrink-0">
              <GameCard card={viewerPact} detail="compact" />
            </div>
            <div className="text-left leading-tight">
              <div className="text-[10px] font-bold text-white">{viewerPact.nombre}</div>
              <div className="text-[9px] text-slate-400">🏆{viewer.trophies} · 🪦{viewer.graveyard.length}</div>
            </div>
          </button>
          <div className="flex items-center gap-1.5">{abilityButtons(true)}</div>
          <div className="flex flex-1 justify-end">{phaseButton(false)}</div>
        </div>
      )}

      {/* MANO EN ABANICO */}
      <section
        className="relative z-20 shrink-0 bg-gradient-to-t from-[#05080f] via-[#060b14]/90 to-transparent"
        style={{ height: handH }}
      >
        <AnimatePresence>
          {selectedHandUid && playMode === 'none' && selectedForge && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.95 }}
              className="absolute bottom-full left-1/2 z-40 mb-1 flex w-fit -translate-x-1/2 flex-wrap items-center gap-2 rounded-full border border-sky-400/60 bg-slate-900/95 px-3 py-1 text-xs shadow-[0_8px_30px_rgba(0,0,0,0.85)]"
            >
              <span className="font-bold text-white">{selectedForge.nombre}</span>
              <span className="text-[11px] font-bold text-amber-300">
                Coste {getEffectiveCost(state, viewer, selectedForge.id, false)}
              </span>
              <button onClick={() => setInspect({ card: selectedForge })} className="btn-ghost rounded-full px-2.5 py-0.5 text-[11px]">
                🔍 Ver
              </button>
              {isMyTurn && (
                <button
                  onClick={() => handleStartPlayCard(selectedHandUid)}
                  className="btn-primary rounded-full px-3 py-0.5 text-[11px]"
                >
                  {selectedForge.tipo === 'RE' ? '⚡ Lanzar' : '⬇ Desplegar'}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex h-full items-end justify-center pb-1.5">
          {nHand === 0 ? (
            <div className="pb-4 text-xs text-slate-500">Sin cartas en mano</div>
          ) : (
            viewer.hand.map((uid, idx) => {
              const f = getForge(uidCardId(uid));
              const mid = (nHand - 1) / 2;
              const offset = idx - mid;
              const isSel = selectedHandUid === uid;
              const isSac = sacrifices.includes(uid) || freyaDiscards.includes(uid);
              const angle = isSel ? 0 : offset * Math.min(4, 22 / Math.max(nHand, 1));
              const arcY = isSel ? -22 : isSac ? -14 : Math.abs(offset) * Math.abs(offset) * 1.1;

              return (
                <motion.div
                  key={uid}
                  layout
                  animate={{ rotate: angle, y: arcY, scale: isSel ? 1.14 : 1, zIndex: isSel ? 30 : idx + 1 }}
                  whileHover={{ y: -16, scale: 1.08, rotate: 0, zIndex: 25 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                  style={{ width: handCardW, marginLeft: idx === 0 ? 0 : handMargin }}
                  className="relative shrink-0 origin-bottom"
                >
                  <GameCard
                    card={f}
                    detail="compact"
                    selected={isSel}
                    highlight={isSac ? 'red' : null}
                    className="shadow-[0_10px_22px_rgba(0,0,0,0.8)]"
                    onClick={() => {
                      if (playMode === 'chooseSacrifices') toggleSacrifice(uid);
                      else if (freyaMode)
                        setFreyaDiscards((prev) =>
                          prev.includes(uid) ? prev.filter((x) => x !== uid) : prev.length < 2 ? [...prev, uid] : prev,
                        );
                      else setSelectedHandUid(isSel ? null : uid);
                    }}
                    onLongPress={() => setInspect({ card: f })}
                  />
                  {isSac && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-[5.5%] bg-rose-600/40">
                      <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[8px] font-black text-white shadow">SACRIFICIO</span>
                    </div>
                  )}
                </motion.div>
              );
            })
          )}
        </div>
      </section>

      {/* ZOOM DE TABLERO RIVAL (toque en placa o en tablero pequeño) */}
      <AnimatePresence>
        {zoomRival && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoomRivalId(null)}
            className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex h-full max-h-[760px] w-full max-w-xl flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 text-xs">
                  <div className="truncate font-epic text-sm font-bold text-white">{zoomRival.name}</div>
                  <div className="text-slate-300">
                    {getClass(zoomRival.classId).nombre} ·{' '}
                    <button className="text-sky-300 underline" onClick={() => setInspect({ card: getPact(zoomRival.pactId) })}>
                      {getPact(zoomRival.pactId).nombre}
                    </button>{' '}
                    · 🃏{zoomRival.handCount ?? zoomRival.hand.length} · 🏆{zoomRival.trophies} · 🪦{zoomRival.graveyard.length}
                  </div>
                </div>
                <button onClick={() => setZoomRivalId(null)} className="btn-ghost rounded-full px-3 py-1 text-xs">
                  Cerrar ✕
                </button>
              </div>
              {attackerCell !== null && (attackCellsByRival.get(zoomRival.id)?.size ?? 0) > 0 && (
                <div className="rounded-lg border border-rose-400/50 bg-rose-950/70 px-3 py-1 text-center text-xs font-semibold text-rose-100">
                  Toca una carta resaltada en rojo para atacar
                </div>
              )}
              <div className="relative min-h-0 flex-1">
                <BoardGrid
                  state={state}
                  player={zoomRival}
                  isOwn={false}
                  mirrored
                  validAttackCells={attackCellsByRival.get(zoomRival.id)}
                  onCellClick={(cell, inst) => handleRivalCellClick(zoomRival.id, cell, inst)}
                  onCardInspect={(card, face, cell) => openInspectForCell(zoomRival.id, cell, card, face)}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* BANNER CINEMÁTICO */}
      <AnimatePresence>
        {banner && (
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.06 }}
            transition={{ duration: 0.25 }}
            className="pointer-events-none fixed inset-x-0 top-1/3 z-[45] flex justify-center px-4"
          >
            <div
              className={`rounded-2xl border px-8 py-3 text-center shadow-2xl backdrop-blur-md ${
                banner.tone === 'rose'
                  ? 'border-rose-400/70 bg-rose-950/90 text-rose-100'
                  : banner.tone === 'gold'
                    ? 'border-amber-400/70 bg-amber-950/90 text-amber-100'
                    : 'border-sky-400/70 bg-sky-950/90 text-sky-100'
              }`}
            >
              <div className="font-epic text-xl font-bold tracking-wider sm:text-2xl">{banner.title}</div>
              {banner.sub && <div className="mt-0.5 text-xs opacity-90">{banner.sub}</div>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed left-1/2 top-14 z-50 -translate-x-1/2 rounded-full bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {state.pending && (
        <PendingModal
          pending={state.pending}
          isMine={mode === 'local' || state.pending.playerId === viewer.id}
          playerName={state.players.find((p) => p.id === state.pending!.playerId)?.name ?? ''}
          onChoose={(idx) => sendAction({ type: 'CHOOSE', index: idx })}
        />
      )}

      {curtainFor && mode === 'local' && state.phase !== 'over' && (
        <div
          onClick={() => {
            setLastRevealedTurn(state.turnCount);
            setCurtainFor(null);
          }}
          className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center bg-[#060a12]/97 p-6 text-center backdrop-blur-xl"
        >
          <img src="/assets/ui/logo.webp" alt="Ecos del Ragnarök" className="mb-5 w-44 opacity-95" />
          <div className="text-xs font-bold uppercase tracking-widest text-amber-400">Ronda {state.round} · Pass & Play</div>
          <h2 className="mt-2 font-epic text-3xl font-bold text-white">
            Turno de {state.players.find((p) => p.id === curtainFor)?.name}
          </h2>
          <p className="mt-2 text-sm text-slate-400">Pasa el dispositivo y toca para revelar tu mano.</p>
          <button className="btn-primary mt-6 rounded-full px-8 py-3 text-base">Revelar Mano</button>
        </div>
      )}

      {state.phase === 'over' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/88 p-6 text-center backdrop-blur-md">
          <div className="panel w-full max-w-md space-y-4 border-amber-400/60 p-8">
            <div className="text-5xl">🏆</div>
            <h2 className="font-epic text-3xl font-bold text-amber-300">
              {state.winner ? `¡${state.players.find((p) => p.id === state.winner)?.name} Gana!` : 'Fin del Ragnarök'}
            </h2>
            <p className="text-sm text-slate-300">
              Ronda {state.round} · Bestias derrotadas: {state.kills[1] + state.kills[2] + state.kills[3]}.
            </p>
            <button
              onClick={() => {
                leaveGame();
                onExit();
              }}
              className="btn-gold rounded-full px-7 py-2.5"
            >
              Volver al Menú
            </button>
          </div>
        </div>
      )}

      <InspectModal card={inspect?.card ?? null} face={inspect?.face} live={inspect?.live} onClose={() => setInspect(null)} />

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
