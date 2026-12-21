/** Brand showcase: logo reveal, brand name and tagline, all read from `this.brand`. Render with `--brand <slug>`. */
import { Text, type Sprite } from "pixi.js";
import { brandLogo } from "../../motionlab/brand-assets";
import { BurstLines, fit, gradientText, safeFrame } from "../../motionlab/fx";
import { MotionScene } from "../../motionlab/scene";
import { FONT } from "../../motionlab/theme";
import { easeOutBack, easeOutCubic, progress } from "../../motionlab/timing";

// --- Easy-to-tweak parameters -------------------------------------------------
const DURATION = 4;
const LOGO_WIDTH = 2.4;
const NAME_SIZE = 88;
const TAGLINE_SIZE = 30;
const TEXT_RASTER = 3; // rasterise text large and scale it down, like fx.gradientText

export class BrandShowcase extends MotionScene {
  readonly duration = DURATION;
  private burst!: BurstLines;
  private logo!: Sprite;
  private logoScale = 1;
  private name!: Text;
  private tagline!: Text;
  private nameX = 0;
  private taglineY = 0;

  build(): void {
    const { brand, palette: pal, spec } = this;
    if (!brand) throw new Error("BrandShowcase needs --brand <slug>");
    const texture = this.logos.primary;
    if (!texture) throw new Error(`brand '${brand.slug}' has no 'primary' logo`);
    const family = Object.keys(brand.fonts)[0] ?? FONT;

    // Everything sits inside the safe box (the banner band is short, so type shrinks with it):
    // logo left and text right when the box is wide, stacked otherwise.
    const safe = safeFrame(spec, 0.2);
    const wide = safe.width > safe.height * 1.8;
    const typeScale = Math.min(1, safe.height / 4);
    const logoWidth = wide ? Math.min(LOGO_WIDTH, safe.height * 0.8) : Math.min(LOGO_WIDTH, safe.width * 0.4);
    const [logoX, logoY] = wide ? [safe.left + logoWidth / 2, 0] : [0, safe.top + safe.height * 0.24];
    const textLeft = wide ? logoX + logoWidth / 2 + 0.4 : safe.left;
    const textWidth = safe.right - textLeft;
    const [nameX, nameY] = [textLeft + textWidth / 2, wide ? -safe.height * 0.16 : safe.top + safe.height * 0.62];
    const taglineY = wide ? safe.height * 0.24 : safe.top + safe.height * 0.76;

    this.burst = new BurstLines(pal.colors);
    this.burst.position.set(logoX, logoY);
    this.world.addChild(this.burst);

    this.logo = brandLogo(texture, logoWidth);
    this.logo.position.set(logoX, logoY);
    this.logoScale = this.logo.scale.x;
    this.world.addChild(this.logo);

    this.name = gradientText(brand.name.toUpperCase(), [pal.text, pal.colors[0]!], NAME_SIZE * typeScale, "bold", family);
    fit(this.name, textWidth);
    this.name.position.set(nameX, nameY);
    this.nameX = nameX;
    this.world.addChild(this.name);

    this.tagline = new Text({
      text: brand.copy.tagline ?? "",
      style: { fontFamily: family, fontSize: TAGLINE_SIZE * typeScale * TEXT_RASTER, fill: pal.text },
      resolution: 1,
    });
    this.tagline.anchor.set(0.5);
    this.tagline.scale.set(1 / (100 * TEXT_RASTER));
    fit(this.tagline, textWidth);
    this.tagline.position.set(nameX, taglineY);
    this.taglineY = taglineY;
    this.world.addChild(this.tagline);
  }

  update(t: number): void {
    // Logo pops in, rays fire behind it and fade.
    const pop = progress(t, 0.2, 0.9);
    this.logo.alpha = pop;
    this.logo.scale.set(this.logoScale * (0.6 + 0.4 * easeOutBack(pop)));
    this.burst.visible = t > 0.3 && t < 1.5;
    if (this.burst.visible) this.burst.set(easeOutCubic(progress(t, 0.3, 0.5)), progress(t, 0.8, 0.7));

    // Name slides in from the right, tagline rises under it, then everything holds.
    const n = progress(t, 0.9, 0.8);
    this.name.alpha = n;
    this.name.x = this.nameX + (1 - easeOutCubic(n)) * 0.6;
    const g = progress(t, 1.4, 0.7);
    this.tagline.alpha = g;
    this.tagline.y = this.taglineY + (1 - easeOutCubic(g)) * 0.4;
  }
}
