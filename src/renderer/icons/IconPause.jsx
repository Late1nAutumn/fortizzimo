export default function IconPause({
  size = 16,
  stroke = 'none',
  fill = 'currentColor',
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
      <path d="M6 4h4v16H6z" />
      <path d="M14 4h4v16h-4z" />
    </svg>
  );
}
