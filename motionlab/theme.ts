/** Vibrant palettes. Scenes take colors from here, never hardcode hex values. */

export const FONT = "Inter, 'DejaVu Sans', sans-serif";
export const DEFAULT_PALETTE = "neon";

export interface Palette {
  readonly name: string;
  readonly bgTop: string;
  readonly bgBottom: string;
  readonly colors: readonly string[];
  readonly text: string;
}

const p = (name: string, bgTop: string, bgBottom: string, colors: string[]): Palette => ({
  name, bgTop, bgBottom, colors, text: "#FFFFFF",
});

export const PALETTES: Record<string, Palette> = {
  neon: p("neon", "#1A0B3B", "#07031A", ["#FF2E88", "#7C4DFF", "#00E5FF", "#FFE066"]),
  sunset: p("sunset", "#2B0A3D", "#10041A", ["#FF512F", "#F09819", "#FF2E88", "#FFD166"]),
  aurora: p("aurora", "#062B3A", "#02101A", ["#00F5A0", "#00D9F5", "#7B5CFF", "#F5FF6B"]),
  electric: p("electric", "#0B0B24", "#03030D", ["#39FF14", "#FF00E5", "#00F0FF", "#FFFB00"]),
  // Soft pastels, ordered so neighbours differ clearly in hue (good for full-screen washes).
  calm: p("calm", "#2A2640", "#14122A", ["#F0A8B4", "#F0E4A8", "#B4F0A8", "#A8F0E4", "#A8B4F0", "#E4A8F0"]),
};

export function getPalette(name?: string | null): Palette {
  const key = name || DEFAULT_PALETTE;
  const pal = PALETTES[key];
  if (!pal) throw new Error(`unknown palette '${key}'; choose from ${Object.keys(PALETTES).sort().join(", ")}`);
  return pal;
}
