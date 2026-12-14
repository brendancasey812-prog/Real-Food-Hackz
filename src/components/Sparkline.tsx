"use client";

/**
 * A price's shape in twenty pixels.
 *
 * No axes, no labels, no tooltip: at this size they would be unreadable, and
 * the number beside it already says how much it moved. All this has to do is
 * answer "has this been climbing?" at a glance.
 */
export function Sparkline({
  points, rising, width = 34, height = 12,
}: {
  points: number[];
  rising: boolean;
  width?: number;
  height?: number;
}) {
  if (points.length < 2) return null;

  const lo = Math.min(...points);
  const hi = Math.max(...points);
  // A flat series has no range to scale against; draw it down the middle
  // rather than dividing by zero and putting it off the top.
  const span = hi - lo || 1;
  const step = width / (points.length - 1);

  const d = points
    .map((p, i) => {
      const x = i * step;
      const y = height - ((p - lo) / span) * height;
      return (i === 0 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1);
    })
    .join(" ");

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible"
      aria-hidden
    >
      <path
        d={d}
        fill="none"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={rising ? "stroke-warn" : "stroke-accent"}
      />
    </svg>
  );
}
