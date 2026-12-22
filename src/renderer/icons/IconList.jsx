export default function IconList({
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
      <rect x="3.5" y="5" width="4" height="4" rx="0.8" />
      <rect x="3.5" y="15" width="4" height="4" rx="0.8" />
      <path d="M11 7h9.5" />
      <path d="M11 17h9.5" />
    </svg>
  );
}
