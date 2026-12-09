// Tipos de datos de cartas (generados desde los CSV por scripts/sync-assets.mjs)
export type Rune = 'R' | 'Az' | 'V' | 'Am' | 'Pr';
export type AtkType = 'Fisico' | 'Distancia' | 'Magico';
export type ForgeType = 'EQ' | 'ES' | 'TE' | 'RE';
export type Rarity = 'Común' | 'Frecuente' | 'Rara' | 'Épica' | 'Legendaria' | 'Absoluta';

export interface Runes {
  up: Rune | null;
  down: Rune | null;
  left: Rune | null;
  right: Rune | null;
}

export interface ClassCard {
  kind: 'clase';
  id: string;
  nombre: string;
  reino: string;
  runaArriba: Rune | null;
  dur: number;
  atk: number;
  tipoAtk: AtkType;
  vid: number;
  notaAtaque: string;
  habilidad: string;
  arte: string | null;
  dy: number;
  zoom: number;
  copias: number;
}

export interface PactCard {
  kind: 'pacto';
  id: string;
  nombre: string;
  titulo: string;
  sinergia: string;
  frecuencia: string;
  efecto: string;
  arte: string | null;
  dy: number;
  zoom: number;
  copias: number;
}

export interface ForgeCard {
  kind: 'forja';
  id: string;
  nombre: string;
  rareza: Rarity;
  colorMarco: string;
  coste: number;
  tipo: ForgeType;
  dur: number | null;
  vid: number | null;
  atk: number | null;
  tipoAtk: AtkType | null;
  runas: Runes;
  sinergia: string;
  efecto: string;
  arte: string | null;
  dy: number;
  zoom: number;
  copias: number;
}

export interface TrophyFace {
  nombre: string;
  tipo: string;
  dur: number;
  vid: number;
  runas: Runes;
  efecto: string;
  arte: string | null;
  dy: number;
  zoom: number;
}

export interface BeastCard {
  kind: 'bestia';
  id: string;
  nivel: string; // Básica | Intermedia | Jefe
  tier: 1 | 2 | 3;
  colorMarco: string;
  nombre: string;
  dur: number;
  vid: number;
  agro: string;
  cataclismo: string;
  arte: string | null;
  dy: number;
  zoom: number;
  trofeo: TrophyFace;
  copias: number;
}

export type AnyCard = ClassCard | PactCard | ForgeCard | BeastCard;

export interface CardDB {
  version: string;
  clases: ClassCard[];
  pactos: PactCard[];
  forja: ForgeCard[];
  bestias: BeastCard[];
}

