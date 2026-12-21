/** A brand as scene input: declared colour roles, copy and asset paths. Pure (no Pixi, no browser). */
import type { Palette } from "./theme";

export interface Brand {
  readonly slug: string;
  readonly name: string;
  /** Fills the scene palette: scenes read colours from here, never hardcode hex. */
  readonly palette: Palette;
  readonly copy: Readonly<Record<string, string>>;
  /** Variant -> path inside the brand folder, e.g. { primary: "assets/logo.svg" }. */
  readonly logos: Readonly<Record<string, string>>;
  /** Font family -> path inside the brand folder, loaded before the scene builds. */
  readonly fonts: Readonly<Record<string, string>>;
  readonly audio?: string;
  /** Scene time (seconds) of the still the kit exports; default is the last frame. */
  readonly stillAt?: number;
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const ASSET_EXTENSIONS = {
  logos: [".svg", ".png", ".webp"],
  fonts: [".ttf", ".otf", ".woff", ".woff2"],
  audio: [".mp3", ".wav", ".m4a", ".ogg"],
} as const;
type AssetKind = keyof typeof ASSET_EXTENSIONS;

function object(v: unknown, field: string): Record<string, unknown> {
  if (v === undefined) return {};
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error(`${field} must be an object`);
  return v as Record<string, unknown>;
}

function asset(kind: AssetKind, v: unknown, field: string): string {
  if (typeof v !== "string" || !v) throw new Error(`${field} must be a path string`);
  if (v.startsWith("/") || v.split("/").includes("..")) throw new Error(`${field} must stay inside the brand folder: ${v}`);
  if (!ASSET_EXTENSIONS[kind].some((ext) => v.toLowerCase().endsWith(ext)))
    throw new Error(`${field} must be ${ASSET_EXTENSIONS[kind].join(" or ")}: ${v}`);
  return v;
}

function assets(kind: AssetKind, v: unknown, field: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(object(v, field))) out[key] = asset(kind, value, `${field}.${key}`);
  return out;
}

/** Validate a parsed brand.json. Throws with the field that is wrong; never invents colours. */
export function parseBrand(slug: string, json: unknown): Brand {
  const root = object(json, "brand.json");
  if (typeof root.name !== "string" || !root.name.trim()) throw new Error("brand.json needs a name");
  const colors = object(root.colors, "colors");
  const hex = (key: string): string => {
    const v = colors[key];
    if (typeof v !== "string" || !HEX.test(v))
      throw new Error(`colors.${key} must be a hex colour like #1A0B3B (ask the user before inventing one)`);
    return v;
  };
  const accents = colors.accents;
  if (!Array.isArray(accents) || !accents.length || accents.some((a) => typeof a !== "string" || !HEX.test(a)))
    throw new Error("colors.accents must be a non-empty list of hex colours");

  const copy: Record<string, string> = {};
  for (const [key, value] of Object.entries(object(root.copy, "copy")))
    if (typeof value !== "string") throw new Error(`copy.${key} must be a string`);
    else copy[key] = value;

  const stillAt = root.stillAt;
  if (stillAt !== undefined && (typeof stillAt !== "number" || !(stillAt >= 0))) throw new Error("stillAt must be a number of seconds");

  return {
    slug,
    name: root.name,
    palette: { name: slug, bgTop: hex("bgTop"), bgBottom: hex("bgBottom"), colors: accents as string[], text: hex("text") },
    copy,
    logos: assets("logos", root.logos, "logos"),
    fonts: assets("fonts", root.fonts, "fonts"),
    ...(root.audio === undefined ? {} : { audio: asset("audio", root.audio, "audio") }),
    ...(stillAt === undefined ? {} : { stillAt: stillAt as number }),
  };
}

const luminance = (hex: string): number => {
  const h = hex.slice(1);
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast ratio between two hex colours (1 = identical, 21 = black on white). */
export const contrastRatio = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

/** Readability problems worth telling the user about; empty when the brand is fine. */
export const brandWarnings = (brand: Brand): string[] =>
  (["bgTop", "bgBottom"] as const)
    .filter((key) => contrastRatio(brand.palette.text, brand.palette[key]) < 4.5)
    .map((key) => `text ${brand.palette.text} on ${key} ${brand.palette[key]} has a contrast ratio under 4.5:1`);
