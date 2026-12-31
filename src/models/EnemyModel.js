import * as THREE from 'three';

const armorDark = new THREE.MeshStandardMaterial({
  color: 0x171d24,
  metalness: 0.82,
  roughness: 0.32
});

const armorMid = new THREE.MeshStandardMaterial({
  color: 0x303941,
  metalness: 0.78,
  roughness: 0.36
});

const armorBlack = new THREE.MeshStandardMaterial({
  color: 0x090b0e,
  metalness: 0.72,
  roughness: 0.38
});

const orange = new THREE.MeshStandardMaterial({
  color: 0xf05a24,
  emissive: 0x7a1d08,
  emissiveIntensity: 1.25,
  metalness: 0.58,
  roughness: 0.28
});

const red = new THREE.MeshStandardMaterial({
  color: 0xb51e20,
  emissive: 0x570606,
  emissiveIntensity: 1.1,
  metalness: 0.62,
  roughness: 0.30
});

function box(width, height, depth, material, position, rotation = [0, 0, 0]) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    material
  );
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cylinder(radiusTop, radiusBottom, height, radialSegments, material, position, rotation = [0, 0, 0]) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments),
    material
  );
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createHead() {
  const head = new THREE.Group();
  head.name = 'enemy-head';

  head.add(box(0.42, 0.34, 0.38, armorDark, [0, 1.65, 0]));
  head.add(box(0.34, 0.09, 0.025, armorBlack, [0, 1.68, 0.201]));
  head.add(box(0.25, 0.035, 0.028, orange, [0, 1.68, 0.218]));
  head.add(box(0.08, 0.14, 0.08, armorMid, [-0.25, 1.65, 0]));
  head.add(box(0.08, 0.14, 0.08, armorMid, [0.25, 1.65, 0]));
  head.add(box(0.16, 0.05, 0.16, red, [0, 1.87, 0]));

  return head;
}

function createTorso() {
  const torso = new THREE.Group();
  torso.name = 'enemy-torso';

  torso.add(box(0.72, 0.70, 0.42, armorDark, [0, 1.12, 0]));
  torso.add(box(0.54, 0.43, 0.07, armorMid, [0, 1.14, 0.245]));
  torso.add(box(0.16, 0.28, 0.075, red, [-0.16, 1.15, 0.285]));
  torso.add(box(0.16, 0.28, 0.075, red, [0.16, 1.15, 0.285]));
  torso.add(box(0.30, 0.055, 0.078, orange, [0, 1.30, 0.290]));
  torso.add(box(0.50, 0.10, 0.44, armorMid, [0, 0.75, 0]));
  torso.add(box(0.58, 0.065, 0.38, armorBlack, [0, 0.69, 0]));

  return torso;
}

function createArm(side) {
  const arm = new THREE.Group();
  arm.name = side < 0 ? 'enemy-left-arm' : 'enemy-right-arm';
  const x = side * 0.49;

  arm.add(cylinder(0.17, 0.17, 0.20, 12, armorMid, [x, 1.34, 0], [0, 0, 0]));
  arm.add(box(0.24, 0.38, 0.24, armorDark, [x, 1.10, 0]));
  arm.add(box(0.19, 0.11, 0.25, red, [x, 0.88, 0]));
  arm.add(cylinder(0.12, 0.14, (side < 0 ? 0.40 : 0.34), 12, armorMid, [x, (side < 0 ? 0.78 : 1.10), 0]));
  arm.add(box(0.22, 0.18, 0.24, armorDark, [x, (side < 0 ? 0.49 : 0.86), 0.02]));
  arm.add(box(0.14, 0.06, 0.18, orange, [x, (side < 0 ? 0.49 : 0.86), 0.15]));

  return arm;
}

function createLeg(side) {
  const leg = new THREE.Group();
  leg.name = side < 0 ? 'enemy-left-leg' : 'enemy-right-leg';
  const x = side * 0.20;

  leg.add(cylinder(0.16, 0.16, 0.20, 12, armorMid, [x, 0.60, 0]));
  leg.add(box(0.28, 0.42, 0.30, armorDark, [x, 0.36, 0]));
  leg.add(box(0.22, 0.10, 0.31, red, [x, 0.38, 0.155]));
  leg.add(cylinder(0.13, 0.15, 0.26, 12, armorMid, [x, 0.12, 0]));
  leg.add(box(0.30, 0.18, 0.44, armorDark, [x, 0.06, 0.08]));
  leg.add(box(0.24, 0.055, 0.30, orange, [x, 0.02, 0.20]));

  return leg;
}

function createLaserBlaster() {
  const weapon = new THREE.Group();
  weapon.name = 'enemy-laser-blaster';

  weapon.add(box(0.10, 0.12, 0.48, armorDark, [0, 0, 0.12]));
  weapon.add(box(0.12, 0.055, 0.30, armorMid, [0, 0.075, 0.10]));
  weapon.add(box(0.065, 0.028, 0.28, orange, [0, 0.105, 0.12]));
  weapon.add(box(0.075, 0.10, 0.16, red, [0, -0.02, 0.22]));
  weapon.add(cylinder(0.045, 0.055, 0.22, 12, armorMid, [0, 0, 0.52], [Math.PI / 2, 0, 0]));
  weapon.add(cylinder(0.052, 0.052, 0.055, 16, armorBlack, [0, 0, 0.64], [Math.PI / 2, 0, 0]));
  weapon.add(cylinder(0.032, 0.032, 0.035, 16, red, [0, 0, 0.667], [Math.PI / 2, 0, 0]));
  weapon.add(box(0.105, 0.12, 0.10, armorDark, [0, -0.105, -0.02], [0.18, 0, 0]));
  weapon.add(box(0.09, 0.055, 0.11, armorMid, [0, -0.15, 0.06], [0.18, 0, 0]));
  weapon.add(box(0.032, 0.07, 0.055, armorBlack, [-0.07, -0.03, 0.10]));
  weapon.add(box(0.032, 0.07, 0.055, armorBlack, [0.07, -0.03, 0.10]));

  return weapon;
}

export function createEnemyModel() {
  const enemy = new THREE.Group();
  enemy.name = 'enemy-robot';

  enemy.add(createHead());
  enemy.add(createTorso());
  enemy.add(createArm(-1));
  enemy.add(createArm(1));
  enemy.add(createLeg(-1));
  enemy.add(createLeg(1));

  const blaster = createLaserBlaster();
  blaster.position.set(0.49, 0.86, 0.32);
  blaster.rotation.set(-0.04, 0, 0);
  enemy.add(blaster);

  enemy.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(enemy);
  const size = new THREE.Vector3();
  bounds.getSize(size);

  if (size.y > 0) {
    const scale = 2.0 / size.y;
    enemy.scale.setScalar(scale);
    enemy.updateMatrixWorld(true);

    const scaledBounds = new THREE.Box3().setFromObject(enemy);
    enemy.position.x -= scaledBounds.getCenter(new THREE.Vector3()).x;
    enemy.position.z -= scaledBounds.getCenter(new THREE.Vector3()).z;
    enemy.position.y -= scaledBounds.min.y;
  }

  enemy.userData.totalHeight = 2.0;
  enemy.userData.appearance = 'dark-metallic-orange-red-robot';

  return enemy;
}
