// Tipos del motor de juego — puros y serializables (compartidos por cliente y servidor)
import type { AtkType, Rune } from './cardTypes.js';

export type PlayerId = string;
export type Phase = 'main' | 'combat' | 'over';

export const ROWS = 4;
export const COLS = 5;
export const CORE_CELL = 17; // (Fila 4, Columna 3) → r=3, c=2
export const cellOf = (r: number, c: number) => r * COLS + c;
export const rowOf = (cell: number) => Math.floor(cell / COLS);
export const colOf = (cell: number) => cell % COLS;
export const cellName = (cell: number) => `F${rowOf(cell) + 1}·C${colOf(cell) + 1}`;

export interface CardInst {
  uid: string; // "FJ-001#2" | "CL-01#core" | "BE-03#t1"
  cardId: string;
  src: 'forja' | 'clase' | 'trofeo';
  exhausted: boolean;
  chained: boolean;
  fichas: number;
  poison: number;
  turnDmg: number;
  turnFichas: number;
  durPerm: number;
  atkPerm: number;
  durTemp: number; // hasta el próximo turno del dueño
  atkTemp: number;
  atkTurn: number; // solo este turno
  resguardoTemp: number;
  ecoUsed: number;
  attacksUsed: number;
  extraAttacks: number;
  enteredTurn: number;
  fromHel?: boolean;
  hitBy?: { player: PlayerId; cell: number } | null; // último atacante (Revenant)
}

export interface TurnFlags {
  firstEq: boolean;
  firstEs: boolean;
  firstTe: boolean;
  firstRe: boolean;
  firstCard: boolean;
  reCount: number;
  blueLinkDraw: boolean;
  classUsed: boolean;
  pactUsed: boolean;
  revenantUsed: boolean;
  odinRes: boolean;
  nextAttackBonus: number;
  turnBonus: number; // Sombra: +1 daño por Relámpago (se consume en el siguiente ataque)
  surtrDmg: number;
  berserkerUid: string | null;
  coloArrollar: boolean;
  jormUsed: boolean;
  helUsed: boolean;
  bragiUsed: boolean;
  nextEsEqDiscount: number;
  freyrActive: boolean;
  deployBonus: number; // +N al siguiente despliegue ofensivo
  costMinus: number; // descuento global este turno (Corazón del Ragnarök)
}

export interface PlayerState {
  id: PlayerId;
  name: string;
  isBot: boolean;
  classId: string;
  pactId: string;
  alive: boolean;
  hand: string[];
  handCount?: number; // solo en vistas sanitizadas
  board: (CardInst | null)[];
  graveyard: string[];
  exile: string[];
  trophies: number;
  flags: TurnFlags;
  roundFlags: { revenant: boolean; pact: boolean; baldr: boolean };
  freyrNext: boolean;
  dmgDealtRound: number;
  dmgToBeastRound: number;
  playedRound: number;
  lastPlayedCell: number | null;
  conn?: 'online' | 'away' | 'offline' | 'bot';
}

export interface BeastState {
  uid: string;
  cardId: string;
  fichas: number;
  turnDmg: number;
  turnFichas: number;
  poison: number;
  durTemp: number;
  vidBonus: number;
  fichasThisRound: number;
}

export type TargetRef = { kind: 'card'; player: PlayerId; cell: number } | { kind: 'beast' };

export interface Op {
  op:
    | 'damage'
    | 'draw'
    | 'heal'
    | 'exhaust'
    | 'chain'
    | 'poison'
    | 'ready'
    | 'eco'
    | 'buffAtk'
    | 'selfDur'
    | 'rowDur'
    | 'recover'
    | 'swap'
    | 'destroy'
    | 'readyAll'
    | 'discardRandomRivals';
  n: number;
  dmgType?: AtkType | 'Directo';
  scope?:
    | 'rival'
    | 'beast'
    | 'rivalOrBeast'
    | 'vanguard'
    | 'vanguardOrBeast'
    | 'rowRival'
    | 'allRival'
    | 'columnRival'
    | 'own'
    | 'ownAdj'
    | 'core'
    | 'ownOrCore'
    | 'self'
    | 'any';
  row?: number;
  count?: number; // nº de objetivos
  alsoPoison?: boolean;
  alsoExhaust?: boolean;
  temp?: boolean;
  label?: string;
}

export interface PendingOption {
  label: string;
  target?: TargetRef;
  cell?: number;
  value?: string;
  skip?: boolean;
}

export interface PendingCtx {
  player: PlayerId;
  sourceCell: number | null;
  sourceName: string;
  isDeploy: boolean;
  bonus: number;
  ops: Op[];
  hitCount?: number; // objetivos ya elegidos del op actual
  chosen?: string[];
}

export interface PendingChoice {
  id: number;
  playerId: PlayerId;
  kind: 'target' | 'cell' | 'choice';
  title: string;
  text?: string;
  options: PendingOption[];
  purpose: 'op' | 'trophy' | 'odin' | 'loki' | 'surtr' | 'hijoSurtr' | 'eco' | 'info';
  ctx?: PendingCtx;
  data?: Record<string, unknown>;
}

export interface LogEntry {
  id: number;
  round: number;
  kind: 'auto' | 'manual' | 'combat' | 'system' | 'beast';
  text: string;
}

export interface FxEvent {
  id: number;
  type: 'deploy' | 'attack' | 'damage' | 'destroy' | 'resonance' | 'beastDefeated' | 'cataclysm' | 'draw' | 'turn' | 'heal' | 'link' | 'eliminated' | 'victory' | 'beastReveal';
  player?: PlayerId;
  cell?: number;
  target?: TargetRef;
  from?: { player: PlayerId; cell: number };
  amount?: number;
  dmgType?: string;
  text?: string;
}

export interface GameSettings {
  arbiterAll: boolean;
  online: boolean;
  hostId: PlayerId | null;
}

export interface GameState {
  id: string;
  rev: number;
  rng: number;
  players: PlayerState[];
  order: PlayerId[];
  active: PlayerId;
  horn: PlayerId;
  roundQueue: PlayerId[];
  round: number;
  turnCount: number;
  phase: Phase;
  deck: string[];
  deckCount?: number;
  beastDecks: { 1: string[]; 2: string[]; 3: string[] };
  beastDeckCounts?: { 1: number; 2: number; 3: number };
  beast: BeastState | null;
  beastGrave: string[];
  kills: { 1: number; 2: number; 3: number };
  tier: 1 | 2 | 3;
  pending: PendingChoice | null;
  pendingQueue: PendingChoice[];
  pendingSeq: number;
  log: LogEntry[];
  logSeq: number;
  fx: FxEvent[];
  fxSeq: number;
  winner: PlayerId | null;
  solo: boolean;
  settings: GameSettings;
  lastCataclysm?: { beastId: string; text: string; round: number } | null;
}

export type ArbiterOp =
  | { op: 'ficha'; target: TargetRef; delta: number }
  | { op: 'poison'; target: TargetRef; delta: number }
  | { op: 'exhaust'; player: PlayerId; cell: number }
  | { op: 'move'; player: PlayerId; from: number; to: number }
  | { op: 'destroy'; player: PlayerId; cell: number; to: 'grave' | 'exile' | 'hand' }
  | { op: 'draw'; player: PlayerId; n?: number }
  | { op: 'discard'; player: PlayerId; uid: string }
  | { op: 'recover'; player: PlayerId; uid: string }
  | { op: 'eco'; player: PlayerId; cell: number }
  | { op: 'stat'; player: PlayerId; cell: number; stat: 'dur' | 'atk'; delta: number }
  | { op: 'nextBeast' }
  | { op: 'claimTrophy'; player: PlayerId }
  | { op: 'cataclysm' }
  | { op: 'forceEndTurn' }
  | { op: 'clearPending' }
  | { op: 'reviveCore'; player: PlayerId }
  | { op: 'note'; text: string };

export type Action =
  | { type: 'PLAY_CARD'; uid: string; cell?: number; sacrifices: string[]; fromGraveyard?: boolean; revenant?: boolean }
  | { type: 'ATTACK'; cell: number; target: TargetRef }
  | { type: 'NEXT_PHASE' }
  | { type: 'END_TURN' }
  | { type: 'CHOOSE'; index: number }
  | { type: 'CLASS_ABILITY'; cells: number[] }
  | { type: 'PACT_ABILITY'; discards: string[]; cells?: number[]; mode?: 'core' | 'cards' }
  | { type: 'ARBITER'; arb: ArbiterOp };

export interface DispatchResult {
  ok: boolean;
  error?: string;
  state: GameState;
}

export interface SeatConfig {
  id: PlayerId;
  name: string;
  isBot: boolean;
  classId?: string | null;
  pactId?: string | null;
}

export interface NewGameConfig {
  seats: SeatConfig[];
  seed?: number;
  randomOrder?: boolean;
  online?: boolean;
  hostId?: PlayerId | null;
  arbiterAll?: boolean;
}

export type LinkColor = Rune;
export interface Link {
  a: number;
  b: number;
  color: LinkColor;
  dir: 'h' | 'v';
}

