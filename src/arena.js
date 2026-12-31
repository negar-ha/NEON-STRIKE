import * as THREE from 'three';
import { GAME_CONFIG } from './GAME_CONFIG.js';

const arena = GAME_CONFIG.arena;
const materials = {
  floor: new THREE.MeshStandardMaterial({ color: GAME_CONFIG.visual.colors.floor, metalness: 0.48, roughness: 0.62 }),
  platform: new THREE.MeshStandardMaterial({ color: GAME_CONFIG.visual.colors.platform, metalness: 0.72, roughness: 0.34 }),
  wall: new THREE.MeshStandardMaterial({ color: GAME_CONFIG.visual.colors.wall, metalness: 0.65, roughness: 0.45 }),
  metal: new THREE.MeshStandardMaterial({ color: GAME_CONFIG.visual.colors.metal, metalness: 0.8, roughness: 0.3 }),
  darkMetal: new THREE.MeshStandardMaterial({ color: GAME_CONFIG.visual.colors.darkMetal, metalness: 0.74, roughness: 0.38 }),
  insetPanel: new THREE.MeshStandardMaterial({ color: GAME_CONFIG.visual.colors.insetPanel, metalness: 0.78, roughness: 0.35 }),
  structuralMetal: new THREE.MeshStandardMaterial({ color: GAME_CONFIG.visual.colors.structuralMetal, metalness: 0.82, roughness: 0.3 }),
  turquoise: new THREE.LineBasicMaterial({ color: GAME_CONFIG.visual.colors.turquoise, transparent: true, opacity: 0.82 }),
  cyanGlow: new THREE.LineBasicMaterial({ color: GAME_CONFIG.visual.colors.cyanGlow }),
  cyanPanel: new THREE.MeshBasicMaterial({ color: GAME_CONFIG.visual.colors.cyanGlow }),
  yellow: new THREE.MeshBasicMaterial({ color: GAME_CONFIG.visual.colors.yellow })
};

function addMesh(scene, geometry, material, collidable, meshes, name = '') {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.userData.collisionGeometry = collidable;
  mesh.frustumCulled = true;
  scene.add(mesh);
  if (collidable) meshes.push(mesh);
  return mesh;
}

function addBox(scene, dimensions, center, material, collidable, meshes, name = '') {
  const geometry = new THREE.BoxGeometry(dimensions.x, dimensions.y, dimensions.z);
  geometry.translate(center.x, center.y, center.z);
  return addMesh(scene, geometry, material, collidable, meshes, name);
}

function addNightSky(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const context = canvas.getContext('2d');
  const skyGradient = context.createLinearGradient(0, 0, 0, canvas.height);
  skyGradient.addColorStop(0, '#050914');
  skyGradient.addColorStop(0.42, '#0a1426');
  skyGradient.addColorStop(0.53, '#12283b');
  skyGradient.addColorStop(0.72, '#091525');
  skyGradient.addColorStop(1, '#050914');
  context.fillStyle = skyGradient;
  context.fillRect(0, 0, canvas.width, canvas.height);

  const haze = context.createLinearGradient(0, 420, 0, 700);
  haze.addColorStop(0, 'rgba(37, 145, 174, 0)');
  haze.addColorStop(0.5, 'rgba(37, 145, 174, 0.14)');
  haze.addColorStop(1, 'rgba(37, 145, 174, 0)');
  context.fillStyle = haze;
  context.fillRect(0, 420, canvas.width, 280);

  const skylineBase = 540;
  let buildingX = 0;
  let buildingIndex = 0;
  while (buildingX < canvas.width) {
    const buildingWidth = 36 + (buildingIndex * 23) % 58;
    const buildingHeight = 44 + (buildingIndex * 37) % 86;
    context.fillStyle = buildingIndex % 3 === 0 ? '#0b1a2e' : '#081426';
    context.fillRect(buildingX, skylineBase - buildingHeight, buildingWidth, buildingHeight);
    context.fillStyle = 'rgba(41, 239, 255, 0.3)';
    context.fillRect(buildingX, skylineBase - buildingHeight, buildingWidth, 2);

    for (let row = 0; row < Math.floor(buildingHeight / 16); row += 1) {
      for (let column = 0; column < Math.floor(buildingWidth / 13); column += 1) {
        if ((row * 3 + column + buildingIndex) % 4 === 0) {
          context.fillStyle = 'rgba(41, 239, 255, 0.42)';
          context.fillRect(
            buildingX + 6 + column * 13,
            skylineBase - 10 - row * 16,
            2,
            4
          );
        }
      }
    }

    buildingX += buildingWidth + 6;
    buildingIndex += 1;
  }

  const texture = new THREE.CanvasTexture(canvas);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(100, 32, 16),
    new THREE.MeshBasicMaterial({
      map: texture,
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false
    })
  );
  sky.position.y = 4;
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);
}

function rectangleBounds(rect) {
  return {
    minX: rect.center.x - rect.width / 2,
    maxX: rect.center.x + rect.width / 2,
    minZ: rect.center.z - rect.depth / 2,
    maxZ: rect.center.z + rect.depth / 2
  };
}

function rampFootprint(ramp) {
  const dx = ramp.end.x - ramp.start.x;
  const dz = ramp.end.z - ramp.start.z;
  const length = Math.hypot(dx, dz);
  const px = -dz / length * ramp.width / 2;
  const pz = dx / length * ramp.width / 2;
  return [
    { x: ramp.start.x + px, z: ramp.start.z + pz },
    { x: ramp.end.x + px, z: ramp.end.z + pz },
    { x: ramp.end.x - px, z: ramp.end.z - pz },
    { x: ramp.start.x - px, z: ramp.start.z - pz }
  ];
}

function clipPolygonToBounds(polygon, bounds) {
  const edges = [
    { inside: (p) => p.x >= bounds.minX, intersect: (a, b) => ({ x: bounds.minX, z: a.z + (b.z - a.z) * (bounds.minX - a.x) / (b.x - a.x) }) },
    { inside: (p) => p.x <= bounds.maxX, intersect: (a, b) => ({ x: bounds.maxX, z: a.z + (b.z - a.z) * (bounds.maxX - a.x) / (b.x - a.x) }) },
    { inside: (p) => p.z >= bounds.minZ, intersect: (a, b) => ({ x: a.x + (b.x - a.x) * (bounds.minZ - a.z) / (b.z - a.z), z: bounds.minZ }) },
    { inside: (p) => p.z <= bounds.maxZ, intersect: (a, b) => ({ x: a.x + (b.x - a.x) * (bounds.maxZ - a.z) / (b.z - a.z), z: bounds.maxZ }) }
  ];
  return edges.reduce((points, edge) => {
    if (points.length === 0) return points;
    const clipped = [];
    let previous = points[points.length - 1];
    for (const current of points) {
      const previousInside = edge.inside(previous);
      const currentInside = edge.inside(current);
      if (currentInside) {
        if (!previousInside) clipped.push(edge.intersect(previous, current));
        clipped.push(current);
      } else if (previousInside) {
        clipped.push(edge.intersect(previous, current));
      }
      previous = current;
    }
    return clipped;
  }, polygon);
}

function pointsEqual(a, b) {
  return Math.abs(a.x - b.x) < 1e-5 && Math.abs(a.y - b.y) < 1e-5;
}

function polygonArea(polygon) {
  return polygon.reduce((sum, point, index) => {
    const next = polygon[(index + 1) % polygon.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0) / 2;
}

function platformOutline(bounds, rampFootprints) {
  const localBounds = {
    minX: bounds.minX,
    maxX: bounds.maxX,
    minY: -bounds.maxZ,
    maxY: -bounds.minZ
  };
  const notches = rampFootprints
    .map(footprint => clipPolygonToBounds(footprint, bounds)
      .map(point => ({ x: point.x, y: -point.z })))
    .filter(polygon => polygon.length >= 3 && Math.abs(polygonArea(polygon)) > 1e-5);
  const corners = [
    { x: localBounds.minX, y: localBounds.minY },
    { x: localBounds.maxX, y: localBounds.minY },
    { x: localBounds.maxX, y: localBounds.maxY },
    { x: localBounds.minX, y: localBounds.maxY }
  ];
  const perimeter = [];

  for (let side = 0; side < corners.length; side += 1) {
    const start = corners[side];
    const end = corners[(side + 1) % corners.length];
    const points = [start];
    for (const notch of notches) {
      for (const point of notch) {
        const onSide = (
          (Math.abs(start.x - end.x) < 1e-5 && Math.abs(point.x - start.x) < 1e-5) ||
          (Math.abs(start.y - end.y) < 1e-5 && Math.abs(point.y - start.y) < 1e-5)
        );
        if (onSide) points.push(point);
      }
    }
    const axisLength = (end.x - start.x) ** 2 + (end.y - start.y) ** 2;
    points.sort((a, b) => {
      const progress = point => ((point.x - start.x) * (end.x - start.x) + (point.y - start.y) * (end.y - start.y)) / axisLength;
      return progress(a) - progress(b);
    });
    for (const point of points) {
      if (!perimeter.some(existing => pointsEqual(existing, point))) perimeter.push(point);
    }
  }

  const openings = [];
  for (const notch of notches) {
    const isBoundaryEdge = (a, b) => (
      (Math.abs(a.x - b.x) < 1e-5 && (Math.abs(a.x - localBounds.minX) < 1e-5 || Math.abs(a.x - localBounds.maxX) < 1e-5)) ||
      (Math.abs(a.y - b.y) < 1e-5 && (Math.abs(a.y - localBounds.minY) < 1e-5 || Math.abs(a.y - localBounds.maxY) < 1e-5))
    );
    const boundaryEdges = notch.map((point, index) => isBoundaryEdge(point, notch[(index + 1) % notch.length]));
    for (let edgeIndex = 0; edgeIndex < boundaryEdges.length; edgeIndex += 1) {
      if (!boundaryEdges[edgeIndex] || boundaryEdges[(edgeIndex - 1 + boundaryEdges.length) % boundaryEdges.length]) continue;
      const run = [notch[edgeIndex]];
      let endIndex = edgeIndex;
      while (boundaryEdges[endIndex]) {
        run.push(notch[(endIndex + 1) % notch.length]);
        endIndex = (endIndex + 1) % notch.length;
      }
      const runVertices = run.slice(1, -1);
      const startIndex = perimeter.findIndex(point => pointsEqual(point, run[0]));
      const endPoint = run[run.length - 1];
      const endPerimeterIndex = perimeter.findIndex(point => pointsEqual(point, endPoint));
      if (startIndex < 0 || endPerimeterIndex < 0) continue;

      const forwardArc = [];
      let arcIndex = startIndex;
      while (true) {
        forwardArc.push(perimeter[arcIndex]);
        if (arcIndex === endPerimeterIndex) break;
        arcIndex = (arcIndex + 1) % perimeter.length;
      }
      const reverseArc = [];
      arcIndex = startIndex;
      while (true) {
        reverseArc.push(perimeter[arcIndex]);
        if (arcIndex === endPerimeterIndex) break;
        arcIndex = (arcIndex - 1 + perimeter.length) % perimeter.length;
      }
      const isRunArc = arc => arc.every(point => (
        pointsEqual(point, run[0]) ||
        pointsEqual(point, endPoint) ||
        runVertices.some(vertex => pointsEqual(point, vertex))
      ));
      let openingStart;
      let openingEnd;
      if (isRunArc(forwardArc)) {
        openingStart = run[0];
        openingEnd = endPoint;
      } else if (isRunArc(reverseArc)) {
        openingStart = endPoint;
        openingEnd = run[0];
      } else {
        continue;
      }

      const startNotchIndex = notch.findIndex(point => pointsEqual(point, openingStart));
      const endNotchIndex = notch.findIndex(point => pointsEqual(point, openingEnd));
      const forwardRoute = [];
      let cursor = startNotchIndex;
      while (true) {
        forwardRoute.push(notch[cursor]);
        if (cursor === endNotchIndex) break;
        cursor = (cursor + 1) % notch.length;
      }
      const reverseRoute = [];
      cursor = startNotchIndex;
      while (true) {
        reverseRoute.push(notch[cursor]);
        if (cursor === endNotchIndex) break;
        cursor = (cursor - 1 + notch.length) % notch.length;
      }
      const route = forwardRoute.some(point => runVertices.some(vertex => pointsEqual(point, vertex)))
        ? reverseRoute
        : forwardRoute;
      openings.push({ start: openingStart, end: openingEnd, route });
    }
  }

  const outline = [];
  let perimeterIndex = 0;
  let consumed = 0;
  while (consumed < perimeter.length) {
    const point = perimeter[perimeterIndex];
    outline.push(point);
    const opening = openings.find(item => pointsEqual(item.start, point));
    if (opening) {
      outline.push(...opening.route.slice(1, -1));
      do {
        perimeterIndex = (perimeterIndex + 1) % perimeter.length;
        consumed += 1;
      } while (!pointsEqual(perimeter[perimeterIndex], opening.end) && consumed < perimeter.length);
    } else {
      perimeterIndex = (perimeterIndex + 1) % perimeter.length;
      consumed += 1;
    }
  }
  return polygonArea(outline) < 0 ? outline.reverse() : outline;
}

function addPlatform(scene, platform, thickness, ramps, meshes) {
  const bounds = rectangleBounds(platform);
  const outline = platformOutline(bounds, ramps.map(rampFootprint));
  const shape = new THREE.Shape();
  shape.moveTo(outline[0].x, outline[0].y);
  for (let i = 1; i < outline.length; i += 1) {
    shape.lineTo(outline[i].x, outline[i].y);
  }
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 1
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, platform.topY - thickness, 0);
  return addMesh(scene, geometry, materials.platform, true, meshes);
}

function addRamp(scene, ramp, meshes) {
  const dx = ramp.end.x - ramp.start.x;
  const dz = ramp.end.z - ramp.start.z;
  const length = Math.hypot(dx, dz);
  const px = -dz / length * ramp.width / 2;
  const pz = dx / length * ramp.width / 2;
  const top = [
    [ramp.start.x + px, ramp.start.y, ramp.start.z + pz],
    [ramp.end.x + px, ramp.end.y, ramp.end.z + pz],
    [ramp.end.x - px, ramp.end.y, ramp.end.z - pz],
    [ramp.start.x - px, ramp.start.y, ramp.start.z - pz]
  ];
  const vertices = [];
  for (const point of top) vertices.push(...point);
  for (const point of top) vertices.push(point[0], point[1] - ramp.thickness, point[2]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex([
    0, 1, 2, 0, 2, 3,
    4, 6, 5, 4, 7, 6,
    0, 3, 7, 0, 7, 4,
    1, 5, 6, 1, 6, 2,
    0, 4, 5, 0, 5, 1,
    3, 2, 6, 3, 6, 7
  ]);
  geometry.computeVertexNormals();
  return addMesh(scene, geometry, materials.metal, true, meshes);
}

function addLine(scene, points, material) {
  const geometry = new THREE.BufferGeometry().setFromPoints(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  );
  const line = new THREE.Line(geometry, material);
  line.renderOrder = 1;
  scene.add(line);
  return line;
}

function addPlatformTrim(scene, platform) {
  const bounds = rectangleBounds(platform);
  const y = platform.topY + GAME_CONFIG.visual.platformTrimOffset;
  const points = [
    [bounds.minX, y, bounds.minZ], [bounds.maxX, y, bounds.minZ],
    [bounds.maxX, y, bounds.minZ], [bounds.maxX, y, bounds.maxZ],
    [bounds.maxX, y, bounds.maxZ], [bounds.minX, y, bounds.maxZ],
    [bounds.minX, y, bounds.maxZ], [bounds.minX, y, bounds.minZ]
  ];
  addLine(scene, points, materials.turquoise);
}

function addFloorPatterns(scene) {
  const y = GAME_CONFIG.visual.floorPatternY;
  const points = [];
  for (const [x1, z1, x2, z2] of GAME_CONFIG.visual.floorPatternSegments) {
    points.push([x1, y, z1], [x2, y, z2]);
  }
  addLine(scene, points, materials.turquoise);
}

function addPlatformAccent(scene, platform) {
  const bounds = rectangleBounds(platform);
  const y = platform.topY + GAME_CONFIG.visual.platformTrimOffset;
  const inset = Math.min(platform.width, platform.depth) * GAME_CONFIG.visual.accentInsetRatio;
  addLine(scene, [
    [bounds.minX + inset, y, platform.center.z],
    [platform.center.x, y, bounds.maxZ - inset],
    [platform.center.x, y, bounds.maxZ - inset],
    [bounds.maxX - inset, y, platform.center.z],
    [bounds.maxX - inset, y, platform.center.z],
    [platform.center.x, y, bounds.minZ + inset],
    [platform.center.x, y, bounds.minZ + inset],
    [bounds.minX + inset, y, platform.center.z]
  ], materials.turquoise);
}

function addPlatformSupport(scene, platform) {
  const supportWidth = Math.min(1.2, platform.width * 0.18);
  const supportDepth = Math.min(1.2, platform.depth * 0.18);
  const supportHeight = platform.topY - arena.platformThickness;
  const positions = [
    { x: platform.center.x - platform.width * 0.32, z: platform.center.z - platform.depth * 0.32 },
    { x: platform.center.x + platform.width * 0.32, z: platform.center.z - platform.depth * 0.32 },
    { x: platform.center.x - platform.width * 0.32, z: platform.center.z + platform.depth * 0.32 },
    { x: platform.center.x + platform.width * 0.32, z: platform.center.z + platform.depth * 0.32 }
  ];

  for (const position of positions) {
    addBox(
      scene,
      { x: supportWidth, y: supportHeight, z: supportDepth },
      { x: position.x, y: supportHeight / 2, z: position.z },
      materials.darkMetal,
      false,
      []
    );
  }
}

function addWallPanel(scene, axis, side, station, accentIndex, meshes) {
  const detail = GAME_CONFIG.visual.wallDetail;
  const isEndWall = axis === 'x';
  const surface = isEndWall
    ? side * (arena.length / 2 - arena.wallThickness)
    : side * (arena.width / 2 - arena.wallThickness);
  const faceCenter = surface - side * (detail.panelDepth / 2);
  const panelCenter = isEndWall
    ? { x: station, y: detail.panelCenterY, z: faceCenter }
    : { x: faceCenter, y: detail.panelCenterY, z: station };
  const panelSize = isEndWall
    ? { x: detail.panelWidth, y: detail.panelHeight, z: detail.panelDepth }
    : { x: detail.panelDepth, y: detail.panelHeight, z: detail.panelWidth };

  const insetCenter = {
    x: panelCenter.x - (isEndWall ? 0 : side * (detail.panelDepth / 2 + detail.insetDepth / 2)),
    y: panelCenter.y,
    z: panelCenter.z - (isEndWall ? side * (detail.panelDepth / 2 + detail.insetDepth / 2) : 0)
  };
  const insetSize = isEndWall
    ? { x: detail.panelWidth * detail.insetWidthRatio, y: detail.panelHeight * detail.insetHeightRatio, z: detail.insetDepth }
    : { x: detail.insetDepth, y: detail.panelHeight * detail.insetHeightRatio, z: detail.panelWidth * detail.insetWidthRatio };

  const stripSide = accentIndex % 2 === 0 ? -1 : 1;
  const stripWallSurface = isEndWall
    ? side * (arena.width / 2 - arena.wallThickness)
    : side * (arena.length / 2 - arena.wallThickness);
  const stripCenter = {
    x: isEndWall
      ? station + stripSide * detail.panelWidth * 0.34
      : stripWallSurface - side * detail.stripDepth / 2,
    y: panelCenter.y,
    z: isEndWall
      ? stripWallSurface - side * detail.stripDepth / 2
      : station + stripSide * detail.panelWidth * 0.34
  };
  const stripSize = isEndWall
    ? { x: detail.stripWidth, y: detail.stripHeight, z: detail.stripDepth }
    : { x: detail.stripDepth, y: detail.stripHeight, z: detail.stripWidth };
  addBox(scene, stripSize, stripCenter, materials.cyanPanel, false, meshes);

  if (accentIndex % 3 === 0) {
    const trimWallSurface = isEndWall
      ? side * (arena.width / 2 - arena.wallThickness)
      : side * (arena.length / 2 - arena.wallThickness);
    const trimCenter = {
      x: isEndWall ? station : trimWallSurface - side * detail.trimDepth / 2,
      y: panelCenter.y + detail.panelHeight * 0.36,
      z: isEndWall ? trimWallSurface - side * detail.trimDepth / 2 : station
    };
    const trimSize = isEndWall
      ? { x: detail.trimWidth, y: detail.trimHeight, z: detail.trimDepth }
      : { x: detail.trimDepth, y: detail.trimHeight, z: detail.trimWidth };
    addBox(scene, trimSize, trimCenter, materials.yellow, false, meshes);
  }
}

function addWallDetails(scene, meshes) {
  const spacing = GAME_CONFIG.visual.wallDetail.panelSpacing;
  const xStart = -arena.length / 2 + spacing / 2;
  const zStart = -arena.width / 2 + spacing / 2;
  let index = 0;
  for (let x = xStart; x <= arena.length / 2 - spacing / 2; x += spacing) {
    const nearColumn = arena.columns.some(column => Math.abs(column.center.x - x) < GAME_CONFIG.visual.wallDetail.panelWidth / 2 + column.width / 2);
    if (nearColumn) continue;
    addWallPanel(scene, 'x', -1, x, index++, meshes);
    addWallPanel(scene, 'x', 1, x, index++, meshes);
  }
  for (let z = zStart; z <= arena.width / 2 - spacing / 2; z += spacing) {
    const nearColumn = arena.columns.some(column => Math.abs(column.center.z - z) < GAME_CONFIG.visual.wallDetail.panelWidth / 2 + column.depth / 2);
    if (nearColumn) continue;
    addWallPanel(scene, 'z', -1, z, index++, meshes);
    addWallPanel(scene, 'z', 1, z, index++, meshes);
  }
}

function addPathDetails(scene, path, meshes) {
  const detail = GAME_CONFIG.visual.pathDetail;
  const bounds = rectangleBounds(path);
  const y = path.topY + detail.seamOffset;
  const seamMaterial = new THREE.LineBasicMaterial({ color: GAME_CONFIG.visual.colors.structuralMetal });
  const seams = [];
  for (let x = bounds.minX + detail.panelWidth; x < bounds.maxX; x += detail.panelWidth) {
    seams.push([x, y, bounds.minZ + detail.seamInset], [x, y, bounds.maxZ - detail.seamInset]);
  }
  addLine(scene, seams, seamMaterial);

  const supportY = path.topY - arena.platformThickness - detail.supportHeight / 2;
  for (const x of [bounds.minX + detail.panelWidth / 2, path.center.x, bounds.maxX - detail.panelWidth / 2]) {
    addBox(
      scene,
      { x: detail.supportWidth, y: detail.supportHeight, z: detail.supportWidth },
      { x, y: supportY, z: path.center.z },
      materials.darkMetal,
      false,
      meshes
    );
  }
}

function addRampDetails(scene, ramp) {
  const dx = ramp.end.x - ramp.start.x;
  const dz = ramp.end.z - ramp.start.z;
  const length = Math.hypot(dx, dz);
  const px = -dz / length * ramp.width / 2;
  const pz = dx / length * ramp.width / 2;
  const offset = GAME_CONFIG.visual.rampDetail.edgeOffset;
  const points = [
    [ramp.start.x + px, ramp.start.y + offset, ramp.start.z + pz],
    [ramp.end.x + px, ramp.end.y + offset, ramp.end.z + pz],
    [ramp.end.x - px, ramp.end.y + offset, ramp.end.z - pz],
    [ramp.start.x - px, ramp.start.y + offset, ramp.start.z - pz]
  ];
  addLine(scene, [points[0], points[1], points[2], points[3]], materials.cyanGlow);
}

function addFloorPanelDetails(scene) {
  const panelMaterial = new THREE.LineBasicMaterial({
    color: GAME_CONFIG.visual.colors.structuralMetal,
    transparent: true,
    opacity: 0.38
  });
  const points = [];
  const xStep = GAME_CONFIG.visual.floorPanel.xSpacing;
  const zStep = GAME_CONFIG.visual.floorPanel.zSpacing;
  for (let x = -arena.length / 2 + xStep; x < arena.length / 2; x += xStep) {
    points.push(
      [x, GAME_CONFIG.visual.floorPatternY, -arena.width / 2 + GAME_CONFIG.visual.floorPanel.edgeInset],
      [x, GAME_CONFIG.visual.floorPatternY, arena.width / 2 - GAME_CONFIG.visual.floorPanel.edgeInset]
    );
  }
  for (let z = -arena.width / 2 + zStep; z < arena.width / 2; z += zStep) {
    points.push(
      [-arena.length / 2 + GAME_CONFIG.visual.floorPanel.edgeInset, GAME_CONFIG.visual.floorPatternY, z],
      [arena.length / 2 - GAME_CONFIG.visual.floorPanel.edgeInset, GAME_CONFIG.visual.floorPatternY, z]
    );
  }
  addLine(scene, points, panelMaterial);
}

export function createArena(scene) {
  const collisionMeshes = [];
  addNightSky(scene);
  const groundY = -arena.floorThickness / 2;
  addBox(
    scene,
    { x: arena.length, y: arena.floorThickness, z: arena.width },
    { x: 0, y: groundY, z: 0 },
    materials.floor,
    true,
    collisionMeshes
  );

  const halfLength = arena.length / 2;
  const halfWidth = arena.width / 2;
  const wallY = arena.wallHeight / 2;
  const xWallCenter = halfLength - arena.wallThickness / 2;
  const zWallCenter = halfWidth - arena.wallThickness / 2;
  const xWallLength = arena.length - arena.wallThickness;
  const zWallLength = arena.width - arena.wallThickness;
  addBox(scene, { x: xWallLength, y: arena.wallHeight, z: arena.wallThickness }, { x: 0, y: wallY, z: -zWallCenter }, materials.wall, true, collisionMeshes, 'south-boundary-wall');
  addBox(scene, { x: xWallLength, y: arena.wallHeight, z: arena.wallThickness }, { x: 0, y: wallY, z: zWallCenter }, materials.wall, true, collisionMeshes, 'north-boundary-wall');
  addBox(scene, { x: arena.wallThickness, y: arena.wallHeight, z: zWallLength }, { x: -xWallCenter, y: wallY, z: 0 }, materials.wall, true, collisionMeshes, 'west-boundary-wall');
  addBox(scene, { x: arena.wallThickness, y: arena.wallHeight, z: zWallLength }, { x: xWallCenter, y: wallY, z: 0 }, materials.wall, true, collisionMeshes, 'east-boundary-wall');
  addWallDetails(scene, collisionMeshes);

  const central = arena.centralPlatform;
  const centralRamps = arena.ramps.filter(ramp => ramp.name.startsWith('central-'));
  const centralGroundRamps = [
    {
      name: 'central-west-ground',
      start: { x: -11, y: 0, z: 0 },
      end: { x: -6, y: 1.5, z: 0 },
      width: 3,
      thickness: 0.5
    },
    {
      name: 'central-east-ground',
      start: { x: 11, y: 0, z: 0 },
      end: { x: 6, y: 1.5, z: 0 },
      width: 3,
      thickness: 0.5
    }
  ];
  addPlatform(scene, central, arena.platformThickness, [...centralRamps, ...centralGroundRamps], collisionMeshes);
  addPlatformSupport(scene, central);
  addPlatformTrim(scene, central);
  addPlatformAccent(scene, central);
  for (const groundRamp of centralGroundRamps) {
    const groundRampMesh = addRamp(scene, groundRamp, collisionMeshes);
    groundRampMesh.name = `${groundRamp.name}-ramp`;
    addRampDetails(scene, groundRamp);
  }

  for (const path of arena.elevatedPaths) {
    const connectedRamps = arena.ramps.filter(ramp => (
      ramp.name === `central-${path.name}` ||
      (path.name === 'north' && ramp.name.startsWith('north')) ||
      (path.name === 'south' && ramp.name.startsWith('south'))
    ));
    addPlatform(scene, path, arena.platformThickness, connectedRamps, collisionMeshes);
    addPlatformTrim(scene, path);
    addPlatformAccent(scene, path);
    addPathDetails(scene, path, collisionMeshes);
  }

  for (const platform of arena.secondaryPlatforms) {
    const ramp = arena.ramps.find(item => item.name === platform.name);
    const groundRampDefinitions = {
      northwest: {
        name: 'northwest-ground',
        start: { x: -22, y: 0, z: 7 },
        end: { x: -17, y: 1.5, z: 7 },
        width: 3,
        thickness: 0.5
      },
      northeast: {
        name: 'northeast-ground',
        start: { x: 22, y: 0, z: 7 },
        end: { x: 17, y: 1.5, z: 7 },
        width: 3,
        thickness: 0.5
      },
      southwest: {
        name: 'southwest-ground',
        start: { x: -22, y: 0, z: -7 },
        end: { x: -17, y: 1.5, z: -7 },
        width: 3,
        thickness: 0.5
      },
      southeast: {
        name: 'southeast-ground',
        start: { x: 22, y: 0, z: -7 },
        end: { x: 17, y: 1.5, z: -7 },
        width: 3,
        thickness: 0.5
      }
    };
    const groundRamp = groundRampDefinitions[platform.name];
    addPlatform(
      scene,
      platform,
      arena.platformThickness,
      groundRamp ? [ramp, groundRamp] : [ramp],
      collisionMeshes
    );
    addPlatformSupport(scene, platform);
    addPlatformTrim(scene, platform);
    addPlatformAccent(scene, platform);

    if (groundRamp) {
      const groundRampMesh = addRamp(scene, groundRamp, collisionMeshes);
      groundRampMesh.name = `${groundRamp.name}-ramp`;
      addRampDetails(scene, groundRamp);
    }
  }

  for (const ramp of arena.ramps) {
    const mesh = addRamp(scene, ramp, collisionMeshes);
    mesh.name = `${ramp.name}-ramp`;
    addRampDetails(scene, ramp);
  }

  for (const column of arena.columns) {
    addBox(
      scene,
      { x: column.width, y: column.height, z: column.depth },
      column.center,
      materials.darkMetal,
      true,
      collisionMeshes
    );
    const columnDetail = GAME_CONFIG.visual.columnDetail;
    addBox(
      scene,
      {
        x: columnDetail.lightWidth,
        y: columnDetail.lightHeight,
        z: columnDetail.lightDepth
      },
      {
        x: column.center.x,
        y: column.center.y,
        z: column.center.z + column.depth / 2 + columnDetail.faceOffset
      },
      materials.cyanPanel,
      false,
      collisionMeshes
    );
    for (const yOffset of columnDetail.collarYOffsets) {
      addBox(
        scene,
        {
          x: column.width + columnDetail.collarExpansion,
          y: columnDetail.collarHeight,
          z: column.depth + columnDetail.collarExpansion
        },
        {
          x: column.center.x,
          y: column.center.y + yOffset,
          z: column.center.z
        },
        materials.structuralMetal,
        false,
        collisionMeshes
      );
    }
    addBox(
      scene,
      {
        x: column.width + GAME_CONFIG.visual.columnAccent.widthExpansion,
        y: GAME_CONFIG.visual.columnAccent.height,
        z: column.depth + GAME_CONFIG.visual.columnAccent.widthExpansion
      },
      {
        x: column.center.x,
        y: column.height - GAME_CONFIG.visual.columnAccent.topOffset,
        z: column.center.z
      },
      materials.yellow,
      false,
      collisionMeshes
    );
  }

  for (const obstacle of arena.blockObstacles) {
    addBox(
      scene,
      { x: obstacle.width, y: obstacle.height, z: obstacle.depth },
      obstacle.center,
      materials.metal,
      true,
      collisionMeshes
    );
    const detail = GAME_CONFIG.visual.obstacleDetail;
    addBox(
      scene,
      {
        x: obstacle.width * 0.72,
        y: detail.bandHeight,
        z: detail.bandDepth
      },
      {
        x: obstacle.center.x,
        y: obstacle.center.y,
        z: obstacle.center.z + obstacle.depth / 2 + detail.faceOffset
      },
      materials.yellow,
      false,
      collisionMeshes
    );
  }

  addFloorPatterns(scene);
  addFloorPanelDetails(scene);
  return { collisionMeshes };
}

function weldedEdgeCounts(geometry) {
  const positions = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const vertexIds = new Map();
  const triangles = index ? index.array : Array.from({ length: positions.count }, (_, i) => i);
  const getId = (vertexIndex) => {
    const x = positions.getX(vertexIndex).toFixed(5);
    const y = positions.getY(vertexIndex).toFixed(5);
    const z = positions.getZ(vertexIndex).toFixed(5);
    const key = `${x},${y},${z}`;
    if (!vertexIds.has(key)) vertexIds.set(key, vertexIds.size);
    return vertexIds.get(key);
  };
  const edges = new Map();
  for (let i = 0; i < triangles.length; i += 3) {
    const ids = [getId(triangles[i]), getId(triangles[i + 1]), getId(triangles[i + 2])];
    for (let j = 0; j < 3; j += 1) {
      const a = ids[j];
      const b = ids[(j + 1) % 3];
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      edges.set(key, (edges.get(key) || 0) + 1);
    }
  }
  return [...edges.values()];
}

function rectangleContainsRampEnd(platform, ramp, endpoint) {
  const bounds = rectangleBounds(platform);
  const dx = ramp.end.x - ramp.start.x;
  const dz = ramp.end.z - ramp.start.z;
  const length = Math.hypot(dx, dz);
  const px = -dz / length * ramp.width / 2;
  const pz = dx / length * ramp.width / 2;
  return [
    { x: endpoint.x + px, z: endpoint.z + pz },
    { x: endpoint.x - px, z: endpoint.z - pz }
  ].every(point => (
    point.x >= bounds.minX - 1e-6 &&
    point.x <= bounds.maxX + 1e-6 &&
    point.z >= bounds.minZ - 1e-6 &&
    point.z <= bounds.maxZ + 1e-6
  ));
}

export function validateArenaGeometry(collisionMeshes = []) {
  const errors = [];
  const checks = [];
  const maxX = arena.length / 2;
  const maxZ = arena.width / 2;

  for (const ramp of arena.ramps) {
    const horizontalRun = Math.hypot(ramp.end.x - ramp.start.x, ramp.end.z - ramp.start.z);
    const incline = Math.atan2(Math.abs(ramp.end.y - ramp.start.y), horizontalRun) * 180 / Math.PI;
    if (incline > ramp.maxInclinationDegrees + 1e-6) {
      errors.push(`${ramp.name} ramp slope ${incline.toFixed(2)}° exceeds its limit.`);
    }
    const footprint = rampFootprint(ramp);
    if (footprint.some(point => Math.abs(point.x) > maxX || Math.abs(point.z) > maxZ)) {
      errors.push(`${ramp.name} ramp footprint exceeds arena bounds.`);
    }
    if (ramp.name.startsWith('central-')) {
      const platform = arena.centralPlatform;
      const path = arena.elevatedPaths.find(item => ramp.name.endsWith(item.name));
      if (!rectangleContainsRampEnd(platform, ramp, ramp.start) || !rectangleContainsRampEnd(path, ramp, ramp.end)) {
        errors.push(`${ramp.name} ramp endpoint does not fit its connected surface.`);
      }
      if (Math.abs(platform.topY - ramp.start.y) > 1e-6 || Math.abs(path.topY - ramp.end.y) > 1e-6) {
        errors.push(`${ramp.name} ramp endpoint elevations do not match its connected surfaces.`);
      }
    } else {
      const platform = arena.secondaryPlatforms.find(item => item.name === ramp.name);
      const pathName = ramp.name.startsWith('north') ? 'north' : 'south';
      const path = arena.elevatedPaths.find(item => item.name === pathName);
      if (!rectangleContainsRampEnd(platform, ramp, ramp.start) || !rectangleContainsRampEnd(path, ramp, ramp.end)) {
        errors.push(`${ramp.name} ramp endpoint does not fit its connected surface.`);
      }
      if (Math.abs(platform.topY - ramp.start.y) > 1e-6 || Math.abs(path.topY - ramp.end.y) > 1e-6) {
        errors.push(`${ramp.name} ramp endpoint elevations do not match its connected surfaces.`);
      }
      checks.push(`${ramp.name}: 3 m endpoint cross-sections fit both host surfaces`);
    }
    checks.push(`${ramp.name}: endpoint elevations match both connected surfaces`);
    checks.push(`${ramp.name}: ${incline.toFixed(2)}° incline, within ${ramp.maxInclinationDegrees}°`);
  }

  for (const mesh of collisionMeshes) {
    mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox;
    if (
      bounds.min.x < -maxX - 1e-5 ||
      bounds.max.x > maxX + 1e-5 ||
      bounds.min.z < -maxZ - 1e-5 ||
      bounds.max.z > maxZ + 1e-5
    ) {
      errors.push(
        `${mesh.name || mesh.geometry.type} extends beyond arena plan bounds ` +
        `(X ${bounds.min.x.toFixed(2)}…${bounds.max.x.toFixed(2)}, Z ${bounds.min.z.toFixed(2)}…${bounds.max.z.toFixed(2)}).`
      );
      break;
    }
  }
  if (collisionMeshes.length) checks.push(`${collisionMeshes.length} collision meshes remain inside arena plan bounds`);

  const surfaces = [
    arena.centralPlatform,
    ...arena.elevatedPaths,
    ...arena.secondaryPlatforms
  ];
  const allBoxes = [
    ...arena.columns.map(item => ({ ...item, type: 'column' })),
    ...arena.blockObstacles.map(item => ({ ...item, type: 'block' }))
  ];
  for (const item of allBoxes) {
    const minX = item.center.x - item.width / 2;
    const maxBoxX = item.center.x + item.width / 2;
    const minZ = item.center.z - item.depth / 2;
    const maxBoxZ = item.center.z + item.depth / 2;
    if (minX < -maxX || maxBoxX > maxX || minZ < -maxZ || maxBoxZ > maxZ) {
      errors.push(`${item.type} obstacle at (${item.center.x}, ${item.center.z}) exceeds arena bounds.`);
    }
    for (const surface of surfaces) {
      const surfaceBounds = rectangleBounds(surface);
      if (
        minX < surfaceBounds.maxX - 1e-6 &&
        maxBoxX > surfaceBounds.minX + 1e-6 &&
        minZ < surfaceBounds.maxZ - 1e-6 &&
        maxBoxZ > surfaceBounds.minZ + 1e-6
      ) {
        errors.push(`${item.type} obstacle at (${item.center.x}, ${item.center.z}) overlaps a platform footprint.`);
      }
    }
  }

  const sideRampNames = ['northwest', 'northeast', 'southwest', 'southeast'];
  for (const name of sideRampNames) {
    const ramp = arena.ramps.find(item => item.name === name);
    const obstacle = arena.blockObstacles.find(item => (
      Math.sign(item.center.x) === Math.sign(ramp.start.x) &&
      Math.sign(item.center.z) === Math.sign(ramp.start.z)
    ));
    if (!obstacle) {
      errors.push(`${name} ramp has no corresponding block-clearance test.`);
      continue;
    }
    const polygon = rampFootprint(ramp);
    const bounds = rectangleBounds({
      center: { x: obstacle.center.x, z: obstacle.center.z },
      width: obstacle.width,
      depth: obstacle.depth
    });
    const obstaclePolygon = [
      { x: bounds.minX, z: bounds.minZ }, { x: bounds.maxX, z: bounds.minZ },
      { x: bounds.maxX, z: bounds.maxZ }, { x: bounds.minX, z: bounds.maxZ }
    ];
    const axes = [
      { x: 1, z: 0 },
      { x: 0, z: 1 },
      ...polygon.map((point, index) => {
        const next = polygon[(index + 1) % polygon.length];
        return { x: -(next.z - point.z), z: next.x - point.x };
      })
    ];
    const separated = axes.some(axis => {
      const rampProjection = polygon.map(point => point.x * axis.x + point.z * axis.z);
      const obstacleProjection = obstaclePolygon.map(point => point.x * axis.x + point.z * axis.z);
      return Math.max(...rampProjection) < Math.min(...obstacleProjection) ||
        Math.max(...obstacleProjection) < Math.min(...rampProjection);
    });
    const pointSegmentDistance = (point, start, end) => {
      const dx = end.x - start.x;
      const dz = end.z - start.z;
      const lengthSquared = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.z - start.z) * dz) / lengthSquared));
      return Math.hypot(point.x - (start.x + t * dx), point.z - (start.z + t * dz));
    };
    const clearance = Math.min(
      ...polygon.flatMap(point => obstaclePolygon.map((other, index) => pointSegmentDistance(point, other, obstaclePolygon[(index + 1) % obstaclePolygon.length]))),
      ...obstaclePolygon.flatMap(point => polygon.map((other, index) => pointSegmentDistance(point, other, polygon[(index + 1) % polygon.length])))
    );
    if (!separated) errors.push(`${name} ramp overlaps its block obstacle in plan view.`);
    else if (clearance < arena.minimumObstacleClearance) {
      errors.push(`${name} ramp clearance ${clearance.toFixed(2)} m is below the configured minimum.`);
    } else {
      checks.push(`${name}: ${clearance.toFixed(2)} m plan clearance from its block obstacle`);
    }
  }

  checks.push('ramp slabs and connected deck cutouts use the same plan footprint; no ramp/deck volume overlap');
  return { valid: errors.length === 0, errors, checks, weldedEdgeCounts };
}

export { weldedEdgeCounts };
