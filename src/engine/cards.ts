import cardsJson from '../data/cards.json' with { type: 'json' };
import type { CardDB, ClassCard, PactCard, ForgeCard, BeastCard, AnyCard } from './cardTypes.js';

export const DB = cardsJson as unknown as CardDB;

const byId = new Map<string, AnyCard>();
for (const c of [...DB.clases, ...DB.pactos, ...DB.forja, ...DB.bestias] as AnyCard[]) byId.set(c.id, c);

export function getCard(id: string): AnyCard | undefined {
  return byId.get(id);
}
export const getClass = (id: string) => byId.get(id) as ClassCard;
export const getPact = (id: string) => byId.get(id) as PactCard;
export const getForge = (id: string) => byId.get(id) as ForgeCard;
export const getBeast = (id: string) => byId.get(id) as BeastCard;

