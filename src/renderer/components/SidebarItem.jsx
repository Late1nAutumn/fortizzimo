import clsx from 'clsx';
import './SidebarItem.css';

export default function SidebarItem({ label, Icon, active, onClick }) {
  return (
    <button className={clsx('sidebar-item', active && 'sidebar-item--active')} onClick={onClick} title={label}>
      <Icon size={16} className="sidebar-item-icon" />
      <span className="ellipsis">{label}</span>
    </button>
  );
}
