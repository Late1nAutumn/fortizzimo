import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import './ContextMenu.css';
import { useUiStore } from '../stores/uiStore.js';

const EDGE_MARGIN = 8;

export default function ContextMenu() {
  const menu = useUiStore((s) => s.contextMenu);
  const hide = useUiStore((s) => s.hideContextMenu);
  const ref = useRef(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    if (!menu) return undefined;
    const close = () => hide();
    window.addEventListener('mousedown', close);
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', close);
    };
  }, [menu, hide]);

  useLayoutEffect(() => {
    if (!menu || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    setPos({
      x: Math.min(menu.x, window.innerWidth - r.width - EDGE_MARGIN),
      y: Math.min(menu.y, window.innerHeight - r.height - EDGE_MARGIN),
    });
  }, [menu]);

  if (!menu) return null;
  return (
    <div
      ref={ref}
      className="context-menu"
      style={{ '--menu-x': `${pos.x}px`, '--menu-y': `${pos.y}px` }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {menu.items.map((it) => (
        <button
          key={it.label}
          className={clsx('context-menu-item', it.danger && 'context-menu-item--danger')}
          disabled={it.disabled}
          onClick={() => {
            hide();
            it.onClick();
          }}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}
