import { VIEW } from '../../shared/constants/index.js';
import { useUiStore } from '../stores/uiStore.js';
import { useTracksDrop } from '../hooks/useTracksDrop.js';
import { addTracksToPlaylist } from '../actions/playlistActions.js';
import SidebarItem from './SidebarItem.jsx';
import IconPlaylist from '../icons/IconPlaylist.jsx';

// One playlist in the sidebar; tracks dropped on it are appended.
export default function SidebarPlaylist({ playlist, active }) {
  const goRoot = useUiStore((s) => s.goRoot);
  const { hot, handlers } = useTracksDrop((refs) => addTracksToPlaylist(playlist, refs));
  return (
    <SidebarItem
      label={playlist.name}
      Icon={IconPlaylist}
      active={active}
      dropHot={hot}
      onClick={() => goRoot(VIEW.PLAYLIST, { id: playlist.id })}
      {...handlers}
    />
  );
}
