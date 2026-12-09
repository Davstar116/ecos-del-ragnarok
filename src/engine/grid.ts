import type { AtkType, BeastCard, ClassCard, ForgeCard, Rune, Runes } from './cardTypes.js';
import { getBeast, getClass, getForge } from './cards.js';
import {
  CORE_CELL,
  COLS,
  ROWS,
  colOf,
  rowOf,
  type CardInst,
  type GameState,
  type Link,
  type PlayerState,
  type TargetRef,
} from './types.js';

export interface NetworkInfo {
  links: Link[];
  linksPerCell: number[];
  linkColorsPerCell: Rune[][];
  connected: boolean[];
  resonance: boolean[];
  activeColors: Rune[];
  totalLinks: number;
}

export interface EffectiveStats {
  dur: number;
  baseDur: number;
  atk: number;
  baseAtk: number;
  vid: number;
  baseVid: number;
  tipoAtk: AtkType | null;
  resguardo: number;
  perforacion: number;
  arrollar: number;
  canAttack: boolean;
}

export function getCardRunes(inst: CardInst): Runes {
  if (inst.src === 'clase') {
    const c = getClass(inst.cardId);
    return { up: c.runaArriba, down: null, left: null, right: null };
  }
  if (inst.src === 'trofeo') {
    const b = getBeast(inst.cardId);
    return b.trofeo.runas;
  }
  const f = getForge(inst.cardId);
  return f.runas;
}

export function getCardRunesById(cardId: string, src: 'forja' | 'clase' | 'trofeo'): Runes {
  if (src === 'clase') return { up: getClass(cardId).runaArriba, down: null, left: null, right: null };
  if (src === 'trofeo') return getBeast(cardId).trofeo.runas;
  return getForge(cardId).runas;
}

export function runesMatch(a: Rune | null, b: Rune | null): Rune | null {
  if (!a || !b) return null;
  if (a === 'Pr' && b === 'Pr') return 'Pr';
  if (a === 'Pr') return b;
  if (b === 'Pr') return a;
  return a === b ? a : null;
}

export function neighborsOf(cell: number): number[] {
  const r = rowOf(cell);
  const c = colOf(cell);
  const res: number[] = [];
  if (r > 0) res.push((r - 1) * COLS + c);
  if (r < ROWS - 1) res.push((r + 1) * COLS + c);
  if (c > 0) res.push(r * COLS + (c - 1));
  if (c < COLS - 1) res.push(r * COLS + (c + 1));
  return res;
}

export function computeNetwork(board: (CardInst | null)[]): NetworkInfo {
  const links: Link[] = [];
  const linksPerCell = new Array<number>(ROWS * COLS).fill(0);
  const linkColorsSets: Set<Rune>[] = Array.from({ length: ROWS * COLS }, () => new Set<Rune>());
  const adj: number[][] = Array.from({ length: ROWS * COLS }, () => []);
  const allColors = new Set<Rune>();

  const runesCache: (Runes | null)[] = board.map((inst) => (inst ? getCardRunes(inst) : null));

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const idx = r * COLS + c;
      const ra = runesCache[idx];
      if (!ra) continue;

      // Right neighbor
      if (c + 1 < COLS) {
        const right = r * COLS + (c + 1);
        const rb = runesCache[right];
        if (rb) {
          const color = runesMatch(ra.right, rb.left);
          if (color) {
            links.push({ a: idx, b: right, color, dir: 'h' });
            linksPerCell[idx]++;
            linksPerCell[right]++;
            linkColorsSets[idx].add(color);
            linkColorsSets[right].add(color);
            adj[idx].push(right);
            adj[right].push(idx);
            allColors.add(color);
          }
        }
      }

      // Down neighbor
      if (r + 1 < ROWS) {
        const down = (r + 1) * COLS + c;
        const rb = runesCache[down];
        if (rb) {
          const color = runesMatch(ra.down, rb.up);
          if (color) {
            links.push({ a: idx, b: down, color, dir: 'v' });
            linksPerCell[idx]++;
            linksPerCell[down]++;
            linkColorsSets[idx].add(color);
            linkColorsSets[down].add(color);
            adj[idx].push(down);
            adj[down].push(idx);
            allColors.add(color);
          }
        }
      }
    }
  }

  // BFS from CORE_CELL
  const connected = new Array<boolean>(ROWS * COLS).fill(false);
  if (board[CORE_CELL]) {
    const q = [CORE_CELL];
    connected[CORE_CELL] = true;
    while (q.length) {
      const cur = q.shift()!;
      for (const nxt of adj[cur]) {
        if (!connected[nxt]) {
          connected[nxt] = true;
          q.push(nxt);
        }
      }
    }
  }

  // Resonance Total (✦): all non-null runes on that card are linked
  const resonance = new Array<boolean>(ROWS * COLS).fill(false);
  let hasYggdrasilRes = false;
  for (let i = 0; i < ROWS * COLS; i++) {
    const inst = board[i];
    const ru = runesCache[i];
    if (!inst || !ru) continue;
    const needed = [ru.up, ru.down, ru.left, ru.right].filter(Boolean).length;
    if (needed > 0 && linksPerCell[i] >= needed) {
      resonance[i] = true;
      if (inst.cardId === 'FJ-083') hasYggdrasilRes = true;
    }
  }

  // Raíz de Yggdrasil ✦: all cards on board count as connected to core
  if (hasYggdrasilRes) {
    for (let i = 0; i < ROWS * COLS; i++) {
      if (board[i]) connected[i] = true;
    }
  }

  return {
    links,
    linksPerCell,
    linkColorsPerCell: linkColorsSets.map((s) => Array.from(s)),
    connected,
    resonance,
    activeColors: Array.from(allColors),
    totalLinks: links.length,
  };
}

export function previewPlacement(
  board: (CardInst | null)[],
  cardId: string,
  cell: number,
  src: 'forja' | 'trofeo' = 'forja',
): { links: number; resonance: boolean; connected: boolean } {
  const clone = [...board];
  clone[cell] = {
    uid: 'preview',
    cardId,
    src,
    exhausted: true,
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
    enteredTurn: 0,
  };
  const net = computeNetwork(clone);
  return {
    links: net.linksPerCell[cell],
    resonance: net.resonance[cell],
    connected: net.connected[cell],
  };
}

export function getCardBaseStats(inst: CardInst): {
  dur: number;
  atk: number;
  vid: number;
  tipoAtk: AtkType | null;
  tipo: string;
  nombre: string;
} {
  if (inst.src === 'clase') {
    const c: ClassCard = getClass(inst.cardId);
    return { dur: c.dur, atk: c.atk, vid: c.vid, tipoAtk: c.tipoAtk, tipo: 'CL', nombre: c.nombre };
  }
  if (inst.src === 'trofeo') {
    const b: BeastCard = getBeast(inst.cardId);
    return { dur: b.trofeo.dur, atk: 0, vid: b.trofeo.vid, tipoAtk: null, tipo: b.trofeo.tipo, nombre: b.trofeo.nombre };
  }
  const f: ForgeCard = getForge(inst.cardId);
  return { dur: f.dur ?? 1, atk: f.atk ?? 0, vid: f.vid ?? 1, tipoAtk: f.tipoAtk, tipo: f.tipo, nombre: f.nombre };
}

export function getEffectiveStats(
  state: GameState,
  player: PlayerState,
  cell: number,
  netIn?: NetworkInfo,
): EffectiveStats {
  const inst = player.board[cell];
  if (!inst) {
    return { dur: 0, baseDur: 0, atk: 0, baseAtk: 0, vid: 0, baseVid: 0, tipoAtk: null, resguardo: 0, perforacion: 0, arrollar: 0, canAttack: false };
  }
  const net = netIn ?? computeNetwork(player.board);
  const base = getCardBaseStats(inst);
  const r = rowOf(cell);
  const c = colOf(cell);
  const links = net.linksPerCell[cell];
  const isRes = net.resonance[cell];
  const isConn = net.connected[cell];

  let dur = base.dur + inst.durPerm + inst.durTemp;
  let atk = base.atk + inst.atkPerm + inst.atkTemp + inst.atkTurn;
  let vid = base.vid;
  let resguardo = inst.resguardoTemp;
  let perforacion = 0;
  let arrollar = 0;

  // Intrinsic Resguardo keyword in card text
  if (inst.src === 'forja') {
    const f = getForge(inst.cardId);
    const m = f.efecto.match(/Resguardo\s+(\d+)/i);
    if (m) resguardo += Number(m[1]);
    if (/Perforación/i.test(f.efecto) && (links >= 1 || isRes || /Activa:.*Perforación/i.test(f.efecto))) {
      perforacion += /Perforación total/i.test(f.efecto) ? 3 : 1;
    }
    if (/Arrollar/i.test(f.efecto) && (links >= 1 || isRes || /Activa:.*Arrollar/i.test(f.efecto))) {
      arrollar = Math.max(arrollar, /ilimitado/i.test(f.efecto) ? 99 : 3);
    }
    // Simple ◈ / ◈◈ / ✦ self stat boosts
    if (links >= 1) {
      if (/\*\*◈:\*\*[^*]*?\*\*(\+1 DUR|Gana \+1 DUR)\*\*/i.test(f.efecto)) dur += 1;
      if (/\*\*◈:\*\*[^*]*?\*\*(\+1 daño|\+1 Mágico|\+1 Distancia|\+1 Físico|Ataque sube a \*\*(\d+))\*\*/i.test(f.efecto)) {
        const up = f.efecto.match(/\*\*◈:\*\*[^.]*Ataque sube a \*\*(\d+)/i);
        if (up) atk += Math.max(0, Number(up[1]) - base.atk);
        else atk += 1;
      }
      if (/\*\*◈:\*\*[^.]*?\+2 daño/i.test(f.efecto)) atk += 2;
    }
    if (links >= 2) {
      if (/\*\*◈◈:\*\*[^.]*?\+1 DUR/i.test(f.efecto)) dur += 1;
      if (/\*\*◈◈:\*\*[^.]*?\+1 daño|\+1 daño base|\+1 Mágico/i.test(f.efecto)) atk += 1;
      if (/\*\*◈◈:\*\*[^.]*?\+2 daño/i.test(f.efecto)) atk += 2;
      if (/\*\*◈◈:\*\*[^.]*?\+3 daño/i.test(f.efecto)) atk += 3;
    }
    if (isRes && inst.cardId === 'FJ-004') vid += 1;
  }

  // Class passives
  const cls = player.classId;
  if (cls === 'CL-01' && cell === 12 && isConn) dur += 1; // Valquiria (F3, C3)
  if (cls === 'CL-02' && cell === CORE_CELL) atk += inst.fichas; // Berserker core
  if (cls === 'CL-03' && base.tipoAtk === 'Magico' && atk > 0) atk += 1; // Völva
  if (cls === 'CL-05' && base.tipoAtk === 'Distancia' && links >= 1 && atk > 0) {
    atk += 1;
    if (isRes) {
      atk += 1;
      perforacion += 1;
    }
  }
  if (cls === 'CL-07' && isConn && !player.flags.coloArrollar) {
    arrollar = Math.max(arrollar, 3);
  }

  // Pact passives
  const pact = player.pactId;
  if (pact === 'PD-05' && base.tipo === 'ES' && r === 0) dur += 1; // Tyr Fila 1 ES
  if (pact === 'PD-08' && base.tipoAtk === 'Distancia' && links >= 1) perforacion += 1; // Skadi
  if (pact === 'PD-15' && base.tipo === 'TE' && links >= 1 && atk > 0) atk += 1; // Mimir

  // Board-wide auras from player's own cards & trophies
  for (let i = 0; i < player.board.length; i++) {
    const o = player.board[i];
    if (!o) continue;
    const oLinks = net.linksPerCell[i];
    const oRes = net.resonance[i];
    if (o.src === 'forja') {
      if (o.cardId === 'FJ-049' && oLinks >= 2 && r === 0) dur += 1; // Muralla de Hielo Fila 1
      if (o.cardId === 'FJ-050' && oLinks >= 1 && cell === CORE_CELL) dur += 1; // Altar de Retaguardia
      if (o.cardId === 'FJ-066' && oLinks >= 1 && r === 0) {
        dur += 1;
        resguardo += 1;
      }
      if (o.cardId === 'FJ-066' && oRes && isConn) {
        dur += 1;
        if (atk > 0) atk += 1;
      }
      if (o.cardId === 'FJ-083' && oLinks >= 1 && i !== cell && links >= 1) {
        dur += 1;
        if (atk > 0) atk += 1;
      }
      if (o.cardId === 'FJ-094' && oLinks >= 1 && r === 0) {
        dur += 1;
        if (base.tipoAtk === 'Fisico' && atk > 0) atk += 1;
      }
      if (o.cardId === 'FJ-105' && oLinks >= 1 && atk > 0) atk += 1;
      if (o.cardId === 'FJ-106' && oLinks >= 1 && isConn) {
        dur += 1;
        resguardo += 2;
      }
      if (o.cardId === 'FJ-109' && oLinks >= 1 && base.tipoAtk === 'Magico' && atk > 0) atk += 3;
      if (o.cardId === 'FJ-087' && oLinks >= 1 && c === 2) {
        dur += 1;
        resguardo += 2;
      }
      if (o.cardId === 'FJ-077' && oLinks >= 1 && isConn) resguardo += 1;
      if (o.cardId === 'FJ-089' && oLinks >= 2 && isConn) {
        resguardo += 1;
        if (base.tipoAtk === 'Magico' && atk > 0) atk += 1;
      }
      if (o.cardId === 'FJ-016' && oRes && cell === CORE_CELL) resguardo += 1;
      // Adjacent auras
      if (neighborsOf(i).includes(cell)) {
        if (o.cardId === 'FJ-003' && oRes) dur += 1;
        if (o.cardId === 'FJ-016' && oLinks >= 1) resguardo += 1;
        if (o.cardId === 'FJ-035' && oLinks >= 1) resguardo += 1;
        if (o.cardId === 'FJ-038' && oLinks >= 2) dur += 1;
        if (o.cardId === 'FJ-057' && oLinks >= 1) resguardo += 1;
      }
    } else if (o.src === 'trofeo' && oLinks >= 1) {
      if (o.cardId === 'BE-02' && base.tipoAtk === 'Fisico' && atk > 0) atk += 1;
      if (o.cardId === 'BE-04' && base.tipo === 'ES') dur += 1;
      if (o.cardId === 'BE-05' && base.tipoAtk === 'Distancia' && atk > 0) atk += 1;
      if (o.cardId === 'BE-09' && base.tipoAtk === 'Magico' && links >= 1 && atk > 0) atk += 1;
      if (o.cardId === 'BE-13' && r === 0 && atk > 0) atk += 1;
      if (o.cardId === 'BE-23' && oRes && isConn) dur += 2;
      if (o.cardId === 'BE-32' && oRes && atk > 0) atk += 2;
      if (o.cardId === 'BE-34' && oRes && atk > 0) {
        atk += 2;
        perforacion += 1;
      }
      if (o.cardId === 'BE-37' && oRes) dur += 2;
      if (o.cardId === 'BE-39' && oRes && links >= 1) dur += 2;
    }
  }

  // Poison -1 DUR if any opponent has Jörmungandr Pact (PD-13)
  if (inst.poison > 0) {
    const anyJorm = state.players.some((p) => p.id !== player.id && p.alive && p.pactId === 'PD-13');
    if (anyJorm) dur = Math.max(1, dur - 1);
  }

  dur = Math.max(1, dur);
  atk = Math.max(0, atk);
  const maxAttacks = 1 + inst.extraAttacks;
  const canAttack =
    state.active === player.id &&
    state.phase === 'combat' &&
    !inst.exhausted &&
    atk > 0 &&
    inst.attacksUsed < maxAttacks;

  return {
    dur,
    baseDur: base.dur,
    atk,
    baseAtk: base.atk,
    vid,
    baseVid: base.vid,
    tipoAtk: base.tipoAtk,
    resguardo,
    perforacion,
    arrollar,
    canAttack,
  };
}

export function getEffectiveCost(
  state: GameState,
  player: PlayerState,
  cardId: string,
  isReforge: boolean,
  useRevenant = false,
): number {
  const f = getForge(cardId);
  let cost = f.coste;
  let minCost = 1;

  // Class discounts
  if (player.classId === 'CL-03' && f.tipo === 'TE' && !player.flags.firstTe) cost -= 1;
  if (player.classId === 'CL-04' && f.tipo === 'ES' && !player.flags.firstEs) cost -= 1;
  if (player.classId === 'CL-06' && f.tipo === 'RE' && !player.flags.firstRe) {
    cost -= 1;
    minCost = 0;
  }

  // Pact discounts
  if (player.pactId === 'PD-15' && f.tipo === 'TE') cost -= 1;
  if (player.flags.freyrActive && (f.rareza === 'Común' || f.rareza === 'Frecuente')) cost -= 1;

  // Board auras
  const net = computeNetwork(player.board);
  for (let i = 0; i < player.board.length; i++) {
    const o = player.board[i];
    if (!o) continue;
    const lk = net.linksPerCell[i];
    if (o.cardId === 'FJ-048' && lk >= 2 && f.tipo === 'RE') {
      cost -= 1;
      minCost = 0;
    }
    if (o.cardId === 'FJ-073' && lk >= 1 && f.tipo === 'TE') cost -= 1;
    if (o.cardId === 'FJ-090' && lk >= 2) cost -= 1;
    if (o.cardId === 'FJ-093' && lk >= 1 && (f.tipo === 'TE' || f.tipo === 'RE')) {
      cost -= 1;
      minCost = 0;
    }
    if (o.cardId === 'FJ-095' && lk >= 1 && f.tipo === 'ES') {
      cost -= 1;
      minCost = 0;
    }
    if (o.cardId === 'FJ-104' && lk >= 1 && !player.flags.firstCard) {
      cost -= 2;
      minCost = 0;
    }
    if (o.src === 'trofeo' && lk >= 1) {
      if (o.cardId === 'BE-07' && f.tipo === 'EQ' && !player.flags.firstEq) cost -= 1;
      if (o.cardId === 'BE-11' && f.tipo === 'RE' && !player.flags.firstRe) {
        cost -= 1;
        minCost = 0;
      }
      if (o.cardId === 'BE-35' && net.resonance[i]) {
        cost -= 1;
        minCost = 0;
      }
    }
  }

  if (player.flags.nextEsEqDiscount > 0 && (f.tipo === 'ES' || f.tipo === 'EQ')) {
    cost -= player.flags.nextEsEqDiscount;
  }
  if (player.flags.costMinus > 0) {
    cost -= player.flags.costMinus;
    minCost = 0;
  }
  if (useRevenant && player.classId === 'CL-09' && !player.flags.revenantUsed && player.graveyard.length >= 2) {
    cost -= 1;
    minCost = 0;
  }

  cost = Math.max(minCost, cost);

  // Reforjar (+1 extra sacrifice, free for Herrero Enano CL-04)
  if (isReforge && player.classId !== 'CL-04') {
    cost += 1;
  }
  return Math.max(0, cost);
}

export function getHandLimit(player: PlayerState, netIn?: NetworkInfo): number {
  const net = netIn ?? computeNetwork(player.board);
  let limit = 8;
  for (let i = 0; i < player.board.length; i++) {
    const o = player.board[i];
    if (!o) continue;
    if (o.cardId === 'FJ-083' && net.linksPerCell[i] >= 2) limit = Math.max(limit, 9);
    if (o.src === 'trofeo' && o.cardId === 'BE-35' && net.resonance[i]) limit = Math.max(limit, 10);
    if (o.cardId === 'FJ-104' && net.resonance[i]) limit = Math.max(limit, 14);
  }
  return limit;
}

export function getValidAttackTargets(state: GameState, attacker: PlayerState, cell: number): TargetRef[] {
  const stats = getEffectiveStats(state, attacker, cell);
  if (!stats.canAttack || !stats.tipoAtk) return [];

  const targets: TargetRef[] = [];
  if (state.beast) targets.push({ kind: 'beast' });

  for (const rival of state.players) {
    if (rival.id === attacker.id || !rival.alive) continue;
    const rNet = computeNetwork(rival.board);
    const valquiriaImmune = rival.classId === 'CL-01' && rival.board[12] !== null && rNet.connected[12];
    const c3Guards = [2, 7, 12].filter((idx) => rival.board[idx] !== null);
    const effPerf = valquiriaImmune ? 0 : stats.perforacion;

    for (let col = 0; col < COLS; col++) {
      // Find occupied cells in this column from vanguard (row 0) to rearguard (row 3)
      const colCells = [0, 1, 2, 3].map((r) => r * COLS + col).filter((idx) => rival.board[idx] !== null);
      if (!colCells.length) continue;

      if (stats.tipoAtk === 'Fisico') {
        // Physical hits the front-most card in each column
        const front = colCells[0];
        if (front === CORE_CELL) {
          // Core only if no C3 guards (or perforated)
          if (c3Guards.length <= effPerf) targets.push({ kind: 'card', player: rival.id, cell: CORE_CELL });
        } else {
          targets.push({ kind: 'card', player: rival.id, cell: front });
        }
      } else {
        // Distancia & Magico can target non-core cards in any row; Core respects C3 guards minus Perforación
        for (const idx of colCells) {
          if (idx === CORE_CELL) {
            if (c3Guards.length <= effPerf) targets.push({ kind: 'card', player: rival.id, cell: CORE_CELL });
          } else {
            targets.push({ kind: 'card', player: rival.id, cell: idx });
          }
        }
      }
    }
  }
  return targets;
}

