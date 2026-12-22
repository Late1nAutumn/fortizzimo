export default function IconCollapseAll({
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
      <path d="M7 11l5-5 5 5" />
      <path d="M7 18l5-5 5 5" />
    </svg>
  );
}
