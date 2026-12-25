import * as THREE from 'three';
import type { Livery, Tyre } from '../data/liveries';
import type { VenueId, Weather } from '../data/venues';
import { buildCar, disposeObject, type CarModel } from './car3d';
import { THEME } from './scene3d';

export interface ShowcaseConfig {
  livery: Livery;
  tyre: Tyre;
  venue: VenueId;
  weather: Weather;
}

/** A turning 3D car on a stage: the menu hero and the race setup preview. */
export class Showcase {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(35, 2, 0.1, 100);
  private readonly stage = new THREE.Group();
  private readonly floor = new THREE.MeshLambertMaterial();
  private readonly rain: THREE.Points;
  private car: CarModel | null = null;
  private raf = 0;
  private w = 0;
  private last = 0;
  private time = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private cfg: ShowcaseConfig,
    private readonly height: number,
    private readonly cruise = 170,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    canvas.style.height = `${height}px`;

    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(4, 8, 6);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x333344, 1.5), sun, this.stage);

    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.15, 48), this.floor);
    disc.position.y = -0.08;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.4, 0.04, 6, 64).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xe8132b }),
    );
    this.stage.add(disc, ring);

    const pts = new Float32Array(600 * 3).map((_, i) => Math.random() * 14 - (i % 3 === 1 ? 2 : 7));
    this.rain = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pts, 3)),
      new THREE.PointsMaterial({ color: 0xc8dcff, size: 0.05 }),
    );
    this.scene.add(this.rain);
    this.apply();
  }

  set(cfg: Partial<ShowcaseConfig>): void {
    this.cfg = { ...this.cfg, ...cfg };
    this.apply();
  }

  start(): void {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.last = performance.now();
    const loop = (now: number): void => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.frame(still ? 0 : dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    disposeObject(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private apply(): void {
    if (this.car) {
      this.stage.remove(this.car.group);
      disposeObject(this.car.group);
    }
    this.car = buildCar(this.cfg.livery, this.cfg.tyre);
    this.stage.add(this.car.group);

    const theme = THEME[this.cfg.venue];
    const wet = this.cfg.weather === 'wet';
    this.scene.background = new THREE.Color(theme.sky).multiplyScalar(wet ? 0.35 : 0.55);
    this.floor.color.set(theme.road);
    this.rain.visible = wet;
  }

  private frame(dt: number): void {
    const w = this.canvas.clientWidth;
    if (!w || !this.car) return;
    if (w !== this.w) {
      this.w = w;
      this.renderer.setSize(w, this.height, false);
      this.camera.aspect = w / this.height;
      this.camera.updateProjectionMatrix();
    }
    this.time += dt;
    this.stage.rotation.y = 0.7 + this.time * 0.6;
    for (const wheel of this.car.wheels) wheel.rotation.x -= this.cruise * dt * 0.03;
    this.car.flap.rotation.x = Math.sin(this.time) > 0.5 ? -1.2 : 0;
    this.rain.position.y = -((this.time * 14) % 2);
    this.camera.position.set(0, 2.8 + Math.sin(this.time * 0.7) * 0.4, 8);
    this.camera.lookAt(0, 0.4, 0);
    this.renderer.render(this.scene, this.camera);
  }
}