import { useCallback, useEffect, useMemo, useState } from 'react';
import './CategoriesView.css';
import { CH } from '../../shared/channels.js';
import { CATEGORY_VIEW_MODE, UNCATEGORIZED } from '../../shared/constants/index.js';
import { pathOf } from '../../shared/categoryTree.js';
import { useFetch } from '../hooks/useFetch.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import { useCategoryStore } from '../stores/categoryStore.js';
import { useUiStore } from '../stores/uiStore.js';
import { queue } from '../stores/queueStore.js';
import { player } from '../stores/playerStore.js';
import CategoryTree from '../components/CategoryTree.jsx';
import CategoryHeader from '../components/CategoryHeader.jsx';
import TrackTable from '../components/TrackTable.jsx';
import AlbumGrid from '../components/AlbumGrid.jsx';

const UNCATEGORIZED_HINT =
  'Albums that are not in any category. Drag albums onto a category (Ctrl / Shift + click to select several), or right-click and choose "Move to Category".';

// Manual category tree (FR-94). Browsing never touches the queue; only Play does (FR-94g).
export default function CategoriesView() {
  const dataVersion = useLibraryStore((s) => s.dataVersion);
  const filter = useLibraryStore((s) => s.libraryFilter);
  const { tree, version, selectedId, load, select } = useCategoryStore();
  const toast = useUiStore((s) => s.toast);
  const [modeOverride, setModeOverride] = useState(null);
  const [selection, setSelection] = useState({ ids: new Set(), anchor: null });

  useEffect(() => {
    load(filter).catch((e) => toast('error', e.message));
  }, [filter, dataVersion, version, load, toast]);

  const isUncat = selectedId === UNCATEGORIZED;
  const known = isUncat || tree.nodes.some((n) => n.id === selectedId);
  useEffect(() => {
    if (!known) select(UNCATEGORIZED);
  }, [known, tree.nodes, select]);

  const deps = [selectedId, filter, dataVersion, version];
  const payload = { categoryId: known ? selectedId : UNCATEGORIZED, libraryId: filter };
  const tracksRes = useFetch(CH.CATEGORY_TRACKS, payload, deps);
  const albumsRes = useFetch(CH.CATEGORY_ALBUMS, payload, deps);
  const tracks = tracksRes.data || [];
  const albums = albumsRes.data || [];

  useEffect(() => {
    setModeOverride(null);
    setSelection({ ids: new Set(), anchor: null });
  }, [selectedId]);
  const mode = modeOverride || (isUncat ? CATEGORY_VIEW_MODE.ALBUMS : CATEGORY_VIEW_MODE.TRACKS);

  // Section headers per subcategory, labelled relative to the selected node.
  const sectionOf = useMemo(() => {
    if (isUncat) return undefined;
    const base = pathOf(tree.nodes, selectedId).length;
    const labels = new Map(tree.nodes.map((n) => [n.id, pathOf(tree.nodes, n.id).slice(base - 1).join(' / ')]));
    const multi = new Set(tracks.map((t) => t.categoryId)).size > 1;
    return multi ? (t) => ({ key: t.categoryId, label: labels.get(t.categoryId) || '' }) : undefined;
  }, [isUncat, tree.nodes, selectedId, tracks]);

  const onSelect = useCallback(
    (album, e) => {
      setSelection((s) => {
        const ids = new Set(s.ids);
        if (e.shiftKey && s.anchor != null) {
          const a = albums.findIndex((x) => x.id === s.anchor);
          const b = albums.findIndex((x) => x.id === album.id);
          if (a >= 0 && b >= 0) {
            for (let i = Math.min(a, b); i <= Math.max(a, b); i++) ids.add(albums[i].id);
          }
          return { ids, anchor: s.anchor };
        }
        if (ids.has(album.id)) ids.delete(album.id);
        else ids.add(album.id);
        return { ids, anchor: album.id };
      });
    },
    [albums],
  );

  const refs = () => tracks.map((t) => t.ref);
  const err = (p) => p.catch((e) => toast('error', e.message));
  const path = isUncat ? ['Uncategorized'] : pathOf(tree.nodes, selectedId);

  const header = (
    <CategoryHeader
      path={path.length ? path : ['']}
      albumCount={albums.length}
      tracks={tracks}
      mode={mode}
      onMode={setModeOverride}
      onPlay={() => err(queue.replace({ refs: refs() }, 0))}
      onShuffle={() =>
        err(queue.replace({ refs: refs() }, Math.floor(Math.random() * tracks.length)).then(() => player.setShuffle(true)))
      }
      onQueue={() => err(queue.append({ refs: refs() }))}
      hint={isUncat ? UNCATEGORIZED_HINT : null}
    />
  );

  return (
    <div className="categories-view">
      <CategoryTree />
      <div className="categories-view-content">
        {mode === CATEGORY_VIEW_MODE.TRACKS ? (
          <TrackTable
            tracks={tracks}
            columns={{ album: true }}
            header={header}
            sectionOf={sectionOf}
            scrollPart={`${selectedId}:${mode}`}
            scrollReady={tracksRes.current}
          />
        ) : (
          <AlbumGrid
            albums={albums}
            header={header}
            selectedIds={selection.ids}
            onSelect={onSelect}
            scrollPart={`${selectedId}:${mode}`}
            scrollReady={albumsRes.current}
          />
        )}
      </div>
    </div>
  );
}
