import { useMemo, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import './ArtistsView.css';
import { CH } from '../../shared/channels.js';
import { VIEW, ARTIST_ROW_HEIGHT, TRACK_LIST_OVERSCAN } from '../../shared/constants/index.js';
import { useFetch } from '../hooks/useFetch.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import { useUiStore } from '../stores/uiStore.js';
import ArtistRow from '../components/ArtistRow.jsx';
import { useScrollMemory } from '../hooks/useScrollMemory.js';

export default function ArtistsView() {
  const version = useLibraryStore((s) => s.dataVersion);
  const filter = useLibraryStore((s) => s.libraryFilter);
  const navigate = useUiStore((s) => s.navigate);
  const { data } = useFetch(CH.BROWSE_ARTISTS, { libraryId: filter }, [version, filter]);
  const artists = useMemo(() => data || [], [data]);
  const scrollRef = useRef(null);
  const v = useVirtualizer({
    count: artists.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ARTIST_ROW_HEIGHT,
    overscan: TRACK_LIST_OVERSCAN,
  });
  useScrollMemory(scrollRef, { ready: artists.length > 0, resetKey: String(filter) });
  return (
    <div className="artists-view">
      <div className="view-header artists-view-header">
        <h1 className="view-title">Artists</h1>
        <span className="muted">{artists.length}</span>
      </div>
      <div className="artists-view-list" ref={scrollRef}>
        {/* Inline height is a runtime virtualization value. */}
        <div className="artists-view-inner" style={{ height: v.getTotalSize() }}>
          {v.getVirtualItems().map((row) => (
            <ArtistRow
              key={row.key}
              artist={artists[row.index]}
              offset={row.start}
              onClick={() => navigate(VIEW.ARTIST_DETAIL, { name: artists[row.index].name })}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
