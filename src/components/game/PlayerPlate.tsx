import React from 'react';
import { asset, getClass } from '../../data/db';
import { CORE_CELL, type GameState, type PlayerState } from '../../engine/types';

interface PlayerPlateProps {
  state: GameState;
  player: PlayerState;
  dense?: boolean;
  isMe?: boolean;
  onClick?: () => void;
}

/** Placa compacta de jugador: avatar de Clase, nombre, vida del Núcleo, mano, trofeos. */
export const PlayerPlate: React.FC<PlayerPlateProps> = ({ state, player, dense = false, isMe = false, onClick }) => {
  const cls = getClass(player.classId);
  const core = player.board[CORE_CELL];
  const hp = core ? Math.max(0, cls.vid - core.fichas) : 0;
  const avatar = asset(cls.arte);
  const active = state.active === player.id;
  const hand = player.handCount ?? player.hand.length;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex max-w-full items-center gap-1 rounded-full border py-0.5 pl-0.5 pr-2 text-left transition ${
        !player.alive
          ? 'border-slate-800 bg-slate-950/60 opacity-50'
          : active
            ? 'border-amber-400/80 bg-amber-950/60 shadow-[0_0_14px_rgba(245,158,11,0.4)]'
            : isMe
              ? 'border-sky-400/50 bg-slate-900/85'
              : 'border-slate-600/60 bg-slate-900/85 hover:border-rose-400/60'
      }`}
    >
      <span
        className={`relative shrink-0 overflow-hidden rounded-full border border-slate-500/60 bg-slate-800 ${
          dense ? 'h-5 w-5' : 'h-7 w-7'
        }`}
      >
        {avatar && <img src={avatar} alt="" className="h-full w-full object-cover object-top" draggable={false} />}
      </span>
      <span className="min-w-0 leading-tight">
        <span className={`flex items-center gap-1 font-bold text-white ${dense ? 'text-[9px]' : 'text-[11px]'}`}>
          <span className={`truncate ${dense ? 'max-w-[44px]' : 'max-w-[96px]'}`}>{player.name}</span>
          {state.horn === player.id && <span title="Portador del Cuerno">📯</span>}
          <span className="text-[8px]">
            {player.conn === 'bot' ? '🤖' : player.conn === 'offline' ? '🔴' : '🟢'}
          </span>
        </span>
        <span className={`flex items-center gap-1.5 font-semibold ${dense ? 'text-[8px]' : 'text-[10px]'}`}>
          <span className="text-rose-300">❤{hp}</span>
          <span className="text-slate-300">🃏{hand}</span>
          {!dense && <span className="text-amber-300">🏆{player.trophies}</span>}
          {!dense && <span className="text-slate-400">🪦{player.graveyard.length}</span>}
        </span>
      </span>
    </button>
  );
};

