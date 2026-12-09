import React, { useState } from 'react';
import { DB } from '../data/db';
import { useGameStore } from '../store/gameStore';

interface OnlineLobbyProps {
  initialRoomCode?: string;
  onBack: () => void;
}

export default function OnlineLobby({ initialRoomCode = '', onBack }: OnlineLobbyProps) {
  const {
    lobby,
    meId,
    onlineConnected,
    createRoom,
    joinRoom,
    lobbyPick,
    lobbyAddBot,
    lobbyRemoveSeat,
    lobbySettings,
    lobbyStart,
    leaveGame,
  } = useGameStore();

  const [name, setName] = useState('Guerrero');
  const [code, setCode] = useState(initialRoomCode.toUpperCase());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCreate = async () => {
    setBusy(true);
    setError(null);
    const res = await createRoom(name);
    setBusy(false);
    if (!res.ok) setError(res.error || 'Error al crear sala');
  };

  const handleJoin = async () => {
    if (!code.trim()) {
      setError('Ingresa el código de 4 letras.');
      return;
    }
    setBusy(true);
    setError(null);
    const res = await joinRoom(code, name);
    setBusy(false);
    if (!res.ok) setError(res.error || 'Error al unirte a la sala');
  };

  const copyInvite = () => {
    if (!lobby) return;
    const url = `${window.location.origin}/?room=${lobby.code}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // Not yet in a room: show Create / Join screen
  if (!lobby) {
    return (
      <div className="min-h-screen p-4 max-w-md mx-auto flex flex-col justify-center space-y-5">
        <button onClick={onBack} className="btn-ghost self-start text-sm px-3 py-1.5">
          ← Volver
        </button>

        <div className="panel p-6 space-y-4">
          <div className="text-center">
            <h1 className="font-epic text-2xl font-bold text-white">Multijugador en Línea</h1>
            <p className="text-xs text-slate-400 mt-1">
              Salas en tiempo real hasta 4 jugadores con manos ocultas y reconexión automática.
            </p>
          </div>

          <div>
            <label className="text-xs text-slate-400 font-semibold">Tu Apodo</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={18}
              className="mt-1 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
              placeholder="Ej. Björn"
            />
          </div>

          <button disabled={busy} onClick={handleCreate} className="btn-gold w-full py-3 text-sm">
            ✨ Crear Nueva Sala
          </button>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <div className="flex-1 h-px bg-slate-800" />
            <span>o únete con código</span>
            <div className="flex-1 h-px bg-slate-800" />
          </div>

          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))}
              placeholder="ODIN"
              className="w-32 text-center font-epic tracking-widest uppercase rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-base font-bold text-sky-300 focus:border-sky-400 focus:outline-none"
            />
            <button disabled={busy} onClick={handleJoin} className="btn-primary flex-1 py-2.5 text-sm">
              Unirse a Sala
            </button>
          </div>

          {error && (
            <div className="rounded-lg bg-rose-950/60 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Inside Lobby
  const isHost = lobby.hostId === meId;
  const takenClasses = new Set(lobby.seats.map((s) => s.classId).filter(Boolean));
  const takenPacts = new Set(lobby.seats.map((s) => s.pactId).filter(Boolean));

  return (
    <div className="min-h-screen p-4 max-w-3xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={() => {
            leaveGame();
            onBack();
          }}
          className="btn-ghost text-xs px-3 py-1.5"
        >
          ← Salir de Sala
        </button>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">Código:</span>
          <span className="font-epic text-2xl font-bold tracking-widest text-amber-300 bg-slate-900 border border-amber-400/40 rounded-xl px-3 py-1">
            {lobby.code}
          </span>
          <button onClick={copyInvite} className="btn-primary text-xs px-3 py-2">
            {copied ? '✓ Copiado!' : '📋 Copiar Enlace'}
          </button>
        </div>

        <span className="text-xs text-slate-400">
          {onlineConnected ? '🟢 Conectado' : '🔴 Reconectando...'}
        </span>
      </div>

      {/* Seats */}
      <div className="space-y-2.5">
        {lobby.seats.map((s) => {
          const isMe = s.id === meId;
          return (
            <div
              key={s.id}
              className={`panel p-4 space-y-3 ${isMe ? 'border-sky-400/60 bg-sky-950/20' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span>{s.isBot ? '🤖' : s.connected ? '🟢' : '🔴'}</span>
                  <span className="font-bold text-white">{s.name}</span>
                  {s.id === lobby.hostId && (
                    <span className="rounded bg-amber-500/20 text-amber-300 border border-amber-400/40 px-1.5 py-0.5 text-[10px] font-bold">
                      HOST
                    </span>
                  )}
                  {isMe && <span className="text-[11px] text-sky-400">(Tú)</span>}
                </div>

                <div className="flex items-center gap-2">
                  {isMe && !isHost && (
                    <button
                      onClick={() => lobbyPick({ ready: !s.ready })}
                      className={`rounded-lg px-3 py-1 text-xs font-bold ${
                        s.ready ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {s.ready ? '✓ Listo' : 'Marcar Listo'}
                    </button>
                  )}
                  {isHost && s.id !== lobby.hostId && (
                    <button
                      onClick={() => lobbyRemoveSeat(s.id)}
                      className="text-xs text-rose-400 hover:text-rose-300 px-2 py-1"
                    >
                      Quitar ✕
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] uppercase text-slate-400 font-semibold">Clase</label>
                  <select
                    disabled={!isMe}
                    value={s.classId ?? ''}
                    onChange={(e) => lobbyPick({ classId: e.target.value || null })}
                    className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-slate-100 disabled:opacity-70"
                  >
                    <option value="">🎲 Aleatoria</option>
                    {DB.clases.map((c) => {
                      const used = takenClasses.has(c.id) && s.classId !== c.id;
                      return (
                        <option key={c.id} value={c.id} disabled={used}>
                          {c.nombre} ({c.reino}) {used ? '— Tomada' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] uppercase text-slate-400 font-semibold">Pacto Divino</label>
                  <select
                    disabled={!isMe}
                    value={s.pactId ?? ''}
                    onChange={(e) => lobbyPick({ pactId: e.target.value || null })}
                    className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-slate-100 disabled:opacity-70"
                  >
                    <option value="">🎲 Aleatorio</option>
                    {DB.pactos.map((p) => {
                      const used = takenPacts.has(p.id) && s.pactId !== p.id;
                      return (
                        <option key={p.id} value={p.id} disabled={used}>
                          {p.nombre} — {p.titulo} {used ? '(Tomado)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Host controls */}
      <div className="panel p-4 flex flex-wrap items-center justify-between gap-3">
        {isHost ? (
          <>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
              {lobby.seats.length < 4 && (
                <button onClick={lobbyAddBot} className="btn-ghost text-xs py-1.5 px-3">
                  + Añadir Bot IA
                </button>
              )}
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lobby.randomOrder}
                  onChange={(e) => lobbySettings({ randomOrder: e.target.checked })}
                />
                Orden al azar
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lobby.arbiterAll}
                  onChange={(e) => lobbySettings({ arbiterAll: e.target.checked })}
                />
                Árbitro para todos
              </label>
            </div>
            <button
              onClick={async () => {
                const res = await lobbyStart();
                if (!res.ok && res.error) setError(res.error);
              }}
              className="btn-gold px-7 py-2.5 text-sm"
            >
              ⚔️ Iniciar Partida ({lobby.seats.length}/4)
            </button>
          </>
        ) : (
          <div className="w-full text-center text-xs text-slate-400">
            Esperando a que el Host inicie la partida...
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-rose-950/60 border border-rose-500/40 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}
    </div>
  );
}

