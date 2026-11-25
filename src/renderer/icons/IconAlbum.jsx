export default function IconAlbum({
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
      <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" />
      <path d="M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
      {/* Light reflections on the disc surface. */}
      <path d="M6.36 9.95A6 6 0 0 1 9.95 6.36" opacity="0.6" />
      <path d="M17.64 14.05A6 6 0 0 1 14.05 17.64" opacity="0.6" />
    </svg>
  );
}
