import clsx from 'clsx';
import './AlbumList.css';
import './CategoryCard.css';
import { useCategoryItem } from '../hooks/useCategoryItem.js';
import IconFolder from '../icons/IconFolder.jsx';
import IconFortizzimo from '../icons/IconFortizzimo.jsx';

// A subcategory in the list layout, listed before the parent's own albums.
export default function CategoryListRow({ node, subcategoryCount, odd, style }) {
  const { hot, handlers } = useCategoryItem(node);
  const n = node.totalCount;
  return (
    <div className={clsx('album-list-row', 'category-list-row', odd && 'album-list-row--odd', hot && 'category-list-row--drop')} style={style} {...handlers}>
      <div className="album-list-cover category-card-cover">
        <IconFolder className="category-card-folder" strokeWidth={1.5} />
        <IconFortizzimo className="category-card-mark" strokeWidth={8} />
      </div>
      <div className="al-title ellipsis">{node.name}</div>
      <div className="al-artist ellipsis">
        {subcategoryCount ? `${subcategoryCount} ${subcategoryCount === 1 ? 'subcategory' : 'subcategories'}` : 'Category'}
      </div>
      <div className="al-year" />
      <div className="al-tracks">{`${n} ${n === 1 ? 'album' : 'albums'}`}</div>
      <div className="al-time" />
    </div>
  );
}
