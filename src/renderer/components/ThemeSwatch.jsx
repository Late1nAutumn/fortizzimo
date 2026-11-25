import clsx from 'clsx';
import './ThemeSwatch.css';

// One selectable theme preview; colors come from the theme's own CSS (data-theme scope).
export default function ThemeSwatch({ theme, label, selected, onSelect }) {
  return (
    <button className={clsx('theme-swatch', selected && 'theme-swatch--selected')} data-theme={theme} onClick={onSelect} title={label}>
      <span className="theme-swatch-preview">
        <span className="theme-swatch-side" />
        <span className="theme-swatch-main">
          <span className="theme-swatch-accent" />
        </span>
      </span>
      <span className="theme-swatch-label">{label}</span>
    </button>
  );
}
