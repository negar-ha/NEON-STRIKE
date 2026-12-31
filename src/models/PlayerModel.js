import * as THREE from 'three';

const armorDark = new THREE.MeshStandardMaterial({
  color: 0x1b2a3a,
  metalness: 0.82,
  roughness: 0.28
});

const armorLight = new THREE.MeshStandardMaterial({
  color: 0x3b5268,
  metalness: 0.76,
  roughness: 0.32
});

const armorBlue = new THREE.MeshStandardMaterial({
  color: 0x17699e,
  metalness: 0.7,
  roughness: 0.28
});

const cyan = new THREE.MeshStandardMaterial({
  color: 0x24ddf2,
  emissive: 0x118599,
  emissiveIntensity: 1.8,
  metalness: 0.5,
  roughness: 0.2
});

const visor = new THREE.MeshStandardMaterial({
  color: 0x081827,
  emissive: 0x1aa6bb,
  emissiveIntensity: 0.85,
  metalness: 0.9,
  roughness: 0.12
});

const glove = new THREE.MeshStandardMaterial({
  color: 0x101923,
  metalness: 0.65,
  roughness: 0.38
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

function sphere(radius, widthSegments, heightSegments, material, position, scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, widthSegments, heightSegments),
    material
  );
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createArmorSegment(width, height, depth, material, position) {
  const segment = box(width, height, depth, material, position);
  const bevel = box(width * 0.82, height * 0.12, depth + 0.008, armorBlue, [
    position[0],
    position[1] + height * 0.24,
    position[2] + 0.004
  ]);
  segment.add(bevel);
  return segment;
}

function createHelmet() {
  const helmet = new THREE.Group();
  helmet.name = 'player-helmet';

  helmet.add(sphere(0.225, 24, 16, armorDark, [0, 1.58, 0], [0.92, 1.10, 0.96]));
  helmet.add(box(0.38, 0.10, 0.31, armorLight, [0, 1.66, -0.015]));
  helmet.add(box(0.32, 0.115, 0.035, visor, [0, 1.59, 0.218], [0, 0, 0]));
  helmet.add(box(0.035, 0.075, 0.038, cyan, [-0.145, 1.59, 0.239]));
  helmet.add(box(0.035, 0.075, 0.038, cyan, [0.145, 1.59, 0.239]));

  helmet.add(box(0.055, 0.13, 0.055, armorDark, [-0.19, 1.43, 0.13]));
  helmet.add(box(0.055, 0.13, 0.055, armorDark, [0.19, 1.43, 0.13]));
  helmet.add(box(0.14, 0.035, 0.032, cyan, [0, 1.69, 0.225]));
  helmet.add(box(0.075, 0.045, 0.055, armorBlue, [0, 1.77, 0]));

  return helmet;
}

function createTorso() {
  const torso = new THREE.Group();
  torso.name = 'player-torso';

  torso.add(box(0.66, 0.64, 0.36, armorDark, [0, 1.12, 0]));
  torso.add(box(0.50, 0.38, 0.085, armorLight, [0, 1.14, 0.20]));
  torso.add(box(0.13, 0.30, 0.10, armorBlue, [-0.19, 1.13, 0.245]));
  torso.add(box(0.13, 0.30, 0.10, armorBlue, [0.19, 1.13, 0.245]));

  torso.add(box(0.055, 0.27, 0.06, cyan, [-0.33, 1.15, 0.18]));
  torso.add(box(0.055, 0.27, 0.06, cyan, [0.33, 1.15, 0.18]));
  torso.add(box(0.32, 0.07, 0.055, cyan, [0, 1.29, 0.246]));

  torso.add(box(0.48, 0.11, 0.44, armorLight, [0, 0.79, 0]));
  torso.add(box(0.56, 0.06, 0.40, armorBlue, [0, 0.72, 0]));

  return torso;
}

function createArm(side) {
  const arm = new THREE.Group();
  arm.name = side < 0 ? 'player-left-arm' : 'player-right-arm';
  const x = side * 0.43;

  arm.add(sphere(0.15, 18, 12, armorDark, [x, 1.30, 0], [1, 0.9, 1]));
  arm.add(createArmorSegment(0.22, 0.34, 0.22, armorLight, [x, 1.06, 0]));
  arm.add(box(0.18, 0.11, 0.24, armorBlue, [x, 0.88, 0]));

  if (side > 0) {
    arm.add(cylinder(0.105, 0.115, 0.30, 12, armorDark, [0.47, 1.13, 0.18], [0.42, 0, -0.10]));
    arm.add(box(0.20, 0.13, 0.21, armorBlue, [0.49, 0.91, 0.30], [0.20, 0, -0.08]));
    arm.add(sphere(0.112, 14, 10, glove, [0.51, 0.77, 0.35], [1.12, 0.82, 1]));
    arm.add(box(0.19, 0.11, 0.16, glove, [0.52, 0.68, 0.39], [0.12, 0, -0.08]));
    arm.add(box(0.035, 0.16, 0.025, cyan, [0.53, 0.79, 0.43]));
    arm.add(box(0.025, 0.23, 0.025, cyan, [0.53, 1.04, 0.105]));
  } else {
    arm.add(cylinder(0.105, 0.115, 0.38, 12, armorDark, [x + side * 0.01, 0.63, 0.04]));
    arm.add(box(0.20, 0.13, 0.19, armorBlue, [x + side * 0.02, 0.40, 0.10]));
    arm.add(sphere(0.105, 12, 8, glove, [x + side * 0.02, 0.24, 0.12], [1, 0.72, 1]));
    arm.add(box(0.025, 0.23, 0.025, cyan, [x + side * 0.10, 1.04, 0.105]));
  }

  return arm;
}

function createLeg(side) {
  const leg = new THREE.Group();
  leg.name = side < 0 ? 'player-left-leg' : 'player-right-leg';
  const x = side * 0.19;

  leg.add(sphere(0.16, 18, 12, armorDark, [x, 0.68, 0], [1, 0.85, 1]));
  leg.add(createArmorSegment(0.25, 0.40, 0.29, armorLight, [x, 0.43, 0]));
  leg.add(box(0.26, 0.10, 0.31, armorBlue, [x, 0.22, 0]));
  leg.add(cylinder(0.115, 0.13, 0.23, 12, armorDark, [x, 0.14, 0]));
  leg.add(box(0.26, 0.16, 0.41, armorDark, [x, 0.06, 0.07]));
  leg.add(box(0.21, 0.055, 0.29, armorBlue, [x, 0.01, 0.12]));
  leg.add(box(0.035, 0.23, 0.035, cyan, [x + side * 0.115, 0.39, 0.145]));
  leg.add(box(0.13, 0.11, 0.06, armorBlue, [x, 0.18, 0.16]));
  leg.add(sphere(0.07, 12, 8, armorDark, [x + side * 0.13, 0.53, 0.06], [0.75, 1, 1]));

  return leg;
}

function createLaserBlaster() {
  const weapon = new THREE.Group();
  weapon.name = 'laser-blaster';

  weapon.add(box(0.10, 0.12, 0.48, armorDark, [0, 0, 0.12]));
  weapon.add(box(0.12, 0.055, 0.30, armorLight, [0, 0.075, 0.10]));
  weapon.add(box(0.065, 0.028, 0.28, cyan, [0, 0.105, 0.12]));
  weapon.add(box(0.075, 0.10, 0.16, armorBlue, [0, -0.02, 0.22]));
  weapon.add(cylinder(0.045, 0.055, 0.22, 12, armorLight, [0, 0, 0.52], [Math.PI / 2, 0, 0]));
  weapon.add(cylinder(0.052, 0.052, 0.055, 16, armorDark, [0, 0, 0.64], [Math.PI / 2, 0, 0]));
  weapon.add(cylinder(0.032, 0.032, 0.035, 16, cyan, [0, 0, 0.667], [Math.PI / 2, 0, 0]));
  weapon.add(box(0.105, 0.12, 0.10, armorDark, [0, -0.105, -0.02], [0.18, 0, 0]));
  weapon.add(box(0.09, 0.055, 0.11, glove, [0, -0.15, 0.06], [0.18, 0, 0]));
  weapon.add(box(0.032, 0.07, 0.055, glove, [-0.07, -0.03, 0.10]));
  weapon.add(box(0.032, 0.07, 0.055, glove, [0.07, -0.03, 0.10]));

  return weapon;
}

export function createPlayerModel() {
  const player = new THREE.Group();
  player.name = 'player-soldier';

  player.add(createHelmet());
  player.add(createTorso());
  player.add(createArm(-1));
  player.add(createArm(1));
  player.add(createLeg(-1));
  player.add(createLeg(1));

  const blaster = createLaserBlaster();
  blaster.position.set(0.52, 0.77, 0.32);
  blaster.rotation.set(-0.04, 0, -0.03);
  blaster.name = 'player-laser-blaster';
  player.add(blaster);

  player.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(player);
  const size = new THREE.Vector3();
  bounds.getSize(size);
  if (size.y > 0) {
    const scale = 1.85 / size.y;
    player.scale.setScalar(scale);
    player.updateMatrixWorld(true);

    const scaledBounds = new THREE.Box3().setFromObject(player);
    const center = new THREE.Vector3();
    scaledBounds.getCenter(center);
    player.position.x -= center.x;
    player.position.z -= center.z;
    player.position.y -= scaledBounds.min.y;
  }

  player.userData.totalHeight = 1.85;
  player.userData.appearance = 'dark-metallic-blue-cyan-space-soldier';

  return player;
}
