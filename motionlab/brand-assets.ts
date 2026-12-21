/** Browser side of a brand: logo textures and fonts, loaded before the scene builds. */
import { Assets, Sprite, type Texture } from "pixi.js";
import type { Brand } from "./brand";

/** URL of an asset inside the brand folder (parseBrand keeps those paths inside it). */
const brandUrl = (brand: Brand, path: string): string =>
  `/brands/${encodeURIComponent(brand.slug)}/${path.split("/").map(encodeURIComponent).join("/")}`;

/** Load every logo variant as a texture and register every brand font family. */
export async function loadBrand(brand: Brand): Promise<Record<string, Texture>> {
  const [logos] = await Promise.all([
    Promise.all(Object.entries(brand.logos).map(async ([variant, path]) => [variant, await Assets.load<Texture>(brandUrl(brand, path))] as const)),
    ...Object.entries(brand.fonts).map(async ([family, path]) => {
      const face = new FontFace(family, `url(${brandUrl(brand, path)})`);
      await face.load();
      document.fonts.add(face);
    }),
  ]);
  return Object.fromEntries(logos);
}

/** Sprite for a logo texture, centred and scaled to `width` scene units (aspect kept). */
export function brandLogo(texture: Texture, width: number): Sprite {
  const sprite = new Sprite(texture);
  sprite.anchor.set(0.5);
  sprite.scale.set(width / texture.width);
  return sprite;
}
