/**
 * ThreeLayer: a three.js scene rendered offscreen into a canvas, shown in Pixi as a sprite.
 * One shared timeline: call `layer.render()` from the scene's update(t) after posing the 3D objects.
 *
 * The layer covers the whole frame (scene units), transparent where nothing is drawn, so Pixi 2D
 * objects can sit behind (add the layer later) or in front of it.
 */
import { CanvasSource, Sprite, Texture } from "pixi.js";
import * as THREE from "three";
import type { RenderSpec } from "./formats";

export class ThreeLayer {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly sprite: Sprite;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly source: CanvasSource;

  /** `distance`: camera distance to the origin; the field of view is set so 1 three.js unit = 1 scene unit there. */
  constructor(spec: RenderSpec, distance: number) {
    const fov = (2 * Math.atan(spec.frameHeight / 2 / distance) * 180) / Math.PI;
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(spec.width, spec.height, false);
    this.renderer.setClearColor(0x000000, 0);
    this.camera = new THREE.PerspectiveCamera(fov, spec.width / spec.height, 0.1, 100);
    this.source = new CanvasSource({ resource: this.renderer.domElement });
    this.sprite = new Sprite(new Texture({ source: this.source }));
    this.sprite.anchor.set(0.5);
    this.sprite.width = spec.frameWidth;
    this.sprite.height = spec.frameHeight;
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
    this.source.update();
  }

  destroy(): void {
    this.renderer.dispose();
    this.sprite.destroy(true);
  }
}
