import { useEffect } from 'react';
import clsx from 'clsx';
import './App.css';
import { useLibraryStore } from './stores/libraryStore.js';
import { usePlayerStore } from './stores/playerStore.js';
import { useQueueStore } from './stores/queueStore.js';
import { usePlaylistStore } from './stores/playlistStore.js';
import { useScanStore } from './stores/scanStore.js';
import { useUiStore } from './stores/uiStore.js';
import { on } from './api/fz.js';
import { EV } from '../shared/channels.js';
import Sidebar from './components/Sidebar.jsx';
import TopBar from './components/TopBar.jsx';
import ViewHost from './components/ViewHost.jsx';
import QueuePanel from './components/QueuePanel.jsx';
import PlayerBar from './components/PlayerBar.jsx';
import ToastHost from './components/ToastHost.jsx';
import ContextMenu from './components/ContextMenu.jsx';
import ModalHost from './modals/ModalHost.jsx';
import MediaSessionBridge from './components/MediaSessionBridge.jsx';

export default function App() {
  const queueOpen = useUiStore((s) => s.queueOpen);

  useEffect(() => {
    useLibraryStore.getState().init();
    usePlayerStore.getState().init();
    useQueueStore.getState().init();
    usePlaylistStore.getState().init();
    useScanStore.getState().init();
    const offToast = on(EV.TOAST, (t) => useUiStore.getState().toast(t.level, t.message));
    const offVol = on(EV.AUDIO_VOLUME_RESTORED, (r) => usePlayerStore.getState().setLocalVolume(r.volume));
    return () => {
      offToast();
      offVol();
    };
  }, []);

  return (
    <div className={clsx('app', queueOpen && 'app--queue-open')}>
      <Sidebar />
      <main className="app-main">
        <TopBar />
        <div className="app-view">
          <ViewHost />
        </div>
      </main>
      {queueOpen && <QueuePanel />}
      <PlayerBar />
      <ToastHost />
      <ContextMenu />
      <ModalHost />
      <MediaSessionBridge />
    </div>
  );
}
