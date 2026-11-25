// Nested folders: the category tree (FR-94).
export default function IconCategory({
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
      <path d="M3 5a1 1 0 0 1 1-1h4l2 2h6a1 1 0 0 1 1 1v3" />
      <path d="M3 5v12a1 1 0 0 0 1 1h3" />
      <path d="M9 11a1 1 0 0 1 1-1h3l2 2h5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1z" />
    </svg>
  );
}
