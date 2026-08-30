/**
 * Gear silhouette with the hub cut out; render with fillRule="evenodd" so the
 * hole shows the background through it.
 */
export function buildGearPath({
  teeth,
  outerR,
  rootR,
  holeR,
  cx = 0,
  cy = 0,
}: {
  teeth: number;
  outerR: number;
  rootR: number;
  holeR: number;
  cx?: number;
  cy?: number;
}): string {
  const step = (Math.PI * 2) / teeth;
  const tipHalf = step * 0.22;
  const rootHalf = step * 0.34;
  const pt = (angle: number, r: number) =>
    `${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`;

  let path = "";
  for (let i = 0; i < teeth; i += 1) {
    const centre = i * step;
    path += `${i === 0 ? "M" : "L"}${pt(centre - rootHalf, rootR)} `;
    path += `L${pt(centre - tipHalf, outerR)} L${pt(centre + tipHalf, outerR)} `;
    path += `L${pt(centre + rootHalf, rootR)} `;
  }
  path += "Z";

  const hole =
    `M${cx + holeR},${cy} A${holeR},${holeR} 0 1,0 ${cx - holeR},${cy} ` +
    `A${holeR},${holeR} 0 1,0 ${cx + holeR},${cy} Z`;

  return `${path} ${hole}`;
}

const MODULE = 3.4;
const pitchRadius = (teeth: number) => (MODULE * teeth) / 2;
const BASE_PERIOD = 6;

/**
 * Three meshing gears. Radii are proportional to tooth count so the teeth
 * engage, centres sit exactly one pitch-radius pair apart, and each period is
 * proportional to its tooth count — 24/16/12 gives 1 : 1.5 : 2 with alternating
 * direction, which is what a real gear train does.
 *
 * The spin is a CSS keyframe on a wrapper group rather than a JS animation:
 * SVG transform-origin has to be given in user units, which only the geometry
 * here knows, and a declarative rotation cannot fall out of sync.
 */
const GEARS = (() => {
  const specs = [
    { teeth: 24, shade: "var(--brand-500)", direction: 1 },
    { teeth: 16, shade: "var(--brand-400)", direction: -1 },
    { teeth: 12, shade: "var(--brand-300)", direction: 1 },
  ];
  let cx = 0;
  return specs.map((spec, index) => {
    const r = pitchRadius(spec.teeth);
    if (index > 0) cx += pitchRadius(specs[index - 1]!.teeth) + r;
    return {
      ...spec,
      cx,
      cy: 0,
      outerR: r + MODULE * 0.9,
      rootR: r - MODULE * 0.7,
      holeR: r * 0.32,
      duration: (BASE_PERIOD * spec.teeth) / 24,
    };
  });
})();

export function Gears() {
  return (
    <svg
      viewBox="-50 -50 214 100"
      width="214"
      height="100"
      role="img"
      aria-label="Loading"
      style={{ filter: "drop-shadow(0 10px 24px rgb(253 94 2 / 0.25))" }}
    >
      {GEARS.map((gear) => (
        <g key={gear.teeth}>
          <g
            className={gear.direction === 1 ? "gear-spin" : "gear-spin-reverse"}
            style={{
              transformOrigin: `${gear.cx}px ${gear.cy}px`,
              animationDuration: `${gear.duration}s`,
            }}
          >
            <path d={buildGearPath(gear)} fill={gear.shade} fillRule="evenodd" />
          </g>
          {/* The hub pin is outside the spinning group so it stays centred. */}
          <circle cx={gear.cx} cy={gear.cy} r={gear.holeR * 0.5} fill={gear.shade} opacity={0.9} />
          <circle
            cx={gear.cx}
            cy={gear.cy}
            r={gear.holeR * 0.5}
            fill="none"
            stroke="rgb(0 0 0 / 0.18)"
            strokeWidth="1"
          />
        </g>
      ))}
    </svg>
  );
}
