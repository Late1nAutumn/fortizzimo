export default function IconPlaylistAdd({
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
      <path d="M3 6h13" />
      <path d="M3 12h9" />
      <path d="M3 18h9" />
      <path d="M18 13v8" />
      <path d="M14 17h8" />
    </svg>
  );
}
