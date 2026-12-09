import React from 'react';
import { motion } from 'framer-motion';
import type { PendingChoice } from '../../engine/types';

interface PendingModalProps {
  pending: PendingChoice;
  isMine: boolean;
  playerName: string;
  onChoose: (index: number) => void;
}

export const PendingModal: React.FC<PendingModalProps> = ({
  pending,
  isMine,
  playerName,
  onChoose,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <motion.div
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="panel p-5 max-w-md w-full space-y-4 shadow-2xl border-sky-400/40"
      >
        <div>
          <div className="text-[11px] uppercase tracking-wider text-amber-400 font-bold">
            Elección Requerida · {playerName}
          </div>
          <h3 className="font-epic text-lg font-bold text-white mt-0.5">{pending.title}</h3>
          {pending.text && <p className="text-xs text-slate-300 mt-1">{pending.text}</p>}
        </div>

        {!isMine ? (
          <div className="py-4 text-center text-sm text-slate-400">
            Esperando a que <strong className="text-sky-300">{playerName}</strong> tome su decisión...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[50vh] overflow-y-auto pr-1">
            {pending.options.map((opt, idx) => (
              <button
                key={idx}
                onClick={() => onChoose(idx)}
                className={`rounded-xl px-3 py-2 text-xs font-semibold text-left transition border ${
                  opt.skip
                    ? 'bg-slate-900/70 border-slate-700 text-slate-400 hover:bg-slate-800'
                    : 'bg-sky-500/15 border-sky-400/40 text-sky-100 hover:bg-sky-500/30'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </motion.div>
    </div>
  );
};

