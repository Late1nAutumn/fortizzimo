// Tray: the "Uncategorized" node.
export default function IconInbox({
  size = 16,
  stroke = 'currentColor',
  fill = 'none',
  strokeWidth = 2,
  className,
  ...rest
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      <path d="M3 13l3-8h12l3 8" />
      <path d="M3 13v5a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-5h-5l-1 2h-6l-1-2z" />
    </svg>
  );
}
