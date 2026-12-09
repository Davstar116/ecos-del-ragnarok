import { spawn } from 'node:child_process';
import { io } from 'socket.io-client';

const PORT = 3456;
const URL = `http://127.0.0.1:${PORT}`;

const srv = spawn(process.execPath, ['dist-server/server/index.js'], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});

await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Server start timeout')), 8000);
  srv.stdout.on('data', (d) => {
    if (String(d).includes('Servidor listo')) {
      clearTimeout(timer);
      resolve();
    }
  });
  srv.stderr.on('data', (d) => console.error('[srv]', String(d)));
});

try {
  // 1. Verify HTTP static & PWA files
  for (const p of ['/', '/manifest.webmanifest', '/sw.js', '/assets/ui/logo.webp', '/assets/clases/clase_01_valquiria.webp']) {
    const r = await fetch(URL + p);
    if (!r.ok) throw new Error(`HTTP ${r.status} for ${p}`);
  }
  console.log('✔ HTTP + PWA manifest + SW + WebP assets OK (200)');

  // 2. Connect 2 clients
  const c1 = io(URL, { transports: ['websocket'] });
  const c2 = io(URL, { transports: ['websocket'] });
  await Promise.all([
    new Promise((r) => c1.on('connect', r)),
    new Promise((r) => c2.on('connect', r)),
  ]);

  const created = await new Promise((r) => c1.emit('room:create', { name: 'Sigurd' }, r));
  if (!created.ok) throw new Error('room:create failed');
  const code = created.roomCode;

  const joined = await new Promise((r) => c2.emit('room:join', { code, name: 'Astrid' }, r));
  if (!joined.ok) throw new Error('room:join failed');
  console.log(`✔ Sala ${code} creada y 2 jugadores conectados`);

  // 3. Unique draft check
  c1.emit('lobby:pick', { classId: 'CL-01', pactId: 'PD-01' });
  await new Promise((r) => setTimeout(r, 80));
  c2.emit('lobby:pick', { classId: 'CL-01', pactId: 'PD-02' }); // CL-01 should be ignored
  await new Promise((r) => setTimeout(r, 80));
  const lobbySnap = await new Promise((r) => {
    c2.once('lobby:update', r);
    c2.emit('lobby:pick', { classId: 'CL-02' });
  });
  const s1 = lobbySnap.seats.find((s) => s.id === created.playerId);
  const s2 = lobbySnap.seats.find((s) => s.id === joined.playerId);
  if (s1.classId !== 'CL-01' || s2.classId !== 'CL-02') throw new Error('Draft uniqueness failed');
  console.log('✔ Draft en vivo sin repetidos OK (CL-01 vs CL-02)');

  // 4. Start game & verify hidden hands
  const p1StateP = new Promise((r) => c1.once('state:update', r));
  const p2StateP = new Promise((r) => c2.once('state:update', r));
  const started = await new Promise((r) => c1.emit('lobby:start', {}, r));
  if (!started.ok) throw new Error('lobby:start failed');

  const [st1, st2] = await Promise.all([p1StateP, p2StateP]);
  const p1Me = st1.players.find((p) => p.id === created.playerId);
  const p1Rival = st1.players.find((p) => p.id === joined.playerId);
  const p2Me = st2.players.find((p) => p.id === joined.playerId);
  const p2Rival = st2.players.find((p) => p.id === created.playerId);
  if (p1Me.hand.length === 0 || p1Rival.hand.length !== 0 || p1Rival.handCount === 0) {
    throw new Error('P1 hidden hand check failed');
  }
  if (p2Me.hand.length === 0 || p2Rival.hand.length !== 0 || p2Rival.handCount === 0) {
    throw new Error('P2 hidden hand check failed');
  }
  console.log(`✔ Manos ocultas verificadas (P1 ve ${p1Me.hand.length}/oculta ${p1Rival.handCount}; P2 ve ${p2Me.hand.length}/oculta ${p2Rival.handCount})`);

  // 5. Turn sync
  const activeClient = st1.active === created.playerId ? c1 : c2;
  const nextUpdate = new Promise((r) => c2.once('state:update', r));
  const actRes = await new Promise((r) => activeClient.emit('game:action', { action: { type: 'END_TURN' } }, r));
  if (!actRes.ok) throw new Error('END_TURN failed: ' + actRes.error);
  const stAfter = await nextUpdate;
  if (stAfter.active === st1.active) throw new Error('Turn did not advance');
  console.log(`✔ Turno sincronizado en tiempo real (${st1.active} → ${stAfter.active})`);

  // 6. Reconnect test
  c2.disconnect();
  await new Promise((r) => setTimeout(r, 100));
  const c2b = io(URL, { transports: ['websocket'] });
  await new Promise((r) => c2b.on('connect', r));
  const rej = await new Promise((r) =>
    c2b.emit(
      'room:rejoin',
      { roomCode: code, playerId: joined.playerId, reconnectToken: joined.reconnectToken },
      r,
    ),
  );
  if (!rej.ok || !rej.state) throw new Error('Reconnect failed');
  const p2Restored = rej.state.players.find((p) => p.id === joined.playerId);
  if (p2Restored.hand.length === 0) throw new Error('Restored hand is empty');
  console.log(`✔ Reconexión automática OK (mano restaurada con ${p2Restored.hand.length} cartas)`);

  c1.disconnect();
  c2b.disconnect();
} finally {
  srv.kill();
}

