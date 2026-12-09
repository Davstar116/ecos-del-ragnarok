import type { AtkType } from './cardTypes.js';
import { DB, getBeast, getClass, getForge, getPact } from './cards.js';
import { parseDeployOps } from './effects.js';
import {
  computeNetwork,
  getCardBaseStats,
  getEffectiveCost,
  getEffectiveStats,
  getHandLimit,
  getValidAttackTargets,
  neighborsOf,
} from './grid.js';
import {
  CORE_CELL,
  COLS,
  ROWS,
  cellName,
  colOf,
  rowOf,
  type Action,
  type ArbiterOp,
  type BeastState,
  type CardInst,
  type DispatchResult,
  type FxEvent,
  type GameState,
  type LogEntry,
  type NewGameConfig,
  type Op,
  type PendingChoice,
  type PendingCtx,
  type PendingOption,
  type PlayerId,
  type PlayerState,
  type TargetRef,
  type TurnFlags,
} from './types.js';

// PRNG determinista (Mulberry32)
function rand(state: GameState): number {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(state.rng ^ (state.rng >>> 15), 1 | state.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffle<T>(state: GameState, arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand(state) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function uidCardId(uid: string): string {
  return uid.split('#')[0];
}

function emptyTurnFlags(): TurnFlags {
  return {
    firstEq: false,
    firstEs: false,
    firstTe: false,
    firstRe: false,
    firstCard: false,
    reCount: 0,
    blueLinkDraw: false,
    classUsed: false,
    pactUsed: false,
    revenantUsed: false,
    odinRes: false,
    nextAttackBonus: 0,
    turnBonus: 0,
    surtrDmg: 0,
    berserkerUid: null,
    coloArrollar: false,
    jormUsed: false,
    helUsed: false,
    bragiUsed: false,
    nextEsEqDiscount: 0,
    freyrActive: false,
    deployBonus: 0,
    costMinus: 0,
  };
}

function log(state: GameState, kind: LogEntry['kind'], text: string) {
  state.logSeq++;
  state.log.push({ id: state.logSeq, round: state.round, kind, text });
  if (state.log.length > 140) state.log.splice(0, state.log.length - 140);
}

function emitFx(state: GameState, ev: Omit<FxEvent, 'id'>) {
  state.fxSeq++;
  state.fx.push({ id: state.fxSeq, ...ev });
  if (state.fx.length > 40) state.fx.splice(0, state.fx.length - 40);
}

function getPlayer(state: GameState, id: PlayerId): PlayerState {
  const p = state.players.find((x) => x.id === id);
  if (!p) throw new Error(`Jugador no encontrado: ${id}`);
  return p;
}

function makeInst(uid: string, src: 'forja' | 'clase' | 'trofeo', turn: number, ready = false): CardInst {
  return {
    uid,
    cardId: uidCardId(uid),
    src,
    exhausted: !ready,
    chained: false,
    fichas: 0,
    poison: 0,
    turnDmg: 0,
    turnFichas: 0,
    durPerm: 0,
    atkPerm: 0,
    durTemp: 0,
    atkTemp: 0,
    atkTurn: 0,
    resguardoTemp: 0,
    ecoUsed: 0,
    attacksUsed: 0,
    extraAttacks: 0,
    enteredTurn: turn,
  };
}

function drawCards(state: GameState, player: PlayerState, n: number): number {
  let drawn = 0;
  for (let i = 0; i < n; i++) {
    if (state.deck.length === 0) {
      // Reshuffle all players' graveyards into deck
      const pool: string[] = [];
      for (const p of state.players) {
        pool.push(...p.graveyard);
        p.graveyard = [];
      }
      if (!pool.length) break;
      state.deck = shuffle(state, pool);
      log(state, 'system', 'El Mazo de la Forja se agotó: se barajan los cementerios.');
    }
    const top = state.deck.pop();
    if (!top) break;
    player.hand.push(top);
    drawn++;
  }
  if (drawn > 0) emitFx(state, { type: 'draw', player: player.id, amount: drawn });
  return drawn;
}

function calcBeastTier(state: GameState): 1 | 2 | 3 {
  if (state.round >= 7 || state.kills[2] >= 1) return 3;
  if (state.round >= 4 || state.kills[1] >= 2) return 2;
  return 1;
}

function revealNextBeast(state: GameState) {
  state.tier = calcBeastTier(state);
  let tier: 1 | 2 | 3 = state.tier;
  while (state.beastDecks[tier].length === 0 && tier < 3) tier = (tier + 1) as 1 | 2 | 3;
  if (state.beastDecks[tier].length === 0) {
    // fallback any available
    for (const t of [3, 2, 1] as const) {
      if (state.beastDecks[t].length > 0) {
        tier = t;
        break;
      }
    }
  }
  const nextUid = state.beastDecks[tier].pop();
  if (!nextUid) {
    state.beast = null;
    return;
  }
  const b = getBeast(uidCardId(nextUid));
  const vidBonus = state.players.length >= 4 ? 1 : 0;
  state.beast = {
    uid: nextUid,
    cardId: b.id,
    fichas: 0,
    turnDmg: 0,
    turnFichas: 0,
    poison: 0,
    durTemp: 0,
    vidBonus,
    fichasThisRound: 0,
  };
  log(state, 'beast', `¡Aparece ${b.nombre} (Tier ${b.tier}, DUR ${b.dur} / VID ${b.vid + vidBonus})!`);
  emitFx(state, { type: 'beastReveal', text: b.nombre });
}

function enqueuePending(state: GameState, choice: Omit<PendingChoice, 'id'>) {
  state.pendingSeq++;
  const full: PendingChoice = { id: state.pendingSeq, ...choice };
  if (!state.pending) state.pending = full;
  else state.pendingQueue.push(full);
}

function advancePending(state: GameState) {
  state.pending = state.pendingQueue.shift() ?? null;
}

function checkWinner(state: GameState) {
  if (state.phase === 'over') return;
  if (state.solo) {
    const p = state.players[0];
    if (!p.alive) {
      state.phase = 'over';
      state.winner = null;
      log(state, 'system', 'Tu Núcleo ha caído. El Ragnarök prevalece.');
    } else if (p.trophies >= 5) {
      state.phase = 'over';
      state.winner = p.id;
      log(state, 'system', `¡Victoria solitaria! ${p.name} recolectó 5 Trofeos.`);
      emitFx(state, { type: 'victory', player: p.id, text: p.name });
    }
    return;
  }
  const alive = state.players.filter((p) => p.alive);
  if (alive.length <= 1) {
    state.phase = 'over';
    state.winner = alive[0]?.id ?? null;
    if (alive[0]) {
      log(state, 'system', `🏆 ¡${alive[0].name} es el último en pie y conquista el Ragnarök!`);
      emitFx(state, { type: 'victory', player: alive[0].id, text: alive[0].name });
    }
  }
}

export function createGame(config: NewGameConfig): GameState {
  const seed = config.seed ?? (Date.now() & 0xffffffff);
  const state: GameState = {
    id: `ecos-${Math.abs(seed).toString(36)}`,
    rev: 1,
    rng: seed,
    players: [],
    order: [],
    active: '',
    horn: '',
    roundQueue: [],
    round: 1,
    turnCount: 1,
    phase: 'main',
    deck: [],
    beastDecks: { 1: [], 2: [], 3: [] },
    beast: null,
    beastGrave: [],
    kills: { 1: 0, 2: 0, 3: 0 },
    tier: 1,
    pending: null,
    pendingQueue: [],
    pendingSeq: 0,
    log: [],
    logSeq: 0,
    fx: [],
    fxSeq: 0,
    winner: null,
    solo: config.seats.length === 1,
    settings: {
      arbiterAll: config.arbiterAll ?? true,
      online: config.online ?? false,
      hostId: config.hostId ?? config.seats[0]?.id ?? null,
    },
    lastCataclysm: null,
  };

  // Build 300-card Forge deck
  const forgePool: string[] = [];
  for (const c of DB.forja) {
    for (let i = 1; i <= c.copias; i++) forgePool.push(`${c.id}#${i}`);
  }
  state.deck = shuffle(state, forgePool);

  // Build 90-card Beast decks by tier
  for (const b of DB.bestias) {
    for (let i = 1; i <= b.copias; i++) state.beastDecks[b.tier].push(`${b.id}#${i}`);
  }
  state.beastDecks[1] = shuffle(state, state.beastDecks[1]);
  state.beastDecks[2] = shuffle(state, state.beastDecks[2]);
  state.beastDecks[3] = shuffle(state, state.beastDecks[3]);

  // Assign unique Classes & Pactos
  const takenClasses = new Set<string>(config.seats.map((s) => s.classId).filter(Boolean) as string[]);
  const takenPacts = new Set<string>(config.seats.map((s) => s.pactId).filter(Boolean) as string[]);
  const freeClasses = shuffle(
    state,
    DB.clases.map((c) => c.id).filter((id) => !takenClasses.has(id)),
  );
  const freePacts = shuffle(
    state,
    DB.pactos.map((p) => p.id).filter((id) => !takenPacts.has(id)),
  );

  for (const s of config.seats) {
    const classId = s.classId || freeClasses.pop() || DB.clases[0].id;
    const pactId = s.pactId || freePacts.pop() || DB.pactos[0].id;
    const board: (CardInst | null)[] = new Array(ROWS * COLS).fill(null);
    board[CORE_CELL] = makeInst(`${classId}#core`, 'clase', 0, true);
    const p: PlayerState = {
      id: s.id,
      name: s.name,
      isBot: s.isBot,
      classId,
      pactId,
      alive: true,
      hand: [],
      board,
      graveyard: [],
      exile: [],
      trophies: 0,
      flags: emptyTurnFlags(),
      roundFlags: { revenant: false, pact: false, baldr: false },
      freyrNext: false,
      dmgDealtRound: 0,
      dmgToBeastRound: 0,
      playedRound: 0,
      lastPlayedCell: null,
      conn: s.isBot ? 'bot' : 'online',
    };
    drawCards(state, p, 4);
    state.players.push(p);
  }

  const baseOrder = state.players.map((p) => p.id);
  state.order = config.randomOrder ? shuffle(state, baseOrder) : baseOrder;
  state.horn = state.order[0];
  state.roundQueue = state.order.slice(1);
  state.active = state.order[0];

  revealNextBeast(state);
  log(state, 'system', `⚔️ Inicia la partida · Ronda 1 · Portador del Cuerno: ${getPlayer(state, state.horn).name}.`);
  startPlayerTurn(state, state.active);

  return state;
}

function startPlayerTurn(state: GameState, playerId: PlayerId) {
  const p = getPlayer(state, playerId);
  state.active = playerId;
  state.phase = 'main';
  p.flags = emptyTurnFlags();
  if (p.freyrNext) {
    p.flags.freyrActive = true;
    p.freyrNext = false;
  }

  // 1. Untap / clear temp buffs
  for (const inst of p.board) {
    if (!inst) continue;
    if (inst.chained) {
      inst.chained = false;
      inst.exhausted = true;
    } else {
      inst.exhausted = false;
    }
    inst.turnDmg = 0;
    inst.turnFichas = 0;
    inst.durTemp = 0;
    inst.atkTemp = 0;
    inst.atkTurn = 0;
    inst.resguardoTemp = 0;
    inst.ecoUsed = 0;
    inst.attacksUsed = 0;
    inst.extraAttacks = 0;
    inst.hitBy = null;
  }

  // 2. Cosecha: draw up to hand limit (8 default)
  const net = computeNetwork(p.board);
  const limit = getHandLimit(p, net);
  const need = Math.max(0, limit - p.hand.length);
  if (need > 0) drawCards(state, p, need);

  // Extra draws from board (Pozo de Mimir ✦, Draupnir ◈)
  for (let i = 0; i < p.board.length; i++) {
    const inst = p.board[i];
    if (!inst) continue;
    if (inst.cardId === 'FJ-093' && net.resonance[i]) drawCards(state, p, 2);
    if (inst.cardId === 'FJ-104' && net.linksPerCell[i] >= 1) drawCards(state, p, 2);
    if (inst.cardId === 'FJ-050' && net.linksPerCell[i] >= 2) {
      // Altar de Retaguardia: heal 1 ficha on an adjacent damaged card
      const damaged = neighborsOf(i).find((idx) => (p.board[idx]?.fichas ?? 0) > 0);
      if (damaged !== undefined && p.board[damaged]) p.board[damaged]!.fichas--;
    }
  }

  log(state, 'system', `Turno de ${p.name} (Ronda ${state.round} · Mano: ${p.hand.length}).`);
  emitFx(state, { type: 'turn', player: p.id, text: `Turno de ${p.name}` });
}

function dealDamageToCard(
  state: GameState,
  targetPlayer: PlayerState,
  cell: number,
  rawDmg: number,
  dmgType: AtkType | 'Directo',
  attacker?: { player: PlayerState; cell: number | null },
  allowArrollar = false,
): { fichasAdded: number; destroyed: boolean; overflow: number } {
  const inst = targetPlayer.board[cell];
  if (!inst || rawDmg <= 0) return { fichasAdded: 0, destroyed: false, overflow: 0 };

  const stats = getEffectiveStats(state, targetPlayer, cell);
  let dmg = rawDmg;
  if (dmgType === 'Magico' && stats.resguardo > 0) {
    dmg = Math.max(0, dmg - stats.resguardo);
  }
  if (dmg <= 0) return { fichasAdded: 0, destroyed: false, overflow: 0 };

  if (attacker) {
    inst.hitBy = { player: attacker.player.id, cell: attacker.cell ?? CORE_CELL };
    attacker.player.dmgDealtRound += dmg;
  }

  const prevFichas = inst.turnFichas;
  inst.turnDmg += dmg;
  const totalTurnFichas = Math.floor(inst.turnDmg / stats.dur);
  let deltaFichas = Math.max(0, totalTurnFichas - prevFichas);

  // Baldr / Altar / Gimlé / Escama del Uróboros 1-ficha cap on Core
  if (cell === CORE_CELL && deltaFichas > 0) {
    const net = computeNetwork(targetPlayer.board);
    const hasCap = targetPlayer.board.some(
      (c, i) => c && ((c.cardId === 'FJ-050' && net.resonance[i]) || (c.cardId === 'FJ-110' && net.linksPerCell[i] >= 1)),
    );
    if (hasCap && inst.turnFichas >= 1) deltaFichas = 0;
    else if (hasCap && deltaFichas > 1) deltaFichas = 1;
  }

  inst.turnFichas += deltaFichas;
  inst.fichas += deltaFichas;

  const base = getCardBaseStats(inst);
  emitFx(state, {
    type: 'damage',
    target: { kind: 'card', player: targetPlayer.id, cell },
    amount: dmg,
    dmgType,
    text: `-${dmg}${deltaFichas > 0 ? ` (${deltaFichas} ficha)` : ''}`,
  });

  if (deltaFichas > 0) {
    log(
      state,
      'combat',
      `${base.nombre} (${targetPlayer.name}) recibe ${dmg} ${dmgType} → +${deltaFichas} ficha (${inst.fichas}/${stats.vid}).`,
    );

    // Pacto Jörmungandr (PD-13)
    if (attacker && attacker.player.pactId === 'PD-13' && !attacker.player.flags.jormUsed) {
      attacker.player.flags.jormUsed = true;
      inst.poison += 1;
      const adj = neighborsOf(cell).find((idx) => targetPlayer.board[idx] !== null && idx !== CORE_CELL);
      if (adj !== undefined && targetPlayer.board[adj]) targetPlayer.board[adj]!.poison += 1;
      log(state, 'auto', `Pacto de Jörmungandr aplica Veneno a ${base.nombre}.`);
    }

    // Pacto Thor (PD-02): +1/+2 daño a la carta detrás en la misma columna
    if (attacker && attacker.player.pactId === 'PD-02' && dmgType === 'Fisico') {
      const behind = cell + COLS;
      if (behind < ROWS * COLS && targetPlayer.board[behind]) {
        const aNet = computeNetwork(attacker.player.board);
        const bonus = attacker.cell !== null && aNet.resonance[attacker.cell] ? 2 : 1;
        dealDamageToCard(state, targetPlayer, behind, bonus, 'Directo', attacker, false);
      }
    }
  } else {
    log(state, 'combat', `${base.nombre} (${targetPlayer.name}) absorbe ${dmg} ${dmgType} (${inst.turnDmg}/${stats.dur} acum.).`);
  }

  let destroyed = false;
  let overflow = 0;
  if (inst.fichas >= stats.vid) {
    destroyed = true;
    overflow = Math.max(0, inst.turnDmg - stats.dur * deltaFichas);
    destroyCard(state, targetPlayer, cell, attacker?.player ?? null);
  }

  // Arrollar
  if (destroyed && allowArrollar && overflow > 0 && attacker && attacker.cell !== null) {
    const aStats = getEffectiveStats(state, attacker.player, attacker.cell);
    if (aStats.arrollar > 0) {
      const behind = cell + COLS;
      const pass = Math.min(overflow, aStats.arrollar);
      if (behind < ROWS * COLS && targetPlayer.board[behind] && pass > 0) {
        if (attacker.player.classId === 'CL-07') attacker.player.flags.coloArrollar = true;
        log(state, 'combat', `Arrollar pasa ${pass} de daño sobrante a ${cellName(behind)}.`);
        dealDamageToCard(state, targetPlayer, behind, pass, 'Fisico', attacker, false);
      }
    }
  }

  return { fichasAdded: deltaFichas, destroyed, overflow };
}

function destroyCard(state: GameState, owner: PlayerState, cell: number, killer: PlayerState | null) {
  const inst = owner.board[cell];
  if (!inst) return;
  const base = getCardBaseStats(inst);

  if (cell === CORE_CELL) {
    owner.alive = false;
    owner.board[CORE_CELL] = null;
    log(state, 'system', `💀 ¡El Núcleo de ${owner.name} (${base.nombre}) ha sido destruido! ${owner.name} queda eliminado.`);
    emitFx(state, { type: 'eliminated', player: owner.id, text: `${owner.name} eliminado` });
    checkWinner(state);
    return;
  }

  const net = computeNetwork(owner.board);
  const hadLinks = net.linksPerCell[cell] >= 1;

  owner.board[cell] = null;
  if (inst.src === 'forja') {
    if (inst.fromHel) owner.exile.push(inst.uid);
    else owner.graveyard.push(inst.uid);
  } else if (inst.src === 'trofeo') {
    state.beastGrave.push(inst.uid);
  }

  log(state, 'combat', `💥 ${base.nombre} (${owner.name}) es destruida.`);
  emitFx(state, { type: 'destroy', target: { kind: 'card', player: owner.id, cell }, text: base.nombre });

  // Revenant de Hel (CL-09): 1/ronda when linked card dies, 2 dmg to attacker + draw 1
  if (owner.classId === 'CL-09' && hadLinks && !owner.roundFlags.revenant) {
    owner.roundFlags.revenant = true;
    drawCards(state, owner, 1);
    if (inst.hitBy && killer && killer.id !== owner.id) {
      const attCell = inst.hitBy.cell;
      if (killer.board[attCell]) {
        dealDamageToCard(state, killer, attCell, 2, 'Magico', { player: owner, cell: CORE_CELL });
      }
    }
    log(state, 'auto', `Revenant de Hel activa venganza: ${owner.name} roba 1 carta.`);
  }

  // Pacto Fenrir (PD-06): kill rival card -> draw 2 & +2 next attack
  if (killer && killer.id !== owner.id && killer.pactId === 'PD-06') {
    drawCards(state, killer, 2);
    killer.flags.nextAttackBonus += 2;
    log(state, 'auto', `Pacto de Fenrir: ${killer.name} roba 2 cartas y gana +2 daño al próximo ataque.`);
  }
}

function dealDamageToBeast(
  state: GameState,
  attacker: PlayerState,
  rawDmg: number,
  dmgType: AtkType | 'Directo',
): { fichasAdded: number; defeated: boolean } {
  const bState = state.beast;
  if (!bState || rawDmg <= 0) return { fichasAdded: 0, defeated: false };
  const b = getBeast(bState.cardId);

  // Hrungnir (BE-39): immune to attacks < 4
  if (b.id === 'BE-39' && rawDmg < 4) {
    log(state, 'beast', `${b.nombre} es inmune a daño menor a 4.`);
    return { fichasAdded: 0, defeated: false };
  }

  const effDur = Math.max(1, b.dur + bState.durTemp - (bState.poison > 0 && attacker.pactId === 'PD-13' ? 1 : 0));
  const effVid = b.vid + bState.vidBonus;

  attacker.dmgDealtRound += rawDmg;
  attacker.dmgToBeastRound += rawDmg;

  const prev = bState.turnFichas;
  bState.turnDmg += rawDmg;
  const total = Math.floor(bState.turnDmg / effDur);
  const delta = Math.max(0, total - prev);
  bState.turnFichas += delta;
  bState.fichas += delta;
  bState.fichasThisRound += delta;

  emitFx(state, {
    type: 'damage',
    target: { kind: 'beast' },
    amount: rawDmg,
    dmgType,
    text: `-${rawDmg}${delta > 0 ? ` (${delta} ficha)` : ''}`,
  });

  if (delta > 0) {
    log(state, 'beast', `${b.nombre} recibe ${rawDmg} ${dmgType} → +${delta} ficha (${bState.fichas}/${effVid}).`);
    if (attacker.pactId === 'PD-13' && !attacker.flags.jormUsed) {
      attacker.flags.jormUsed = true;
      bState.poison += 1;
    }
  } else {
    log(state, 'beast', `${b.nombre} recibe ${rawDmg} ${dmgType} (${bState.turnDmg}/${effDur} acum.).`);
  }

  if (bState.fichas >= effVid) {
    defeatBeast(state, attacker);
    return { fichasAdded: delta, defeated: true };
  }
  return { fichasAdded: delta, defeated: false };
}

function defeatBeast(state: GameState, killer: PlayerState) {
  const bState = state.beast;
  if (!bState) return;
  const b = getBeast(bState.cardId);
  state.kills[b.tier]++;
  killer.trophies++;
  state.beast = null;

  log(state, 'beast', `🏆 ¡${killer.name} derrota a ${b.nombre} y reclama el Trofeo "${b.trofeo.nombre}"!`);
  emitFx(state, { type: 'beastDefeated', player: killer.id, text: `${b.nombre} → ${b.trofeo.nombre}` });

  // Pacto Fenrir (PD-06)
  if (killer.pactId === 'PD-06') {
    drawCards(state, killer, 2);
    killer.flags.nextAttackBonus += 2;
    log(state, 'auto', `Pacto de Fenrir: ${killer.name} roba 2 cartas y gana +2 daño.`);
  }

  // Prompt player to place Trophy on an empty cell (free)
  const emptyCells: PendingOption[] = [];
  for (let i = 0; i < ROWS * COLS; i++) {
    if (!killer.board[i]) {
      emptyCells.push({ label: cellName(i), cell: i });
    }
  }
  if (emptyCells.length > 0) {
    enqueuePending(state, {
      playerId: killer.id,
      kind: 'cell',
      title: `Colocar Trofeo: ${b.trofeo.nombre}`,
      text: `Elige una casilla vacía en tu red 4×5 para colocar ${b.trofeo.nombre} gratis.`,
      options: emptyCells,
      purpose: 'trophy',
      data: { uid: bState.uid, cardId: b.id },
    });
  } else {
    state.beastGrave.push(bState.uid);
  }

  // REGLA OFICIAL OPCIÓN B: revelar INMEDIATAMENTE la siguiente Bestia
  revealNextBeast(state);
  checkWinner(state);
}

function runOpQueue(state: GameState, ctx: PendingCtx) {
  const p = getPlayer(state, ctx.player);
  while (ctx.ops.length > 0) {
    const op = ctx.ops[0];
    if (op.op === 'draw') {
      ctx.ops.shift();
      drawCards(state, p, op.n);
      continue;
    }
    if (op.op === 'readyAll') {
      ctx.ops.shift();
      for (const inst of p.board) if (inst) inst.exhausted = false;
      log(state, 'auto', `${ctx.sourceName}: todas las cartas de ${p.name} se enderezan.`);
      continue;
    }
    if (op.op === 'selfDur') {
      ctx.ops.shift();
      if (ctx.sourceCell !== null && p.board[ctx.sourceCell]) {
        p.board[ctx.sourceCell]!.durTemp += op.n;
        log(state, 'auto', `${ctx.sourceName} gana +${op.n} DUR temporal.`);
      }
      continue;
    }
    if (op.op === 'rowDur') {
      ctx.ops.shift();
      const row = op.row ?? 0;
      for (let c = 0; c < COLS; c++) {
        const inst = p.board[row * COLS + c];
        if (inst) inst.durTemp += op.n;
      }
      log(state, 'auto', `${ctx.sourceName}: Fila ${row + 1} gana +${op.n} DUR temporal.`);
      continue;
    }
    if (op.op === 'heal' && op.scope === 'core') {
      ctx.ops.shift();
      const core = p.board[CORE_CELL];
      if (core && core.fichas > 0) {
        const rem = Math.min(core.fichas, op.n);
        core.fichas -= rem;
        log(state, 'auto', `${ctx.sourceName}: quita ${rem} ficha(s) del Núcleo de ${p.name}.`);
        emitFx(state, { type: 'heal', target: { kind: 'card', player: p.id, cell: CORE_CELL }, amount: rem });
      }
      continue;
    }
    if (op.op === 'recover') {
      ctx.ops.shift();
      for (let k = 0; k < op.n; k++) {
        const uid = p.graveyard.pop();
        if (uid) p.hand.push(uid);
      }
      log(state, 'auto', `${ctx.sourceName}: recupera ${op.n} carta(s) del cementerio.`);
      continue;
    }
    if (op.op === 'discardRandomRivals') {
      ctx.ops.shift();
      for (const rival of state.players) {
        if (rival.id === p.id || !rival.alive) continue;
        for (let k = 0; k < op.n && rival.hand.length > 0; k++) {
          const idx = Math.floor(rand(state) * rival.hand.length);
          const [rem] = rival.hand.splice(idx, 1);
          rival.graveyard.push(rem);
        }
      }
      log(state, 'auto', `${ctx.sourceName}: cada rival descarta ${op.n} carta(s) al azar.`);
      continue;
    }
    // AoE damage/exhaust/poison
    if ((op.op === 'damage' || op.op === 'exhaust' || op.op === 'poison') && (op.scope === 'rowRival' || op.scope === 'allRival')) {
      ctx.ops.shift();
      const dmg = op.n + (op.op === 'damage' ? ctx.bonus : 0);
      for (const rival of state.players) {
        if (rival.id === p.id || !rival.alive) continue;
        for (let cell = 0; cell < ROWS * COLS; cell++) {
          if (!rival.board[cell]) continue;
          if (op.scope === 'rowRival' && rowOf(cell) !== (op.row ?? 0)) continue;
          if (op.op === 'damage') {
            dealDamageToCard(state, rival, cell, dmg, op.dmgType ?? 'Magico', { player: p, cell: ctx.sourceCell });
            if (op.alsoPoison && rival.board[cell]) rival.board[cell]!.poison += 1;
            if (op.alsoExhaust && rival.board[cell]) rival.board[cell]!.exhausted = true;
          } else if (op.op === 'exhaust') {
            rival.board[cell]!.exhausted = true;
          } else if (op.op === 'poison') {
            rival.board[cell]!.poison += op.n;
          }
        }
      }
      if (op.op === 'damage' && state.beast && op.scope === 'allRival') {
        dealDamageToBeast(state, p, dmg, op.dmgType ?? 'Magico');
      }
      continue;
    }
    if (op.op === 'damage' && op.scope === 'beast') {
      ctx.ops.shift();
      if (state.beast) {
        dealDamageToBeast(state, p, op.n + ctx.bonus, op.dmgType ?? 'Magico');
      }
      continue;
    }

    // Targeted op → collect valid options
    const opts = collectOpOptions(state, p, ctx.sourceCell, op);
    if (opts.length === 0) {
      ctx.ops.shift();
      continue;
    }
    if (opts.length === 1 && !op.count) {
      // Auto-resolve single valid target
      applyOpOption(state, ctx, op, opts[0]);
      ctx.ops.shift();
      continue;
    }

    enqueuePending(state, {
      playerId: p.id,
      kind: 'target',
      title: `${ctx.sourceName}`,
      text: describeOp(op, ctx.bonus),
      options: [...opts, { label: 'Omitir', skip: true }],
      purpose: 'op',
      ctx,
    });
    return;
  }
}

function describeOp(op: Op, bonus: number): string {
  if (op.op === 'damage') return `Elige objetivo para infligir ${op.n + bonus} daño ${op.dmgType ?? ''}.`;
  if (op.op === 'heal') return `Elige carta tuya para quitar ${op.n} ficha(s) de daño.`;
  if (op.op === 'exhaust') return `Elige carta rival para agotar.`;
  if (op.op === 'chain') return `Elige carta rival para encadenar.`;
  if (op.op === 'poison') return `Elige objetivo para aplicar Veneno.`;
  if (op.op === 'ready') return `Elige carta tuya agotada para enderezar.`;
  if (op.op === 'buffAtk') return `Elige carta tuya para darle +${op.n} daño este turno.`;
  if (op.op === 'eco') return `Elige carta tuya para reactivar su Despliegue (Eco).`;
  if (op.op === 'destroy') return `Elige carta rival para destruir.`;
  return 'Elige objetivo.';
}

function collectOpOptions(state: GameState, p: PlayerState, sourceCell: number | null, op: Op): PendingOption[] {
  const opts: PendingOption[] = [];
  if (op.op === 'heal') {
    for (let i = 0; i < ROWS * COLS; i++) {
      const inst = p.board[i];
      if (inst && inst.fichas > 0) {
        opts.push({ label: `${getCardBaseStats(inst).nombre} (${cellName(i)})`, target: { kind: 'card', player: p.id, cell: i } });
      }
    }
    return opts;
  }
  if (op.op === 'ready') {
    for (let i = 0; i < ROWS * COLS; i++) {
      const inst = p.board[i];
      if (inst && inst.exhausted && i !== sourceCell) {
        opts.push({ label: `${getCardBaseStats(inst).nombre} (${cellName(i)})`, target: { kind: 'card', player: p.id, cell: i } });
      }
    }
    return opts;
  }
  if (op.op === 'buffAtk') {
    for (let i = 0; i < ROWS * COLS; i++) {
      const inst = p.board[i];
      if (inst) {
        opts.push({ label: `${getCardBaseStats(inst).nombre} (${cellName(i)})`, target: { kind: 'card', player: p.id, cell: i } });
      }
    }
    return opts;
  }
  if (op.op === 'eco') {
    const candidates = sourceCell !== null ? neighborsOf(sourceCell) : Array.from({ length: ROWS * COLS }, (_, i) => i);
    for (const i of candidates) {
      const inst = p.board[i];
      if (inst && inst.src !== 'clase' && inst.ecoUsed < 1) {
        opts.push({ label: `${getCardBaseStats(inst).nombre} (${cellName(i)})`, target: { kind: 'card', player: p.id, cell: i } });
      }
    }
    return opts;
  }

  // Offensive rival / beast options
  if (state.beast && (op.scope === 'rivalOrBeast' || op.scope === 'vanguardOrBeast' || op.scope === 'beast')) {
    const b = getBeast(state.beast.cardId);
    opts.push({ label: `Bestia: ${b.nombre}`, target: { kind: 'beast' } });
  }
  for (const rival of state.players) {
    if (rival.id === p.id || !rival.alive) continue;
    for (let i = 0; i < ROWS * COLS; i++) {
      const inst = rival.board[i];
      if (!inst) continue;
      if (i === CORE_CELL && (op.op === 'destroy' || op.op === 'exhaust' || op.op === 'chain')) continue;
      if ((op.scope === 'vanguard' || op.scope === 'vanguardOrBeast') && rowOf(i) !== 0) continue;
      opts.push({
        label: `${rival.name}: ${getCardBaseStats(inst).nombre} (${cellName(i)})`,
        target: { kind: 'card', player: rival.id, cell: i },
      });
    }
  }
  return opts;
}

function applyOpOption(state: GameState, ctx: PendingCtx, op: Op, opt: PendingOption) {
  if (opt.skip || !opt.target) return;
  const p = getPlayer(state, ctx.player);

  if (opt.target.kind === 'beast') {
    if (op.op === 'damage') {
      const dmg = op.n + ctx.bonus + (p.pactId === 'PD-06' ? 2 : 0);
      dealDamageToBeast(state, p, dmg, op.dmgType ?? 'Magico');
      if (op.alsoPoison && state.beast) state.beast.poison += 1;
    } else if (op.op === 'poison' && state.beast) {
      state.beast.poison += op.n;
      log(state, 'beast', `${ctx.sourceName} aplica Veneno a la Bestia.`);
    }
    return;
  }

  const tp = getPlayer(state, opt.target.player);
  const inst = tp.board[opt.target.cell];
  if (!inst) return;
  const name = getCardBaseStats(inst).nombre;

  if (op.op === 'damage') {
    dealDamageToCard(state, tp, opt.target.cell, op.n + ctx.bonus, op.dmgType ?? 'Magico', { player: p, cell: ctx.sourceCell });
    if (op.alsoPoison && tp.board[opt.target.cell]) tp.board[opt.target.cell]!.poison += 1;
    if (op.alsoExhaust && tp.board[opt.target.cell]) tp.board[opt.target.cell]!.exhausted = true;
  } else if (op.op === 'heal') {
    const rem = Math.min(inst.fichas, op.n);
    inst.fichas -= rem;
    log(state, 'auto', `${ctx.sourceName}: quita ${rem} ficha(s) de ${name}.`);
    emitFx(state, { type: 'heal', target: opt.target, amount: rem });
  } else if (op.op === 'exhaust') {
    inst.exhausted = true;
    log(state, 'auto', `${ctx.sourceName}: agota a ${name}.`);
  } else if (op.op === 'chain') {
    inst.exhausted = true;
    inst.chained = true;
    log(state, 'auto', `${ctx.sourceName}: encadena a ${name}.`);
  } else if (op.op === 'poison') {
    inst.poison += op.n;
    log(state, 'auto', `${ctx.sourceName}: aplica Veneno a ${name}.`);
  } else if (op.op === 'ready') {
    inst.exhausted = false;
    log(state, 'auto', `${ctx.sourceName}: endereza a ${name}.`);
  } else if (op.op === 'buffAtk') {
    inst.atkTurn += op.n;
    log(state, 'auto', `${ctx.sourceName}: ${name} gana +${op.n} daño este turno.`);
  } else if (op.op === 'destroy') {
    destroyCard(state, tp, opt.target.cell, p);
  } else if (op.op === 'eco') {
    triggerEco(state, p, opt.target.cell);
  }
}

function triggerDeploy(state: GameState, p: PlayerState, cell: number, isEco = false) {
  const inst = p.board[cell];
  if (!inst || inst.src === 'clase') return;

  let text = '';
  let name = '';
  let isMagic = false;
  if (inst.src === 'forja') {
    const f = getForge(inst.cardId);
    text = f.efecto;
    name = f.nombre;
    isMagic = f.tipoAtk === 'Magico' || /Mágico/i.test(text);
  } else {
    const b = getBeast(inst.cardId);
    text = b.trofeo.efecto;
    name = b.trofeo.nombre;
  }

  let bonus = 0;
  if (p.pactId === 'PD-09') bonus += 1; // Bragi +1 a despliegues ofensivos
  if (p.classId === 'CL-03' && isMagic) bonus += 1; // Völva +1 despliegues mágicos
  if (p.flags.berserkerUid === inst.uid) bonus += 1; // Berserker primer equipo
  if (p.flags.deployBonus > 0) {
    bonus += p.flags.deployBonus;
    p.flags.deployBonus = 0;
  }

  const ops = parseDeployOps(text, false);
  if (ops.length > 0) {
    runOpQueue(state, {
      player: p.id,
      sourceCell: cell,
      sourceName: isEco ? `Eco: ${name}` : `Despliegue: ${name}`,
      isDeploy: true,
      bonus,
      ops,
    });
  }
}

function triggerEco(state: GameState, p: PlayerState, cell: number): boolean {
  const inst = p.board[cell];
  if (!inst || inst.src === 'clase') return false;
  if (inst.ecoUsed >= 1) return false;
  inst.ecoUsed++;
  if (p.pactId === 'PD-09' && !p.flags.bragiUsed) {
    p.flags.bragiUsed = true;
    inst.exhausted = false;
  }
  log(state, 'auto', `✨ Eco activado en ${getCardBaseStats(inst).nombre}.`);
  triggerDeploy(state, p, cell, true);
  return true;
}

function resolveCataclysm(state: GameState) {
  const bState = state.beast;
  if (!bState) return;
  const b = getBeast(bState.cardId);
  const alive = state.players.filter((p) => p.alive);
  if (!alive.length) return;

  // Determine Agro target(s)
  const agro = b.agro.toLowerCase();
  let targets: PlayerState[] = [];
  if (agro.includes('todos') || agro.includes('global')) {
    targets = alive;
  } else if (agro.includes('más cartas en mano')) {
    const max = Math.max(...alive.map((p) => p.hand.length));
    targets = [alive.find((p) => p.hand.length === max)!];
  } else if (agro.includes('más enlaces')) {
    const counts = alive.map((p) => computeNetwork(p.board).totalLinks);
    const max = Math.max(...counts);
    targets = [alive[counts.indexOf(max)]];
  } else if (agro.includes('menos cartas en fila 1')) {
    const counts = alive.map((p) => p.board.slice(0, COLS).filter(Boolean).length);
    const min = Math.min(...counts);
    targets = [alive[counts.indexOf(min)]];
  } else if (agro.includes('menos fichas en')) {
    const counts = alive.map((p) => p.board[CORE_CELL]?.fichas ?? 99);
    const min = Math.min(...counts);
    targets = [alive[counts.indexOf(min)]];
  } else if (agro.includes('más daño')) {
    const max = Math.max(...alive.map((p) => p.dmgDealtRound));
    targets = [alive.find((p) => p.dmgDealtRound === max)!];
  } else if (agro.includes('más cartas en cementerio')) {
    const max = Math.max(...alive.map((p) => p.graveyard.length));
    targets = [alive.find((p) => p.graveyard.length === max)!];
  } else if (agro.includes('más cartas en red') || agro.includes('más estructuras') || agro.includes('más equipos')) {
    const counts = alive.map((p) => p.board.filter(Boolean).length);
    const max = Math.max(...counts);
    targets = [alive[counts.indexOf(max)]];
  } else {
    targets = [alive[0]];
  }

  // Parse Cataclysm damage number & type
  const m = b.cataclismo.match(/(\d+)\s+(?:daño\s+)?(Físico|Fisico|Distancia|Mágico|Magico|daño)/i);
  const dmg = m ? Number(m[1]) : b.tier === 1 ? 3 : b.tier === 2 ? 4 : 5;
  const rawT = m ? m[2].toLowerCase() : 'fisico';
  const dmgType: AtkType = rawT.startsWith('m') ? 'Magico' : rawT.startsWith('d') && !rawT.startsWith('dañ') ? 'Distancia' : 'Fisico';

  const summary = `🔥 CATACLISMO — ${b.nombre} (${b.agro}): ${b.cataclismo.replace(/\*\*/g, '')}`;
  log(state, 'beast', summary);
  state.lastCataclysm = { beastId: b.id, text: `${b.nombre}: ${b.cataclismo.replace(/\*\*/g, '')}`, round: state.round };
  emitFx(state, { type: 'cataclysm', text: `${b.nombre} desata su Cataclismo!` });

  for (const tp of targets) {
    if (!tp.alive) continue;
    // Discard clause
    const disc = b.cataclismo.match(/descarta\s+\*\*?(\d+)/i);
    if (disc) {
      const cnt = Number(disc[1]);
      for (let k = 0; k < cnt && tp.hand.length > 0; k++) {
        const idx = Math.floor(rand(state) * tp.hand.length);
        const [rem] = tp.hand.splice(idx, 1);
        tp.graveyard.push(rem);
      }
    }

    // Target cells
    if (/Fila 1/i.test(b.cataclismo)) {
      let hitAny = false;
      for (let c = 0; c < COLS; c++) {
        if (tp.board[c]) {
          dealDamageToCard(state, tp, c, dmg, dmgType);
          hitAny = true;
        }
      }
      if (!hitAny && /vacía.*Núcleo/i.test(b.cataclismo) && tp.board[CORE_CELL]) {
        tp.board[CORE_CELL]!.fichas += 1;
        if (tp.board[CORE_CELL]!.fichas >= getCardBaseStats(tp.board[CORE_CELL]!).vid) {
          destroyCard(state, tp, CORE_CELL, null);
        }
      }
    } else if (/C3/i.test(b.cataclismo)) {
      const c3 = [2, 7, 12, 17].find((idx) => tp.board[idx] !== null);
      if (c3 !== undefined) dealDamageToCard(state, tp, c3, dmg, dmgType);
    } else {
      // Front-most card in red (or Core)
      const front = tp.board.findIndex((c) => c !== null);
      if (front >= 0) dealDamageToCard(state, tp, front, dmg, dmgType);
    }

    if (/Veneno/i.test(b.cataclismo)) {
      const first = tp.board.findIndex((c, i) => c !== null && i !== CORE_CELL);
      if (first >= 0 && tp.board[first]) tp.board[first]!.poison += 1;
    }
  }

  // Níðhöggr heal if no fichas this round
  if (b.id === 'BE-31' && bState.fichasThisRound === 0 && bState.fichas > 0) {
    bState.fichas--;
    log(state, 'beast', `${b.nombre} se cura 1 ficha por falta de daño en esta ronda.`);
  }
  bState.fichasThisRound = 0;
  bState.turnDmg = 0;
  bState.turnFichas = 0;
}

function endOfRound(state: GameState) {
  // 1. Poison tick on all cards & beast
  const poisonDmg = state.players.some((p) => p.alive && p.board.some((c) => c?.cardId === 'FJ-099')) ? 3 : 2;
  for (const p of state.players) {
    if (!p.alive) continue;
    for (let i = 0; i < ROWS * COLS; i++) {
      const inst = p.board[i];
      if (inst && inst.poison > 0) {
        inst.poison = 0;
        dealDamageToCard(state, p, i, poisonDmg, 'Directo');
      }
    }
  }
  if (state.beast && state.beast.poison > 0) {
    state.beast.poison = 0;
    const hornP = getPlayer(state, state.horn);
    dealDamageToBeast(state, hornP, poisonDmg, 'Directo');
  }

  // 2. Cataclysm (1x at end of round if Beast alive)
  if (state.phase !== 'over') {
    resolveCataclysm(state);
  }
  checkWinner(state);
  if (state.phase === 'over') return;

  // 3. Advance Round & rotate Horn
  state.round++;
  for (const p of state.players) {
    p.roundFlags = { revenant: false, pact: false, baldr: false };
    p.dmgDealtRound = 0;
    p.dmgToBeastRound = 0;
    p.playedRound = 0;
  }

  const aliveOrder = state.order.filter((id) => getPlayer(state, id).alive);
  const hornIdx = aliveOrder.indexOf(state.horn);
  const nextHorn = aliveOrder[(hornIdx + 1) % aliveOrder.length];
  state.horn = nextHorn;

  const rotated: PlayerId[] = [];
  const startIdx = aliveOrder.indexOf(nextHorn);
  for (let i = 0; i < aliveOrder.length; i++) {
    rotated.push(aliveOrder[(startIdx + i) % aliveOrder.length]);
  }
  state.roundQueue = rotated.slice(1);

  // Update tier if round threshold reached
  state.tier = calcBeastTier(state);

  startPlayerTurn(state, rotated[0]);
}

function finishCurrentTurn(state: GameState) {
  const p = getPlayer(state, state.active);

  // Clear end-of-turn residual damage on ALL boards & Beast
  for (const pl of state.players) {
    for (const inst of pl.board) {
      if (!inst) continue;
      inst.turnDmg = 0;
      inst.turnFichas = 0;
    }
  }
  if (state.beast) {
    state.beast.turnDmg = 0;
    state.beast.turnFichas = 0;
  }

  // Pacto Freyr (PD-11): if 5+ cards on board, heal 1 ficha on most damaged & discount next turn
  if (p.pactId === 'PD-11') {
    const count = p.board.filter(Boolean).length;
    if (count >= 5) {
      p.freyrNext = true;
      let best = -1;
      let maxF = 0;
      p.board.forEach((c, idx) => {
        if (c && c.fichas > maxF) {
          maxF = c.fichas;
          best = idx;
        }
      });
      if (best >= 0 && p.board[best]) {
        p.board[best]!.fichas--;
        log(state, 'auto', `Pacto de Freyr: quita 1 ficha y descuenta -1 sacrificio el próximo turno.`);
      }
    }
  }

  state.turnCount++;

  // Next player in roundQueue
  while (state.roundQueue.length > 0) {
    const nxt = state.roundQueue.shift()!;
    if (getPlayer(state, nxt).alive) {
      startPlayerTurn(state, nxt);
      return;
    }
  }

  // All players in round finished → End of Round + Cataclysm
  endOfRound(state);
}

function applyArbiter(state: GameState, arb: ArbiterOp) {
  switch (arb.op) {
    case 'ficha': {
      if (arb.target.kind === 'beast') {
        if (!state.beast) return;
        const b = getBeast(state.beast.cardId);
        state.beast.fichas = Math.max(0, state.beast.fichas + arb.delta);
        log(state, 'manual', `[Árbitro] Bestia ${b.nombre}: ${arb.delta > 0 ? '+' : ''}${arb.delta} ficha (${state.beast.fichas}/${b.vid + state.beast.vidBonus}).`);
        if (state.beast.fichas >= b.vid + state.beast.vidBonus) {
          defeatBeast(state, getPlayer(state, state.active));
        }
      } else {
        const tp = getPlayer(state, arb.target.player);
        const inst = tp.board[arb.target.cell];
        if (!inst) return;
        const base = getCardBaseStats(inst);
        inst.fichas = Math.max(0, inst.fichas + arb.delta);
        log(state, 'manual', `[Árbitro] ${base.nombre} (${tp.name}): ${arb.delta > 0 ? '+' : ''}${arb.delta} ficha.`);
        if (inst.fichas >= base.vid) destroyCard(state, tp, arb.target.cell, null);
      }
      break;
    }
    case 'poison': {
      if (arb.target.kind === 'beast') {
        if (state.beast) state.beast.poison = Math.max(0, state.beast.poison + arb.delta);
      } else {
        const inst = getPlayer(state, arb.target.player).board[arb.target.cell];
        if (inst) inst.poison = Math.max(0, inst.poison + arb.delta);
      }
      log(state, 'manual', `[Árbitro] Ajuste de Veneno (${arb.delta > 0 ? '+' : ''}${arb.delta}).`);
      break;
    }
    case 'exhaust': {
      const tp = getPlayer(state, arb.player);
      const inst = tp.board[arb.cell];
      if (!inst) return;
      inst.exhausted = !inst.exhausted;
      log(state, 'manual', `[Árbitro] ${getCardBaseStats(inst).nombre} → ${inst.exhausted ? 'Agotada' : 'Lista'}.`);
      break;
    }
    case 'move': {
      const tp = getPlayer(state, arb.player);
      if (arb.from === CORE_CELL || arb.to === CORE_CELL) return;
      const tmp = tp.board[arb.to];
      tp.board[arb.to] = tp.board[arb.from];
      tp.board[arb.from] = tmp;
      log(state, 'manual', `[Árbitro] Intercambio ${cellName(arb.from)} ↔ ${cellName(arb.to)} (${tp.name}).`);
      break;
    }
    case 'destroy': {
      const tp = getPlayer(state, arb.player);
      const inst = tp.board[arb.cell];
      if (!inst || arb.cell === CORE_CELL) return;
      tp.board[arb.cell] = null;
      if (arb.to === 'exile') tp.exile.push(inst.uid);
      else if (arb.to === 'hand' && inst.src === 'forja') tp.hand.push(inst.uid);
      else if (inst.src === 'forja') tp.graveyard.push(inst.uid);
      else state.beastGrave.push(inst.uid);
      log(state, 'manual', `[Árbitro] ${getCardBaseStats(inst).nombre} enviada a ${arb.to}.`);
      break;
    }
    case 'draw': {
      const tp = getPlayer(state, arb.player);
      const d = drawCards(state, tp, arb.n ?? 1);
      log(state, 'manual', `[Árbitro] ${tp.name} roba ${d} carta(s).`);
      break;
    }
    case 'discard': {
      const tp = getPlayer(state, arb.player);
      const idx = tp.hand.indexOf(arb.uid);
      if (idx >= 0) {
        const [rem] = tp.hand.splice(idx, 1);
        tp.graveyard.push(rem);
        log(state, 'manual', `[Árbitro] ${tp.name} descarta ${getForge(uidCardId(rem)).nombre}.`);
      }
      break;
    }
    case 'recover': {
      const tp = getPlayer(state, arb.player);
      const idx = tp.graveyard.indexOf(arb.uid);
      if (idx >= 0) {
        const [rem] = tp.graveyard.splice(idx, 1);
        tp.hand.push(rem);
        log(state, 'manual', `[Árbitro] ${tp.name} recupera ${getForge(uidCardId(rem)).nombre} del cementerio.`);
      }
      break;
    }
    case 'eco': {
      const tp = getPlayer(state, arb.player);
      const inst = tp.board[arb.cell];
      if (inst && inst.src !== 'clase') {
        inst.ecoUsed = 0;
        triggerEco(state, tp, arb.cell);
        log(state, 'manual', `[Árbitro] Eco manual en ${getCardBaseStats(inst).nombre}.`);
      }
      break;
    }
    case 'stat': {
      const tp = getPlayer(state, arb.player);
      const inst = tp.board[arb.cell];
      if (!inst) return;
      if (arb.stat === 'dur') inst.durPerm += arb.delta;
      else inst.atkPerm += arb.delta;
      log(state, 'manual', `[Árbitro] ${getCardBaseStats(inst).nombre} ${arb.delta > 0 ? '+' : ''}${arb.delta} ${arb.stat.toUpperCase()}.`);
      break;
    }
    case 'nextBeast': {
      if (state.beast) state.beastGrave.push(state.beast.uid);
      revealNextBeast(state);
      log(state, 'manual', `[Árbitro] Siguiente Bestia revelada.`);
      break;
    }
    case 'claimTrophy': {
      defeatBeast(state, getPlayer(state, arb.player));
      break;
    }
    case 'cataclysm': {
      resolveCataclysm(state);
      break;
    }
    case 'forceEndTurn': {
      state.pending = null;
      state.pendingQueue = [];
      finishCurrentTurn(state);
      log(state, 'manual', `[Árbitro] Turno pasado forzosamente.`);
      break;
    }
    case 'clearPending': {
      state.pending = null;
      state.pendingQueue = [];
      log(state, 'manual', `[Árbitro] Diálogo pendiente limpiado.`);
      break;
    }
    case 'reviveCore': {
      const tp = getPlayer(state, arb.player);
      if (!tp.alive) {
        tp.alive = true;
        tp.board[CORE_CELL] = makeInst(`${tp.classId}#core`, 'clase', state.turnCount, true);
        if (state.phase === 'over') {
          state.phase = 'main';
          state.winner = null;
        }
        log(state, 'manual', `[Árbitro] Núcleo de ${tp.name} restaurado.`);
      }
      break;
    }
    case 'note': {
      log(state, 'manual', `[Nota] ${arb.text}`);
      break;
    }
  }
}

export function dispatchAction(prevState: GameState, actorId: PlayerId, action: Action): DispatchResult {
  const state: GameState = structuredClone(prevState);

  // Arbiter actions can run anytime (checked by host/arbiterAll)
  if (action.type === 'ARBITER') {
    if (!state.settings.arbiterAll && state.settings.hostId && actorId !== state.settings.hostId) {
      return { ok: false, error: 'Solo el Host puede usar el Árbitro Rápido.', state: prevState };
    }
    applyArbiter(state, action.arb);
    state.rev++;
    return { ok: true, state };
  }

  if (state.phase === 'over') {
    return { ok: false, error: 'La partida ya terminó.', state: prevState };
  }

  // Pending choice resolution
  if (state.pending) {
    if (action.type !== 'CHOOSE') {
      return { ok: false, error: 'Resuelve la elección pendiente primero.', state: prevState };
    }
    if (state.pending.playerId !== actorId) {
      return { ok: false, error: 'Esperando elección de otro jugador.', state: prevState };
    }
    const choice = state.pending;
    const opt = choice.options[action.index];
    if (!opt) return { ok: false, error: 'Opción inválida.', state: prevState };

    advancePending(state);

    if (choice.purpose === 'trophy' && opt.cell !== undefined && choice.data) {
      const p = getPlayer(state, actorId);
      const uid = String(choice.data.uid);
      if (!p.board[opt.cell]) {
        p.board[opt.cell] = makeInst(uid, 'trofeo', state.turnCount, true);
        const b = getBeast(uidCardId(uid));
        log(state, 'auto', `🏆 Trofeo ${b.trofeo.nombre} colocado en ${cellName(opt.cell)}.`);
        emitFx(state, { type: 'deploy', player: p.id, cell: opt.cell, text: b.trofeo.nombre });
        triggerDeploy(state, p, opt.cell, false);
      }
    } else if (choice.purpose === 'op' && choice.ctx) {
      const ctx = choice.ctx;
      const op = ctx.ops[0];
      applyOpOption(state, ctx, op, opt);
      const needed = op.count ?? 1;
      ctx.hitCount = (ctx.hitCount ?? 0) + 1;
      if (opt.skip || ctx.hitCount >= needed) {
        ctx.ops.shift();
        ctx.hitCount = 0;
      }
      runOpQueue(state, ctx);
    } else if (choice.purpose === 'hijoSurtr' && opt.target) {
      const p = getPlayer(state, actorId);
      if (opt.target.kind === 'beast') dealDamageToBeast(state, p, 3, 'Magico');
      else dealDamageToCard(state, getPlayer(state, opt.target.player), opt.target.cell, 3, 'Magico', { player: p, cell: CORE_CELL });
    }

    state.rev++;
    return { ok: true, state };
  }

  // Normal turn actions require active player
  if (actorId !== state.active) {
    return { ok: false, error: 'No es tu turno.', state: prevState };
  }

  const p = getPlayer(state, actorId);

  if (action.type === 'NEXT_PHASE') {
    if (state.phase === 'main') {
      // Mimir Pact (PD-15): end of deploy phase, 3+ colors draw 1 (4 colors draw 2)
      if (p.pactId === 'PD-15') {
        const net = computeNetwork(p.board);
        const realColors = net.activeColors.filter((c) => c !== 'Pr').length + (net.activeColors.includes('Pr') ? 1 : 0);
        if (realColors >= 4) {
          drawCards(state, p, 2);
          log(state, 'auto', `Pacto de Mimir: 4 colores activos → roba 2 cartas.`);
        } else if (realColors >= 3) {
          drawCards(state, p, 1);
          log(state, 'auto', `Pacto de Mimir: 3 colores activos → roba 1 carta.`);
        }
      }
      state.phase = 'combat';
      log(state, 'system', `${p.name} entra en Fase de Combate.`);
    } else {
      finishCurrentTurn(state);
    }
    state.rev++;
    return { ok: true, state };
  }

  if (action.type === 'END_TURN') {
    finishCurrentTurn(state);
    state.rev++;
    return { ok: true, state };
  }

  if (action.type === 'PLAY_CARD') {
    if (state.phase !== 'main' && getForge(uidCardId(action.uid)).tipo !== 'RE') {
      return { ok: false, error: 'Solo puedes desplegar cartas en Fase de Despliegue.', state: prevState };
    }
    const fromGrave = Boolean(action.fromGraveyard);
    const sourceArr = fromGrave ? p.graveyard : p.hand;
    const cardIdx = sourceArr.indexOf(action.uid);
    if (cardIdx < 0) return { ok: false, error: 'Carta no encontrada.', state: prevState };

    const f = getForge(uidCardId(action.uid));
    if (fromGrave) {
      if (p.pactId !== 'PD-10' || p.flags.helUsed || (f.rareza !== 'Común' && f.rareza !== 'Frecuente')) {
        return { ok: false, error: 'Solo el Pacto de Hel permite jugar 1 Común/Frecuente del cementerio (1/turno).', state: prevState };
      }
    }

    const isRel = f.tipo === 'RE';
    const cell = action.cell;
    let isReforge = false;
    if (!isRel) {
      if (cell === undefined || cell < 0 || cell >= ROWS * COLS || cell === CORE_CELL) {
        return { ok: false, error: 'Casilla inválida.', state: prevState };
      }
      isReforge = p.board[cell] !== null;
    }

    const useRev = Boolean(action.revenant && p.classId === 'CL-09' && !p.flags.revenantUsed && p.graveyard.length >= 2);
    const cost = getEffectiveCost(state, p, f.id, isReforge, useRev);
    const uniqueSacs = Array.from(new Set(action.sacrifices)).filter((u) => u !== action.uid && p.hand.includes(u));
    if (uniqueSacs.length < cost) {
      return { ok: false, error: `Necesitas ${cost} sacrificio(s) (seleccionaste ${uniqueSacs.length}).`, state: prevState };
    }

    // Pay Revenant exile
    if (useRev) {
      p.flags.revenantUsed = true;
      for (let k = 0; k < 2; k++) {
        const ex = p.graveyard.pop();
        if (ex) p.exile.push(ex);
      }
    }

    // Pay sacrifices
    const paidSacs = uniqueSacs.slice(0, cost);
    for (const sUid of paidSacs) {
      const si = p.hand.indexOf(sUid);
      if (si >= 0) {
        p.hand.splice(si, 1);
        p.graveyard.push(sUid);
      }
    }

    // Remove played card from hand/graveyard
    const idxNow = sourceArr.indexOf(action.uid);
    if (idxNow >= 0) sourceArr.splice(idxNow, 1);
    if (fromGrave) p.flags.helUsed = true;

    // Update turn flags
    p.flags.firstCard = true;
    p.playedRound++;
    if (f.tipo === 'EQ') p.flags.firstEq = true;
    if (f.tipo === 'ES') p.flags.firstEs = true;
    if (f.tipo === 'TE') p.flags.firstTe = true;
    if (f.tipo === 'RE') {
      p.flags.firstRe = true;
      p.flags.reCount++;
    }
    if (p.flags.freyrActive && (f.rareza === 'Común' || f.rareza === 'Frecuente')) {
      p.flags.freyrActive = false;
    }

    // Pacto Surtr (PD-12): Épica+ sacrifices deal 1 Mágico each (max 3/turn)
    if (p.pactId === 'PD-12' && ['Épica', 'Legendaria', 'Absoluta'].includes(f.rareza) && paidSacs.length > 0) {
      const add = Math.min(paidSacs.length, 3 - p.flags.surtrDmg);
      if (add > 0) {
        p.flags.surtrDmg += add;
        if (state.beast) dealDamageToBeast(state, p, add, 'Magico');
        else {
          const rival = state.players.find((r) => r.id !== p.id && r.alive);
          const v = rival?.board.findIndex((c) => c !== null) ?? -1;
          if (rival && v >= 0) dealDamageToCard(state, rival, v, add, 'Magico', { player: p, cell: CORE_CELL });
        }
        log(state, 'auto', `Pacto de Surtr inflige ${add} daño Mágico por sacrificios.`);
      }
    }

    // Hijo de Surtr (CL-08): 3+ sacrifices -> 3 Mágico to rival or Beast
    if (p.classId === 'CL-08' && paidSacs.length >= 3) {
      const opts = collectOpOptions(state, p, CORE_CELL, { op: 'damage', n: 3, dmgType: 'Magico', scope: 'rivalOrBeast' });
      if (opts.length === 1 && opts[0].target) {
        if (opts[0].target.kind === 'beast') dealDamageToBeast(state, p, 3, 'Magico');
        else dealDamageToCard(state, getPlayer(state, opts[0].target.player), opts[0].target.cell, 3, 'Magico', { player: p, cell: CORE_CELL });
      } else if (opts.length > 1) {
        enqueuePending(state, {
          playerId: p.id,
          kind: 'target',
          title: 'Hijo de Surtr (3+ sacrificios)',
          text: 'Elige objetivo para infligir 3 daño Mágico.',
          options: opts,
          purpose: 'hijoSurtr',
        });
      }
    }

    if (isRel) {
      // Relámpago resolves immediately and goes to graveyard (or exile if from Hel)
      if (fromGrave) p.exile.push(action.uid);
      else p.graveyard.push(action.uid);
      log(state, 'auto', `⚡ ${p.name} lanza Relámpago: ${f.nombre} (coste ${paidSacs.length}).`);
      emitFx(state, { type: 'deploy', player: p.id, text: `⚡ ${f.nombre}` });

      // Sombra Svartálfar (CL-06)
      if (p.classId === 'CL-06') {
        p.flags.turnBonus += 1;
        if (p.flags.reCount === 2) {
          drawCards(state, p, 1);
          log(state, 'auto', `Sombra Svartálfar: 2.º Relámpago → roba 1 carta.`);
        }
      }

      const ops = parseDeployOps(f.efecto, true);
      if (ops.length > 0) {
        runOpQueue(state, {
          player: p.id,
          sourceCell: null,
          sourceName: f.nombre,
          isDeploy: false,
          bonus: 0,
          ops,
        });
      }
    } else {
      const targetCell = cell!;
      const prevNet = computeNetwork(p.board);

      if (isReforge && p.board[targetCell]) {
        const old = p.board[targetCell]!;
        if (old.src === 'forja') p.graveyard.push(old.uid);
        else state.beastGrave.push(old.uid);
        log(state, 'auto', `🔨 ${p.name} reforja ${cellName(targetCell)} con ${f.nombre}.`);
      }

      const inst = makeInst(action.uid, 'forja', state.turnCount, false);
      inst.fromHel = fromGrave;
      p.board[targetCell] = inst;
      p.lastPlayedCell = targetCell;

      const nextNet = computeNetwork(p.board);
      const gainedRes = nextNet.resonance[targetCell] && !prevNet.resonance[targetCell];
      const hasBlueLink = nextNet.linkColorsPerCell[targetCell].includes('Az');
      const hasRedLink = nextNet.linkColorsPerCell[targetCell].includes('R');

      // Haste / Enters ready check (e.g. FJ-001 ✦, FJ-086 ✦, FJ-102 ✦, Salón Valhalla ✦)
      const entersReady =
        (f.id === 'FJ-001' && nextNet.resonance[targetCell]) ||
        (f.id === 'FJ-086' && nextNet.resonance[targetCell]) ||
        (f.id === 'FJ-102' && nextNet.resonance[targetCell]) ||
        (f.id === 'FJ-108' && nextNet.resonance[targetCell]) ||
        (f.tipo === 'EQ' && p.board.some((c, i) => c && c.cardId === 'FJ-094' && nextNet.resonance[i]));
      if (entersReady) inst.exhausted = false;

      // Berserker (CL-02): first EQ gains +1 (+2 with Red link)
      if (p.classId === 'CL-02' && f.tipo === 'EQ' && !p.flags.berserkerUid) {
        p.flags.berserkerUid = inst.uid;
        inst.atkTurn += hasRedLink ? 2 : 1;
      }

      // Völva (CL-03): first Blue link draws 1
      if (p.classId === 'CL-03' && hasBlueLink && !p.flags.blueLinkDraw) {
        p.flags.blueLinkDraw = true;
        drawCards(state, p, 1);
        log(state, 'auto', `Völva forma Enlace Azul → roba 1 carta.`);
      }

      // Odín (PD-01): 1/turn on Resonance ✦ -> draw 1, +1 ATK & +1 DUR permanent
      if (gainedRes) {
        emitFx(state, { type: 'resonance', player: p.id, cell: targetCell, text: `✦ ${f.nombre}` });
        log(state, 'auto', `✦ ¡Resonancia Total alcanzada en ${f.nombre} (${cellName(targetCell)})!`);
        if (p.pactId === 'PD-01' && !p.flags.odinRes) {
          p.flags.odinRes = true;
          drawCards(state, p, 1);
          inst.durPerm += 1;
          inst.atkPerm += 1;
          log(state, 'auto', `Pacto de Odín: roba 1 y ${f.nombre} gana +1 DUR y +1 ATK permanente.`);
        }
      } else if (nextNet.linksPerCell[targetCell] > 0) {
        emitFx(state, { type: 'link', player: p.id, cell: targetCell });
      }

      log(state, 'auto', `${p.name} despliega ${f.nombre} en ${cellName(targetCell)} (coste ${paidSacs.length}).`);
      emitFx(state, { type: 'deploy', player: p.id, cell: targetCell, text: f.nombre });

      triggerDeploy(state, p, targetCell, false);
    }

    state.rev++;
    return { ok: true, state };
  }

  if (action.type === 'ATTACK') {
    if (state.phase !== 'combat') {
      return { ok: false, error: 'Cambia a Fase de Combate para atacar.', state: prevState };
    }
    const inst = p.board[action.cell];
    if (!inst) return { ok: false, error: 'No hay carta en esa casilla.', state: prevState };

    const valid = getValidAttackTargets(state, p, action.cell);
    const okTarget = valid.some((t) =>
      t.kind === 'beast'
        ? action.target.kind === 'beast'
        : action.target.kind === 'card' && t.player === action.target.player && t.cell === action.target.cell,
    );
    if (!okTarget) return { ok: false, error: 'Objetivo no válido (revisa cobertura en C3).', state: prevState };

    const stats = getEffectiveStats(state, p, action.cell);
    let dmg = stats.atk + p.flags.nextAttackBonus + p.flags.turnBonus;
    p.flags.nextAttackBonus = 0;
    p.flags.turnBonus = 0;

    // Pacto Fenrir (PD-06): +2 vs Bestias, +1 vs damaged rivals
    if (p.pactId === 'PD-06') {
      if (action.target.kind === 'beast') dmg += 2;
      else {
        const ti = getPlayer(state, action.target.player).board[action.target.cell];
        if (ti && ti.fichas > 0) dmg += 1;
      }
    }
    // Pacto Skadi (PD-08): +1 Distancia vs C3 or Bestia
    if (p.pactId === 'PD-08' && stats.tipoAtk === 'Distancia') {
      if (action.target.kind === 'beast' || colOf(action.target.cell) === 2) dmg += 1;
    }

    // Consume attack & exhaust (unless Mjölnir/Gram/Fenrir-trophy vs Beast)
    inst.attacksUsed++;
    const noExhaustBeast =
      action.target.kind === 'beast' &&
      (inst.cardId === 'FJ-082' || inst.cardId === 'FJ-036');
    if (!noExhaustBeast && inst.attacksUsed >= 1 + inst.extraAttacks) {
      inst.exhausted = true;
    }

    emitFx(state, {
      type: 'attack',
      from: { player: p.id, cell: action.cell },
      target: action.target,
      amount: dmg,
      dmgType: stats.tipoAtk ?? 'Fisico',
    });

    if (action.target.kind === 'beast') {
      dealDamageToBeast(state, p, dmg, stats.tipoAtk ?? 'Fisico');
    } else {
      const rival = getPlayer(state, action.target.player);
      const targetInst = rival.board[action.target.cell];
      const targetBase = targetInst ? getCardBaseStats(targetInst) : null;

      // Coloso de Escarcha (CL-07): core attack exhausts target with <=1 link
      if (p.classId === 'CL-07' && action.cell === CORE_CELL && targetInst) {
        const rNet = computeNetwork(rival.board);
        if (rNet.linksPerCell[action.target.cell] <= 1) {
          targetInst.exhausted = true;
        }
      }

      dealDamageToCard(state, rival, action.target.cell, dmg, stats.tipoAtk ?? 'Fisico', { player: p, cell: action.cell }, true);

      // Pacto Tyr (PD-05): physical attack on ES reflects 1 dmg
      if (rival.alive && rival.pactId === 'PD-05' && stats.tipoAtk === 'Fisico' && targetBase?.tipo === 'ES') {
        dealDamageToCard(state, p, action.cell, 1, 'Directo');
        log(state, 'auto', `Pacto de Tyr refleja 1 daño a ${getCardBaseStats(inst).nombre}.`);
      }
    }

    checkWinner(state);
    state.rev++;
    return { ok: true, state };
  }

  if (action.type === 'CLASS_ABILITY') {
    if (p.flags.classUsed) return { ok: false, error: 'Ya usaste tu habilidad de Clase este turno.', state: prevState };
    // CL-05 Cazador Alfar: swap 2 adjacent cards & +1 dmg
    if (p.classId === 'CL-05') {
      const [a, b] = action.cells;
      if (a === undefined || b === undefined || a === CORE_CELL || b === CORE_CELL || !neighborsOf(a).includes(b)) {
        return { ok: false, error: 'Selecciona 2 casillas adyacentes (no Núcleo).', state: prevState };
      }
      const tmp = p.board[a];
      p.board[a] = p.board[b];
      p.board[b] = tmp;
      if (p.board[a]) p.board[a]!.atkTurn += 1;
      else if (p.board[b]) p.board[b]!.atkTurn += 1;
      p.flags.classUsed = true;
      log(state, 'auto', `Cazador Alfar intercambia ${cellName(a)} ↔ ${cellName(b)} (+1 daño).`);
      state.rev++;
      return { ok: true, state };
    }
    // CL-10 Tejedora Norna: 1/turn reactivate Deploy of 1 Connected card
    if (p.classId === 'CL-10') {
      const cell = action.cells[0];
      const net = computeNetwork(p.board);
      if (cell === undefined || !p.board[cell] || cell === CORE_CELL || !net.connected[cell]) {
        return { ok: false, error: 'Elige 1 carta Conectada al Núcleo.', state: prevState };
      }
      if (!triggerEco(state, p, cell)) {
        return { ok: false, error: 'Esa carta ya usó su Límite de Eco este turno.', state: prevState };
      }
      p.flags.classUsed = true;
      state.rev++;
      return { ok: true, state };
    }
    return { ok: false, error: 'Tu Clase tiene habilidad pasiva automática.', state: prevState };
  }

  if (action.type === 'PACT_ABILITY') {
    if (p.flags.pactUsed) return { ok: false, error: 'Ya usaste tu Pacto Divino este turno.', state: prevState };
    // PD-04 Freya: discard 2 -> heal 1 ficha on Core OR 1 ficha on 2 connected cards
    if (p.pactId === 'PD-04') {
      const discs = Array.from(new Set(action.discards)).filter((u) => p.hand.includes(u));
      if (discs.length < 2) return { ok: false, error: 'Descarta 2 cartas de tu mano para activar Freya.', state: prevState };
      for (const u of discs.slice(0, 2)) {
        p.hand.splice(p.hand.indexOf(u), 1);
        p.graveyard.push(u);
      }
      const core = p.board[CORE_CELL];
      if (action.mode !== 'cards' && core && core.fichas > 0) {
        core.fichas--;
        log(state, 'auto', `Pacto de Freya: ${p.name} quita 1 ficha de su Núcleo.`);
        emitFx(state, { type: 'heal', target: { kind: 'card', player: p.id, cell: CORE_CELL }, amount: 1 });
      } else {
        const net = computeNetwork(p.board);
        let healed = 0;
        for (let i = 0; i < ROWS * COLS && healed < 2; i++) {
          if (i !== CORE_CELL && net.connected[i] && p.board[i] && p.board[i]!.fichas > 0) {
            p.board[i]!.fichas--;
            healed++;
          }
        }
        log(state, 'auto', `Pacto de Freya: ${p.name} cura ${healed} carta(s) conectadas.`);
      }
      p.flags.pactUsed = true;
      state.rev++;
      return { ok: true, state };
    }
    // PD-03 Loki: 1/turn draw 1 from deck + 1 random from rival
    if (p.pactId === 'PD-03') {
      drawCards(state, p, 1);
      const rival = state.players.find((r) => r.id !== p.id && r.alive && r.hand.length > 0);
      if (rival) {
        const idx = Math.floor(rand(state) * rival.hand.length);
        const [stolen] = rival.hand.splice(idx, 1);
        p.hand.push(stolen);
        log(state, 'auto', `Pacto de Loki: ${p.name} roba 1 carta del mazo y 1 al azar de ${rival.name}.`);
      }
      p.flags.pactUsed = true;
      state.rev++;
      return { ok: true, state };
    }
    return { ok: false, error: 'Tu Pacto Divino es pasivo automático.', state: prevState };
  }

  return { ok: false, error: 'Acción desconocida.', state: prevState };
}

export function getClassName(id: string) {
  return getClass(id)?.nombre ?? id;
}
export function getPactName(id: string) {
  return getPact(id)?.nombre ?? id;
}
