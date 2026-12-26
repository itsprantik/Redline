import * as THREE from 'three';

/** The workshop around the turntable: walls, roller door, tool chests, tyre stacks and ceiling lamps. */
export function buildGarage(): THREE.Group {
  const room = new THREE.Group();
  const lit = (color: number, shininess = 20) => new THREE.MeshPhongMaterial({ color, shininess });
  const glow = (color: number) => new THREE.MeshBasicMaterial({ color });
  const [wall, door, slat, steel, red, rubber] = [lit(0x3a3f4a), lit(0x777d89, 60), lit(0x4b505b), lit(0xb9bec9, 90), lit(0xb3101f, 80), lit(0x0f1013, 6)];

  const box = (mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    room.add(mesh);
    return mesh;
  };

  const floor = box(lit(0x2b2d33, 70), 40, 0.1, 30, 0, -0.22, 0);
  floor.receiveShadow = true;
  box(wall, 40, 12, 0.2, 0, 5.8, -7.5);
  box(red, 40, 0.25, 0.05, 0, 1.5, -7.38);

  // Roller door with slats, framed by hazard stripes.
  box(door, 8, 4.4, 0.1, 0, 2.1, -7.35);
  for (let y = 0.3; y < 4.2; y += 0.35) box(slat, 8, 0.05, 0.05, 0, y, -7.28);
  const yellow = glow(0xffd23f);
  for (const s of [-1, 1]) {
    for (let y = 0.2; y < 4.4; y += 0.4) box(Math.round(y / 0.4) % 2 ? yellow : rubber, 0.3, 0.4, 0.15, s * 4.2, y, -7.3);
  }

  for (const s of [-1, 1]) {
    // Tool chest with drawers.
    box(red, 2.6, 1.6, 1, s * 6.2, 0.75, -6.4);
    box(steel, 2.8, 0.1, 1.15, s * 6.2, 1.6, -6.4);
    for (let y = 0.3; y < 1.5; y += 0.35) box(steel, 2.2, 0.05, 0.05, s * 6.2, y, -5.88);
    // Tools hanging on the wall above it.
    for (let i = 0; i < 6; i++) box(steel, 0.12, 0.5 + (i % 3) * 0.25, 0.08, s * 6.2 - 1 + i * 0.4, 2.9 - (i % 3) * 0.12, -7.3);
    // Tyre stack.
    const tyre = new THREE.TorusGeometry(0.42, 0.2, 10, 24).rotateX(Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const mesh = new THREE.Mesh(tyre, rubber);
      mesh.position.set(s * 4.9, 0.05 + i * 0.4, -3.8);
      room.add(mesh);
    }
    // Ceiling strip lamp.
    box(glow(0xf4f7ff), 3.6, 0.08, 0.25, s * 3, 4.6, -4);
  }
  return room;
}
