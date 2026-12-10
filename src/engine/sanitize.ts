import type { GameState, PlayerId } from './types.js';

/**
 * Genera una vista sanitizada del estado para un jugador específico (anti-trampa en línea):
 * - El jugador recibe sus propias cartas en mano completas.
 * - De los rivales solo recibe `handCount` (y `hand: []`).
 * - El contenido del mazo de robo se oculta (`deck: []`, `deckCount`).
 * - Tableros 4×5, Pactos, Cementerios, Bestia activa y Log son públicos.
 */
export function sanitizeStateForPlayer(state: GameState, viewerId: PlayerId | null): GameState {
  return {
    ...state,
    deck: [],
    deckCount: state.deck.length,
    beastDecks: { 1: [], 2: [], 3: [] },
    beastDeckCounts: {
      1: state.beastDecks[1].length,
      2: state.beastDecks[2].length,
      3: state.beastDecks[3].length,
    },
    players: state.players.map((p) => {
      if (p.id === viewerId) {
        return { ...p, handCount: p.hand.length };
      }
      return {
        ...p,
        hand: [],
        handCount: p.hand.length,
      };
    }),
  };
}

