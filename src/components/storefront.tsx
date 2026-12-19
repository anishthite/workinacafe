import type { Cafe } from "@/lib/cafes";

const WALLS = ["#e8b48a", "#d8917a", "#efd09c", "#bcc49c", "#a5bbb4", "#e2a89c", "#cfa987", "#f0dcc0"];
const AWNINGS = ["#b5432a", "#7c3626", "#4c6650", "#cf7d25", "#33605f", "#7a3d4f"];

function hash(text: string) {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.codePointAt(0)!, 16777619);
  return value >>> 0;
}

/**
 * Each café gets its own shopfront, drawn from its id so it never changes.
 * The details are real: the windows glow when it's open, a parasol means
 * outdoor seats, and a laptop in the window means people recommend it for work.
 */
export function Storefront({
  cafe,
  open,
  sign = false,
  className,
}: {
  cafe: Pick<Cafe, "id" | "name" | "outdoor" | "work">;
  /** null when the hours are unknown. */
  open: boolean | null;
  sign?: boolean;
  className?: string;
}) {
  const seed = hash(cafe.id);
  const wall = WALLS[seed % WALLS.length];
  const awning = AWNINGS[(seed >>> 4) % AWNINGS.length];
  const striped = (seed >>> 8) % 3 !== 0;
  const doorRight = (seed >>> 10) % 2 === 0;
  const peaked = (seed >>> 12) % 3 === 0;
  const plant = (seed >>> 14) % 3;

  const doorX = doorRight ? 110 : 22;
  const windowX = doorRight ? 22 : 58;
  const glass = open === false ? "#5a4540" : open ? "#ffd98c" : "#f3dcb4";
  const inside = open === false ? "#3f2e2a" : "#8a4f2d";

  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 160 120">
      {peaked ? (
        <path d="M14 22 L80 4 L146 22 V112 H14Z" fill={wall} />
      ) : (
        <>
          <rect fill={wall} height="100" width="132" x="14" y="12" />
          <rect fill="#35211a" height="7" opacity="0.28" rx="1.5" width="140" x="10" y="8" />
        </>
      )}

      <rect fill="#35211a" height="18" opacity={sign ? 1 : 0.8} rx="2.5" width="116" x="22" y="22" />
      {sign ? (
        <text
          fill="#fdeecb"
          fontFamily="var(--font-young-serif)"
          fontSize={cafe.name.length > 20 ? 7.5 : 10}
          textAnchor="middle"
          textLength={cafe.name.length > 28 ? 106 : undefined}
          x="80"
          y={cafe.name.length > 20 ? 33.6 : 34.5}
        >
          {cafe.name}
        </text>
      ) : (
        <rect fill="#fdeecb" height="3" opacity="0.75" rx="1.5" width={36 + (seed % 40)} x={62 - (seed % 40) / 2} y="29.5" />
      )}

      {/* Window */}
      <rect fill="#fffaf2" height="42" rx="2" width="80" x={windowX - 1} y="60" />
      <rect fill={glass} height="36" width="74" x={windowX + 2} y="63" />
      <g fill={inside}>
        <path d={`M${windowX + 20} 63v8m-5 4a5 5 0 0 1 10 0z`} stroke={inside} strokeWidth="1.2" />
        <path d={`M${windowX + 56} 63v5m-5 4a5 5 0 0 1 10 0z`} stroke={inside} strokeWidth="1.2" />
        <rect height="3" width="74" x={windowX + 2} y="94" />
        {cafe.work ? (
          <>
            <path d={`M${windowX + 27} 94l2.5-12h17l2.5 12z`} fill={open === false ? "#2b1e1b" : "#fffaf2"} stroke={inside} strokeWidth="1" />
            <circle cx={windowX + 38} cy="88" fill={awning} r="1.6" />
          </>
        ) : (
          <path d={`M${windowX + 32} 85h11v5a4 4 0 0 1-4 4h-3a4 4 0 0 1-4-4zm11 1.5h2.5a2 2 0 0 1 0 4H43`} fill="#fffaf2" stroke={inside} strokeWidth="1" />
        )}
      </g>
      <path d={`M${windowX + 39} 63v12`} stroke="#fffaf2" strokeWidth="1.5" />

      {/* Door */}
      <rect fill={awning} height="52" width="28" x={doorX} y="60" />
      <rect fill={glass} height="28" rx="1.5" width="18" x={doorX + 5} y="65" />
      <circle cx={doorRight ? doorX + 4 : doorX + 24} cy="98" fill="#f2c063" r="1.7" />

      {/* Awning */}
      {Array.from({ length: 9 }, (_, index) => (
        <path
          d={`M${17 + index * 14} 43h14l1 13a7.5 6 0 0 1-15 0z`}
          fill={striped && index % 2 ? "#fff6e6" : awning}
          key={index}
          transform={`translate(${(index - 4) * 0.9} 0)`}
        />
      ))}
      <rect fill="#35211a" height="2" opacity="0.25" width="130" x="15" y="42" />

      <rect fill="#35211a" height="5" opacity="0.18" width="160" x="0" y="111" />

      {cafe.outdoor ? (
        <g transform={`translate(${doorRight ? 34 : 106} 0)`}>
          <path d="M14 76v36" stroke="#6b4433" strokeWidth="2" />
          <path d="M-6 80a20 13 0 0 1 40 0z" fill="#f2c063" />
          <path d="M7 80a7 13 0 0 1 14 0z" fill="#fff6e6" />
          <path d="M3 99h22M7 99l-2 13M21 99l2 13" stroke="#6b4433" strokeLinecap="round" strokeWidth="2.4" />
        </g>
      ) : (
        plant > 0 && (
          <g transform={`translate(${doorRight ? 142 : 8} 0)`}>
            <path d="M5 98c-9-4-9-12-6-17 5 3 6 8 6 12 1-7 3-12 8-14 2 8 0 15-6 19z" fill="#4c6650" />
            <path d="M-1 98h12l-2 14H1z" fill="#b5673f" />
          </g>
        )
      )}
    </svg>
  );
}
