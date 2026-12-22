import clsx from 'clsx';
import './AlbumLayoutToggle.css';
import { ALBUM_LAYOUT } from '../../shared/constants/index.js';
import { useLibraryStore } from '../stores/libraryStore.js';
import IconGrid from '../icons/IconGrid.jsx';
import IconList from '../icons/IconList.jsx';

const OPTIONS = Object.freeze([
  { value: ALBUM_LAYOUT.GRID, label: 'Grid', Icon: IconGrid },
  { value: ALBUM_LAYOUT.LIST, label: 'List', Icon: IconList },
]);

// Grid / list switch shared by the Albums and Categories views (persisted setting).
export default function AlbumLayoutToggle() {
  const layout = useLibraryStore((s) => s.albumLayout);
  const setLayout = useLibraryStore((s) => s.setAlbumLayout);
  return (
    <div className="album-layout-toggle">
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          className={clsx('icon-btn', layout === value && 'icon-btn--active')}
          title={label}
          onClick={() => setLayout(value)}
        >
          <Icon size={15} />
        </button>
      ))}
    </div>
  );
}
