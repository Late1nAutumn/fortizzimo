import './Sidebar.css';
import { VIEW, MODAL } from '../../shared/constants/index.js';
import { useUiStore } from '../stores/uiStore.js';
import { usePlaylistStore } from '../stores/playlistStore.js';
import SidebarItem from './SidebarItem.jsx';
import IconAlbum from '../icons/IconAlbum.jsx';
import IconArtist from '../icons/IconArtist.jsx';
import IconTrack from '../icons/IconTrack.jsx';
import IconFolder from '../icons/IconFolder.jsx';
import IconLibrary from '../icons/IconLibrary.jsx';
import IconSettings from '../icons/IconSettings.jsx';
import IconPlaylist from '../icons/IconPlaylist.jsx';
import IconPlus from '../icons/IconPlus.jsx';

const NAV = [
  { view: VIEW.ALBUMS, label: 'Albums', Icon: IconAlbum },
  { view: VIEW.ARTISTS, label: 'Artists', Icon: IconArtist },
  { view: VIEW.TRACKS, label: 'Tracks', Icon: IconTrack },
  { view: VIEW.FOLDERS, label: 'Folders', Icon: IconFolder },
];

export default function Sidebar() {
  const cur = useUiStore((s) => s.stack[s.stack.length - 1]);
  const goRoot = useUiStore((s) => s.goRoot);
  const openModal = useUiStore((s) => s.openModal);
  const playlists = usePlaylistStore((s) => s.playlists);

  return (
    <nav className="sidebar">
      <div className="sidebar-brand">Fortizzimo</div>
      <div className="sidebar-section">
        {NAV.map((n) => (
          <SidebarItem key={n.view} label={n.label} Icon={n.Icon} active={cur.view === n.view} onClick={() => goRoot(n.view)} />
        ))}
      </div>
      <div className="sidebar-heading">
        <span>Playlists</span>
        <button className="icon-btn sidebar-add" title="New Playlist" onClick={() => openModal(MODAL.PLAYLIST_NAME, { mode: 'create' })}>
          <IconPlus size={14} />
        </button>
      </div>
      <div className="sidebar-section sidebar-playlists">
        {playlists.length === 0 && <div className="sidebar-hint">No playlists yet</div>}
        {playlists.map((p) => (
          <SidebarItem
            key={p.id}
            label={p.name}
            Icon={IconPlaylist}
            active={cur.view === VIEW.PLAYLIST && cur.params.id === p.id}
            onClick={() => goRoot(VIEW.PLAYLIST, { id: p.id })}
          />
        ))}
      </div>
      <div className="sidebar-section sidebar-bottom">
        <SidebarItem label="Libraries" Icon={IconLibrary} active={cur.view === VIEW.LIBRARIES || cur.view === VIEW.SCAN_ERRORS} onClick={() => goRoot(VIEW.LIBRARIES)} />
        <SidebarItem label="Settings" Icon={IconSettings} active={cur.view === VIEW.SETTINGS} onClick={() => goRoot(VIEW.SETTINGS)} />
      </div>
    </nav>
  );
}
