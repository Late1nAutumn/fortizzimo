import './LibraryFilter.css';
import { useLibraryStore } from '../stores/libraryStore.js';

const ALL = 'all';

export default function LibraryFilter() {
  const libraries = useLibraryStore((s) => s.libraries);
  const filter = useLibraryStore((s) => s.libraryFilter);
  const setFilter = useLibraryStore((s) => s.setFilter);
  if (libraries.length < 2) return null;
  return (
    <select
      className="library-filter"
      value={filter ?? ALL}
      onChange={(e) => setFilter(e.target.value === ALL ? null : Number(e.target.value))}
      title="Show only one library"
    >
      <option value={ALL}>All Libraries</option>
      {libraries.map((l) => (
        <option key={l.id} value={l.id}>
          {l.name}
          {l.status === 'offline' ? ' (offline)' : ''}
        </option>
      ))}
    </select>
  );
}
