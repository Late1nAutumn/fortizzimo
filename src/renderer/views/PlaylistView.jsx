import { useEffect, useState } from 'react';
import './PlaylistView.css';
import { MODAL, VIEW } from '../../shared/constants/index.js';
import { usePlaylistStore, playlists } from '../stores/playlistStore.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import { useUiStore } from '../stores/uiStore.js';
import { queue } from '../stores/queueStore.js';
import { moveItems } from '../util/listSelection.js';
import { formatDuration, trackCount } from '../util/format.js';
import TrackTable from '../components/TrackTable.jsx';
import IconPlay from '../icons/IconPlay.jsx';
import IconEdit from '../icons/IconEdit.jsx';
import IconTrash from '../icons/IconTrash.jsx';

export default function PlaylistView({ params }) {
  const pl = usePlaylistStore((s) => s.playlists.find((p) => p.id === params.id));
  const version = usePlaylistStore((s) => s.version);
  const dataVersion = useLibraryStore((s) => s.dataVersion);
  const openModal = useUiStore((s) => s.openModal);
  const goRoot = useUiStore((s) => s.goRoot);
  const toast = useUiStore((s) => s.toast);
  const [entries, setEntries] = useState([]);

  useEffect(() => {
    let live = true;
    playlists.entries(params.id).then((e) => live && setEntries(e)).catch(() => {});
    return () => {
      live = false;
    };
  }, [params.id, version, dataVersion]);

  if (!pl) return <div className="view view-empty">Playlist not found.</div>;
  const total = entries.reduce((a, e) => a + (e.durationSec || 0), 0);
  const err = (p) => p.catch((e) => toast('error', e.message));

  function reorder(indexes, from, to) {
    const next = moveItems(entries, indexes, from, to);
    setEntries(next);
    err(playlists.reorder(params.id, next.map((e) => e.entryId)));
  }

  const header = (
    <div className="playlist-view-header">
      <div className="view-header">
        <h1 className="view-title">{pl.name}</h1>
        <span className="muted">
          {entries.length} tracks - {formatDuration(total)}
        </span>
      </div>
      <div className="playlist-view-actions">
        <button className="btn btn--primary" disabled={!entries.length} onClick={() => err(queue.replace({ playlistId: pl.id }, 0))}>
          <IconPlay size={14} /> Play
        </button>
        <button className="btn" onClick={() => openModal(MODAL.PLAYLIST_NAME, { mode: 'rename', id: pl.id, name: pl.name })}>
          <IconEdit size={14} /> Rename
        </button>
        <button
          className="btn btn--danger"
          onClick={() =>
            openModal(MODAL.CONFIRM, {
              title: 'Delete Playlist',
              message: `Delete the playlist "${pl.name}"? The music files are not affected.`,
              confirmLabel: 'Delete',
              danger: true,
              onConfirm: async () => {
                await playlists.remove(pl.id);
                goRoot(VIEW.ALBUMS);
              },
            })
          }
        >
          <IconTrash size={14} /> Delete
        </button>
      </div>
      {!entries.length && <div className="view-empty">This playlist is empty. Drag tracks onto it in the sidebar, or right-click albums or tracks and choose "Add to Playlist".</div>}
    </div>
  );

  return (
    <TrackTable
      tracks={entries.map((e) => ({ ...e, id: e.trackId }))}
      columns={{ album: true }}
      header={header}
      reorderable
      onReorder={reorder}
      onPlay={(i) => err(queue.replace({ playlistId: pl.id }, i))}
      menuExtra={(t, i, targets) => [
        {
          label: `Remove from Playlist${targets.length > 1 ? ` (${trackCount(targets.length)})` : ''}`,
          danger: true,
          onClick: () => err(playlists.removeEntries(pl.id, targets.map((n) => entries[n].entryId))),
        },
      ]}
    />
  );
}
