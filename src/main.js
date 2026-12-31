import './styles/main.css';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d';
import { GAME_CONFIG } from './GAME_CONFIG.js';
import { createArena, validateArenaGeometry, weldedEdgeCounts } from './arena.js';
import { createPlayerModel } from './models/PlayerModel.js';
import { createEnemyModel } from './models/EnemyModel.js';

const app = document.querySelector('#app');

if (!app) {
  throw new Error('Application root element #app was not found.');
}

async function initialize() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(GAME_CONFIG.renderer.backgroundColor);

  const camera = new THREE.PerspectiveCamera(
    GAME_CONFIG.camera.fieldOfView,
    window.innerWidth / window.innerHeight,
    GAME_CONFIG.camera.near,
    GAME_CONFIG.camera.far
  );
  camera.position.set(
    GAME_CONFIG.camera.position.x,
    GAME_CONFIG.camera.position.y,
    GAME_CONFIG.camera.position.z
  );
  camera.lookAt(
    GAME_CONFIG.camera.target.x,
    GAME_CONFIG.camera.target.y,
    GAME_CONFIG.camera.target.z
  );

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, GAME_CONFIG.renderer.maxPixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  app.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(
    GAME_CONFIG.visual.colors.skyLight,
    GAME_CONFIG.visual.colors.groundLight,
    GAME_CONFIG.visual.lightIntensity
  ));
  const keyLight = new THREE.DirectionalLight(
    GAME_CONFIG.visual.colors.keyLight,
    GAME_CONFIG.visual.directionalLightIntensity
  );
  keyLight.position.set(
    GAME_CONFIG.visual.keyLightPosition.x,
    GAME_CONFIG.visual.keyLightPosition.y,
    GAME_CONFIG.visual.keyLightPosition.z
  );
  scene.add(keyLight);
  const accentAnchors = [
    GAME_CONFIG.arena.centralPlatform,
    ...GAME_CONFIG.arena.elevatedPaths
  ];
  for (const anchor of accentAnchors) {
    const accentLight = new THREE.PointLight(
      GAME_CONFIG.visual.colors.turquoise,
      GAME_CONFIG.visual.accentLightIntensity,
      GAME_CONFIG.visual.accentLightDistance
    );
    accentLight.position.set(
      anchor.center.x,
      anchor.topY + GAME_CONFIG.visual.accentLightHeightOffset,
      anchor.center.z
    );
    scene.add(accentLight);
  }
  for (const column of GAME_CONFIG.arena.columns) {
    const columnLight = new THREE.PointLight(
      GAME_CONFIG.visual.colors.turquoise,
      GAME_CONFIG.visual.columnLightIntensity,
      GAME_CONFIG.visual.columnLightDistance
    );
    columnLight.position.set(
      column.center.x,
      column.center.y + column.height / 2,
      column.center.z
    );
    scene.add(columnLight);
  }

  const { collisionMeshes } = createArena(scene);
  const namedPlatforms = [
    { name: 'platform-central', ...GAME_CONFIG.arena.centralPlatform },
    ...GAME_CONFIG.arena.elevatedPaths.map(path => ({
      ...path,
      name: `path-${path.name}`
    })),
    ...GAME_CONFIG.arena.secondaryPlatforms.map(platform => ({
      ...platform,
      name: `platform-${platform.name}`
    }))
  ];
  for (const mesh of collisionMeshes) {
    if (mesh.name || mesh.geometry.type !== 'ExtrudeGeometry') continue;
    mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox;
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    bounds.getSize(size);
    bounds.getCenter(center);
    const platform = namedPlatforms.find(item => (
      Math.abs(center.x - item.center.x) < 0.01 &&
      Math.abs(center.z - item.center.z) < 0.01 &&
      Math.abs(size.x - item.width) < 0.01 &&
      Math.abs(size.z - item.depth) < 0.01 &&
      Math.abs(bounds.max.y - item.topY) < 0.01
    ));
    if (platform) mesh.name = platform.name;
  }

  const geometryReport = validateArenaGeometry(collisionMeshes);
  const meshFailures = [];
  for (const mesh of collisionMeshes) {
    const edges = weldedEdgeCounts(mesh.geometry);
    if (edges.some(count => count !== 2)) {
      meshFailures.push(mesh.geometry.type);
    }
  }
  if (meshFailures.length > 0) {
    geometryReport.errors.push(`${meshFailures.length} rendered collision mesh(es) are not watertight.`);
    geometryReport.valid = false;
  } else {
    geometryReport.checks.push(`${collisionMeshes.length} render/collision meshes are watertight`);
  }
  if (!geometryReport.valid) {
    throw new Error(`Arena geometry validation failed: ${geometryReport.errors.join(' ')}`);
  }

  const world = new RAPIER.World({
    x: 0,
    y: -GAME_CONFIG.physics.gravity,
    z: 0
  });
  const colliderHandlesByMeshName = new Map();
  const walkableMeshNames = new Set([
    'platform-central',
    'path-north',
    'path-south',
    'platform-northwest',
    'platform-northeast',
    'platform-southwest',
    'platform-southeast',
    'central-west-ground-ramp',
    'central-east-ground-ramp',
    'northwest-ground-ramp',
    'northeast-ground-ramp',
    'southwest-ground-ramp',
    'southeast-ground-ramp',
    'central-north-ramp',
    'central-south-ramp',
    'northwest-ramp',
    'northeast-ramp',
    'southwest-ramp',
    'southeast-ramp'
  ]);
  const walkableColliderHandles = new Set();
  for (const mesh of collisionMeshes) {
    const positions = mesh.geometry.getAttribute('position').array;
    const sourceIndex = mesh.geometry.getIndex();
    const indices = sourceIndex
      ? new Uint32Array(sourceIndex.array)
      : new Uint32Array(Array.from({ length: mesh.geometry.getAttribute('position').count }, (_, index) => index));
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const collider = world.createCollider(
      RAPIER.ColliderDesc.trimesh(new Float32Array(positions), indices),
      body
    );
    const handles = colliderHandlesByMeshName.get(mesh.name) || [];
    handles.push(collider.handle);
    colliderHandlesByMeshName.set(mesh.name, handles);
    if (mesh === collisionMeshes[0] || walkableMeshNames.has(mesh.name)) {
      walkableColliderHandles.add(collider.handle);
    }
  }
  if (world.colliders.len() !== collisionMeshes.length) {
    throw new Error(`Created ${world.colliders.len()} colliders for ${collisionMeshes.length} collision meshes.`);
  }
  world.step();

  const player = createPlayerModel();
  player.position.set(
    0,
    GAME_CONFIG.arena.centralPlatform.topY,
    0
  );
  player.userData.health = 100;
  scene.add(player);

  const enemy = createEnemyModel();
  const southwestRamp = GAME_CONFIG.arena.ramps.find(
    ramp => ramp.name === 'southwest'
  );
  if (!southwestRamp) {
    throw new Error('Southwest Arena ramp is not configured.');
  }
  enemy.position.set(
    southwestRamp.end.x,
    southwestRamp.end.y,
    southwestRamp.end.z
  );
  enemy.rotation.y = Math.atan2(
    player.position.x - enemy.position.x,
    player.position.z - enemy.position.z
  );
  enemy.userData.health = 100;
  scene.add(enemy);

  let gameStarted = false;
  let gamePaused = false;
  const startOverlay = document.createElement('div');
  Object.assign(startOverlay.style, {
    position: 'fixed',
    inset: '0',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '1.5rem',
    background: 'rgba(4, 8, 16, 0.94)',
    color: '#ffffff',
    fontFamily: 'Arial, sans-serif',
    zIndex: '1100'
  });
  const startTitle = document.createElement('div');
  startTitle.textContent = 'NEON STRIKE';
  startTitle.style.fontSize = 'clamp(2.5rem, 8vw, 6rem)';
  startTitle.style.fontWeight = '900';
  const startButton = document.createElement('button');
  startButton.type = 'button';
  startButton.textContent = 'START';
  Object.assign(startButton.style, {
    padding: '0.75rem 1.5rem',
    border: '2px solid #29efff',
    borderRadius: '4px',
    background: '#101820',
    color: '#ffffff',
    fontSize: '1rem',
    fontWeight: '700',
    cursor: 'pointer'
  });
  const nameEntryPanel = document.createElement('div');
  Object.assign(nameEntryPanel.style, {
    display: 'none',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '0.75rem',
    padding: '1rem',
    border: '1px solid #168ba4',
    borderRadius: '4px',
    background: '#0a1420'
  });
  const playerNameInput = document.createElement('input');
  playerNameInput.type = 'text';
  playerNameInput.placeholder = 'Enter your name';
  playerNameInput.setAttribute('aria-label', 'Player name');
  Object.assign(playerNameInput.style, {
    padding: '0.6rem',
    border: '1px solid #168ba4',
    borderRadius: '4px',
    background: '#101820',
    color: '#ffffff',
    fontSize: '1rem'
  });
  const confirmNameButton = document.createElement('button');
  confirmNameButton.type = 'button';
  confirmNameButton.textContent = 'CONFIRM';
  Object.assign(confirmNameButton.style, {
    padding: '0.6rem 1.2rem',
    border: '2px solid #29efff',
    borderRadius: '4px',
    background: '#101820',
    color: '#ffffff',
    fontSize: '0.9rem',
    fontWeight: '700',
    cursor: 'pointer'
  });
  nameEntryPanel.append(playerNameInput, confirmNameButton);
  const controlsGuide = document.createElement('section');
  Object.assign(controlsGuide.style, {
    width: 'min(80vw, 320px)',
    boxSizing: 'border-box',
    padding: '0.65rem 0.8rem',
    border: '1px solid rgba(41, 239, 255, 0.35)',
    borderRadius: '4px',
    background: 'rgba(4, 11, 22, 0.72)',
    color: '#d8f8ff',
    fontSize: '0.75rem',
    lineHeight: '1.45',
    textAlign: 'left'
  });
  const controlsGuideHeading = document.createElement('div');
  controlsGuideHeading.textContent = 'CONTROLS GUIDE';
  Object.assign(controlsGuideHeading.style, {
    marginBottom: '0.35rem',
    color: '#29efff',
    fontWeight: '800',
    letterSpacing: '1px'
  });
  const controlsGuideList = document.createElement('ul');
  Object.assign(controlsGuideList.style, {
    margin: '0',
    paddingLeft: '1.1rem'
  });
  for (const instruction of [
    'Move Forward: ↑',
    'Move Backward: ↓',
    'Move Left: ←',
    'Move Right: →',
    'Camera Direction: Mouse Movement',
    'Shoot: Left Mouse Click',
    'Pause: Right Mouse Click'
  ]) {
    const item = document.createElement('li');
    item.textContent = instruction;
    controlsGuideList.appendChild(item);
  }
  controlsGuide.append(controlsGuideHeading, controlsGuideList);
  nameEntryPanel.appendChild(controlsGuide);
  const settingsButton = document.createElement('button');
  settingsButton.type = 'button';
  settingsButton.textContent = 'SETTINGS';
  Object.assign(settingsButton.style, {
    padding: '0.65rem 1.5rem',
    border: '1px solid #168ba4',
    borderRadius: '4px',
    background: '#0a1420',
    color: '#d8f8ff',
    fontSize: '0.9rem',
    fontWeight: '700',
    cursor: 'pointer'
  });

  const soundSettingsPanel = document.createElement('section');
  soundSettingsPanel.setAttribute('role', 'dialog');
  soundSettingsPanel.setAttribute('aria-label', 'Sound Settings');
  Object.assign(soundSettingsPanel.style, {
    position: 'fixed',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    display: 'none',
    width: 'min(88vw, 420px)',
    padding: '1.5rem',
    boxSizing: 'border-box',
    border: '2px solid #18c9e8',
    background: 'rgba(5, 15, 27, 0.98)',
    boxShadow: '0 0 24px rgba(0, 217, 255, 0.28)',
    color: '#f4fbff',
    fontFamily: 'Arial, sans-serif',
    zIndex: '1200'
  });
  const settingsHeading = document.createElement('h2');
  settingsHeading.textContent = 'SOUND SETTINGS';
  Object.assign(settingsHeading.style, {
    margin: '0 0 1.25rem',
    color: '#00d9ff',
    fontSize: '1.2rem',
    letterSpacing: '2px'
  });
  const masterSoundRow = document.createElement('label');
  Object.assign(masterSoundRow.style, {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0.75rem 0',
    borderBottom: '1px solid rgba(0, 217, 255, 0.35)',
    fontWeight: '700'
  });
  const masterSoundLabel = document.createElement('span');
  masterSoundLabel.textContent = 'Master sound';
  const masterSoundToggle = document.createElement('input');
  masterSoundToggle.type = 'checkbox';
  masterSoundToggle.checked = true;
  const masterSoundState = document.createElement('span');
  masterSoundState.textContent = 'ON';
  masterSoundState.style.color = '#00d9ff';
  let backgroundAudioContext = null;
  let backgroundMusicGain = null;
  let playerFootstepInterval = null;
  let playerBreathingGain = null;
  function stopPlayerFootsteps() {
    if (playerFootstepInterval !== null) {
      window.clearInterval(playerFootstepInterval);
      playerFootstepInterval = null;
    }
  }

  function playPlayerFootstep() {
    if (!gameStarted || gamePaused || matchEnded || !masterSoundToggle.checked) return;
    if (!backgroundAudioContext) return;
    const volume = Number(effectsVolumeControl.slider.value) / 100;
    if (volume <= 0) return;

    const now = backgroundAudioContext.currentTime;
    const lowOscillator = backgroundAudioContext.createOscillator();
    const lowGain = backgroundAudioContext.createGain();
    lowOscillator.type = 'sine';
    lowOscillator.frequency.setValueAtTime(105, now);
    lowOscillator.frequency.exponentialRampToValueAtTime(48, now + 0.12);
    lowGain.gain.setValueAtTime(0.0001, now);
    lowGain.gain.exponentialRampToValueAtTime(volume * 0.08, now + 0.006);
    lowGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    lowOscillator.connect(lowGain);
    lowGain.connect(backgroundAudioContext.destination);
    lowOscillator.start(now);
    lowOscillator.stop(now + 0.15);

    const metalOscillator = backgroundAudioContext.createOscillator();
    const metalFilter = backgroundAudioContext.createBiquadFilter();
    const metalGain = backgroundAudioContext.createGain();
    metalOscillator.type = 'triangle';
    metalOscillator.frequency.setValueAtTime(720, now);
    metalOscillator.frequency.exponentialRampToValueAtTime(260, now + 0.07);
    metalFilter.type = 'bandpass';
    metalFilter.frequency.value = 900;
    metalGain.gain.setValueAtTime(0.0001, now);
    metalGain.gain.exponentialRampToValueAtTime(volume * 0.035, now + 0.004);
    metalGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    metalOscillator.connect(metalFilter);
    metalFilter.connect(metalGain);
    metalGain.connect(backgroundAudioContext.destination);
    metalOscillator.start(now);
    metalOscillator.stop(now + 0.1);
  }

  function startPlayerFootsteps() {
    if (
      !gameStarted ||
      gamePaused ||
      matchEnded ||
      !masterSoundToggle.checked ||
      !backgroundAudioContext ||
      Number(effectsVolumeControl.slider.value) <= 0
    ) {
      stopPlayerFootsteps();
      return;
    }
    if (playerFootstepInterval !== null) return;
    playPlayerFootstep();
    playerFootstepInterval = window.setInterval(playPlayerFootstep, 420);
  }

  function updateBackgroundMusicVolume() {
    if (!backgroundMusicGain || !backgroundAudioContext) return;
    const volume = masterSoundToggle.checked
      ? Number(musicVolumeControl.slider.value) / 100 * 0.12
      : 0;
    backgroundMusicGain.gain.setTargetAtTime(
      volume,
      backgroundAudioContext.currentTime,
      0.35
    );
  }

  function startBackgroundMusic() {
    if (!backgroundAudioContext) {
      backgroundAudioContext = new window.AudioContext();
      const filter = backgroundAudioContext.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.Q.value = 0.5;
      backgroundMusicGain = backgroundAudioContext.createGain();
      filter.connect(backgroundMusicGain);
      backgroundMusicGain.connect(backgroundAudioContext.destination);

      [
        { frequency: 55, type: 'sine', volume: 0.28 },
        { frequency: 82.41, type: 'sine', volume: 0.18 },
        { frequency: 110, type: 'triangle', volume: 0.08 }
      ].forEach(voice => {
        const oscillator = backgroundAudioContext.createOscillator();
        const voiceGain = backgroundAudioContext.createGain();
        oscillator.type = voice.type;
        oscillator.frequency.value = voice.frequency;
        voiceGain.gain.value = voice.volume;
        oscillator.connect(voiceGain);
        voiceGain.connect(filter);
        oscillator.start();
      });
    }

    if (backgroundAudioContext.state === 'suspended') {
      backgroundAudioContext.resume().catch(error => {
        console.error('Failed to resume background music.', error);
      });
    }
    updateBackgroundMusicVolume();
  }

  function updatePlayerBreathing() {
    if (!playerBreathingGain || !backgroundAudioContext) return;
    const active = gameStarted && !gamePaused && !matchEnded && masterSoundToggle.checked;
    const volume = active
      ? Number(effectsVolumeControl.slider.value) / 100 * 0.025
      : 0;
    playerBreathingGain.gain.setTargetAtTime(
      volume,
      backgroundAudioContext.currentTime,
      0.25
    );
  }

  function startPlayerBreathing() {
    if (!backgroundAudioContext || playerBreathingGain) {
      updatePlayerBreathing();
      return;
    }

    const breathingBuffer = backgroundAudioContext.createBuffer(
      1,
      backgroundAudioContext.sampleRate * 2,
      backgroundAudioContext.sampleRate
    );
    const breathingData = breathingBuffer.getChannelData(0);
    for (let index = 0; index < breathingData.length; index += 1) {
      breathingData[index] = Math.random() * 2 - 1;
    }
    const noise = backgroundAudioContext.createBufferSource();
    noise.buffer = breathingBuffer;
    noise.loop = true;
    const filter = backgroundAudioContext.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.55;
    const breathingEnvelope = backgroundAudioContext.createGain();
    breathingEnvelope.gain.value = 0.28;
    const breathingOutput = backgroundAudioContext.createGain();
    breathingOutput.gain.value = 0;
    const lfo = backgroundAudioContext.createOscillator();
    const lfoDepth = backgroundAudioContext.createGain();
    lfo.frequency.value = 0.18;
    lfoDepth.gain.value = 0.18;
    lfo.connect(lfoDepth);
    lfoDepth.connect(breathingEnvelope.gain);
    noise.connect(filter);
    filter.connect(breathingEnvelope);
    breathingEnvelope.connect(breathingOutput);
    breathingOutput.connect(backgroundAudioContext.destination);
    noise.start();
    lfo.start();
    playerBreathingGain = breathingOutput;
    updatePlayerBreathing();
  }

  function playPlayerLaserSound() {
    if (!masterSoundToggle.checked || !backgroundAudioContext) return;
    const volume = Number(effectsVolumeControl.slider.value) / 100;
    if (volume <= 0) return;

    const now = backgroundAudioContext.currentTime;
    const oscillator = backgroundAudioContext.createOscillator();
    const filter = backgroundAudioContext.createBiquadFilter();
    const gain = backgroundAudioContext.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(950, now);
    oscillator.frequency.exponentialRampToValueAtTime(140, now + 0.12);
    filter.type = 'lowpass';
    filter.frequency.value = 1800;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume * 0.08, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(backgroundAudioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.16);
  }

  function playLaserImpactSound() {
    if (!masterSoundToggle.checked || !backgroundAudioContext) return;
    const volume = Number(effectsVolumeControl.slider.value) / 100;
    if (volume <= 0) return;

    const now = backgroundAudioContext.currentTime;
    const oscillator = backgroundAudioContext.createOscillator();
    const filter = backgroundAudioContext.createBiquadFilter();
    const gain = backgroundAudioContext.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(260, now);
    oscillator.frequency.exponentialRampToValueAtTime(65, now + 0.11);
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume * 0.12, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(backgroundAudioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.15);
  }

  function playPlayerDamageSound() {
    if (!masterSoundToggle.checked || !backgroundAudioContext) return;
    const volume = Number(effectsVolumeControl.slider.value) / 100;
    if (volume <= 0) return;

    const now = backgroundAudioContext.currentTime;
    const oscillator = backgroundAudioContext.createOscillator();
    const filter = backgroundAudioContext.createBiquadFilter();
    const gain = backgroundAudioContext.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(190, now);
    oscillator.frequency.exponentialRampToValueAtTime(78, now + 0.16);
    filter.type = 'lowpass';
    filter.frequency.value = 650;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume * 0.045, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(backgroundAudioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.2);
  }

  function playMatchEndExplosionSound() {
    if (!masterSoundToggle.checked || !backgroundAudioContext) return;
    const volume = Number(effectsVolumeControl.slider.value) / 100;
    if (volume <= 0) return;

    const now = backgroundAudioContext.currentTime;
    const duration = 0.32;
    const noiseBuffer = backgroundAudioContext.createBuffer(
      1,
      Math.floor(backgroundAudioContext.sampleRate * duration),
      backgroundAudioContext.sampleRate
    );
    const noiseData = noiseBuffer.getChannelData(0);
    for (let index = 0; index < noiseData.length; index += 1) {
      noiseData[index] = (Math.random() * 2 - 1) * (1 - index / noiseData.length);
    }

    const noise = backgroundAudioContext.createBufferSource();
    noise.buffer = noiseBuffer;
    const noiseFilter = backgroundAudioContext.createBiquadFilter();
    noiseFilter.type = 'lowpass';
    noiseFilter.frequency.value = 1200;
    const noiseGain = backgroundAudioContext.createGain();
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.exponentialRampToValueAtTime(volume * 0.055, now + 0.008);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(backgroundAudioContext.destination);
    noise.start(now);
    noise.stop(now + duration);

    const boom = backgroundAudioContext.createOscillator();
    const boomGain = backgroundAudioContext.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(105, now);
    boom.frequency.exponentialRampToValueAtTime(38, now + 0.28);
    boomGain.gain.setValueAtTime(0.0001, now);
    boomGain.gain.exponentialRampToValueAtTime(volume * 0.08, now + 0.01);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    boom.connect(boomGain);
    boomGain.connect(backgroundAudioContext.destination);
    boom.start(now);
    boom.stop(now + duration);
  }

  function playCountdownBeat(number) {
    if (!masterSoundToggle.checked || !backgroundAudioContext) return;
    const volume = Number(effectsVolumeControl.slider.value) / 100;
    if (volume <= 0) return;

    const intensity = (4 - number) / 3;
    const now = backgroundAudioContext.currentTime;
    const oscillator = backgroundAudioContext.createOscillator();
    const filter = backgroundAudioContext.createBiquadFilter();
    const gain = backgroundAudioContext.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(420 + (3 - number) * 180, now);
    oscillator.frequency.exponentialRampToValueAtTime(150, now + 0.14);
    filter.type = 'lowpass';
    filter.frequency.value = 1700;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume * intensity * 0.09, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(backgroundAudioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.2);
  }

  function triggerCountdownStep(number) {
    startTitle.textContent = String(number);
    playCountdownBeat(number);
  }

  masterSoundToggle.addEventListener('change', () => {
    masterSoundState.textContent = masterSoundToggle.checked ? 'ON' : 'OFF';
    updateBackgroundMusicVolume();
    updatePlayerBreathing();
    if (!masterSoundToggle.checked) {
      stopPlayerFootsteps();
    }
  });
  const masterSoundControl = document.createElement('span');
  Object.assign(masterSoundControl.style, {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem'
  });
  masterSoundControl.append(masterSoundToggle, masterSoundState);
  masterSoundRow.append(masterSoundLabel, masterSoundControl);

  function createVolumeControl(labelText) {
    const row = document.createElement('label');
    Object.assign(row.style, {
      display: 'grid',
      gridTemplateColumns: '1fr auto',
      alignItems: 'center',
      gap: '0.5rem 1rem',
      padding: '0.85rem 0',
      color: '#eaf7ff',
      fontWeight: '700'
    });
    const label = document.createElement('span');
    label.textContent = labelText;
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.value = '70';
    slider.style.gridColumn = '1';
    slider.style.width = '100%';
    slider.style.accentColor = '#00d9ff';
    const value = document.createElement('span');
    value.textContent = '70%';
    value.style.color = '#00d9ff';
    slider.addEventListener('input', () => {
      value.textContent = `${slider.value}%`;
    });
    row.append(label, value, slider);
    return { row, slider };
  }

  const musicVolumeControl = createVolumeControl('Background music');
  const effectsVolumeControl = createVolumeControl('Sound effects');
  musicVolumeControl.slider.addEventListener('input', updateBackgroundMusicVolume);
  effectsVolumeControl.slider.addEventListener('input', () => {
    updatePlayerBreathing();
    if (Number(effectsVolumeControl.slider.value) <= 0) stopPlayerFootsteps();
  });

  const closeSettingsButton = document.createElement('button');
  closeSettingsButton.type = 'button';
  closeSettingsButton.textContent = 'CLOSE';
  Object.assign(closeSettingsButton.style, {
    display: 'block',
    margin: '1rem 0 0 auto',
    padding: '0.5rem 1rem',
    border: '1px solid #168ba4',
    background: '#0a1420',
    color: '#d8f8ff',
    cursor: 'pointer'
  });
  closeSettingsButton.addEventListener('click', () => {
    soundSettingsPanel.style.display = 'none';
  });
  soundSettingsPanel.append(
    settingsHeading,
    masterSoundRow,
    musicVolumeControl.row,
    effectsVolumeControl.row,
    closeSettingsButton
  );
  document.body.appendChild(soundSettingsPanel);
  settingsButton.addEventListener('click', () => {
    soundSettingsPanel.style.display = 'block';
  });
  startButton.addEventListener('click', () => {
    startBackgroundMusic();
    startButton.disabled = true;
    startButton.style.display = 'none';
    nameEntryPanel.style.display = 'flex';
    playerNameInput.focus();
  });
  confirmNameButton.addEventListener('click', () => {
    playerHealthPanel.label.textContent = playerNameInput.value.trim() || 'PLAYER';
    nameEntryPanel.style.display = 'none';
    let countdown = 3;
    triggerCountdownStep(countdown);
    const countdownInterval = window.setInterval(() => {
      countdown -= 1;
      if (countdown > 0) {
        triggerCountdownStep(countdown);
        return;
      }
      window.clearInterval(countdownInterval);
      gameStarted = true;
      renderer.domElement.style.cursor = 'none';
      yaw = Math.atan2(
        player.position.x - enemy.position.x,
        player.position.z - enemy.position.z
      );
      targetYaw = yaw;
      startPlayerBreathing();
      healthHud.style.display = 'flex';
      startOverlay.style.display = 'none';
    }, 1000);
  });
  startOverlay.append(startTitle, startButton, nameEntryPanel, settingsButton);
  document.body.appendChild(startOverlay);

  const matchResultBackground = document.createElement('div');
  Object.assign(matchResultBackground.style, {
    position: 'fixed',
    inset: '0',
    display: 'none',
    background: 'rgba(169, 169, 169, 0.15)',
    zIndex: '990',
    pointerEvents: 'none'
  });
  document.body.appendChild(matchResultBackground);

  const pauseOverlay = document.createElement('div');
  Object.assign(pauseOverlay.style, {
    position: 'fixed',
    inset: '0',
    display: 'none',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(64, 224, 208, 0.1)',
    zIndex: '1050'
  });
  const pauseMenu = document.createElement('section');
  pauseMenu.setAttribute('role', 'dialog');
  pauseMenu.setAttribute('aria-label', 'Pause menu');
  Object.assign(pauseMenu.style, {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: '0.75rem',
    width: 'min(84vw, 320px)',
    padding: '1.5rem',
    border: '2px solid #29efff',
    borderRadius: '6px',
    background: 'rgba(5, 15, 27, 0.96)',
    boxShadow: '0 0 24px rgba(0, 217, 255, 0.28)',
    color: '#f4fbff',
    fontFamily: 'Arial, sans-serif'
  });
  const pauseIcon = document.createElement('div');
  pauseIcon.textContent = '⏸';
  Object.assign(pauseIcon.style, {
    color: '#29efff',
    fontSize: '2.5rem',
    textAlign: 'center'
  });
  const helpButton = document.createElement('button');
  helpButton.type = 'button';
  helpButton.textContent = 'HELP';
  const resumeButton = document.createElement('button');
  resumeButton.type = 'button';
  resumeButton.textContent = 'Resume';
  const pauseSettingsButton = document.createElement('button');
  pauseSettingsButton.type = 'button';
  pauseSettingsButton.textContent = 'Settings';
  const exitPauseButton = document.createElement('button');
  exitPauseButton.type = 'button';
  exitPauseButton.textContent = 'Exit';
  const closeHelpButton = document.createElement('button');
  closeHelpButton.type = 'button';
  closeHelpButton.textContent = 'Close';
  for (const button of [
    helpButton,
    resumeButton,
    pauseSettingsButton,
    exitPauseButton,
    closeHelpButton
  ]) {
    Object.assign(button.style, {
      padding: '0.7rem 1rem',
      border: '1px solid #168ba4',
      borderRadius: '4px',
      background: '#101820',
      color: '#ffffff',
      fontSize: '1rem',
      fontWeight: '700',
      cursor: 'pointer'
    });
  }
  pauseMenu.append(pauseIcon, helpButton, resumeButton, pauseSettingsButton, exitPauseButton);
  const pauseHelpPanel = document.createElement('section');
  pauseHelpPanel.setAttribute('role', 'dialog');
  pauseHelpPanel.setAttribute('aria-label', 'Controls guide');
  pauseHelpPanel.style.cssText = pauseMenu.style.cssText;
  pauseHelpPanel.style.display = 'none';
  pauseHelpPanel.style.boxSizing = 'border-box';
  const pauseControlsGuide = controlsGuide.cloneNode(true);
  Object.assign(pauseControlsGuide.style, {
    width: '100%',
    maxWidth: '100%',
    minWidth: '0',
    boxSizing: 'border-box'
  });
  Object.assign(closeHelpButton.style, {
    width: '100%',
    boxSizing: 'border-box'
  });
  pauseHelpPanel.append(pauseControlsGuide, closeHelpButton);
  pauseOverlay.append(pauseMenu, pauseHelpPanel);
  document.body.appendChild(pauseOverlay);
  helpButton.addEventListener('click', () => {
    pauseMenu.style.display = 'none';
    pauseHelpPanel.style.display = 'flex';
  });
  closeHelpButton.addEventListener('click', () => {
    pauseHelpPanel.style.display = 'none';
    pauseMenu.style.display = 'flex';
  });
  resumeButton.addEventListener('click', () => {
    gamePaused = false;
    pauseOverlay.style.display = 'none';
    updatePlayerBreathing();
  });
  pauseSettingsButton.addEventListener('click', () => {
    soundSettingsPanel.style.display = 'block';
  });
  exitPauseButton.addEventListener('click', () => window.location.reload());

  const matchResultDisplay = document.createElement('div');
  let matchEnded = false;
  let matchEndSoundPlayed = false;
  matchResultDisplay.setAttribute('role', 'status');
  matchResultDisplay.setAttribute('aria-live', 'assertive');
  const matchResultText = document.createElement('div');
  matchResultDisplay.appendChild(matchResultText);
  const restartButton = document.createElement('button');
  restartButton.type = 'button';
  restartButton.textContent = 'Restart';
  Object.assign(restartButton.style, {
    display: 'block',
    margin: '1.5rem auto 0',
    padding: '0.75rem 1.5rem',
    border: '2px solid #29efff',
    borderRadius: '4px',
    background: '#101820',
    color: '#ffffff',
    fontSize: '1rem',
    fontWeight: '700',
    cursor: 'pointer',
    pointerEvents: 'auto'
  });
  restartButton.addEventListener('click', () => {
    matchResultDisplay.style.display = 'none';
    matchResultBackground.style.display = 'none';
    pauseOverlay.style.display = 'none';
    gamePaused = false;
    matchEnded = false;
    gameStarted = false;
    matchEndSoundPlayed = false;
    enemyShotCooldown = 0;
    enemyApproachWaypoint = null;
    enemyApproachProgressTimer = 0;
    enemyApproachProgressStartDistance = Infinity;
    enemyBlockedApproachWaypoint = null;
    enemyApproachRetryTimer = 0;
    enemyStrafeDirection = 1;
    keys.clear();
    leftMouseDown = false;
    stopPlayerFootsteps();

    for (const projectile of activeProjectiles) scene.remove(projectile.mesh);
    activeProjectiles.length = 0;
    for (const projectile of enemyProjectiles) scene.remove(projectile.mesh);
    enemyProjectiles.length = 0;

    player.userData.health = 100;
    enemy.userData.health = 100;
    player.position.set(
      0,
      GAME_CONFIG.arena.centralPlatform.topY,
      0
    );
    enemy.position.set(
      southwestRamp.end.x,
      southwestRamp.end.y,
      southwestRamp.end.z
    );
    enemy.rotation.y = Math.atan2(
      player.position.x - enemy.position.x,
      player.position.z - enemy.position.z
    );
    playerBody.setNextKinematicTranslation({
      x: player.position.x,
      y: player.position.y + playerColliderCenterOffset,
      z: player.position.z
    });
    enemyBody.setNextKinematicTranslation({
      x: enemy.position.x,
      y: enemy.position.y + enemyColliderCenterOffset,
      z: enemy.position.z
    });
    world.step();
    updateHealthHud();

    pitch = 0;
    targetPitch = 0;
    yaw = Math.atan2(
      player.position.x - enemy.position.x,
      player.position.z - enemy.position.z
    );
    targetYaw = yaw;
    camera.position.set(
      player.position.x,
      player.position.y + GAME_CONFIG.player.eyeHeight,
      player.position.z
    );
    camera.rotation.set(pitch, yaw, 0);
    renderer.domElement.style.cursor = 'none';
    if (document.pointerLockElement === renderer.domElement) {
      document.exitPointerLock();
    }

    healthHud.style.display = 'none';
    let countdown = 3;
    triggerCountdownStep(countdown);
    const countdownInterval = window.setInterval(() => {
      countdown -= 1;
      if (countdown > 0) {
        triggerCountdownStep(countdown);
        return;
      }
      window.clearInterval(countdownInterval);
      gameStarted = true;
      renderer.domElement.style.cursor = 'none';
      healthHud.style.display = 'flex';
      startPlayerBreathing();
    }, 1000);
  });
  matchResultDisplay.appendChild(restartButton);
  Object.assign(matchResultDisplay.style, {
    position: 'fixed',
    left: '50%',
    top: '50%',
    transform: 'translate(-50%, -50%)',
    display: 'none',
    color: '#ffffff',
    fontFamily: 'Arial, sans-serif',
    fontSize: 'clamp(3rem, 10vw, 8rem)',
    fontWeight: '900',
    textAlign: 'center',
    textShadow: '0 0 24px #29efff, 0 4px 12px #000000',
    zIndex: '1000',
    pointerEvents: 'none'
  });
  document.body.appendChild(matchResultDisplay);

  const aimingCrosshair = document.createElement('div');
  aimingCrosshair.setAttribute('aria-hidden', 'true');
  aimingCrosshair.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" xmlns="http://www.w3.org/2000/svg"><path d="M12 2v7M12 15v7M2 12h7M15 12h7" fill="none" stroke="#29efff" stroke-width="1.5"/><circle cx="12" cy="12" r="1" fill="#ffffff"/></svg>';
  Object.assign(aimingCrosshair.style, {
    position: 'fixed',
    left: '50%',
    top: '50%',
    width: '24px',
    height: '24px',
    transform: 'translate(-50%, -50%)',
    pointerEvents: 'none',
    zIndex: '900'
  });
  document.body.appendChild(aimingCrosshair);

  const playerDamageFlash = document.createElement('div');
  Object.assign(playerDamageFlash.style, {
    position: 'fixed',
    inset: '0',
    background: 'rgba(255, 24, 36, 0.35)',
    opacity: '0',
    pointerEvents: 'none',
    zIndex: '950'
  });
  document.body.appendChild(playerDamageFlash);
  let playerDamageFlashAnimation = null;
  function showPlayerDamageFlash() {
    if (playerDamageFlashAnimation) playerDamageFlashAnimation.cancel();
    playerDamageFlashAnimation = playerDamageFlash.animate(
      [{ opacity: 0.7 }, { opacity: 0 }],
      { duration: 260, easing: 'ease-out' }
    );
  }

  const enemyColliderRadius = 0.32;
  const enemyColliderHalfHeight = (enemy.userData.totalHeight - enemyColliderRadius * 2) / 2;
  const enemyColliderCenterOffset = enemyColliderHalfHeight + enemyColliderRadius;
  const enemyBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      enemy.position.x,
      enemy.position.y + enemyColliderCenterOffset,
      enemy.position.z
    )
  );
  const enemyCollider = world.createCollider(
    RAPIER.ColliderDesc.capsule(enemyColliderHalfHeight, enemyColliderRadius),
    enemyBody
  );
  const enemyController = world.createCharacterController(0.01);
  enemyController.setMaxSlopeClimbAngle(Math.PI / 4);
  enemyController.setMinSlopeSlideAngle(Math.PI / 3);
  enemyController.enableAutostep(0.35, 0.2, false);
  enemyController.enableSnapToGround(0.25);

  const playerColliderRadius = 0.32;
  const playerColliderHalfHeight = (player.userData.totalHeight - playerColliderRadius * 2) / 2;
  const playerColliderCenterOffset = playerColliderHalfHeight + playerColliderRadius;
  const playerBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      player.position.x,
      player.position.y + playerColliderCenterOffset,
      player.position.z
    )
  );
  const playerCollider = world.createCollider(
    RAPIER.ColliderDesc.capsule(playerColliderHalfHeight, playerColliderRadius),
    playerBody
  );
  const playerController = world.createCharacterController(0.01);
  playerController.setMaxSlopeClimbAngle(Math.PI / 4);
  playerController.setMinSlopeSlideAngle(Math.PI / 3);

  let yaw = 0;
  let pitch = 0;
  let targetYaw = 0;
  let targetPitch = 0;
  const keys = new Set();
  camera.position.set(
    player.position.x,
    player.position.y + GAME_CONFIG.player.eyeHeight,
    player.position.z
  );
  camera.rotation.order = 'YXZ';

  const healthHud = document.createElement('div');
  healthHud.setAttribute('aria-label', 'Combat health');
  Object.assign(healthHud.style, {
    position: 'fixed',
    top: '12px',
    left: '12px',
    right: '12px',
    display: 'none',
    justifyContent: 'space-between',
    gap: '12px',
    pointerEvents: 'none',
    zIndex: '700',
    fontFamily: '"Arial Narrow", Arial, sans-serif',
    color: '#f4fbff'
  });

  function createHealthPanel(labelText, iconText, accentColor, mirrored = false) {
    const frame = document.createElement('div');
    const shape = mirrored
      ? 'polygon(14% 0, 100% 0, 100% 80%, 86% 100%, 0 100%, 0 20%)'
      : 'polygon(0 0, 86% 0, 100% 20%, 100% 100%, 14% 100%, 0 80%)';
    Object.assign(frame.style, {
      position: 'relative',
      width: 'min(34vw, 320px)',
      minWidth: '180px',
      height: '74px',
      padding: '2px',
      boxSizing: 'border-box',
      background: accentColor,
      clipPath: shape,
      filter: `drop-shadow(0 0 8px ${accentColor})`
    });

    const content = document.createElement('div');
    Object.assign(content.style, {
      position: 'absolute',
      inset: '2px',
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      padding: '8px 18px',
      boxSizing: 'border-box',
      background: 'linear-gradient(180deg, rgba(8, 21, 36, 0.98), rgba(4, 11, 22, 0.96))',
      clipPath: shape
    });

    const icon = document.createElement('div');
    icon.textContent = iconText;
    Object.assign(icon.style, {
      flex: '0 0 32px',
      color: accentColor,
      fontSize: '28px',
      fontWeight: '900',
      textAlign: 'center',
      textShadow: `0 0 10px ${accentColor}`
    });

    const details = document.createElement('div');
    Object.assign(details.style, {
      display: 'flex',
      flexDirection: 'column',
      gap: '2px',
      minWidth: '60px',
      textAlign: mirrored ? 'right' : 'left'
    });
    const label = document.createElement('div');
    label.textContent = labelText;
    Object.assign(label.style, {
      fontSize: '12px',
      fontWeight: '800',
      letterSpacing: '1px'
    });
    const value = document.createElement('div');
    value.textContent = '100 / 100';
    Object.assign(value.style, {
      fontSize: '22px',
      fontWeight: '900',
      whiteSpace: 'nowrap'
    });
    details.append(label, value);

    const bar = document.createElement('div');
    Object.assign(bar.style, {
      flex: '1',
      minWidth: '32px',
      height: '12px',
      background: 'rgba(24, 45, 62, 0.95)',
      overflow: 'hidden'
    });
    const fill = document.createElement('div');
    Object.assign(fill.style, {
      width: '100%',
      height: '100%',
      background: accentColor,
      boxShadow: `0 0 10px ${accentColor}`
    });
    bar.appendChild(fill);

    if (mirrored) content.append(bar, details, icon);
    else content.append(icon, details, bar);
    frame.appendChild(content);
    return { frame, value, fill, label };
  }

  const playerHealthPanel = createHealthPanel('PLAYER', '+', '#00d9ff');
  const enemyHealthPanel = createHealthPanel('ROBOSARY', '☠', '#ff563f', true);
  healthHud.append(playerHealthPanel.frame, enemyHealthPanel.frame);
  document.body.appendChild(healthHud);

  function updateHealthHud() {
    playerHealthPanel.value.textContent = `${player.userData.health} / 100`;
    playerHealthPanel.fill.style.width = `${player.userData.health}%`;
    enemyHealthPanel.value.textContent = `${enemy.userData.health} / 100`;
    enemyHealthPanel.fill.style.width = `${enemy.userData.health}%`;
  }

  const enemyMaxStepUp = 1.65;
  const enemyMaxStepDown = 0.4;
  let enemyApproachWaypoint = null;
  let enemyApproachProgressTimer = 0;
  let enemyApproachProgressStartDistance = Infinity;
  let enemyBlockedApproachWaypoint = null;
  let enemyApproachRetryTimer = 0;
  let enemyStrafeDirection = 1;
  const enemyRampSurfacePairs = {
    'central-north': ['central', 'path-north'],
    'central-south': ['central', 'path-south'],
    northwest: ['platform-northwest', 'path-north'],
    northeast: ['platform-northeast', 'path-north'],
    southwest: ['platform-southwest', 'path-south'],
    southeast: ['platform-southeast', 'path-south']
  };
  const enemyNavigationRamps = [
    {
      name: 'central-west-ground',
      start: { x: -11, y: 0, z: 0 },
      end: { x: -6, y: 1.5, z: 0 },
      width: 3,
      surfaces: ['ground', 'central']
    },
    {
      name: 'central-east-ground',
      start: { x: 11, y: 0, z: 0 },
      end: { x: 6, y: 1.5, z: 0 },
      width: 3,
      surfaces: ['ground', 'central']
    },
    ...GAME_CONFIG.arena.secondaryPlatforms.map(platform => {
      const directionX = platform.center.x < 0 ? -1 : 1;
      return {
        name: `${platform.name}-ground`,
        start: {
          x: platform.center.x + directionX * 8,
          y: 0,
          z: platform.center.z
        },
        end: {
          x: platform.center.x + directionX * 3,
          y: platform.topY,
          z: platform.center.z
        },
        width: 3,
        surfaces: ['ground', `platform-${platform.name}`]
      };
    }),
    ...GAME_CONFIG.arena.ramps.map(ramp => ({
      name: ramp.name,
      start: ramp.start,
      end: ramp.end,
      width: ramp.width,
      surfaces: enemyRampSurfacePairs[ramp.name]
    }))
  ];
  const enemyNavigationNodes = [];
  const enemyNavigationEdges = new Map();
  for (const ramp of enemyNavigationRamps) {
    const startNode = {
      id: `${ramp.name}:start`,
      rampName: ramp.name,
      surface: ramp.surfaces[0],
      position: new THREE.Vector3(ramp.start.x, ramp.start.y, ramp.start.z)
    };
    const endNode = {
      id: `${ramp.name}:end`,
      rampName: ramp.name,
      surface: ramp.surfaces[1],
      position: new THREE.Vector3(ramp.end.x, ramp.end.y, ramp.end.z)
    };
    ramp.startNode = startNode;
    ramp.endNode = endNode;
    enemyNavigationNodes.push(startNode, endNode);
    enemyNavigationEdges.set(startNode.id, [
      { node: endNode, distance: startNode.position.distanceTo(endNode.position) }
    ]);
    enemyNavigationEdges.set(endNode.id, [
      { node: startNode, distance: startNode.position.distanceTo(endNode.position) }
    ]);
  }
  for (let firstIndex = 0; firstIndex < enemyNavigationNodes.length; firstIndex += 1) {
    const first = enemyNavigationNodes[firstIndex];
    for (let secondIndex = firstIndex + 1; secondIndex < enemyNavigationNodes.length; secondIndex += 1) {
      const second = enemyNavigationNodes[secondIndex];
      if (first.surface !== second.surface) continue;
      enemyNavigationEdges.get(first.id).push({
        node: second,
        distance: first.position.distanceTo(second.position)
      });
      enemyNavigationEdges.get(second.id).push({
        node: first,
        distance: first.position.distanceTo(second.position)
      });
    }
  }

  function getEnemySurfaceId(position) {
    for (const ramp of enemyNavigationRamps) {
      const directionX = ramp.end.x - ramp.start.x;
      const directionZ = ramp.end.z - ramp.start.z;
      const lengthSquared = directionX * directionX + directionZ * directionZ;
      const offsetX = position.x - ramp.start.x;
      const offsetZ = position.z - ramp.start.z;
      const progress = (offsetX * directionX + offsetZ * directionZ) / lengthSquared;
      if (progress < 0 || progress > 1) continue;

      const closestX = ramp.start.x + directionX * progress;
      const closestZ = ramp.start.z + directionZ * progress;
      const supportedHalfWidth = ramp.name === 'southwest'
        ? ramp.width / 2
        : ramp.width / 2 + 0.25;
      if (Math.hypot(position.x - closestX, position.z - closestZ) > supportedHalfWidth) continue;
      const rampHeight = THREE.MathUtils.lerp(ramp.start.y, ramp.end.y, progress);
      if (Math.abs(position.y - rampHeight) <= 0.35) return `ramp:${ramp.name}`;
    }

    if (Math.abs(position.y) <= 0.3) return 'ground';
    if (Math.abs(position.y - GAME_CONFIG.arena.centralPlatform.topY) <= 0.35) {
      const platform = GAME_CONFIG.arena.centralPlatform;
      if (
        Math.abs(position.x - platform.center.x) <= platform.width / 2 &&
        Math.abs(position.z - platform.center.z) <= platform.depth / 2
      ) {
        return 'central';
      }
      for (const secondary of GAME_CONFIG.arena.secondaryPlatforms) {
        if (
          Math.abs(position.x - secondary.center.x) <= secondary.width / 2 &&
          Math.abs(position.z - secondary.center.z) <= secondary.depth / 2
        ) {
          return `platform-${secondary.name}`;
        }
      }
    }
    for (const path of GAME_CONFIG.arena.elevatedPaths) {
      if (
        Math.abs(position.y - path.topY) <= 0.35 &&
        Math.abs(position.x - path.center.x) <= path.width / 2 &&
        Math.abs(position.z - path.center.z) <= path.depth / 2
      ) {
        return `path-${path.name}`;
      }
    }
    return null;
  }

  function getEnemyNavigationWaypoint(target) {
    const currentSurface = getEnemySurfaceId(enemy.position);
    const targetSurface = getEnemySurfaceId(target);
    if (!currentSurface || !targetSurface) return null;
    if (currentSurface === targetSurface) return target;

    const nodesForSurface = surface => surface.startsWith('ramp:')
      ? enemyNavigationNodes.filter(node => node.rampName === surface.slice(5))
      : enemyNavigationNodes.filter(node => node.surface === surface);
    const startNodes = nodesForSurface(currentSurface);
    const goalNodes = nodesForSurface(targetSurface);
    if (startNodes.length === 0 || goalNodes.length === 0) return null;

    const distances = new Map();
    const previousNodes = new Map();
    const unvisited = new Set(enemyNavigationNodes.map(node => node.id));
    for (const node of startNodes) {
      distances.set(node.id, enemy.position.distanceTo(node.position));
    }

    while (unvisited.size > 0) {
      let closestNode = null;
      let closestDistance = Infinity;
      for (const nodeId of unvisited) {
        const distance = distances.get(nodeId);
        if (distance !== undefined && distance < closestDistance) {
          closestNode = nodeId;
          closestDistance = distance;
        }
      }
      if (closestNode === null) break;
      unvisited.delete(closestNode);

      for (const edge of enemyNavigationEdges.get(closestNode)) {
        if (!unvisited.has(edge.node.id)) continue;
        const nextDistance = closestDistance + edge.distance;
        if (nextDistance < (distances.get(edge.node.id) ?? Infinity)) {
          distances.set(edge.node.id, nextDistance);
          previousNodes.set(edge.node.id, closestNode);
        }
      }
    }

    let bestGoal = null;
    let bestCost = Infinity;
    for (const node of goalNodes) {
      const distance = distances.get(node.id);
      if (distance === undefined) continue;
      const totalCost = distance + target.distanceTo(node.position);
      if (totalCost < bestCost) {
        bestCost = totalCost;
        bestGoal = node;
      }
    }
    if (!bestGoal) return null;

    const route = [];
    let nodeId = bestGoal.id;
    while (nodeId) {
      route.push(enemyNavigationNodes.find(node => node.id === nodeId));
      nodeId = previousNodes.get(nodeId);
    }
    route.reverse();
    let waypointIndex = 0;
    if (route.length > 1 && enemy.position.distanceTo(route[0].position) < 0.6) {
      waypointIndex = 1;
    }
    return route[waypointIndex] ? route[waypointIndex].position : target;
  }

  function getEnemySupportedGroundHeight(position) {
    const candidateHeight = getGroundHeight(position);
    if (
      candidateHeight > 0 &&
      candidateHeight <= enemy.position.y + enemyMaxStepUp &&
      candidateHeight >= enemy.position.y - enemyMaxStepDown
    ) {
      return candidateHeight;
    }

    const rayOrigin = {
      x: position.x,
      y: enemy.position.y + enemyMaxStepUp + 0.1,
      z: position.z
    };
    const supportHit = world.castRay(
      new RAPIER.Ray(rayOrigin, { x: 0, y: -1, z: 0 }),
      enemyMaxStepUp + enemyMaxStepDown + 0.2,
      true,
      undefined,
      undefined,
      playerCollider,
      enemyBody,
      collider => walkableColliderHandles.has(collider.handle)
    );
    if (!supportHit) return null;

    const supportHeight = rayOrigin.y - supportHit.timeOfImpact;
    return supportHeight <= enemy.position.y + enemyMaxStepUp &&
      supportHeight >= enemy.position.y - enemyMaxStepDown
      ? supportHeight
      : null;
  }

  function computeResolvedEnemyMovement(desiredTranslation) {
    enemyController.computeColliderMovement(enemyCollider, desiredTranslation);
    const primaryMovement = enemyController.computedMovement();
    const isSupportedMovement = movement => getEnemySupportedGroundHeight({
      x: enemy.position.x + movement.x,
      y: enemy.position.y + movement.y,
      z: enemy.position.z + movement.z
    }) !== null;
    const desiredDistance = Math.hypot(desiredTranslation.x, desiredTranslation.z);
    if (desiredDistance < 0.001) {
      return isSupportedMovement(primaryMovement)
        ? primaryMovement
        : { x: 0, y: 0, z: 0 };
    }

    const directionX = desiredTranslation.x / desiredDistance;
    const directionZ = desiredTranslation.z / desiredDistance;
    let bestMovement = { x: 0, y: 0, z: 0 };
    let bestScore = -Infinity;
    if (isSupportedMovement(primaryMovement)) {
      bestMovement = {
        x: primaryMovement.x,
        y: primaryMovement.y,
        z: primaryMovement.z
      };
      const bestProgress = bestMovement.x * directionX + bestMovement.z * directionZ;
      bestScore = bestProgress + Math.hypot(bestMovement.x, bestMovement.z) * 0.75;
      if (bestProgress >= desiredDistance * 0.1) return bestMovement;
    }

    const lateralX = -directionZ;
    const lateralZ = directionX;
    for (const side of [enemyStrafeDirection, -enemyStrafeDirection]) {
      const alternative = {
        x: desiredTranslation.x * 0.35 + lateralX * desiredDistance * side * 0.8,
        y: desiredTranslation.y,
        z: desiredTranslation.z * 0.35 + lateralZ * desiredDistance * side * 0.8
      };
      enemyController.computeColliderMovement(enemyCollider, alternative);
      const resolved = enemyController.computedMovement();
      if (!isSupportedMovement(resolved)) continue;
      const progress = resolved.x * directionX + resolved.z * directionZ;
      const score = progress + Math.hypot(resolved.x, resolved.z) * 0.75;
      if (score > bestScore) {
        bestScore = score;
        bestMovement = { x: resolved.x, y: resolved.y, z: resolved.z };
      }
    }
    return bestMovement;
  }

  function updateEnemy(deltaSeconds) {
    if (!gameStarted || gamePaused || matchEnded) return;
    const distanceX = player.position.x - enemy.position.x;
    const distanceZ = player.position.z - enemy.position.z;
    const distanceToPlayer = Math.hypot(distanceX, distanceZ);
    const attackDistance = Math.hypot(
      distanceX,
      player.position.y + GAME_CONFIG.player.eyeHeight - enemy.position.y - 1.15,
      distanceZ
    );
    const shouldApproachPlayer = attackDistance > enemyAttackRange;
    if (shouldApproachPlayer) {
      enemyApproachRetryTimer = Math.max(0, enemyApproachRetryTimer - deltaSeconds);
      if (enemyApproachRetryTimer === 0) enemyBlockedApproachWaypoint = null;
    } else {
      enemyApproachWaypoint = null;
      enemyApproachProgressTimer = 0;
      enemyApproachProgressStartDistance = Infinity;
      enemyBlockedApproachWaypoint = null;
      enemyApproachRetryTimer = 0;
    }

    let desiredX = 0;
    let desiredZ = 0;
    if (shouldApproachPlayer) {
      let waypoint = getEnemyNavigationWaypoint(player.position);
      if (
        waypoint &&
        enemyBlockedApproachWaypoint &&
        enemyApproachRetryTimer > 0 &&
        Math.hypot(
          waypoint.x - enemyBlockedApproachWaypoint.x,
          waypoint.z - enemyBlockedApproachWaypoint.z
        ) < 0.25
      ) {
        waypoint = null;
      }
      if (waypoint) {
        if (waypoint !== enemyApproachWaypoint) {
          enemyApproachWaypoint = waypoint;
          enemyApproachProgressTimer = 0;
          enemyApproachProgressStartDistance = Math.hypot(
            waypoint.x - enemy.position.x,
            waypoint.z - enemy.position.z
          );
        }
        const waypointX = waypoint.x - enemy.position.x;
        const waypointZ = waypoint.z - enemy.position.z;
        const waypointDistance = Math.hypot(waypointX, waypointZ);
        const approachSpeed = distanceToPlayer > 9 ? 3.0 : 1.0;
        if (waypointDistance > 0.1) {
          const step = Math.min(approachSpeed * deltaSeconds, waypointDistance);
          desiredX = waypointX / waypointDistance * step;
          desiredZ = waypointZ / waypointDistance * step;
        }
      } else {
        enemyApproachWaypoint = null;
        enemyApproachProgressTimer = 0;
        enemyApproachProgressStartDistance = Infinity;
      }
    }

    const proposedPosition = {
      x: enemy.position.x + desiredX,
      y: enemy.position.y,
      z: enemy.position.z + desiredZ
    };
    const supportedHeight = getEnemySupportedGroundHeight(proposedPosition);
    const desiredTranslation = supportedHeight === null
      ? { x: desiredX, y: 0, z: desiredZ }
      : { x: desiredX, y: supportedHeight - enemy.position.y, z: desiredZ };
    let resolvedMovement = computeResolvedEnemyMovement(desiredTranslation);
    let resolvedPosition = {
      x: enemy.position.x + resolvedMovement.x,
      y: enemy.position.y + resolvedMovement.y,
      z: enemy.position.z + resolvedMovement.z
    };
    let resolvedSupportHeight = getEnemySupportedGroundHeight(resolvedPosition);
    if (resolvedSupportHeight === null) {
      resolvedMovement = { x: 0, y: 0, z: 0 };
    } else if (
      supportedHeight === null &&
      Math.abs(resolvedSupportHeight - enemy.position.y) > 0.03
    ) {
      resolvedMovement = computeResolvedEnemyMovement({
        x: resolvedMovement.x,
        y: resolvedSupportHeight - enemy.position.y,
        z: resolvedMovement.z
      });
      resolvedPosition = {
        x: enemy.position.x + resolvedMovement.x,
        y: enemy.position.y + resolvedMovement.y,
        z: enemy.position.z + resolvedMovement.z
      };
      resolvedSupportHeight = getEnemySupportedGroundHeight(resolvedPosition);
      if (resolvedSupportHeight === null) {
        resolvedMovement = { x: 0, y: 0, z: 0 };
      }
    }

    const bodyPosition = enemyBody.translation();
    enemyBody.setNextKinematicTranslation({
      x: bodyPosition.x + resolvedMovement.x,
      y: bodyPosition.y + resolvedMovement.y,
      z: bodyPosition.z + resolvedMovement.z
    });
    const intendedDistance = Math.hypot(desiredX, desiredZ);
    if (
      shouldApproachPlayer &&
      enemyApproachWaypoint &&
      intendedDistance > 0.01
    ) {
      const afterDistance = Math.hypot(
        enemyApproachWaypoint.x - enemy.position.x - resolvedMovement.x,
        enemyApproachWaypoint.z - enemy.position.z - resolvedMovement.z
      );
      enemyApproachProgressTimer += deltaSeconds;
      if (enemyApproachProgressTimer >= 0.55) {
        const netProgress = enemyApproachProgressStartDistance - afterDistance;
        if (netProgress < 0.12) {
          enemyBlockedApproachWaypoint = enemyApproachWaypoint.clone();
          enemyApproachWaypoint = null;
          enemyApproachRetryTimer = 1;
          enemyApproachProgressTimer = 0;
          enemyApproachProgressStartDistance = Infinity;
        } else {
          enemyApproachProgressTimer = 0;
          enemyApproachProgressStartDistance = afterDistance;
        }
      }
    } else {
      enemyApproachWaypoint = null;
      enemyApproachProgressTimer = 0;
      enemyApproachProgressStartDistance = Infinity;
    }
    enemy.rotation.y = Math.atan2(distanceX, distanceZ);
  }

  function syncEnemyToPhysics() {
    const bodyPosition = enemyBody.translation();
    enemy.position.set(
      bodyPosition.x,
      bodyPosition.y - enemyColliderCenterOffset,
      bodyPosition.z
    );
  }

  const raycaster = new THREE.Raycaster();
  const laserProjectileGeometry = new THREE.CylinderGeometry(0.025, 0.025, 0.28, 8);
  const laserProjectileMaterial = new THREE.MeshBasicMaterial({
    color: 0x29efff,
    toneMapped: false
  });
  const activeProjectiles = [];
  const laserRange = 60;
  const laserSpeed = 45;

  function fireLaser() {
    if (!gameStarted || gamePaused || matchEnded) return;
    camera.updateMatrixWorld(true);
    enemy.updateMatrixWorld(true);
    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);

    const enemyHit = raycaster.intersectObject(enemy, true)[0];
    const hitDistance = enemyHit && enemy.userData.health > 0
      ? enemyHit.distance
      : null;
    const direction = raycaster.ray.direction.clone().normalize();
    const origin = camera.position.clone();
    const projectile = new THREE.Mesh(laserProjectileGeometry, laserProjectileMaterial);
    projectile.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    scene.add(projectile);
    activeProjectiles.push({
      mesh: projectile,
      origin,
      direction,
      distance: 0,
      endDistance: hitDistance ?? laserRange,
      hitDistance,
      damaged: false
    });
    playPlayerLaserSound();
  }

  function updateProjectiles(deltaSeconds) {
    if (!gameStarted || gamePaused || matchEnded) return;
    for (let index = activeProjectiles.length - 1; index >= 0; index -= 1) {
      const activeProjectile = activeProjectiles[index];
      activeProjectile.distance = Math.min(
        activeProjectile.endDistance,
        activeProjectile.distance + laserSpeed * deltaSeconds
      );
      activeProjectile.mesh.position.copy(activeProjectile.origin).addScaledVector(
        activeProjectile.direction,
        activeProjectile.distance + 0.14
      );

      if (
        !matchEnded &&
        activeProjectile.hitDistance !== null &&
        !activeProjectile.damaged &&
        activeProjectile.distance >= activeProjectile.hitDistance
      ) {
        enemy.userData.health = Math.max(0, enemy.userData.health - 10);
        activeProjectile.damaged = true;
        playLaserImpactSound();
        if (enemy.userData.health <= 0) matchEnded = true;
      }

      if (activeProjectile.distance >= activeProjectile.endDistance) {
        scene.remove(activeProjectile.mesh);
        activeProjectiles.splice(index, 1);
      }
    }
  }

  const enemyProjectileMaterial = new THREE.MeshBasicMaterial({
    color: 0xff5148,
    toneMapped: false
  });
  const enemyProjectiles = [];
  const enemyAttackRange = 14;
  let enemyShotCooldown = 0;

  function fireEnemyLaser() {
    if (!gameStarted || gamePaused || matchEnded) return false;
    const origin = new THREE.Vector3(
      enemy.position.x,
      enemy.position.y + 1.15,
      enemy.position.z
    );
    const target = new THREE.Vector3(
      player.position.x,
      player.position.y + GAME_CONFIG.player.eyeHeight,
      player.position.z
    );
    const direction = target.clone().sub(origin);
    const distance = direction.length();
    if (distance > enemyAttackRange || distance < 0.01) return false;
    direction.normalize();

    const hit = world.castRay(
      new RAPIER.Ray(
        { x: origin.x, y: origin.y, z: origin.z },
        { x: direction.x, y: direction.y, z: direction.z }
      ),
      distance + 0.2,
      true,
      undefined,
      undefined,
      enemyCollider,
      enemyBody
    );
    if (!hit || hit.collider.handle !== playerCollider.handle) return false;

    const projectile = new THREE.Mesh(laserProjectileGeometry, enemyProjectileMaterial);
    projectile.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
    scene.add(projectile);
    enemyProjectiles.push({
      mesh: projectile,
      origin,
      direction,
      distance: 0,
      hitDistance: hit.timeOfImpact,
      damaged: false
    });
    return true;
  }

  function updateEnemyCombat(deltaSeconds) {
    if (!gameStarted || gamePaused || matchEnded) return;
    enemyShotCooldown = Math.max(0, enemyShotCooldown - deltaSeconds);
    enemy.rotation.y = Math.atan2(
      player.position.x - enemy.position.x,
      player.position.z - enemy.position.z
    );
    if (enemyShotCooldown === 0 && player.userData.health > 0 && fireEnemyLaser()) {
      enemyShotCooldown = 0.8;
    }

    for (let index = enemyProjectiles.length - 1; index >= 0; index -= 1) {
      const projectile = enemyProjectiles[index];
      projectile.distance = Math.min(
        projectile.hitDistance,
        projectile.distance + laserSpeed * deltaSeconds
      );
      projectile.mesh.position.copy(projectile.origin).addScaledVector(
        projectile.direction,
        projectile.distance + 0.14
      );

      if (
        !matchEnded &&
        !projectile.damaged &&
        projectile.distance >= projectile.hitDistance
      ) {
        player.userData.health = Math.max(0, player.userData.health - 10);
        projectile.damaged = true;
        showPlayerDamageFlash();
        playPlayerDamageSound();
        if (player.userData.health <= 0) matchEnded = true;
      }

      if (projectile.distance >= projectile.hitDistance) {
        scene.remove(projectile.mesh);
        enemyProjectiles.splice(index, 1);
      }
    }
  }

  let leftMouseDown = false;
  document.addEventListener('contextmenu', event => event.preventDefault());
  renderer.domElement.addEventListener('mousedown', event => {
    if (event.button !== 2) return;
    event.preventDefault();
    if (gameStarted && !matchEnded) {
      gamePaused = !gamePaused;
      if (gamePaused) {
        pauseHelpPanel.style.display = 'none';
        pauseMenu.style.display = 'flex';
      }
      pauseOverlay.style.display = gamePaused ? 'flex' : 'none';
      updatePlayerBreathing();
      if (gamePaused) stopPlayerFootsteps();
    }
  });
  renderer.domElement.addEventListener('mousedown', event => {
    if (event.button !== 0 || leftMouseDown) return;
    leftMouseDown = true;
    fireLaser();
  });
  window.addEventListener('mouseup', event => {
    if (event.button === 0) leftMouseDown = false;
  });

  renderer.domElement.addEventListener('click', () => {
    if (document.pointerLockElement !== renderer.domElement) {
      renderer.domElement.requestPointerLock();
    }
  });

  document.addEventListener('mousemove', event => {
    if (document.pointerLockElement !== renderer.domElement) return;
    const horizontalMovement = THREE.MathUtils.clamp(event.movementX, -100, 100);
    const verticalMovement = THREE.MathUtils.clamp(event.movementY, -100, 100);
    targetYaw -= horizontalMovement * GAME_CONFIG.player.mouseSensitivity;
    targetPitch -= verticalMovement * GAME_CONFIG.player.mouseSensitivity;
    targetPitch = Math.max(
      GAME_CONFIG.player.minimumVerticalAngle,
      Math.min(GAME_CONFIG.player.maximumVerticalAngle, targetPitch)
    );
  });

  window.addEventListener('keydown', event => {
    if (event.code === 'Space') {
      event.preventDefault();
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      keys.add(event.key);
    }
  });

  window.addEventListener('keyup', event => {
    if (event.code === 'Space') {
      event.preventDefault();
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      keys.delete(event.key);
    }
  });

  let candidateMeshName = null;
  function getCandidateGroundHeight(position) {
    candidateMeshName = null;
    const heightForMesh = (meshName, height) => {
      candidateMeshName = meshName;
      return height;
    };

    const rampStartX = -22;
    const rampEndX = -17;
    const rampCenterZ = 7;
    const rampHalfWidth = 1.5;
    const platformTopY = 1.5;

    if (
      position.x >= rampStartX &&
      position.x <= rampEndX &&
      position.z >= rampCenterZ - rampHalfWidth &&
      position.z <= rampCenterZ + rampHalfWidth
    ) {
      const progress = (position.x - rampStartX) / (rampEndX - rampStartX);
      return heightForMesh(
        'northwest-ground-ramp',
        THREE.MathUtils.clamp(progress, 0, 1) * platformTopY
      );
    }

    if (
      position.x >= rampEndX &&
      position.x <= rampEndX + 6 &&
      position.z >= rampCenterZ - 3 &&
      position.z <= rampCenterZ + 3
    ) {
      return heightForMesh('platform-northwest', platformTopY);
    }

    const northeastRampStartX = 22;
    const northeastRampEndX = 17;
    const northeastRampCenterZ = 7;

    if (
      position.x >= northeastRampEndX &&
      position.x <= northeastRampStartX &&
      position.z >= northeastRampCenterZ - rampHalfWidth &&
      position.z <= northeastRampCenterZ + rampHalfWidth
    ) {
      const progress = (northeastRampStartX - position.x) /
        (northeastRampStartX - northeastRampEndX);
      return heightForMesh(
        'northeast-ground-ramp',
        THREE.MathUtils.clamp(progress, 0, 1) * platformTopY
      );
    }

    if (
      position.x >= northeastRampEndX - 6 &&
      position.x <= northeastRampEndX &&
      position.z >= northeastRampCenterZ - 3 &&
      position.z <= northeastRampCenterZ + 3
    ) {
      return heightForMesh('platform-northeast', platformTopY);
    }

    const southwestRampStartX = -22;
    const southwestRampEndX = -17;
    const southwestRampCenterZ = -7;

    if (
      position.x >= southwestRampStartX &&
      position.x <= southwestRampEndX &&
      position.z >= southwestRampCenterZ - rampHalfWidth &&
      position.z <= southwestRampCenterZ + rampHalfWidth
    ) {
      const progress = (position.x - southwestRampStartX) /
        (southwestRampEndX - southwestRampStartX);
      return heightForMesh(
        'southwest-ground-ramp',
        THREE.MathUtils.clamp(progress, 0, 1) * platformTopY
      );
    }

    if (
      position.x >= southwestRampEndX &&
      position.x <= southwestRampEndX + 6 &&
      position.z >= southwestRampCenterZ - 3 &&
      position.z <= southwestRampCenterZ + 3
    ) {
      return heightForMesh('platform-southwest', platformTopY);
    }

    const southeastRampStartX = 22;
    const southeastRampEndX = 17;
    const southeastRampCenterZ = -7;

    if (
      position.x >= southeastRampEndX &&
      position.x <= southeastRampStartX &&
      position.z >= southeastRampCenterZ - rampHalfWidth &&
      position.z <= southeastRampCenterZ + rampHalfWidth
    ) {
      const progress = (southeastRampStartX - position.x) /
        (southeastRampStartX - southeastRampEndX);
      return heightForMesh(
        'southeast-ground-ramp',
        THREE.MathUtils.clamp(progress, 0, 1) * platformTopY
      );
    }

    if (
      position.x >= southeastRampEndX - 6 &&
      position.x <= southeastRampEndX &&
      position.z >= southeastRampCenterZ - 3 &&
      position.z <= southeastRampCenterZ + 3
    ) {
      return heightForMesh('platform-southeast', platformTopY);
    }

    const centralWestRampStartX = -11;
    const centralWestRampEndX = -6;
    const centralWestRampCenterZ = 0;

    if (
      position.x >= centralWestRampStartX &&
      position.x <= centralWestRampEndX &&
      position.z >= centralWestRampCenterZ - rampHalfWidth &&
      position.z <= centralWestRampCenterZ + rampHalfWidth
    ) {
      const progress = (position.x - centralWestRampStartX) /
        (centralWestRampEndX - centralWestRampStartX);
      return heightForMesh(
        'central-west-ground-ramp',
        THREE.MathUtils.clamp(progress, 0, 1) * platformTopY
      );
    }

    if (
      position.x >= centralWestRampEndX &&
      position.x <= centralWestRampEndX + 6 &&
      position.z >= centralWestRampCenterZ - 3 &&
      position.z <= centralWestRampCenterZ + 3
    ) {
      return heightForMesh('platform-central', platformTopY);
    }

    const centralEastRampStartX = 11;
    const centralEastRampEndX = 6;
    const centralEastRampCenterZ = 0;

    if (
      position.x >= centralEastRampEndX &&
      position.x <= centralEastRampStartX &&
      position.z >= centralEastRampCenterZ - rampHalfWidth &&
      position.z <= centralEastRampCenterZ + rampHalfWidth
    ) {
      const progress = (centralEastRampStartX - position.x) /
        (centralEastRampStartX - centralEastRampEndX);
      return heightForMesh(
        'central-east-ground-ramp',
        THREE.MathUtils.clamp(progress, 0, 1) * platformTopY
      );
    }

    if (
      position.x >= centralEastRampEndX - 6 &&
      position.x <= centralEastRampEndX &&
      position.z >= centralEastRampCenterZ - 3 &&
      position.z <= centralEastRampCenterZ + 3
    ) {
      return heightForMesh('platform-central', platformTopY);
    }

    const centralNorthRampStartZ = 5;
    const centralNorthRampEndZ = 10.5;
    const centralNorthRampCenterX = 0;
    const centralNorthRampHalfWidth = 2.5;
    const centralNorthRampStartY = 1.5;
    const centralNorthRampEndY = 3;

    if (
      position.x >= centralNorthRampCenterX - centralNorthRampHalfWidth &&
      position.x <= centralNorthRampCenterX + centralNorthRampHalfWidth &&
      position.z >= centralNorthRampStartZ &&
      position.z <= centralNorthRampEndZ
    ) {
      const progress = (position.z - centralNorthRampStartZ) /
        (centralNorthRampEndZ - centralNorthRampStartZ);
      return heightForMesh('central-north-ramp', THREE.MathUtils.clamp(progress, 0, 1) *
        (centralNorthRampEndY - centralNorthRampStartY) +
        centralNorthRampStartY);
    }

    if (
      position.x >= centralNorthRampCenterX - 6 &&
      position.x <= centralNorthRampCenterX + 6 &&
      position.z >= centralNorthRampEndZ &&
      position.z <= 13
    ) {
      return heightForMesh('path-north', centralNorthRampEndY);
    }

    const centralSouthRampStartZ = -5;
    const centralSouthRampEndZ = -10.5;
    const centralSouthRampCenterX = 0;
    const centralSouthRampHalfWidth = 2.5;
    const centralSouthRampStartY = 1.5;
    const centralSouthRampEndY = 3;

    if (
      position.x >= centralSouthRampCenterX - centralSouthRampHalfWidth &&
      position.x <= centralSouthRampCenterX + centralSouthRampHalfWidth &&
      position.z <= centralSouthRampStartZ &&
      position.z >= centralSouthRampEndZ
    ) {
      const progress = (centralSouthRampStartZ - position.z) /
        (centralSouthRampStartZ - centralSouthRampEndZ);
      return heightForMesh('central-south-ramp', THREE.MathUtils.clamp(progress, 0, 1) *
        (centralSouthRampEndY - centralSouthRampStartY) +
        centralSouthRampStartY);
    }

    if (
      position.x >= centralSouthRampCenterX - 6 &&
      position.x <= centralSouthRampCenterX + 6 &&
      position.z <= centralSouthRampEndZ &&
      position.z >= -13
    ) {
      return heightForMesh('path-south', centralSouthRampEndY);
    }

    const northwestRampStart = new THREE.Vector2(-15.8, 8.5);
    const northwestRampEnd = new THREE.Vector2(-10.8, 12.5);
    const northwestRampDirection = new THREE.Vector2().subVectors(
      northwestRampEnd,
      northwestRampStart
    );
    const northwestRampLengthSquared = northwestRampDirection.lengthSq();
    const northwestRampOffset = new THREE.Vector2(position.x, position.z).sub(
      northwestRampStart
    );
    const northwestRampProjection = northwestRampOffset.dot(northwestRampDirection) /
      northwestRampLengthSquared;
    const northwestRampPerpendicular = new THREE.Vector2(
      northwestRampOffset.x - northwestRampDirection.x * northwestRampProjection,
      northwestRampOffset.y - northwestRampDirection.y * northwestRampProjection
    ).length();

    if (
      northwestRampProjection >= 0 &&
      northwestRampProjection <= 1 &&
      northwestRampPerpendicular <= 1.5
    ) {
      return heightForMesh('northwest-ramp', THREE.MathUtils.lerp(
        1.5,
        3,
        THREE.MathUtils.clamp(northwestRampProjection, 0, 1)
      ));
    }

    const northeastRampStart = new THREE.Vector2(15.8, 8.5);
    const northeastRampEnd = new THREE.Vector2(10.8, 12.5);
    const northeastRampDirection = new THREE.Vector2().subVectors(
      northeastRampEnd,
      northeastRampStart
    );
    const northeastRampLengthSquared = northeastRampDirection.lengthSq();
    const northeastRampOffset = new THREE.Vector2(position.x, position.z).sub(
      northeastRampStart
    );
    const northeastRampProjection = northeastRampOffset.dot(northeastRampDirection) /
      northeastRampLengthSquared;
    const northeastRampPerpendicular = new THREE.Vector2(
      northeastRampOffset.x - northeastRampDirection.x * northeastRampProjection,
      northeastRampOffset.y - northeastRampDirection.y * northeastRampProjection
    ).length();

    if (
      northeastRampProjection >= 0 &&
      northeastRampProjection <= 1 &&
      northeastRampPerpendicular <= 1.5
    ) {
      return heightForMesh('northeast-ramp', THREE.MathUtils.lerp(
        1.5,
        3,
        THREE.MathUtils.clamp(northeastRampProjection, 0, 1)
      ));
    }

    const southwestRampStart = new THREE.Vector2(-15.8, -8.5);
    const southwestRampEnd = new THREE.Vector2(-10.8, -12.5);
    const southwestRampDirection = new THREE.Vector2().subVectors(
      southwestRampEnd,
      southwestRampStart
    );
    const southwestRampLengthSquared = southwestRampDirection.lengthSq();
    const southwestRampOffset = new THREE.Vector2(position.x, position.z).sub(
      southwestRampStart
    );
    const southwestRampProjection = southwestRampOffset.dot(southwestRampDirection) /
      southwestRampLengthSquared;
    const southwestRampPerpendicular = new THREE.Vector2(
      southwestRampOffset.x - southwestRampDirection.x * southwestRampProjection,
      southwestRampOffset.y - southwestRampDirection.y * southwestRampProjection
    ).length();

    if (
      southwestRampProjection >= 0 &&
      southwestRampProjection <= 1 &&
      southwestRampPerpendicular <= 1.5
    ) {
      return heightForMesh('southwest-ramp', THREE.MathUtils.lerp(
        1.5,
        3,
        THREE.MathUtils.clamp(southwestRampProjection, 0, 1)
      ));
    }

    if (
      position.x >= -12 &&
      position.x <= 12 &&
      position.z >= 10.5 &&
      position.z <= 15.5
    ) {
      return heightForMesh('path-north', 3);
    }

    const southeastElevatedRampStart = new THREE.Vector2(15.8, -8.5);
    const southeastElevatedRampEnd = new THREE.Vector2(10.8, -12.5);
    const southeastElevatedRampDirection = new THREE.Vector2().subVectors(
      southeastElevatedRampEnd,
      southeastElevatedRampStart
    );
    const southeastElevatedRampLengthSquared = southeastElevatedRampDirection.lengthSq();
    const southeastElevatedRampOffset = new THREE.Vector2(position.x, position.z).sub(
      southeastElevatedRampStart
    );
    const southeastElevatedRampProjection =
      southeastElevatedRampOffset.dot(southeastElevatedRampDirection) /
      southeastElevatedRampLengthSquared;
    const southeastElevatedRampPerpendicular = new THREE.Vector2(
      southeastElevatedRampOffset.x -
        southeastElevatedRampDirection.x * southeastElevatedRampProjection,
      southeastElevatedRampOffset.y -
        southeastElevatedRampDirection.y * southeastElevatedRampProjection
    ).length();

    if (
      southeastElevatedRampProjection >= 0 &&
      southeastElevatedRampProjection <= 1 &&
      southeastElevatedRampPerpendicular <= 1.5
    ) {
      return heightForMesh('southeast-ramp', THREE.MathUtils.lerp(
        1.5,
        3,
        THREE.MathUtils.clamp(southeastElevatedRampProjection, 0, 1)
      ));
    }

    if (
      position.x >= -12 &&
      position.x <= 12 &&
      position.z >= -15.5 &&
      position.z <= -10.5
    ) {
      return heightForMesh('path-south', 3);
    }

    return 0;
  }

  function getGroundHeight(position) {
    const candidateHeight = getCandidateGroundHeight(position);
    if (candidateHeight <= 0) return candidateHeight;
    const intendedColliderHandles = colliderHandlesByMeshName.get(candidateMeshName) || [];
    if (intendedColliderHandles.length === 0) return 0;

    const rayOrigin = {
      x: position.x,
      y: candidateHeight + 0.1,
      z: position.z
    };
    const hit = world.castRay(
      new RAPIER.Ray(rayOrigin, { x: 0, y: -1, z: 0 }),
      0.2,
      true,
      undefined,
      undefined,
      playerCollider,
      enemyBody
    );
    if (!hit) return 0;

    const hitY = rayOrigin.y - hit.timeOfImpact;
    const isIntendedCollider = intendedColliderHandles.includes(hit.collider.handle);
    return isIntendedCollider && Math.abs(hitY - candidateHeight) <= 0.08
      ? candidateHeight
      : 0;
  }

  function updatePlayer(deltaSeconds) {
    if (!gameStarted || gamePaused || matchEnded) {
      stopPlayerFootsteps();
      return;
    }
    const smoothing = 1 - Math.exp(-deltaSeconds * 18);
    yaw += (targetYaw - yaw) * smoothing;
    pitch += (targetPitch - pitch) * smoothing;
    camera.rotation.set(pitch, yaw, 0);
    player.rotation.y = yaw;

    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const movement = new THREE.Vector3();

    if (keys.has('ArrowUp')) movement.add(forward);
    if (keys.has('ArrowDown')) movement.sub(forward);
    if (keys.has('ArrowLeft')) movement.sub(right);
    if (keys.has('ArrowRight')) movement.add(right);

    const desiredPosition = player.position.clone();
    if (movement.lengthSq() > 0) {
      movement.normalize();
      const distance = GAME_CONFIG.player.movementSpeed * deltaSeconds;
      desiredPosition.addScaledVector(movement, distance);

      const horizontalLimit = GAME_CONFIG.arena.length / 2 - GAME_CONFIG.player.boundaryMargin;
      const depthLimit = GAME_CONFIG.arena.width / 2 - GAME_CONFIG.player.boundaryMargin;
      desiredPosition.x = THREE.MathUtils.clamp(desiredPosition.x, -horizontalLimit, horizontalLimit);
      desiredPosition.z = THREE.MathUtils.clamp(desiredPosition.z, -depthLimit, depthLimit);
    }

    const targetGroundHeight = getGroundHeight(desiredPosition);
    const targetPlayerHeight = THREE.MathUtils.lerp(
      player.position.y,
      targetGroundHeight,
      Math.min(1, deltaSeconds * 12)
    );
    const desiredTranslation = {
      x: desiredPosition.x - player.position.x,
      y: targetPlayerHeight - player.position.y,
      z: desiredPosition.z - player.position.z
    };
    playerController.computeColliderMovement(playerCollider, desiredTranslation);
    const resolvedMovement = playerController.computedMovement();
    const currentBodyPosition = playerBody.translation();
    playerBody.setNextKinematicTranslation({
      x: currentBodyPosition.x + resolvedMovement.x,
      y: currentBodyPosition.y + resolvedMovement.y,
      z: currentBodyPosition.z + resolvedMovement.z
    });
    world.step();

    const resolvedBodyPosition = playerBody.translation();
    player.position.set(
      resolvedBodyPosition.x,
      resolvedBodyPosition.y - playerColliderCenterOffset,
      resolvedBodyPosition.z
    );
    if (Math.hypot(resolvedMovement.x, resolvedMovement.z) > 0.001) {
      startPlayerFootsteps();
    } else {
      stopPlayerFootsteps();
    }

    camera.position.set(
      player.position.x,
      player.position.y + GAME_CONFIG.player.eyeHeight,
      player.position.z
    );
  }

  const rayChecks = [
    { name: 'ground', x: GAME_CONFIG.arena.length / 3, z: 0, expectedY: 0 },
    {
      name: 'central platform',
      x: GAME_CONFIG.arena.centralPlatform.center.x,
      z: GAME_CONFIG.arena.centralPlatform.center.z,
      expectedY: GAME_CONFIG.arena.centralPlatform.topY
    },
    ...GAME_CONFIG.arena.elevatedPaths.map(path => ({
      name: `${path.name} elevated path`,
      x: path.center.x,
      z: path.center.z,
      expectedY: path.topY
    })),
    ...GAME_CONFIG.arena.secondaryPlatforms.map(platform => ({
      name: `${platform.name} platform`,
      x: platform.center.x,
      z: platform.center.z,
      expectedY: platform.topY
    })),
    ...GAME_CONFIG.arena.columns.map(column => ({
      name: 'column top',
      x: column.center.x,
      z: column.center.z,
      expectedY: column.center.y + column.height / 2
    })),
    ...GAME_CONFIG.arena.blockObstacles.map(obstacle => ({
      name: 'block obstacle top',
      x: obstacle.center.x,
      z: obstacle.center.z,
      expectedY: obstacle.center.y + obstacle.height / 2
    })),
    ...GAME_CONFIG.arena.ramps.map(ramp => ({
      name: `${ramp.name} ramp`,
      x: (ramp.start.x + ramp.end.x) / 2,
      z: (ramp.start.z + ramp.end.z) / 2,
      expectedY: (ramp.start.y + ramp.end.y) / 2
    }))
  ];
  for (const check of rayChecks) {
    const origin = { x: check.x, y: check.expectedY + 2, z: check.z };
    const hit = world.castRay(
      new RAPIER.Ray(origin, { x: 0, y: -1, z: 0 }),
      4,
      true,
      undefined,
      undefined,
      playerCollider,
      enemyBody
    );
    const hitY = hit ? origin.y - hit.timeOfImpact : Number.NaN;
    if (!hit || !Number.isFinite(hitY) || Math.abs(hitY - check.expectedY) > 0.02) {
      throw new Error(`${check.name} collider ray check failed; expected Y=${check.expectedY}, got Y=${hitY}.`);
    }
    geometryReport.checks.push(`${check.name}: Rapier ray hit at Y=${hitY.toFixed(2)} m`);
  }
  geometryReport.checks.push(`${world.colliders.len()} Rapier colliders use the rendered collision meshes directly`);
  console.info('Arena geometry validation passed.', geometryReport.checks);

  function resizeRenderer() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  }

  window.addEventListener('resize', resizeRenderer);
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const deltaSeconds = clock.getDelta();
    updateEnemy(deltaSeconds);
    updatePlayer(deltaSeconds);
    syncEnemyToPhysics();
    updateEnemyCombat(deltaSeconds);
    updateProjectiles(deltaSeconds);
    updateHealthHud();
    if (
      !matchEndSoundPlayed &&
      (enemy.userData.health <= 0 || player.userData.health <= 0)
    ) {
      stopPlayerFootsteps();
      updatePlayerBreathing();
      playMatchEndExplosionSound();
      matchEndSoundPlayed = true;
    }
    if (enemy.userData.health <= 0) {
      matchEnded = true;
      matchResultText.textContent = 'VICTORY';
      matchResultDisplay.style.display = 'block';
    } else if (player.userData.health <= 0) {
      matchEnded = true;
      matchResultText.textContent = 'DEFEAT';
      matchResultDisplay.style.display = 'block';
    }
    if (matchEnded) {
      matchResultBackground.style.display = 'block';
      renderer.domElement.style.cursor = 'default';
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock();
      }
    }
    renderer.render(scene, camera);
  });
}

initialize().catch(error => {
  console.error('Failed to initialize the NEON STRIKE arena.', error);
});
