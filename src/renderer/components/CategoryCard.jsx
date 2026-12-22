import clsx from 'clsx';
import './AlbumCard.css';
import './CategoryCard.css';
import { useCategoryItem } from '../hooks/useCategoryItem.js';
import IconFolder from '../icons/IconFolder.jsx';
import IconFortizzimo from '../icons/IconFortizzimo.jsx';

// A subcategory shown in its parent's album grid, before the parent's own albums.
export default function CategoryCard({ node, subcategoryCount }) {
  const { hot, handlers } = useCategoryItem(node);
  const n = node.totalCount;
  return (
    <div className={clsx('album-card', 'category-card', hot && 'category-card--drop')} {...handlers} title={node.name}>
      <div className="album-card-cover category-card-cover">
        <IconFolder className="category-card-folder" strokeWidth={1.2} />
        <IconFortizzimo className="category-card-mark" strokeWidth={6} />
      </div>
      <div className="album-card-title ellipsis">{node.name}</div>
      <div className="album-card-artist ellipsis">{`${n} ${n === 1 ? 'album' : 'albums'}`}</div>
      <div className="album-card-meta ellipsis">
        {subcategoryCount ? `${subcategoryCount} ${subcategoryCount === 1 ? 'subcategory' : 'subcategories'}` : 'Category'}
      </div>
    </div>
  );
}
