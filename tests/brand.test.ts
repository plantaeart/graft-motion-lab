import { describe, expect, it } from "vitest";
import { brandWarnings, contrastRatio, parseBrand } from "../motionlab/brand";

const full = {
  name: "Acme",
  colors: { bgTop: "#101014", bgBottom: "#050507", accents: ["#FF4D2E", "#FFD166"], text: "#FFFFFF" },
  copy: { tagline: "We build things", url: "acme.example" },
  logos: { primary: "assets/logo.svg", mono: "assets/logo-mono.png" },
  fonts: { "Acme Sans": "assets/AcmeSans.ttf" },
  audio: "assets/jingle.mp3",
  stillAt: 1.2,
};
const colors = { bgTop: "#101014", bgBottom: "#050507", accents: ["#FF4D2E"], text: "#FFFFFF" };

describe("parseBrand", () => {
  it("reads the declared colour roles into a palette", () => {
    const b = parseBrand("acme", full);
    expect(b.name).toBe("Acme");
    expect(b.palette).toEqual({ name: "acme", bgTop: "#101014", bgBottom: "#050507", colors: ["#FF4D2E", "#FFD166"], text: "#FFFFFF" });
  });
  it("reads copy, logos, fonts, audio and the still time", () => {
    const b = parseBrand("acme", full);
    expect(b.copy).toEqual({ tagline: "We build things", url: "acme.example" });
    expect(b.logos).toEqual({ primary: "assets/logo.svg", mono: "assets/logo-mono.png" });
    expect(b.fonts).toEqual({ "Acme Sans": "assets/AcmeSans.ttf" });
    expect(b.audio).toBe("assets/jingle.mp3");
    expect(b.stillAt).toBe(1.2);
  });
  it("keeps copy, logos, fonts and audio optional", () => {
    const b = parseBrand("acme", { name: "Acme", colors });
    expect([b.copy, b.logos, b.fonts, b.audio, b.stillAt]).toEqual([{}, {}, {}, undefined, undefined]);
  });
  it("refuses a brand without a name", () => {
    expect(() => parseBrand("acme", { colors })).toThrow(/name/);
  });
  it("refuses a colour that is not hex", () => {
    expect(() => parseBrand("acme", { name: "Acme", colors: { ...colors, text: "white" } })).toThrow(/colors\.text/);
  });
  it("refuses an empty accent list", () => {
    expect(() => parseBrand("acme", { name: "Acme", colors: { ...colors, accents: [] } })).toThrow(/accents/);
  });
  it("refuses assets that leave the brand folder", () => {
    expect(() => parseBrand("acme", { name: "Acme", colors, logos: { primary: "../other/logo.svg" } })).toThrow(/inside the brand folder/);
    expect(() => parseBrand("acme", { name: "Acme", colors, logos: { primary: "/etc/logo.svg" } })).toThrow(/inside the brand folder/);
  });
  it("refuses an asset whose type does not match its field", () => {
    expect(() => parseBrand("acme", { name: "Acme", colors, fonts: { Head: "assets/logo.svg" } })).toThrow(/fonts\.Head/);
  });
});

describe("readability", () => {
  it("computes the WCAG contrast ratio", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
  });
  it("warns when the text is hard to read on a background", () => {
    const b = parseBrand("acme", { name: "Acme", colors: { ...colors, bgTop: "#FFFFFF" } });
    expect(brandWarnings(b)).toEqual([expect.stringMatching(/bgTop/)]);
    expect(brandWarnings(parseBrand("acme", full))).toEqual([]);
  });
});
