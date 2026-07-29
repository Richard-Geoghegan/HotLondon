// §3.4 — exactly four pixel sprites, built as inline SVG <rect> grids so they
// stay crisp at any size with zero image assets. flame / ice / walker / pin.

export type SpriteName = "flame" | "ice" | "walker" | "pin";

// Each sprite is an 8-row grid of characters; each char maps to a fill color
// via the sprite's palette. "." is transparent (no rect emitted).
interface SpriteDef {
  grid: string[];
  palette: Record<string, string>;
}

const SPRITES: Record<SpriteName, SpriteDef> = {
  flame: {
    palette: { r: "#ff3b1f", o: "#f97316", y: "#fbbf24", w: "#fff3ec" },
    grid: [
      "...oo...",
      "..orro..",
      "..orro..",
      ".oryyro.",
      ".oywwyo.",
      "orywwyro",
      "oryyyyro",
      ".orrrro.",
    ],
  },
  ice: {
    palette: { c: "#38bdf8", b: "#0ea5e9", w: "#ffffff", l: "#eaf6ff" },
    grid: [
      "..wwww..",
      ".wllllw.",
      "wlccccw.",
      "wcccbcw.",
      "wcbcccw.",
      "wlccccw.",
      ".wbbbbw.",
      "..wwww..",
    ],
  },
  walker: {
    palette: { d: "#05202b", a: "#0ea5e9" },
    grid: [
      "..dd....",
      "..dd....",
      ".addda..",
      "ddddddd.",
      "..dd.d..",
      "..dd.d..",
      ".dd..dd.",
      ".d....d.",
    ],
  },
  pin: {
    palette: { p: "#ff0844", w: "#fff3ec", s: "#333333" },
    grid: [
      ".ppppp..",
      ".pwwwp..",
      ".ppppp..",
      ".ppppp..",
      "..s.....",
      "..s.....",
      "..s.....",
      "..s.....",
    ],
  },
};

// Build the same sprite as a standalone SVG markup string — used for MapLibre
// markers (§3.6), which need a plain DOM element rather than a React node.
export function renderSpriteSvg(name: SpriteName, size = 28): string {
  const def = SPRITES[name];
  const rows = def.grid.length;
  const cols = def.grid[0].length;
  let rects = "";
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const ch = def.grid[y][x];
      if (ch === ".") continue;
      const fill = def.palette[ch];
      if (!fill) continue;
      rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`;
    }
  }
  return `<svg class="pixel-sprite" width="${size}" height="${size}" viewBox="0 0 ${cols} ${rows}" xmlns="http://www.w3.org/2000/svg">${rects}</svg>`;
}

const INTENSITY_SCALE: Record<0 | 1 | 2, number> = {
  0: 1,
  1: 1.2,
  2: 1.5,
};

interface PixelSpriteProps {
  name: SpriteName;
  intensity?: 0 | 1 | 2;
  /** base edge length in px before intensity scaling (default 24). */
  size?: number;
  className?: string;
  title?: string;
}

export function PixelSprite({
  name,
  intensity = 1,
  size = 24,
  className = "",
  title,
}: PixelSpriteProps) {
  const def = SPRITES[name];
  const rows = def.grid.length;
  const cols = def.grid[0].length;
  const edge = size * INTENSITY_SCALE[intensity];

  // Only intensity 2 flickers — animating every sprite is visually noisy on a
  // single-screen layout (§3.4).
  const animates = intensity === 2 && name === "flame";

  const rects: JSX.Element[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const ch = def.grid[y][x];
      if (ch === ".") continue;
      const fill = def.palette[ch];
      if (!fill) continue;
      rects.push(
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={fill} />,
      );
    }
  }

  return (
    <svg
      className={`pixel-sprite ${animates ? "animate-flicker" : ""} ${className}`}
      width={edge}
      height={edge}
      viewBox={`0 0 ${cols} ${rows}`}
      role="img"
      aria-label={title ?? name}
    >
      {title ? <title>{title}</title> : null}
      {rects}
    </svg>
  );
}

export default PixelSprite;
