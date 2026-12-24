import { useRef } from 'react';
import clsx from 'clsx';
import './PlayerBar.css';
import { PLAYER_STATUS, REPEAT_MODE, VIEW, WAIT_LONG_MS, WAIT_SHOW_MS, WAIT_TEXT } from '../../shared/constants/index.js';
import { usePlayerStore, player } from '../stores/playerStore.js';
import { useUiStore } from '../stores/uiStore.js';
import SeekBar from './SeekBar.jsx';
import VolumeControl from './VolumeControl.jsx';
import PlayerCover from './PlayerCover.jsx';
import IconPlay from '../icons/IconPlay.jsx';
import IconPause from '../icons/IconPause.jsx';
import IconNext from '../icons/IconNext.jsx';
import IconPrev from '../icons/IconPrev.jsx';
import IconStop from '../icons/IconStop.jsx';
import IconRepeat from '../icons/IconRepeat.jsx';
import IconRepeatOne from '../icons/IconRepeatOne.jsx';
import IconShuffle from '../icons/IconShuffle.jsx';
import QualityBadge from './QualityBadge.jsx';
import { useHeldFor } from '../hooks/useHeldFor.js';
import { useThumbnailClip } from '../hooks/useThumbnailClip.js';

const NEXT_REPEAT = Object.freeze({
  [REPEAT_MODE.OFF]: REPEAT_MODE.ALL,
  [REPEAT_MODE.ALL]: REPEAT_MODE.ONE,
  [REPEAT_MODE.ONE]: REPEAT_MODE.OFF,
});
const REPEAT_TITLE = Object.freeze({
  [REPEAT_MODE.OFF]: 'Repeat: Off',
  [REPEAT_MODE.ALL]: 'Repeat: All',
  [REPEAT_MODE.ONE]: 'Repeat: One',
});

export default function PlayerBar() {
  const s = usePlayerStore();
  const navigate = useUiStore((st) => st.navigate);
  const toast = useUiStore((st) => st.toast);
  const playing = s.status === PLAYER_STATUS.PLAYING;
  const t = s.track;
  const waiting = useHeldFor(s.waiting, WAIT_SHOW_MS);
  const waitingLong = useHeldFor(s.waiting, WAIT_LONG_MS);
  const playTitle = playing ? 'Pause' : 'Play';
  const err = (p) => p.catch((e) => toast('error', e.message));
  const metaRef = useRef(null);
  useThumbnailClip(metaRef, `${t?.id ?? ''}|${t?.title ?? ''}|${t?.artist ?? ''}|${t?.album ?? ''}`);

  return (
    <footer className="player-bar np-zone">
      <div className="player-bar-now">
        <PlayerCover albumId={t?.albumId} />
        <div className="player-bar-meta" ref={metaRef}>
          <button
            className="player-bar-title ellipsis"
            onClick={() => t?.albumId && navigate(VIEW.ALBUM_DETAIL, { id: t.albumId })}
            title={t?.title || ''}
          >
            {t?.title || 'Nothing playing'}
          </button>
          <div className="player-bar-sub-row">
            <QualityBadge quality={t?.quality} />
            <div className="player-bar-sub ellipsis" title={t ? `${t.artist || ''} - ${t.album || ''}` : ''}>
              {waitingLong ? WAIT_TEXT : t ? [t.artist, t.album].filter(Boolean).join(' - ') : ''}
            </div>
          </div>
        </div>
      </div>
      <div className="player-bar-center">
        <div className="player-bar-controls">
          <button className={clsx('icon-btn', s.shuffle && 'icon-btn--active')} onClick={() => err(player.setShuffle(!s.shuffle))} title="Shuffle">
            <IconShuffle />
          </button>
          <button className="icon-btn" onClick={() => err(player.prev())} title="Previous">
            <IconPrev />
          </button>
          <button
            className={clsx('player-bar-play', waiting && 'player-bar-play--waiting')}
            onClick={() => err(player.toggle())}
            title={waiting ? WAIT_TEXT : playTitle}
            aria-label={playTitle}
            aria-busy={waiting}
          >
            {playing ? <IconPause size={18} /> : <IconPlay size={18} />}
          </button>
          <button className="icon-btn" onClick={() => err(player.next())} title="Next">
            <IconNext />
          </button>
          <button className="icon-btn" onClick={() => err(player.stop())} title="Stop" disabled={s.status === PLAYER_STATUS.STOPPED}>
            <IconStop />
          </button>
          <button
            className={clsx('icon-btn', s.repeat !== REPEAT_MODE.OFF && 'icon-btn--active')}
            onClick={() => err(player.setRepeat(NEXT_REPEAT[s.repeat]))}
            title={REPEAT_TITLE[s.repeat]}
          >
            {s.repeat === REPEAT_MODE.ONE ? <IconRepeatOne /> : <IconRepeat />}
          </button>
        </div>
        <SeekBar positionSec={s.positionSec} durationSec={s.durationSec} disabled={!t} waiting={waiting} />
      </div>
      <div className="player-bar-right">
        <VolumeControl volume={s.volume} muted={s.muted} />
      </div>
    </footer>
  );
}
