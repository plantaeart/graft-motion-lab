/** 2D + 3D demo: a three.js cube orbited by the camera, in front of Pixi glow rings, under a Pixi title. */
import { Graphics } from "pixi.js";
import * as THREE from "three";
import { drawGlowCircle, gradientText, orient } from "../../motionlab/fx";
import { MotionScene } from "../../motionlab/scene";
import { ThreeLayer } from "../../motionlab/three";
import { CAMERA_RADIUS, cameraOrbit, cubeRotation, DURATION, introScale } from "./logic";

// --- Easy-to-tweak parameters -------------------------------------------------
const TITLE = "2D + 3D";
const CUBE_SIZE = 1.8;
const RING_COUNT = 4;

export class CubeOrbit extends MotionScene {
  readonly duration = DURATION;
  private layer!: ThreeLayer;
  private cube = new THREE.Group();
  private rings: Graphics[] = [];

  build(): void {
    const { palette: pal, spec } = this;

    for (let i = 0; i < RING_COUNT; i++) {
      const g = new Graphics();
      g.position.set(0, orient(spec, 0, -1.2));
      this.world.addChild(g);
      this.rings.push(g);
    }

    this.layer = new ThreeLayer(spec, CAMERA_RADIUS);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE),
      new THREE.MeshStandardMaterial({ color: pal.colors[1], metalness: 0.3, roughness: 0.35 }),
    );
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(mesh.geometry),
      new THREE.LineBasicMaterial({ color: pal.colors[2] }),
    );
    this.cube.add(mesh, edges);
    this.layer.scene.add(this.cube, new THREE.AmbientLight(0xffffff, 1.4));
    const key = new THREE.DirectionalLight(pal.colors[0]!, 4);
    key.position.set(4, 5, 3);
    const rim = new THREE.DirectionalLight(pal.colors[2]!, 3);
    rim.position.set(-4, -2, -3);
    this.layer.scene.add(key, rim);
    this.layer.sprite.position.set(0, orient(spec, 0, -1.2));
    this.world.addChild(this.layer.sprite);

    const title = gradientText(TITLE, pal.colors, 96);
    title.position.set(0, orient(spec, 3.2, 4.8));
    this.world.addChild(title);
  }

  update(t: number): void {
    this.rings.forEach((g, i) => {
      const pulse = 0.1 * Math.sin((2 * Math.PI * t) / DURATION * 2 + i);
      drawGlowCircle(g, 1.3 + 0.4 * i + pulse, this.palette.colors[i % this.palette.colors.length]!);
    });
    const r = cubeRotation(t);
    this.cube.rotation.set(r.x, r.y, 0);
    this.cube.scale.setScalar(Math.max(introScale(t), 1e-4));
    const c = cameraOrbit(t);
    this.layer.camera.position.set(c.x, c.y, c.z);
    this.layer.camera.lookAt(0, 0, 0);
    this.layer.render();
  }
}
