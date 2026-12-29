import clsx from 'clsx';
import './SidebarItem.css';

export default function SidebarItem({ label, Icon, active, dropHot = false, onClick, ...handlers }) {
  return (
    <button className={clsx('sidebar-item', active && 'sidebar-item--active', dropHot && 'sidebar-item--drop')} onClick={onClick} title={label} {...handlers}>
      <Icon size={16} className="sidebar-item-icon" />
      <span className="ellipsis">{label}</span>
    </button>
  );
}
