import { create } from 'zustand';
import { io, type Socket } from 'socket.io-client';
import { createGame, dispatchAction } from '../engine/game';
import { decideBotAction } from '../engine/bot';
import { sfx } from '../engine/sound';
import type { Action, FxEvent, GameState, NewGameConfig, PlayerId } from '../engine/types';

export interface OnlineLobbySeat {
  id: PlayerId;
  name: string;
  isBot: boolean;
  classId: string | null;
  pactId: string | null;
  ready: boolean;
  connected: boolean;
}

export interface OnlineLobbyState {
  code: string;
  hostId: PlayerId;
  randomOrder: boolean;
  arbiterAll: boolean;
  started: boolean;
  seats: OnlineLobbySeat[];
}

export interface OnlineSession {
  roomCode: string;
  playerId: PlayerId;
  reconnectToken: string;
}

const LOCAL_SAVE_KEY = 'ecos_local_save_v1';
const ONLINE_SESSION_KEY = 'ecos_online_session_v1';

let socket: Socket | null = null;
let botTimer: number | null = null;
let lastLocalFx = 0;

function playFxSounds(fxList: FxEvent[]) {
  for (const ev of fxList) {
    if (ev.type === 'draw') sfx.draw();
    else if (ev.type === 'deploy') sfx.deploy();
    else if (ev.type === 'link') sfx.link();
    else if (ev.type === 'resonance') sfx.resonance();
    else if (ev.type === 'damage') sfx.hit(ev.dmgType);
    else if (ev.type === 'cataclysm') sfx.cataclysm();
    else if (ev.type === 'turn') sfx.turn();
    else if (ev.type === 'victory') sfx.victory();
  }
}

interface GameStore {
  mode: 'none' | 'local' | 'online';
  state: GameState | null;
  meId: PlayerId | null;
  lobby: OnlineLobbyState | null;
  onlineConnected: boolean;
  toast: string | null;
  recentFx: FxEvent[];
  hasSavedLocal: boolean;

  setToast: (msg: string | null) => void;
  startLocalGame: (config: NewGameConfig) => void;
  loadSavedLocal: () => boolean;
  clearSavedLocal: () => void;
  sendAction: (action: Action) => void;
  leaveGame: () => void;

  // Online
  connectSocket: () => Socket;
  createRoom: (name: string) => Promise<{ ok: boolean; error?: string }>;
  joinRoom: (code: string, name: string) => Promise<{ ok: boolean; error?: string }>;
  tryRejoinOnline: () => Promise<boolean>;
  lobbyPick: (payload: { classId?: string | null; pactId?: string | null; name?: string; ready?: boolean }) => void;
  lobbyAddBot: () => void;
  lobbyRemoveSeat: (seatId: string) => void;
  lobbySettings: (payload: { randomOrder?: boolean; arbiterAll?: boolean }) => void;
  lobbyStart: () => Promise<{ ok: boolean; error?: string }>;
}

function readSavedLocal(): GameState | null {
  try {
    const raw = localStorage.getItem(LOCAL_SAVE_KEY);
    return raw ? (JSON.parse(raw) as GameState) : null;
  } catch {
    return null;
  }
}

export const useGameStore = create<GameStore>((set, get) => {
  const scheduleLocalBot = () => {
    if (botTimer !== null) {
      window.clearTimeout(botTimer);
      botTimer = null;
    }
    const { mode, state } = get();
    if (mode !== 'local' || !state || state.phase === 'over') return;
    const move = decideBotAction(state);
    if (!move) return;
    botTimer = window.setTimeout(() => {
      botTimer = null;
      const cur = get().state;
      if (!cur || get().mode !== 'local') return;
      const next = decideBotAction(cur);
      if (!next) return;
      const res = dispatchAction(cur, next.actorId, next.action);
      if (res.ok) {
        const newFx = res.state.fx.filter((f) => f.id > lastLocalFx);
        if (newFx.length) {
          lastLocalFx = newFx[newFx.length - 1].id;
          playFxSounds(newFx);
        }
        try {
          localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(res.state));
        } catch {}
        set({ state: res.state, recentFx: newFx, hasSavedLocal: true });
        scheduleLocalBot();
      }
    }, 650);
  };

  return {
    mode: 'none',
    state: null,
    meId: null,
    lobby: null,
    onlineConnected: false,
    toast: null,
    recentFx: [],
    hasSavedLocal: Boolean(readSavedLocal()),

    setToast: (msg) => set({ toast: msg }),

    startLocalGame: (config) => {
      const st = createGame({ ...config, online: false });
      lastLocalFx = st.fxSeq;
      try {
        localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(st));
      } catch {}
      set({ mode: 'local', state: st, meId: null, lobby: null, hasSavedLocal: true, toast: null });
      scheduleLocalBot();
    },

    loadSavedLocal: () => {
      const saved = readSavedLocal();
      if (!saved) return false;
      lastLocalFx = saved.fxSeq;
      set({ mode: 'local', state: saved, meId: null, lobby: null });
      scheduleLocalBot();
      return true;
    },

    clearSavedLocal: () => {
      localStorage.removeItem(LOCAL_SAVE_KEY);
      set({ hasSavedLocal: false });
    },

    sendAction: (action) => {
      const { mode, state, meId } = get();
      if (!state) return;

      if (mode === 'local') {
        const actor = state.pending ? state.pending.playerId : state.active;
        const res = dispatchAction(state, actor, action);
        if (!res.ok) {
          set({ toast: res.error || 'Acción no permitida.' });
          return;
        }
        const newFx = res.state.fx.filter((f) => f.id > lastLocalFx);
        if (newFx.length) {
          lastLocalFx = newFx[newFx.length - 1].id;
          playFxSounds(newFx);
        }
        try {
          localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(res.state));
        } catch {}
        set({ state: res.state, recentFx: newFx, hasSavedLocal: true });
        scheduleLocalBot();
        return;
      }

      if (mode === 'online' && socket && meId) {
        socket.emit('game:action', { action }, (res: { ok: boolean; error?: string }) => {
          if (!res?.ok && res?.error) {
            set({ toast: res.error });
          }
        });
      }
    },

    leaveGame: () => {
      if (botTimer !== null) {
        window.clearTimeout(botTimer);
        botTimer = null;
      }
      if (socket) {
        socket.disconnect();
        socket = null;
      }
      localStorage.removeItem(ONLINE_SESSION_KEY);
      set({ mode: 'none', state: null, lobby: null, meId: null, onlineConnected: false });
    },

    connectSocket: () => {
      if (socket) return socket;
      socket = io({ transports: ['websocket', 'polling'], reconnection: true, reconnectionDelay: 1000 });
      socket.on('connect', () => {
        set({ onlineConnected: true });
        // Auto-rejoin if we have a stored session
        const raw = localStorage.getItem(ONLINE_SESSION_KEY);
        if (raw) {
          try {
            const sess = JSON.parse(raw) as OnlineSession;
            socket?.emit('room:rejoin', sess, (res: { ok: boolean; lobby?: OnlineLobbyState; state?: GameState }) => {
              if (res?.ok) {
                set({
                  mode: 'online',
                  meId: sess.playerId,
                  lobby: res.lobby ?? get().lobby,
                  state: res.state ?? get().state,
                });
              }
            });
          } catch {}
        }
      });
      socket.on('disconnect', () => set({ onlineConnected: false }));
      socket.on('lobby:update', (lobby: OnlineLobbyState) => set({ lobby }));
      socket.on('state:update', (state: GameState) => set({ state, mode: 'online' }));
      socket.on('fx:event', (fxList: FxEvent[]) => {
        playFxSounds(fxList);
        set({ recentFx: fxList });
      });
      return socket;
    },

    createRoom: (name) =>
      new Promise((resolve) => {
        const s = get().connectSocket();
        s.emit(
          'room:create',
          { name },
          (res: { ok: boolean; error?: string; roomCode?: string; playerId?: string; reconnectToken?: string; lobby?: OnlineLobbyState }) => {
            if (res?.ok && res.roomCode && res.playerId && res.reconnectToken) {
              localStorage.setItem(
                ONLINE_SESSION_KEY,
                JSON.stringify({ roomCode: res.roomCode, playerId: res.playerId, reconnectToken: res.reconnectToken }),
              );
              set({ mode: 'online', meId: res.playerId, lobby: res.lobby ?? null, state: null });
              resolve({ ok: true });
            } else {
              resolve({ ok: false, error: res?.error || 'No se pudo crear la sala.' });
            }
          },
        );
      }),

    joinRoom: (code, name) =>
      new Promise((resolve) => {
        const s = get().connectSocket();
        s.emit(
          'room:join',
          { code, name },
          (res: { ok: boolean; error?: string; roomCode?: string; playerId?: string; reconnectToken?: string; lobby?: OnlineLobbyState }) => {
            if (res?.ok && res.roomCode && res.playerId && res.reconnectToken) {
              localStorage.setItem(
                ONLINE_SESSION_KEY,
                JSON.stringify({ roomCode: res.roomCode, playerId: res.playerId, reconnectToken: res.reconnectToken }),
              );
              set({ mode: 'online', meId: res.playerId, lobby: res.lobby ?? null, state: null });
              resolve({ ok: true });
            } else {
              resolve({ ok: false, error: res?.error || 'No se pudo entrar a la sala.' });
            }
          },
        );
      }),

    tryRejoinOnline: () =>
      new Promise((resolve) => {
        const raw = localStorage.getItem(ONLINE_SESSION_KEY);
        if (!raw) return resolve(false);
        try {
          const sess = JSON.parse(raw) as OnlineSession;
          const s = get().connectSocket();
          s.emit('room:rejoin', sess, (res: { ok: boolean; lobby?: OnlineLobbyState; state?: GameState }) => {
            if (res?.ok) {
              set({ mode: 'online', meId: sess.playerId, lobby: res.lobby ?? null, state: res.state ?? null });
              resolve(true);
            } else {
              localStorage.removeItem(ONLINE_SESSION_KEY);
              resolve(false);
            }
          });
        } catch {
          resolve(false);
        }
      }),

    lobbyPick: (payload) => socket?.emit('lobby:pick', payload),
    lobbyAddBot: () => socket?.emit('lobby:addBot'),
    lobbyRemoveSeat: (seatId) => socket?.emit('lobby:removeSeat', { seatId }),
    lobbySettings: (payload) => socket?.emit('lobby:settings', payload),
    lobbyStart: () =>
      new Promise((resolve) => {
        if (!socket) return resolve({ ok: false, error: 'Sin conexión.' });
        socket.emit('lobby:start', {}, (res: { ok: boolean; error?: string }) => resolve(res || { ok: false }));
      }),
  };
});

