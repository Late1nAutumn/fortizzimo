export default function IconMusic({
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
      <path d="M9 18V5l12-2v13" />
      <path d="M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
      <path d="M18 13a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />
    </svg>
  );
}
