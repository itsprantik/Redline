import * as THREE from 'three';
import { CRASH_SECONDS, type Car, type Race } from '../game/race';
import type { VenueId, Weather } from '../data/venues';
import { buildCar, disposeObject, type CarModel } from './car3d';

const LANE = 4;
/** Metres of track per character of text. */
const M_PER_CHAR = 1.4;
const SPAN = 240;

export const THEME: Record<VenueId, { sky: number; ground: number; road: number; prop: number; cone: boolean }> = {
  dusk: { sky: 0x6b2d5c, ground: 0x231a2e, road: 0x262330, prop: 0x8a5a83, cone: false },
  night: { sky: 0x070b1f, ground: 0x0a0d18, road: 0x1a1c25, prop: 0x2a6cff, cone: false },
  day: { sky: 0x8fd0ff, ground: 0xc9975f, road: 0x46454d, prop: 0x2f7a3a, cone: true },
  alpine: { sky: 0xa6b5c4, ground: 0x3f5a42, road: 0x353a43, prop: 0x16352c, cone: true },
};

/** Chase-camera 3D view: the player stays at z = 0 and the track scrolls towards the camera. */
export class Scene3D {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 2, 0.1, 400);
  private readonly box = new THREE.BoxGeometry(1, 1, 1);
  private readonly materials = new Map<number, THREE.MeshLambertMaterial>();
  private readonly cars = new Map<string, CarModel>();
  private readonly scrollers: { group: THREE.Group; period: number }[] = [];
  private readonly finish = new THREE.Group();
  private rain: THREE.Points | null = null;
  private readonly smoke = new THREE.Group();
  private dist = 0;
  private w = 0;
  private h = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    lanes: number,
    venue: VenueId,
    weather: Weather,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const t = THEME[venue];
    const wet = weather === 'wet';
    const sky = new THREE.Color(t.sky).multiplyScalar(wet ? 0.6 : 1);
    this.scene.background = sky;
    this.scene.fog = new THREE.Fog(sky, wet ? 30 : 60, wet ? 150 : 220);
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(5, 12, 8);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x333344, 1.4), sun);

    const roadW = Math.max(3, lanes) * LANE;
    this.scene.add(
      this.block(t.ground, 400, 0.1, 500, 0, -0.2, -200),
      this.block(t.road, roadW, 0.1, 500, 0, -0.05, -200),
    );

    const dashes = this.scroller(8);
    const kerbs = this.scroller(4);
    const props = this.scroller(20);
    for (let z = 16; z > -SPAN; z -= 8) {
      for (let i = 1; i * LANE < roadW; i++) dashes.add(this.block(0x9a9aa6, 0.12, 0.02, 3, i * LANE - roadW / 2, 0.01, z));
    }
    for (const side of [-1, 1]) {
      for (let z = 16; z > -SPAN; z -= 4) {
        kerbs.add(
          this.block(0xe10600, 0.8, 0.12, 2, side * (roadW / 2 + 0.4), 0, z),
          this.block(0xecedf2, 0.8, 0.12, 2, side * (roadW / 2 + 0.4), 0, z - 2),
        );
      }
      const cone = new THREE.ConeGeometry(1.4, 5, 7);
      for (let z = 0; z > -SPAN; z -= 20) {
        const prop = t.cone ? new THREE.Mesh(cone, this.mat(t.prop)) : this.block(t.prop, 3, 6, 8, 0, 0, 0);
        prop.position.set(side * (roadW / 2 + 6), t.cone ? 2.5 : 3, z);
        props.add(prop, this.block(0xd9d9de, 0.3, 1, 19, side * (roadW / 2 + 1.8), 0.5, z));
      }
    }

    for (let i = 0; i * 1 < roadW; i++) {
      for (let row = 0; row < 2; row++) {
        this.finish.add(this.block((i + row) % 2 ? 0x111111 : 0xffffff, 1, 0.03, 1, i - roadW / 2 + 0.5, 0.02, -row));
      }
    }
    this.scene.add(this.finish);

    const puff = new THREE.SphereGeometry(0.45, 8, 6);
    const grey = new THREE.MeshLambertMaterial({ color: 0xcccccc, transparent: true, opacity: 0.45, depthWrite: false });
    for (let i = 0; i < 24; i++) this.smoke.add(new THREE.Mesh(puff, grey));
    this.scene.add(this.smoke);

    if (wet) {
      const pts = new Float32Array(1500 * 3).map((_, i) => Math.random() * (i % 3 === 1 ? 12 : 40) - (i % 3 === 1 ? 0 : 20));
      const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pts, 3));
      this.rain = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xc8dcff, size: 0.07 }));
      this.scene.add(this.rain);
    }
  }

  resize(): void {
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    if (!this.w || !this.h) return;
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }

  render(race: Race, dt: number): void {
    // The phone keyboard changes the canvas size at any moment.
    if (this.canvas.clientWidth !== this.w || this.canvas.clientHeight !== this.h) this.resize();
    const speed = race.speed.speed;
    this.dist += (speed / 3.6) * dt;
    for (const s of this.scrollers) s.group.position.z = this.dist % s.period;

    const mine = race.player.progress * race.total;
    let playerX = 0;
    race.cars.forEach((car, i) => {
      const view = this.cars.get(car.id) ?? this.addCar(car, i, race.cars.length);
      const gap = car.progress * race.total - mine;
      const z = Math.max(-200, Math.min(20, -gap * M_PER_CHAR));
      view.group.position.z += (z - view.group.position.z) * Math.min(1, dt * 6);
      view.brake.emissiveIntensity = car.brake > 0.1 ? 1 : 0.2;
      view.flap.rotation.x += ((car.drs ? -1.2 : 0) - view.flap.rotation.x) * Math.min(1, dt * 9);
      for (const wheel of view.wheels) wheel.rotation.x -= car.speed * dt * 0.06;
      // Two full turns that slow down and end facing forwards.
      const left = car.spin / CRASH_SECONDS;
      view.group.rotation.y = left * left * Math.PI * 4;
      if (car.isPlayer) playerX = view.group.position.x;
    });
    this.finish.position.z = -(race.total - mine) * M_PER_CHAR;

    if (this.rain) this.rain.position.y = -((performance.now() / 60) % 6);

    const spin = race.player.spin;
    this.smoke.visible = spin > 0;
    this.smoke.position.x = playerX;
    const age = CRASH_SECONDS - spin;
    this.smoke.children.forEach((p, i) => {
      const k = (age * 0.8 + i / 24) % 1;
      p.position.set(Math.sin(i * 2.4) * (0.6 + k * 1.8), 0.3 + k * 2, Math.cos(i * 2.4) * (1 + k * 1.5));
      p.scale.setScalar((0.4 + k * 1.6) * Math.min(1, spin));
    });

    const shake = Math.max(0, spin - 2) * 0.25;
    this.camera.position.set(playerX * 0.85 + (Math.random() - 0.5) * shake, 2.7 + (Math.random() - 0.5) * shake, 6.4);
    this.camera.lookAt(playerX * 0.9, 0.7, -8);
    // Tall, narrow screens need a wider view to keep the side lanes visible.
    const fov = 60 + Math.max(0, 1.6 - this.camera.aspect) * 25 + Math.min(18, speed / 19);
    if (Math.abs(fov - this.camera.fov) > 0.1) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    disposeObject(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private mat(color: number): THREE.MeshLambertMaterial {
    let m = this.materials.get(color);
    if (!m) this.materials.set(color, (m = new THREE.MeshLambertMaterial({ color })));
    return m;
  }

  private block(color: number, w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh {
    const mesh = new THREE.Mesh(this.box, this.mat(color));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    return mesh;
  }

  private scroller(period: number): THREE.Group {
    const group = new THREE.Group();
    this.scrollers.push({ group, period });
    this.scene.add(group);
    return group;
  }

  private addCar(car: Car, index: number, count: number): CarModel {
    const view = buildCar(car.livery, car.tyre);
    // The player (last in the list) takes the second lane so rivals sit on both sides.
    const lane = car.isPlayer ? Math.min(1, count - 1) : index === 0 ? 0 : index + 1;
    view.group.position.x = (lane - (count - 1) / 2) * LANE;
    this.scene.add(view.group);
    this.cars.set(car.id, view);
    return view;
  }
}
