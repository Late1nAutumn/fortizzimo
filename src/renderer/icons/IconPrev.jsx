export default function IconPrev({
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
      <path d="M19 5v14L9 12z" />
      <path d="M5 5h2v14H5z" />
    </svg>
  );
}
