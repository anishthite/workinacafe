import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// Shared by opengraph-image.tsx and twitter-image.tsx so the two stay in sync.
export const ogSize = { width: 1200, height: 630 } as const;
export const ogContentType = "image/png";
export const ogAlt = "workina.cafe. San Francisco cafés to work from. A row of three small café storefronts with striped awnings.";

const SHOPS = [
  { wall: "#d8917a", awning: "#4c6650", height: 250 },
  { wall: "#e8b48a", awning: "#b5432a", height: 300 },
  { wall: "#a5bbb4", awning: "#7c3626", height: 264 },
];

function Shop({ wall, awning, height }: (typeof SHOPS)[number]) {
  return (
    <svg height={height} viewBox={`0 0 300 ${height}`} width={300}>
      <rect fill={wall} height={height} width="300" />
      <rect fill="#35211a" height="34" opacity="0.85" rx="5" width="252" x="24" y={height - 216} />
      <rect fill="#fdeecb" height="6" rx="3" width="110" x="95" y={height - 202} />
      <rect fill="#fffaf2" height="100" rx="4" width="166" x="24" y={height - 130} />
      <rect fill="#ffd98c" height="88" width="154" x="30" y={height - 124} />
      <path d={`M84 ${height - 36}l5-28h36l5 28z`} fill="#fffaf2" stroke="#8a4f2d" strokeWidth="2" />
      <rect fill={awning} height="130" width="62" x="214" y={height - 130} />
      <rect fill="#ffd98c" height="66" rx="3" width="40" x="225" y={height - 112} />
      {Array.from({ length: 10 }, (_, index) => (
        <path
          d={`M${index * 30} ${height - 172}h30v32a15 13 0 0 1-30 0z`}
          fill={index % 2 ? "#fff6e6" : awning}
          key={index}
        />
      ))}
    </svg>
  );
}

export async function renderOgImage() {
  const font = await readFile(join(process.cwd(), "assets/YoungSerif-Regular.ttf"));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#f9d9a6",
          color: "#35211a",
          fontFamily: "Young Serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", padding: "52px 72px 0" }}>
          <div style={{ fontSize: 34, color: "#b5432a" }}>workina.cafe</div>
          <div style={{ fontSize: 76, lineHeight: 1.05, marginTop: 14 }}>San Francisco cafés to work from</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 36 }}>
            {SHOPS.map((shop) => (
              <Shop key={shop.wall} {...shop} />
            ))}
          </div>
          <div style={{ height: 26, backgroundColor: "#caa27c" }} />
        </div>
      </div>
    ),
    { ...ogSize, fonts: [{ name: "Young Serif", data: font, weight: 400, style: "normal" }] },
  );
}
