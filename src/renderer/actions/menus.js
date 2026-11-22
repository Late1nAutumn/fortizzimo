// Context-menu item builders (data only, rendered by ContextMenu).
import { MODAL, VIEW } from '../../shared/constants/index.js';
import { queue } from '../stores/queueStore.js';
import { useUiStore } from '../stores/uiStore.js';

const ui = () => useUiStore.getState();

function report(p) {
  p.catch((e) => ui().toast('error', e.message));
}

export function trackMenu(track, { list = null, index = 0, extra = [] } = {}) {
  const refs = { refs: [track.ref] };
  return [
    {
      label: 'Play',
      onClick: () => report(list ? queue.replace({ refs: list.map((t) => t.ref) }, index) : queue.replace(refs, 0)),
    },
    { label: 'Play Next', onClick: () => report(queue.insertNext(refs)) },
    { label: 'Add to Queue', onClick: () => report(queue.append(refs)) },
    { label: 'Add to Playlist...', onClick: () => ui().openModal(MODAL.ADD_TO_PLAYLIST, { payload: refs }) },
    ...(track.albumId ? [{ label: 'Go to Album', onClick: () => ui().navigate(VIEW.ALBUM_DETAIL, { id: track.albumId }) }] : []),
    ...(track.id ? [{ label: 'Track Details', onClick: () => ui().openModal(MODAL.TRACK_DETAILS, { trackId: track.id }) }] : []),
    ...extra,
  ];
}

export function albumMenu(album) {
  const payload = { albumId: album.id };
  return [
    { label: 'Play', onClick: () => report(queue.replace(payload, 0)) },
    { label: 'Play Next', onClick: () => report(queue.insertNext(payload)) },
    { label: 'Add to Queue', onClick: () => report(queue.append(payload)) },
    { label: 'Add to Playlist...', onClick: () => ui().openModal(MODAL.ADD_TO_PLAYLIST, { payload }) },
    { label: 'Open Album', onClick: () => ui().navigate(VIEW.ALBUM_DETAIL, { id: album.id }) },
  ];
}

export function openMenu(e, items) {
  e.preventDefault();
  e.stopPropagation();
  ui().showContextMenu(e.clientX, e.clientY, items);
}
