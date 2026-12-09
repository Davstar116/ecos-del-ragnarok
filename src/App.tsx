import React, { useEffect, useState } from 'react';
import { useGameStore } from './store/gameStore';
import Home from './screens/Home';
import LocalSetup from './screens/LocalSetup';
import OnlineLobby from './screens/OnlineLobby';
import BattleTable from './screens/BattleTable';
import Gallery from './screens/Gallery';
import Rules from './screens/Rules';

type Screen = 'home' | 'localSetup' | 'onlineLobby' | 'battle' | 'gallery' | 'rules';

export default function App() {
  const { state, lobby, hasSavedLocal, startLocalGame, loadSavedLocal, tryRejoinOnline } = useGameStore();
  const [screen, setScreen] = useState<Screen>('home');
  const [inviteCode, setInviteCode] = useState('');

  // Check ?room=XXXX invite link or existing online reconnect session on boot
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      setInviteCode(roomParam.toUpperCase());
      setScreen('onlineLobby');
      return;
    }
    tryRejoinOnline().then((ok) => {
      if (ok) {
        const cur = useGameStore.getState();
        setScreen(cur.state ? 'battle' : 'onlineLobby');
      }
    });
  }, [tryRejoinOnline]);

  // Auto-transition to battle when online game starts
  useEffect(() => {
    if (state && screen === 'onlineLobby') {
      setScreen('battle');
    }
  }, [state, screen]);

  if (screen === 'battle' && state) {
    return <BattleTable onExit={() => setScreen('home')} />;
  }

  if (screen === 'localSetup') {
    return (
      <LocalSetup
        onBack={() => setScreen('home')}
        onStart={(cfg) => {
          startLocalGame(cfg);
          setScreen('battle');
        }}
      />
    );
  }

  if (screen === 'onlineLobby' || (lobby && !state)) {
    return <OnlineLobby initialRoomCode={inviteCode} onBack={() => setScreen('home')} />;
  }

  if (screen === 'gallery') {
    return <Gallery onBack={() => setScreen('home')} />;
  }

  if (screen === 'rules') {
    return <Rules onBack={() => setScreen('home')} />;
  }

  return (
    <Home
      hasSaved={hasSavedLocal}
      onNewLocal={() => setScreen('localSetup')}
      onContinue={() => {
        if (loadSavedLocal()) setScreen('battle');
      }}
      onOnline={() => setScreen('onlineLobby')}
      onGallery={() => setScreen('gallery')}
      onRules={() => setScreen('rules')}
    />
  );
}

