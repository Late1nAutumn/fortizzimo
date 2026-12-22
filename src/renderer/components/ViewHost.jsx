import { VIEW } from '../../shared/constants/index.js';
import { useUiStore } from '../stores/uiStore.js';
import { ScrollScopeContext } from '../hooks/useScrollMemory.js';
import AlbumsView from '../views/AlbumsView.jsx';
import CategoriesView from '../views/CategoriesView.jsx';
import AlbumDetailView from '../views/AlbumDetailView.jsx';
import ArtistsView from '../views/ArtistsView.jsx';
import ArtistDetailView from '../views/ArtistDetailView.jsx';
import TracksView from '../views/TracksView.jsx';
import SearchView from '../views/SearchView.jsx';
import PlaylistView from '../views/PlaylistView.jsx';
import LibrariesView from '../views/LibrariesView.jsx';
import SettingsView from '../views/SettingsView.jsx';
import ScanErrorsView from '../views/ScanErrorsView.jsx';
import HealthView from '../views/HealthView.jsx';
import SinglesView from '../views/SinglesView.jsx';
import ScanRulesView from '../views/ScanRulesView.jsx';

const VIEWS = Object.freeze({
  [VIEW.ALBUMS]: AlbumsView,
  [VIEW.CATEGORIES]: CategoriesView,
  [VIEW.ALBUM_DETAIL]: AlbumDetailView,
  [VIEW.ARTISTS]: ArtistsView,
  [VIEW.ARTIST_DETAIL]: ArtistDetailView,
  [VIEW.TRACKS]: TracksView,
  [VIEW.SEARCH]: SearchView,
  [VIEW.PLAYLIST]: PlaylistView,
  [VIEW.LIBRARIES]: LibrariesView,
  [VIEW.SETTINGS]: SettingsView,
  [VIEW.SCAN_ERRORS]: ScanErrorsView,
  [VIEW.HEALTH]: HealthView,
  [VIEW.SINGLES]: SinglesView,
  [VIEW.SCAN_RULES]: ScanRulesView,
});

export default function ViewHost() {
  const cur = useUiStore((s) => s.stack[s.stack.length - 1]);
  const View = VIEWS[cur.view] || AlbumsView;
  const scope = `${cur.view}:${JSON.stringify(cur.params)}`;
  return (
    <ScrollScopeContext.Provider value={scope}>
      <View key={scope} params={cur.params} />
    </ScrollScopeContext.Provider>
  );
}
