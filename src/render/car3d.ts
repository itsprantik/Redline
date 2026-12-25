import * as THREE from 'three';
import { TYRES, type Livery, type Tyre } from '../data/liveries';

export interface CarModel {
  group: THREE.Group;
  wheels: THREE.Group[];
  /** DRS flap pivot. */
  flap: THREE.Group;
  brake: THREE.MeshPhongMaterial;
}

const paint = (color: THREE.ColorRepresentation) => new THREE.MeshPhongMaterial({ color, shininess: 80 });

function numberPlate(l: Livery): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const c = canvas.getContext('2d')!;
  c.fillStyle = l.primary;
  c.fillRect(0, 0, 256, 64);
  c.fillStyle = l.secondary;
  c.fillRect(0, 54, 256, 10);
  c.fillStyle = '#fff';
  c.strokeStyle = '#000';
  c.lineWidth = 6;
  c.font = 'italic 800 46px "Chakra Petch", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.strokeText(l.number, 128, 30);
  c.fillText(l.number, 128, 30);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.42), new THREE.MeshBasicMaterial({ map }));
}

/** An open-wheel car facing -z, so the chase camera sees its tail. */
export function buildCar(l: Livery, tyre: Tyre): CarModel {
  const group = new THREE.Group();
  const body = paint(l.primary);
  const second = paint(l.secondary);
  const accent = paint(l.accent);
  const carbon = paint(0x14151a);
  const rubber = new THREE.MeshPhongMaterial({ color: 0x0d0d10, shininess: 8 });
  const compound = new THREE.MeshBasicMaterial({ color: TYRES[tyre].color });

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = group) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const box = (mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, parent?: THREE.Object3D) =>
    add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
  /** A tapered body section lying along z. */
  const hull = (mat: THREE.Material, front: number, rear: number, len: number, x: number, y: number, z: number, flat = 1) => {
    const geo = new THREE.CylinderGeometry(rear, front, len, 12).rotateX(Math.PI / 2).scale(1, flat, 1);
    return add(geo, mat, x, y, z);
  };
  /** A thin rod between two points. */
  const rod = (a: [number, number, number], b: [number, number, number]) => {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const mesh = add(new THREE.CylinderGeometry(0.025, 0.025, from.distanceTo(to), 6), carbon, 0, 0, 0);
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
  };

  // Floor and diffuser.
  box(carbon, 1.6, 0.07, 3.2, 0, 0.18, 0.2);
  for (const x of [-0.45, -0.15, 0.15, 0.45]) box(carbon, 0.04, 0.22, 0.5, x, 0.27, 1.95);

  // Nose, cockpit, engine cover, gearbox.
  hull(body, 0.1, 0.34, 1.9, 0, 0.45, -1.75, 0.75);
  hull(body, 0.34, 0.42, 1.2, 0, 0.47, -0.2, 0.8);
  hull(body, 0.42, 0.14, 2, 0, 0.55, 1.35, 1.05);
  box(second, 0.05, 0.3, 1.1, 0, 0.9, 1.15);
  hull(carbon, 0.12, 0.1, 0.5, 0, 0.55, 2.4);

  // Sidepods.
  for (const s of [-1, 1]) {
    hull(second, 0.3, 0.12, 1.8, s * 0.55, 0.42, 0.65, 0.8);
    box(accent, 0.05, 0.08, 1.4, s * 0.83, 0.42, 0.35);
  }

  // Airbox, camera, helmet, halo, mirrors.
  hull(body, 0.2, 0.1, 0.9, 0, 0.93, 0.6);
  box(carbon, 0.3, 0.06, 0.14, 0, 1.17, 0.35);
  add(new THREE.SphereGeometry(0.2, 14, 10), paint(l.helmet), 0, 0.86, -0.1);
  add(new THREE.TorusGeometry(0.36, 0.045, 8, 20, Math.PI).rotateX(Math.PI / 2), carbon, 0, 0.99, -0.15);
  rod([0, 0.99, -0.5], [0, 0.6, -0.75]);
  for (const s of [-1, 1]) {
    rod([s * 0.36, 0.99, -0.15], [s * 0.36, 0.6, 0.15]);
    box(accent, 0.22, 0.12, 0.1, s * 0.66, 0.82, -0.45);
  }

  // Front wing.
  box(accent, 2, 0.05, 0.45, 0, 0.17, -2.65);
  box(body, 1.9, 0.05, 0.2, 0, 0.27, -2.5);
  for (const s of [-1, 1]) box(body, 0.06, 0.28, 0.6, s * 1.02, 0.28, -2.6);

  // Rear wing: pylon, beam wing, endplates, main plane with number, DRS flap.
  box(carbon, 0.1, 0.55, 0.2, 0, 0.82, 2.3);
  box(accent, 1.2, 0.05, 0.28, 0, 0.78, 2.45);
  for (const s of [-1, 1]) {
    box(body, 0.07, 0.75, 0.75, s * 0.9, 1.1, 2.35);
    box(second, 0.08, 0.12, 0.76, s * 0.9, 1.3, 2.35);
  }
  box(carbon, 1.74, 0.06, 0.4, 0, 1.06, 2.35);
  const plate = numberPlate(l);
  plate.position.set(0, 1.09, 2.57);
  group.add(plate);
  const flap = new THREE.Group();
  flap.position.set(0, 1.42, 2.65);
  box(accent, 1.74, 0.2, 0.05, 0, 0, 0, flap);
  group.add(flap);

  const brake = new THREE.MeshPhongMaterial({ color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.2 });
  box(brake, 0.14, 0.14, 0.08, 0, 0.5, 2.68);

  // Wheels and suspension.
  const wheels: THREE.Group[] = [];
  for (const [r, width, x, z] of [
    [0.45, 0.38, 0.98, -1.7],
    [0.5, 0.55, 0.98, 1.65],
  ]) {
    for (const s of [-1, 1]) {
      const wheel = new THREE.Group();
      wheel.position.set(s * x, r, z);
      add(new THREE.CylinderGeometry(r, r, width, 22).rotateZ(Math.PI / 2), rubber, 0, 0, 0, wheel);
      const face = s * (width / 2 + 0.005);
      add(new THREE.TorusGeometry(r * 0.72, 0.028, 6, 28).rotateY(Math.PI / 2), compound, face, 0, 0, wheel);
      add(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.02, 18).rotateZ(Math.PI / 2), carbon, face, 0, 0, wheel);
      box(second, 0.02, r * 1.05, 0.07, face + s * 0.012, 0, 0, wheel);
      // Tread marks make the spin visible from behind.
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        box(carbon, width * 0.9, 0.015, 0.06, 0, Math.cos(a) * r, Math.sin(a) * r, wheel).rotation.x = a;
      }
      group.add(wheel);
      wheels.push(wheel);
      rod([s * 0.25, 0.55, z - 0.3], [s * (x - width / 2), r, z]);
      rod([s * 0.25, 0.55, z + 0.3], [s * (x - width / 2), r, z]);
      rod([s * 0.25, 0.32, z], [s * (x - width / 2), r - 0.15, z]);
    }
  }

  return { group, wheels, flap, brake };
}

export function disposeObject(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
    o.geometry.dispose();
    (o.material as THREE.MeshBasicMaterial).map?.dispose();
    (o.material as THREE.Material).dispose();
  });
}