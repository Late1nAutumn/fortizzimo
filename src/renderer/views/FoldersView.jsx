import { useState } from 'react';
import './FoldersView.css';
import { CH } from '../../shared/channels.js';
import { useFetch } from '../hooks/useFetch.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import TrackTable from '../components/TrackTable.jsx';
import FolderEntry from '../components/FolderEntry.jsx';

// Folder view (FR-48): browse a library by its directory structure.
export default function FoldersView() {
  const libraries = useLibraryStore((s) => s.libraries);
  const version = useLibraryStore((s) => s.dataVersion);
  const filter = useLibraryStore((s) => s.libraryFilter);
  const [libraryId, setLibraryId] = useState(filter ?? libraries[0]?.id ?? null);
  const [dirRel, setDirRel] = useState('');
  const { data } = useFetch(CH.BROWSE_FOLDER, { libraryId, dirRel }, [libraryId, dirRel, version]);
  if (!libraries.length) return <div className="view view-empty">No library yet.</div>;
  const lib = libraries.find((l) => l.id === libraryId) || libraries[0];
  const crumbs = dirRel ? dirRel.split('/') : [];
  const dirs = data?.dirs || [];
  const tracks = data?.tracks || [];

  const header = (
    <div className="folders-view-header">
      <div className="view-header">
        <h1 className="view-title">Folders</h1>
        {libraries.length > 1 && (
          <select
            value={lib.id}
            onChange={(e) => {
              setLibraryId(Number(e.target.value));
              setDirRel('');
            }}
          >
            {libraries.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="folders-view-crumbs">
        <button className="folders-view-crumb" onClick={() => setDirRel('')}>
          {lib.rootDisplay}
        </button>
        {crumbs.map((c, i) => (
          <button key={crumbs.slice(0, i + 1).join('/')} className="folders-view-crumb" onClick={() => setDirRel(crumbs.slice(0, i + 1).join('/'))}>
            / {c}
          </button>
        ))}
      </div>
      <div className="folders-view-dirs">
        {dirs.map((d) => (
          <FolderEntry key={d} name={d} onOpen={() => setDirRel(dirRel ? `${dirRel}/${d}` : d)} />
        ))}
      </div>
      {!dirs.length && !tracks.length && <div className="view-empty">This folder has no music.</div>}
    </div>
  );
  return <TrackTable tracks={tracks} columns={{ no: true, album: true }} header={header} />;
}
