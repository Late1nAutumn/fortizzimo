import { MODAL } from '../../shared/constants/index.js';
import { playlists } from '../stores/playlistStore.js';
import { useUiStore } from '../stores/uiStore.js';
import { trackCount } from '../util/format.js';

const ui = () => useUiStore.getState();

export async function addTracksToPlaylist(playlist, refs) {
  try {
    const r = await playlists.add(playlist.id, { refs });
    ui().toast('info', `Added ${trackCount(r.added)} to "${playlist.name}"`);
  } catch (e) {
    ui().toast('error', e.message);
  }
}

export function newPlaylistWithTracks(refs) {
  ui().openModal(MODAL.PLAYLIST_NAME, { mode: 'create', payload: { refs } });
}

export async function reorderPlaylists(ids) {
  try {
    await playlists.setOrder(ids);
  } catch (e) {
    ui().toast('error', e.message);
  }
}
