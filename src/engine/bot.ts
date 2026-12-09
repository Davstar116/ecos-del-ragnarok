import { getBeast, getForge } from './cards.js';
import { getEffectiveCost, getEffectiveStats, getValidAttackTargets, previewPlacement } from './grid.js';
import { CORE_CELL, COLS, ROWS, colOf, rowOf, type Action, type GameState, type TargetRef } from './types.js';

function uidCardId(uid: string): string {
  return uid.split('#')[0];
}

/**
 * IA táctica determinista para bots:
 * - Resuelve pendientes (elige mejor casilla para Trofeo o mejor objetivo).
 * - En Main: juega cartas buscando enlaces, Resonancia Total (✦) y cobertura en C3.
 * - En Combat: ataca con cartas listas priorizando rematar Bestias o presionar C3/Núcleo rival.
 */
export function decideBotAction(state: GameState): { actorId: string; action: Action } | null {
  if (state.phase === 'over') return null;

  // 1. Pending choice belongs to a bot
  if (state.pending) {
    const p = state.players.find((x) => x.id === state.pending!.playerId);
    if (!p || !p.isBot) return null;

    if (state.pending.purpose === 'trophy') {
      const cardId = String(state.pending.data?.cardId ?? '');
      let bestIdx = 0;
      let bestScore = -1;
      state.pending.options.forEach((opt, i) => {
        if (opt.cell === undefined) return;
        const prev = previewPlacement(p.board, cardId, opt.cell, 'trofeo');
        const score = (prev.resonance ? 20 : 0) + prev.links * 5 + (prev.connected ? 6 : 0) + (colOf(opt.cell) === 2 ? 3 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      });
      return { actorId: p.id, action: { type: 'CHOOSE', index: bestIdx } };
    }

    // Prefer non-skip option
    const nonSkip = state.pending.options.findIndex((o) => !o.skip);
    return { actorId: p.id, action: { type: 'CHOOSE', index: nonSkip >= 0 ? nonSkip : 0 } };
  }

  const p = state.players.find((x) => x.id === state.active);
  if (!p || !p.isBot || !p.alive) return null;

  // 2. Main phase: try to play a high-value card
  if (state.phase === 'main') {
    // Freya heal if core has >= 2 fichas and hand >= 4
    if (p.pactId === 'PD-04' && !p.flags.pactUsed && (p.board[CORE_CELL]?.fichas ?? 0) >= 2 && p.hand.length >= 4) {
      return {
        actorId: p.id,
        action: { type: 'PACT_ABILITY', discards: p.hand.slice(0, 2), mode: 'core' },
      };
    }

    let bestMove: { uid: string; cell?: number; cost: number; score: number } | null = null;

    for (const uid of p.hand) {
      const f = getForge(uidCardId(uid));
      const cost = getEffectiveCost(state, p, f.id, false);
      if (p.hand.length - 1 < cost) continue;
      // Avoid sacrificing everything for a weak card
      if (cost >= 4 && p.hand.length < 6) continue;

      if (f.tipo === 'RE') {
        const score = 6 + f.coste * 1.5;
        if (!bestMove || score > bestMove.score) {
          bestMove = { uid, cost, score };
        }
        continue;
      }

      // Evaluate empty cells
      for (let cell = 0; cell < ROWS * COLS; cell++) {
        if (p.board[cell] !== null || cell === CORE_CELL) continue;
        const prev = previewPlacement(p.board, f.id, cell, 'forja');
        let score = (f.atk ?? 0) * 2 + (f.dur ?? 0) + (f.vid ?? 0);
        score += prev.links * 5;
        if (prev.resonance) score += 16;
        if (prev.connected) score += 7;
        if (colOf(cell) === 2) score += 4; // protect C3
        if (f.tipo === 'ES' && rowOf(cell) === 0) score += 4;
        if (cell === 12) score += 5; // (F3, C3) direct link to Core
        score -= cost * 1.4;

        if (!bestMove || score > bestMove.score) {
          bestMove = { uid, cell, cost, score };
        }
      }
    }

    if (bestMove && bestMove.score >= 5) {
      // Pick lowest-value cards as sacrifices (never the card itself)
      const sacCandidates = p.hand
        .filter((u) => u !== bestMove!.uid)
        .sort((a, b) => getForge(uidCardId(a)).coste - getForge(uidCardId(b)).coste);
      const sacrifices = sacCandidates.slice(0, bestMove.cost);
      return {
        actorId: p.id,
        action: { type: 'PLAY_CARD', uid: bestMove.uid, cell: bestMove.cell, sacrifices },
      };
    }

    return { actorId: p.id, action: { type: 'NEXT_PHASE' } };
  }

  // 3. Combat phase: attack with ready cards
  if (state.phase === 'combat') {
    for (let cell = 0; cell < ROWS * COLS; cell++) {
      const inst = p.board[cell];
      if (!inst) continue;
      const stats = getEffectiveStats(state, p, cell);
      if (!stats.canAttack) continue;
      const targets = getValidAttackTargets(state, p, cell);
      if (!targets.length) continue;

      let bestTarget: TargetRef = targets[0];
      let bestScore = -999;
      for (const t of targets) {
        let sc = 0;
        if (t.kind === 'beast' && state.beast) {
          const b = getBeast(state.beast.cardId);
          const effVid = b.vid + state.beast.vidBonus;
          sc = 12 + (state.beast.fichas / effVid) * 15 + (stats.atk >= b.dur ? 8 : 0);
          if (p.pactId === 'PD-06') sc += 10;
        } else if (t.kind === 'card') {
          const rival = state.players.find((x) => x.id === t.player);
          const ti = rival?.board[t.cell];
          if (rival && ti) {
            const ts = getEffectiveStats(state, rival, t.cell);
            sc = t.cell === CORE_CELL ? 28 : colOf(t.cell) === 2 ? 16 : 10;
            if (stats.atk >= ts.dur) sc += 8;
            if (ti.fichas + 1 >= ts.vid && stats.atk >= ts.dur) sc += 14;
          }
        }
        if (sc > bestScore) {
          bestScore = sc;
          bestTarget = t;
        }
      }

      return { actorId: p.id, action: { type: 'ATTACK', cell, target: bestTarget } };
    }

    return { actorId: p.id, action: { type: 'END_TURN' } };
  }

  return null;
}

