import { useCallback, useEffect, useMemo, useState } from 'react';
import './CategoriesView.css';
import { CH } from '../../shared/channels.js';
import { ALBUM_LAYOUT, CATEGORY_VIEW_MODE, UNCATEGORIZED } from '../../shared/constants/index.js';
import { childrenMap, pathOf } from '../../shared/categoryTree.js';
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
import AlbumList from '../components/AlbumList.jsx';

const UNCATEGORIZED_HINT =
  'Albums that are not in any category. Drag albums onto a category (Ctrl / Shift + click to select several), or right-click and choose "Move to Category".';

// Manual category tree (FR-94). Browsing never touches the queue; only Play does (FR-94g).
export default function CategoriesView() {
  const dataVersion = useLibraryStore((s) => s.dataVersion);
  const filter = useLibraryStore((s) => s.libraryFilter);
  const layout = useLibraryStore((s) => s.albumLayout);
  const Albums = layout === ALBUM_LAYOUT.LIST ? AlbumList : AlbumGrid;
  const { tree, loaded, version, selectedId, load, select } = useCategoryStore();
  const toast = useUiStore((s) => s.toast);
  const [modeOverride, setModeOverride] = useState(null);
  const [selection, setSelection] = useState({ ids: new Set(), anchor: null });

  useEffect(() => {
    load(filter).catch((e) => toast('error', e.message));
  }, [filter, dataVersion, version, load, toast]);

  const isUncat = selectedId === UNCATEGORIZED;
  // Uncategorized is hidden while empty; then fall back to the first top-level category.
  const uncatShown = tree.uncategorized > 0;
  const known = isUncat ? uncatShown || !loaded : tree.nodes.some((n) => n.id === selectedId);
  useEffect(() => {
    if (!loaded || known) return;
    const first = childrenMap(tree.nodes).get(null)?.[0];
    const next = uncatShown || !first ? UNCATEGORIZED : first.id;
    if (next !== selectedId) select(next);
  }, [loaded, known, uncatShown, tree.nodes, selectedId, select]);

  const deps = [selectedId, filter, dataVersion, version];
  const payload = { categoryId: known ? selectedId : UNCATEGORIZED, libraryId: filter };
  const tracksRes = useFetch(CH.CATEGORY_TRACKS, payload, deps);
  const albumsRes = useFetch(CH.CATEGORY_ALBUMS, payload, deps);
  const tracks = tracksRes.data || [];
  const subtreeAlbums = albumsRes.data || [];
  // The album grid shows this node's own albums; subcategories appear as cards, not flattened.
  const albums = useMemo(
    () => (isUncat ? subtreeAlbums : subtreeAlbums.filter((a) => a.categoryId === selectedId)),
    [isUncat, subtreeAlbums, selectedId],
  );
  const folders = useMemo(() => {
    if (isUncat) return null;
    const kids = childrenMap(tree.nodes);
    return (kids.get(selectedId) || []).map((node) => ({ node, subcategoryCount: (kids.get(node.id) || []).length }));
  }, [isUncat, tree.nodes, selectedId]);

  useEffect(() => {
    setModeOverride(null);
    setSelection({ ids: new Set(), anchor: null });
  }, [selectedId]);
  // Every node opens on the album grid; Tracks is one click away (reset on node change).
  const mode = modeOverride || CATEGORY_VIEW_MODE.ALBUMS;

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
      albumCount={subtreeAlbums.length}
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
          <Albums
            albums={albums}
            folders={folders}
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
