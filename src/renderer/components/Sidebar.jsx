import clsx from 'clsx';
import './Sidebar.css';
import { VIEW, MODAL } from '../../shared/constants/index.js';
import { useUiStore } from '../stores/uiStore.js';
import { usePlaylistStore } from '../stores/playlistStore.js';
import { useTracksDrop } from '../hooks/useTracksDrop.js';
import { usePlaylistOrder } from '../hooks/usePlaylistOrder.js';
import { newPlaylistWithTracks } from '../actions/playlistActions.js';
import SidebarItem from './SidebarItem.jsx';
import SidebarPlaylist from './SidebarPlaylist.jsx';
import IconAlbum from '../icons/IconAlbum.jsx';
import IconCategory from '../icons/IconCategory.jsx';
import IconArtist from '../icons/IconArtist.jsx';
import IconTrack from '../icons/IconTrack.jsx';
import IconLibrary from '../icons/IconLibrary.jsx';
import IconSettings from '../icons/IconSettings.jsx';
import IconPlus from '../icons/IconPlus.jsx';
import IconMusic from '../icons/IconMusic.jsx';

const NAV = [
  { view: VIEW.CATEGORIES, label: 'Categories', Icon: IconCategory },
  { view: VIEW.ALBUMS, label: 'Albums', Icon: IconAlbum },
  { view: VIEW.ARTISTS, label: 'Artists', Icon: IconArtist },
  { view: VIEW.TRACKS, label: 'Tracks', Icon: IconTrack },
  { view: VIEW.SINGLES, label: 'Singles', Icon: IconMusic },
];

export default function Sidebar() {
  const cur = useUiStore((s) => s.stack[s.stack.length - 1]);
  const goRoot = useUiStore((s) => s.goRoot);
  const openModal = useUiStore((s) => s.openModal);
  const playlists = usePlaylistStore((s) => s.playlists);
  const newDrop = useTracksDrop(newPlaylistWithTracks);
  const order = usePlaylistOrder(playlists);

  return (
    <nav className="sidebar">
      <div className="sidebar-section">
        {NAV.map((n) => (
          <SidebarItem key={n.view} label={n.label} Icon={n.Icon} active={cur.view === n.view} onClick={() => goRoot(n.view)} />
        ))}
      </div>
      <div className={clsx('sidebar-playlist-zone', newDrop.hot && 'sidebar-playlist-zone--drop')} {...newDrop.handlers}>
        <div className="sidebar-heading">
          <span>Playlists</span>
          <button className="icon-btn sidebar-add" title="New Playlist" onClick={() => openModal(MODAL.PLAYLIST_NAME, { mode: 'create' })}>
            <IconPlus size={14} />
          </button>
        </div>
        <div className="sidebar-section sidebar-playlists" {...order.handlers}>
          {playlists.length === 0 && <div className="sidebar-hint">No playlists yet</div>}
          {playlists.map((p, i) => (
            <SidebarPlaylist
              key={p.id}
              playlist={p}
              active={cur.view === VIEW.PLAYLIST && cur.params.id === p.id}
              insertBefore={order.gap === i}
              insertAfter={order.gap === playlists.length && i === playlists.length - 1}
              onDragStart={(e) => order.startDrag(e, i)}
            />
          ))}
        </div>
      </div>
      <div className="sidebar-section sidebar-bottom">
        <SidebarItem label="Libraries" Icon={IconLibrary} active={cur.view === VIEW.LIBRARIES || cur.view === VIEW.SCAN_ERRORS || cur.view === VIEW.HEALTH || cur.view === VIEW.SCAN_RULES} onClick={() => goRoot(VIEW.LIBRARIES)} />
        <SidebarItem label="Settings" Icon={IconSettings} active={cur.view === VIEW.SETTINGS} onClick={() => goRoot(VIEW.SETTINGS)} />
      </div>
    </nav>
  );
}
