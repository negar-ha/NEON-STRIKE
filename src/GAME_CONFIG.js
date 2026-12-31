export const GAME_CONFIG = {
  applicationName: 'NEON STRIKE',
  arena: {
    length: 48,
    width: 36,
    wallHeight: 8,
    wallThickness: 0.5,
    floorThickness: 0.5,
    platformThickness: 0.5,
    minimumObstacleClearance: 0.25,
    centralPlatform: {
      width: 12,
      depth: 10,
      center: { x: 0, z: 0 },
      topY: 1.5
    },
    elevatedPaths: [
      { name: 'north', width: 24, depth: 5, center: { x: 0, z: 13 }, topY: 3 },
      { name: 'south', width: 24, depth: 5, center: { x: 0, z: -13 }, topY: 3 }
    ],
    secondaryPlatforms: [
      { name: 'northwest', width: 6, depth: 6, center: { x: -14, z: 7 }, topY: 1.5 },
      { name: 'northeast', width: 6, depth: 6, center: { x: 14, z: 7 }, topY: 1.5 },
      { name: 'southwest', width: 6, depth: 6, center: { x: -14, z: -7 }, topY: 1.5 },
      { name: 'southeast', width: 6, depth: 6, center: { x: 14, z: -7 }, topY: 1.5 }
    ],
    ramps: [
      {
        name: 'central-north',
        start: { x: 0, y: 1.5, z: 5 },
        end: { x: 0, y: 3, z: 10.5 },
        width: 5,
        thickness: 0.5,
        maxInclinationDegrees: 18
      },
      {
        name: 'central-south',
        start: { x: 0, y: 1.5, z: -5 },
        end: { x: 0, y: 3, z: -10.5 },
        width: 5,
        thickness: 0.5,
        maxInclinationDegrees: 18
      },
      {
        name: 'northwest',
        start: { x: -15.8, y: 1.5, z: 8.5 },
        end: { x: -10.8, y: 3, z: 12.5 },
        width: 3,
        thickness: 0.5,
        maxInclinationDegrees: 18
      },
      {
        name: 'northeast',
        start: { x: 15.8, y: 1.5, z: 8.5 },
        end: { x: 10.8, y: 3, z: 12.5 },
        width: 3,
        thickness: 0.5,
        maxInclinationDegrees: 18
      },
      {
        name: 'southwest',
        start: { x: -15.8, y: 1.5, z: -8.5 },
        end: { x: -10.8, y: 3, z: -12.5 },
        width: 3,
        thickness: 0.5,
        maxInclinationDegrees: 18
      },
      {
        name: 'southeast',
        start: { x: 15.8, y: 1.5, z: -8.5 },
        end: { x: 10.8, y: 3, z: -12.5 },
        width: 3,
        thickness: 0.5,
        maxInclinationDegrees: 18
      }
    ],
    columns: [
      { center: { x: -20, y: 2, z: -15 }, width: 1, depth: 1, height: 4 },
      { center: { x: 20, y: 2, z: -15 }, width: 1, depth: 1, height: 4 },
      { center: { x: -20, y: 2, z: 15 }, width: 1, depth: 1, height: 4 },
      { center: { x: 20, y: 2, z: 15 }, width: 1, depth: 1, height: 4 }
    ],
    blockObstacles: [
      { center: { x: -8, y: 0.75, z: -8 }, width: 2, depth: 2, height: 1.5 },
      { center: { x: 8, y: 0.75, z: -8 }, width: 2, depth: 2, height: 1.5 },
      { center: { x: -8, y: 0.75, z: 8 }, width: 2, depth: 2, height: 1.5 },
      { center: { x: 8, y: 0.75, z: 8 }, width: 2, depth: 2, height: 1.5 }
    ]
  },
  camera: {
    fieldOfView: 52,
    near: 0.1,
    far: 140,
    position: { x: 33, y: 31, z: 42 },
    target: { x: 0, y: 1, z: 0 }
  },
  renderer: {
    maxPixelRatio: 2,
    backgroundColor: '#070d18'
  },
  physics: {
    gravity: 9.81
  },
  player: {
    startPosition: { x: 0, y: 0, z: 10 },
    eyeHeight: 1.65,
    movementSpeed: 5,
    mouseSensitivity: 0.002,
    minimumVerticalAngle: -1.45,
    maximumVerticalAngle: 1.45,
    boundaryMargin: 0.8
  },
  visual: {
    colors: {
      floor: '#101a2a',
      platform: '#273544',
      wall: '#151f2c',
      metal: '#364653',
      darkMetal: '#1b2935',
      insetPanel: '#0d1724',
      structuralMetal: '#526575',
      keyLight: '#ffffff',
      skyLight: '#b7d9ff',
      groundLight: '#101723',
      turquoise: '#0db4bd',
      cyanGlow: '#29efff',
      yellow: '#c4a642'
    },
    floorPatternY: 0.012,
    platformTrimOffset: 0.025,
    lightIntensity: 1.3,
    directionalLightIntensity: 2.2,
    accentLightIntensity: 42,
    accentLightDistance: 24,
    accentLightHeightOffset: 1.5,
    columnLightIntensity: 14,
    columnLightDistance: 12,
    accentInsetRatio: 0.18,
    wallDetail: {
      panelWidth: 4.6,
      panelHeight: 5.8,
      panelDepth: 0.1,
      panelCenterY: 4,
      panelSpacing: 6,
      panelInset: 0.08,
      insetWidthRatio: 0.72,
      insetHeightRatio: 0.72,
      insetDepth: 0.04,
      stripWidth: 0.12,
      stripHeight: 2.8,
      stripDepth: 0.045,
      stripOffset: 0.12,
      trimWidth: 1.4,
      trimHeight: 0.08,
      trimDepth: 0.05,
      structureWidth: 0.22,
      structureDepth: 0.18
    },
    pathDetail: {
      panelWidth: 3.5,
      panelDepth: 3.8,
      seamOffset: 0.018,
      seamInset: 0.35,
      supportHeight: 0.3,
      supportWidth: 0.18
    },
    floorPanel: {
      xSpacing: 4,
      zSpacing: 4,
      edgeInset: 0.8
    },
    rampDetail: {
      edgeWidth: 0.07,
      edgeHeight: 0.035,
      edgeOffset: 0.025
    },
    columnDetail: {
      lightWidth: 0.12,
      lightHeight: 2.4,
      lightDepth: 0.045,
      faceOffset: 0.025,
      collarHeight: 0.07,
      collarExpansion: 0.08,
      collarYOffsets: [-1, 1]
    },
    obstacleDetail: {
      bandWidth: 0.14,
      bandHeight: 0.85,
      bandDepth: 0.035,
      faceOffset: 0.025
    },
    columnAccent: {
      widthExpansion: 0.12,
      height: 0.08,
      topOffset: 0.04
    },
    keyLightPosition: { x: 14, y: 30, z: 18 },
    floorPatternSegments: [
      [-21, -15, 21, -15],
      [21, -15, 21, 15],
      [21, 15, -21, 15],
      [-21, 15, -21, -15],
      [-5.5, -12, 5.5, -12],
      [5.5, -12, 5.5, 12],
      [5.5, 12, -5.5, 12],
      [-5.5, 12, -5.5, -12],
      [-19, 0, -11, 0],
      [11, 0, 19, 0],
      [0, -15, 0, -11],
      [0, 11, 0, 15]
    ]
  }
};
