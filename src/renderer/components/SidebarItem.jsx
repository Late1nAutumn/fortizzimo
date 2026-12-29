import clsx from 'clsx';
import './SidebarItem.css';

// ...handlers: drag and drop attributes for the button.
export default function SidebarItem({ label, Icon, active, dropHot = false, insertBefore = false, insertAfter = false, onClick, ...handlers }) {
  return (
    <button
      className={clsx(
        'sidebar-item',
        active && 'sidebar-item--active',
        dropHot && 'sidebar-item--drop',
        insertBefore && 'sidebar-item--insert-before',
        insertAfter && 'sidebar-item--insert-after',
      )}
      onClick={onClick}
      title={label}
      {...handlers}
    >
      <Icon size={16} className="sidebar-item-icon" />
      <span className="ellipsis">{label}</span>
    </button>
  );
}
