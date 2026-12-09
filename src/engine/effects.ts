import type { AtkType } from './cardTypes.js';
import type { Op } from './types.js';

/**
 * Extrae una secuencia de operaciones jugables desde el texto oficial de una carta
 * (Despliegue ◯, Relámpago RE, o Trofeo ◯). El panel de Árbitro Rápido cubre cualquier
 * interacción ultra específica de Legendarias/Absolutas sin bloquear la partida.
 */
export function parseDeployOps(text: string, isRelampago = false): Op[] {
  if (!text) return [];
  let section = text;
  if (!isRelampago) {
    const m = text.match(/◯:\*\*?\s*([\s\S]*?)(?=\*\*◈|\*\*✦|$)/);
    if (!m) return [];
    section = m[1];
  }

  const ops: Op[] = [];

  // 1. Robo de cartas
  const drawM = section.match(/roba(?:r)?\s+\*\*?(\d+)\s+cartas?/i);
  if (drawM) ops.push({ op: 'draw', n: Number(drawM[1]) });

  // 2. Curación de fichas
  const healCore = section.match(/quita(?:r)?\s+\*\*?(\d+|TODAS)\*\*?\s+fichas?(?:\s+de\s+daño)?\s+(?:de|a)\s+tu\s+Núcleo/i);
  if (healCore) {
    ops.push({ op: 'heal', n: healCore[1].toUpperCase() === 'TODAS' ? 99 : Number(healCore[1]), scope: 'core' });
  } else {
    const healAny = section.match(/quita(?:r)?\s+\*\*?(\d+)\*\*?\s+fichas?/i);
    if (healAny) ops.push({ op: 'heal', n: Number(healAny[1]), scope: 'ownOrCore' });
  }

  // 3. Daño ofensivo
  const dmgM = section.match(/(\d+)\s+(?:daño\s+)?(Físico|Fisico|Distancia|Mágico|Magico|daño)/i);
  if (dmgM) {
    const n = Number(dmgM[1]);
    const rawT = dmgM[2].toLowerCase();
    const dmgType: AtkType | 'Directo' = rawT.startsWith('f')
      ? 'Fisico'
      : rawT.startsWith('d') && !rawT.startsWith('dañ')
        ? 'Distancia'
        : rawT.startsWith('m')
          ? 'Magico'
          : 'Magico';

    const alsoPoison = /Veneno/i.test(section);
    const alsoExhaust = /agota/i.test(section);

    if (/todas las cartas rivales.*Fila 1|toda la \*\*?Fila 1/i.test(section)) {
      ops.push({ op: 'damage', n, dmgType, scope: 'rowRival', row: 0, alsoPoison, alsoExhaust });
    } else if (/todas las cartas rivales/i.test(section)) {
      ops.push({ op: 'damage', n, dmgType, scope: 'allRival', alsoPoison, alsoExhaust });
    } else if (/Bestia actual/i.test(section) && !/Vanguardia|rival|objetivo/i.test(section)) {
      ops.push({ op: 'damage', n, dmgType, scope: 'beast', alsoPoison, alsoExhaust });
    } else if (/Vanguardia/i.test(section)) {
      ops.push({ op: 'damage', n, dmgType, scope: /Bestia/i.test(section) ? 'vanguardOrBeast' : 'vanguard', alsoPoison, alsoExhaust });
    } else {
      const countM = section.match(/(\d+)\s+objetivos?\s+(?:rivales\s+)?distintos?/i);
      ops.push({
        op: 'damage',
        n,
        dmgType,
        scope: 'rivalOrBeast',
        count: countM ? Number(countM[1]) : 1,
        alsoPoison,
        alsoExhaust,
      });
    }
  } else if (/Veneno/i.test(section)) {
    const cnt = /TODAS/i.test(section) ? 99 : /2\s+(?:cartas|objetivos)/i.test(section) ? 2 : 1;
    ops.push({ op: 'poison', n: 1, scope: cnt === 99 ? 'allRival' : 'rivalOrBeast', count: cnt });
  }

  // 4. Agotar / Encadenar
  if (/encadena/i.test(section)) {
    ops.push({ op: 'chain', n: 1, scope: 'rival' });
  } else if (/agota\s+\*\*?(\d+|toda)/i.test(section) && !ops.some((o) => o.alsoExhaust)) {
    const m = section.match(/agota\s+\*\*?(\d+|toda)/i)!;
    if (m[1].toLowerCase() === 'toda') ops.push({ op: 'exhaust', n: 1, scope: 'rowRival', row: 0 });
    else ops.push({ op: 'exhaust', n: Number(m[1]), scope: 'rival', count: Number(m[1]) });
  }

  // 5. Enderezar
  if (/todas tus cartas.*enderezan|endereza toda tu red/i.test(section)) {
    ops.push({ op: 'readyAll', n: 1 });
  } else if (/endereza/i.test(section)) {
    ops.push({ op: 'ready', n: 1, scope: 'own' });
  }

  // 6. Buff de DUR o ATK
  const selfDur = section.match(/gana\s+\*\*?\+(\d+)\s+DUR/i);
  if (selfDur && !/Fila 1|Núcleo|carta/i.test(section.slice(0, selfDur.index ?? 0))) {
    ops.push({ op: 'selfDur', n: Number(selfDur[1]) });
  } else if (/Fila 1.*gana\s+\*\*?\+(\d+)\s+DUR/i.test(section)) {
    const m = section.match(/Fila 1.*gana\s+\*\*?\+(\d+)\s+DUR/i)!;
    ops.push({ op: 'rowDur', n: Number(m[1]), row: 0 });
  }

  const buffAtk = section.match(/gana\s+\*\*?\+(\d+)\s+daño/i);
  if (buffAtk) {
    ops.push({ op: 'buffAtk', n: Number(buffAtk[1]), scope: 'own', temp: true });
  }
  const boostStrike = section.match(/Suma\s+\*\*?\+(\d+)\s+daño/i);
  if (boostStrike) {
    ops.push({ op: 'buffAtk', n: Number(boostStrike[1]), scope: 'own', temp: true });
  }

  // 7. Reactivar Despliegue (Eco)
  if (/reactiva el \*\*?Despliegue/i.test(section)) {
    ops.push({ op: 'eco', n: 1, scope: 'ownAdj' });
  }

  // 8. Destrucción directa
  if (/destruye directamente \*\*?1 carta rival/i.test(section) || /destruye \*\*?1 carta rival/i.test(section)) {
    ops.push({ op: 'destroy', n: 1, scope: 'rival' });
  }

  // 9. Recuperar del cementerio
  if (/recupera \*\*?(\d+)/i.test(section)) {
    const m = section.match(/recupera \*\*?(\d+)/i)!;
    ops.push({ op: 'recover', n: Number(m[1]) });
  }

  // 10. Rivales descartan
  if (/cada rival descarta \*\*?(\d+)/i.test(section)) {
    const m = section.match(/cada rival descarta \*\*?(\d+)/i)!;
    ops.push({ op: 'discardRandomRivals', n: Number(m[1]) });
  }

  return ops;
}

