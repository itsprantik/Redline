import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { TYRES, type Livery, type Tyre } from '../data/liveries';

export interface CarModel {
  group: THREE.Group;
  wheels: THREE.Object3D[];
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

let model: Promise<THREE.Group> | null = null;

/** The car mesh is downloaded once and shared by every car. */
export function loadCar(): Promise<THREE.Group> {
  model ??= new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync('./models/car.glb')
    .then((gltf) => gltf.scene);
  return model;
}

/** A car facing -z, so the chase camera sees its tail. The model appears once it has loaded. */
export function buildCar(l: Livery, tyre: Tyre): CarModel {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const materials: Record<string, THREE.Material> = {
    paint: paint(l.primary),
    carbon: paint(0x14151a),
    tyre: new THREE.MeshPhongMaterial({ color: 0x0d0d10, shininess: 8 }),
    rim: paint(l.secondary),
    helmet: paint(l.helmet),
  };

  loadCar().then(
    (source) => {
      const car = source.clone();
      car.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.material = materials[(o.material as THREE.Material).name];
          o.castShadow = true;
        }
        if (o.name.startsWith('wheel')) wheels.push(o);
      });
      group.add(car);
    },
    (err) => console.warn('Car model failed to load', err),
  );

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  // Compound rings on the outer face of each tyre.
  const compound = new THREE.MeshBasicMaterial({ color: TYRES[tyre].color });
  for (const z of [-1.75, 1.75]) {
    for (const side of [-1, 1]) {
      add(new THREE.TorusGeometry(0.27, 0.018, 6, 32).rotateY(Math.PI / 2), compound, side * (z < 0 ? 0.99 : 1.0), 0.35, z);
    }
  }

  const plate = numberPlate(l);
  plate.scale.setScalar(0.5);
  plate.position.set(0, 0.86, 2.42);
  group.add(plate);

  const flap = new THREE.Group();
  flap.position.set(0, 1.07, 2.25);
  flap.add(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.14), paint(l.accent)));
  group.add(flap);

  const brake = new THREE.MeshPhongMaterial({ color: 0x550000, emissive: 0xff1a1a, emissiveIntensity: 0.2 });
  add(new THREE.BoxGeometry(0.1, 0.12, 0.05), brake, 0, 0.45, 2.42);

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
