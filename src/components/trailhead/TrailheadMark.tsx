// Trailhead Notes: the Trailhead logo mark, four ascending bars with the
// tallest in the accent blue. `base` colours the first three bars.

interface TrailheadMarkProps {
  className?: string;
  size?: number;
  base?: string;
  accent?: string;
}

export const TRAILHEAD_NAVY = "#0F172A";
export const TRAILHEAD_BLUE = "#0EA5E9";

export function TrailheadMark({
  className,
  size,
  base = "currentColor",
  accent = TRAILHEAD_BLUE,
}: TrailheadMarkProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 52 52"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="2" y="38" width="10" height="10" rx="2" fill={base} />
      <rect x="14" y="28" width="10" height="20" rx="2" fill={base} />
      <rect x="26" y="18" width="10" height="30" rx="2" fill={base} />
      <rect x="38" y="4" width="10" height="44" rx="2" fill={accent} />
    </svg>
  );
}
