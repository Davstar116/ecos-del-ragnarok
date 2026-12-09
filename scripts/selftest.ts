import { createGame, dispatchAction } from '../src/engine/game.js';
import { decideBotAction } from '../src/engine/bot.js';
import { sanitizeStateForPlayer } from '../src/engine/sanitize.js';

let state = createGame({
  seed: 4242,
  seats: [
    { id: 'p1', name: 'FreyaBot', isBot: true },
    { id: 'p2', name: 'ThorBot', isBot: true },
    { id: 'p3', name: 'LokiBot', isBot: true },
    { id: 'p4', name: 'OdinBot', isBot: true },
  ],
});

// Verify sanitize hides rival hands
const view1 = sanitizeStateForPlayer(state, 'p1');
if (view1.players[0].hand.length === 0 || view1.players[1].hand.length !== 0 || (view1.players[1].handCount ?? 0) === 0) {
  throw new Error('Sanitize check failed!');
}

let steps = 0;
while (state.phase !== 'over' && steps < 400) {
  const move = decideBotAction(state);
  if (!move) break;
  const res = dispatchAction(state, move.actorId, move.action);
  if (!res.ok) {
    throw new Error(`Bot move failed at step ${steps}: ${res.error} (${JSON.stringify(move)})`);
  }
  state = res.state;
  steps++;
}

console.log(`✔ Simulación 4 Bots OK (${steps} acciones, Ronda ${state.round}, fase=${state.phase}, ganador=${state.winner ?? 'en curso'})`);
console.log(`  Bestias derrotadas: T1=${state.kills[1]} T2=${state.kills[2]} T3=${state.kills[3]} · Log=${state.log.length}`);

