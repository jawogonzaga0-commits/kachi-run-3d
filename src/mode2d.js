import * as THREE from 'three';
import { createPineTree } from './world.js';

export const RUNNER_2D_X = -2.6;
export const BASE_SPEED_2D = 9.4;
export const MAX_SPEED_2D = 17.2;
const SPEED_RAMP_2D = 0.14;
const MENU_SPEED_2D = 3.2;

const MODEL_SCALE_2D = 1.48;
const JUMP_VY = 10.8;
const DOUBLE_JUMP_VY = 9.6;
const GRAVITY_2D = 28.5;
const FAST_DROP_VY = -16.5;
const ROLL_DURATION_2D = 0.68;
const COYOTE_TIME = 0.1;
const JUMP_BUFFER_TIME = 0.12;

const SPAWN_X = 18.5;
const DESPAWN_X = -15.5;

/**
 * Create a 3D alpine sky dome with golden sunrise/daylight glow tailored for 2.5D side view
 */
function createSideSky() {
  const group = new THREE.Group();

  const skyGeom = new THREE.SphereGeometry(140, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x2884df) },
      midColor: { value: new THREE.Color(0x9bd7ff) },
      horizonColor: { value: new THREE.Color(0xfff1dc) }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y, -0.2, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(-0.02, 0.28, h));
        col = mix(col, topColor, smoothstep(0.22, 0.78, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  group.add(new THREE.Mesh(skyGeom, skyMat));

  // Warm 3D Sun + soft glow ring in upper-right sky
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 18, 14),
    new THREE.MeshBasicMaterial({ color: 0xfff6c2, fog: false })
  );
  sun.position.set(22, 14, -46);
  group.add(sun);

  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(5.2, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.25,
      fog: false,
      depthWrite: false
    })
  );
  halo.position.set(22, 14, -46.5);
  group.add(halo);

  return group;
}

/**
 * Create a single 12m-wide 3D diorama ground tile (snowy running deck + faceted cliff cross-section)
 */
function createGroundTile(width = 12) {
  const tile = new THREE.Group();

  // Top snowy alpine deck (exact top surface at y = 0.000)
  const deckGeom = new THREE.BoxGeometry(width, 0.42, 3.2, 8, 1, 2);
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0xeef7ff,
    roughness: 0.88,
    flatShading: true
  });
  const deck = new THREE.Mesh(deckGeom, deckMat);
  deck.position.set(0, -0.21, 0);
  deck.receiveShadow = true;
  tile.add(deck);

  // Packed trail center strip so the 2D running plane reads super crisply
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.04, 1.35),
    new THREE.MeshStandardMaterial({
      color: 0xdbeeff,
      roughness: 0.92,
      flatShading: true
    })
  );
  strip.position.set(0, -0.005, 0);
  strip.receiveShadow = true;
  tile.add(strip);

  // Subtle glowing ice-blue edge trim along the front lip
  const frontLip = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.14, 0.24),
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      roughness: 0.65,
      flatShading: true
    })
  );
  frontLip.position.set(0, -0.1, 1.56);
  frontLip.receiveShadow = true;
  tile.add(frontLip);

  // Deep faceted rocky mountain cliff face visible underneath the 2D track
  const cliffGeom = new THREE.BoxGeometry(width, 4.4, 3.05, 6, 3, 1);
  const pos = cliffGeom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    // Keep left/right seam edges clean so tiles join seamlessly!
    if (Math.abs(Math.abs(vx) - width * 0.5) > 0.15 && vz > 0.5) {
      const ripple = Math.sin(vx * 1.4 + vy * 2.1) * 0.18;
      pos.setZ(i, vz + ripple);
    }
  }
  cliffGeom.computeVertexNormals();

  const cliffMat = new THREE.MeshStandardMaterial({
    color: 0x4b637c,
    roughness: 0.94,
    flatShading: true
  });
  const cliff = new THREE.Mesh(cliffGeom, cliffMat);
  cliff.position.set(0, -2.55, 0);
  cliff.receiveShadow = true;
  tile.add(cliff);

  // Warm wooden trail fence posts along the back edge of the track (z = -1.35)
  const postMat = new THREE.MeshStandardMaterial({ color: 0x7c4f2b, roughness: 0.9, flatShading: true });
  for (let px = -width * 0.5 + 1.5; px < width * 0.5; px += 4) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.62, 5), postMat);
    post.position.set(px, 0.31, -1.35);
    post.castShadow = true;
    tile.add(post);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.07, 0.06), postMat);
  rail.position.set(0, 0.48, -1.35);
  tile.add(rail);

  return tile;
}

/**
 * Low-poly alpine mountain peak for far/mid parallax layers
 */
function createMountainPeak(radius, height, colorHex, snowRatio = 0.34) {
  const group = new THREE.Group();
  const baseGeom = new THREE.ConeGeometry(radius, height, 6);
  const baseMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.95,
    flatShading: true
  });
  const peak = new THREE.Mesh(baseGeom, baseMat);
  peak.position.y = height * 0.5 - 1.4;
  group.add(peak);

  const capH = height * snowRatio;
  const capR = radius * snowRatio * 1.02;
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(capR, capH, 6),
    new THREE.MeshStandardMaterial({ color: 0xf4fbff, roughness: 0.85, flatShading: true })
  );
  cap.position.y = height - capH * 0.5 - 1.38;
  group.add(cap);
  return group;
}

/**
 * 2.5D Obstacles built with crisp side-profile silhouettes & full 3D depth
 */
function createSideHurdle() {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.88, flatShading: true });
  const barMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55, flatShading: true });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5, flatShading: true });

  // Side-aligned wooden jump hurdle (spans Z across track, thin along X for fair jump timing)
  for (const sz of [-0.62, 0.62]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.16), woodMat);
    leg.position.set(0, 0.36, sz);
    leg.castShadow = true;
    leg.receiveShadow = true;
    group.add(leg);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 1.45), barMat);
  beam.position.set(0, 0.56, 0);
  beam.castShadow = true;
  beam.receiveShadow = true;
  group.add(beam);

  for (const sz of [-0.42, 0, 0.42]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.29, 0.16), stripeMat);
    stripe.position.set(0, 0.56, sz);
    group.add(stripe);
  }
  return group;
}

function createSideBoulder() {
  const group = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, flatShading: true });
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.28,
    roughness: 0.25,
    flatShading: true
  });

  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 0), rockMat);
  rock.scale.set(0.95, 1.18, 1.15);
  rock.position.set(0, 0.54, 0);
  rock.castShadow = true;
  rock.receiveShadow = true;
  group.add(rock);

  const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), iceMat);
  spire.scale.set(0.7, 1.65, 0.75);
  spire.position.set(0.06, 0.98, 0.12);
  spire.rotation.z = -0.18;
  spire.castShadow = true;
  group.add(spire);

  return group;
}

function createSideOverheadBeam() {
  const group = new THREE.Group();
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.88, flatShading: true });
  const beamMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55, flatShading: true });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.45, flatShading: true });

  // Back & front support pillars sit outside the trail (z = +/-1.1) so the runner dives through cleanly!
  for (const sz of [-1.05, 1.05]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 2.2, 6), timberMat);
    pillar.position.set(0, 1.1, sz);
    pillar.castShadow = true;
    group.add(pillar);
  }

  // Thick horizontal hazard beam spanning across Z at y = 0.94..1.86 (dive-roll clears easily!)
  const hazard = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.72, 2.25), beamMat);
  hazard.position.set(0, 1.44, 0);
  hazard.castShadow = true;
  hazard.receiveShadow = true;
  group.add(hazard);

  const caution = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 2.2), trimMat);
  caution.position.set(0, 1.06, 0);
  group.add(caution);

  const snowTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.12, 2.3),
    new THREE.MeshStandardMaterial({ color: 0xf4fbff, roughness: 0.8, flatShading: true })
  );
  snowTop.position.set(0, 1.84, 0);
  group.add(snowTop);

  return group;
}

/**
 * 3D Elevated Wooden Platform (Kachi can jump up from below and run on top!)
 */
function createPlatformMesh(length = 4.4) {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x9a6332, roughness: 0.85, flatShading: true });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x6b3e1b, roughness: 0.9, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf0f9ff, roughness: 0.78, flatShading: true });

  // Main wooden deck (top flush at local y = 0)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(length, 0.28, 1.75), woodMat);
  deck.position.set(0, -0.14, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  // Crisp snowy cap on top surface
  const snowCap = new THREE.Mesh(new THREE.BoxGeometry(length + 0.08, 0.08, 1.82), snowMat);
  snowCap.position.set(0, -0.02, 0);
  snowCap.receiveShadow = true;
  group.add(snowCap);

  // Side timber trim beams
  const trim = new THREE.Mesh(new THREE.BoxGeometry(length + 0.04, 0.1, 1.84), trimMat);
  trim.position.set(0, -0.26, 0);
  group.add(trim);

  // Decorative angled brackets under both ends (kept behind track edge so ground run underneath stays open)
  for (const sx of [-length * 0.38, length * 0.38]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.45, 0.16), trimMat);
    brace.position.set(sx, -0.45, -0.78);
    group.add(brace);
  }

  return group;
}

function createSideCoin() {
  const group = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.4,
    metalness: 0.68,
    roughness: 0.22,
    flatShading: true
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
    metalness: 0.7,
    roughness: 0.2
  });

  const spinner = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.09, 12), goldMat);
  disc.rotation.x = Math.PI / 2;
  disc.castShadow = true;
  spinner.add(disc);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), rimMat);
  core.scale.set(1, 1, 0.55);
  spinner.add(core);

  group.add(spinner);
  group.userData.spinner = spinner;
  return group;
}

function createSideStarGem() {
  const group = new THREE.Group();
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x0d9488,
    emissiveIntensity: 0.58,
    metalness: 0.35,
    roughness: 0.15,
    flatShading: true
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.55,
    roughness: 0.25
  });

  const spinner = new THREE.Group();
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), gemMat);
  gem.scale.set(0.95, 1.32, 0.95);
  gem.castShadow = true;
  spinner.add(gem);

  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 6, 16), ringMat);
  halo.rotation.x = Math.PI / 3;
  spinner.add(halo);

  group.add(spinner);
  group.userData.spinner = spinner;
  return group;
}

/**
 * Full 2.5D Side-View Endless Runner Engine (2D side-scrolling gameplay with full 3D Three.js theme)
 */
export function createMode2D(asset) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xd9efff, 0.0155);

  const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.2, 220);
  camera.position.set(2.4, 3.25, 15.6);
  camera.lookAt(2.4, 2.1, 0);

  // Lighting: Warm alpine sunlight casting crisp diagonal shadows across the 2D plane
  const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x5c728a, 1.15);
  scene.add(hemi);

  const sunLight = new THREE.DirectionalLight(0xfff4df, 1.85);
  sunLight.position.set(10, 18, 12);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 52;
  sunLight.shadow.camera.left = -18;
  sunLight.shadow.camera.right = 18;
  sunLight.shadow.camera.top = 12;
  sunLight.shadow.camera.bottom = -8;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  // Cool alpine back-rim light separates Kachi's side silhouette cleanly from the snowy mountains
  const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.65);
  rimLight.position.set(-8, 7, -10);
  scene.add(rimLight);

  scene.add(createSideSky());

  // 1. Seamless scrolling 3D ground tiles
  const TILE_W = 12;
  const TILE_COUNT = 5;
  const groundTiles = [];
  for (let i = 0; i < TILE_COUNT; i++) {
    const tile = createGroundTile(TILE_W);
    tile.position.x = (i - 1) * TILE_W;
    scene.add(tile);
    groundTiles.push(tile);
  }

  // 2. Multi-Layer 3D Parallax Scenery
  const parallaxLayers = [];

  // Layer A: Near background pines & rocks (z = -3.2..-5.8, speed = 0.72x)
  const nearItems = [];
  for (let i = 0; i < 16; i++) {
    const tree = createPineTree(1.0 + (i % 4) * 0.24, i);
    tree.position.set(-18 + i * 3.1 + (Math.random() - 0.5) * 0.8, -0.05, -2.7 - (i % 3) * 1.1);
    tree.rotation.y = Math.random() * Math.PI * 2;
    scene.add(tree);
    nearItems.push(tree);
  }
  parallaxLayers.push({ items: nearItems, factor: 0.72, minX: -20, span: 50 });

  // Layer B: Mid alpine foothills (z = -12..-18, speed = 0.34x)
  const midItems = [];
  for (let i = 0; i < 10; i++) {
    const hill = createMountainPeak(4.8 + (i % 3) * 1.4, 5.2 + (i % 4) * 1.3, 0x7ba7c9, 0.36);
    hill.position.set(-24 + i * 6.8, -0.4, -12 - (i % 2) * 3.2);
    scene.add(hill);
    midItems.push(hill);
  }
  parallaxLayers.push({ items: midItems, factor: 0.34, minX: -28, span: 68 });

  // Layer C: Far snow-capped mountain range (z = -28..-38, speed = 0.12x)
  const farItems = [];
  for (let i = 0; i < 8; i++) {
    const mtn = createMountainPeak(9.5 + (i % 3) * 2.5, 13.5 + (i % 3) * 3.2, 0x8db3d4, 0.42);
    mtn.position.set(-34 + i * 11.5, -1.5, -28 - (i % 2) * 5);
    scene.add(mtn);
    farItems.push(mtn);
  }
  parallaxLayers.push({ items: farItems, factor: 0.12, minX: -40, span: 92 });

  // Layer D: Drifting 3D clouds (z = -15..-24, speed = 0.16x)
  const cloudItems = [];
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    flatShading: true,
    transparent: true,
    opacity: 0.9
  });
  for (let i = 0; i < 8; i++) {
    const cloud = new THREE.Group();
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1 - Math.abs(p - 1) * 0.22, 0), cloudMat);
      puff.position.set((p - 1) * 1.05, (p % 2) * 0.25, 0);
      puff.scale.set(1.3, 0.7, 0.85);
      cloud.add(puff);
    }
    cloud.position.set(-22 + i * 7.2, 6.2 + (i % 3) * 1.4, -16 - (i % 2) * 5);
    scene.add(cloud);
    cloudItems.push(cloud);
  }
  parallaxLayers.push({ items: cloudItems, factor: 0.18, minX: -28, span: 60 });

  // Layer E: Low foreground pine-tip silhouettes rushing past bottom edge (z = +3.3, speed = 1.32x)
  const fgItems = [];
  for (let i = 0; i < 6; i++) {
    const fgTree = createPineTree(0.85, i + 1);
    fgTree.position.set(-14 + i * 8.5, -2.05, 3.35);
    scene.add(fgTree);
    fgItems.push(fgTree);
  }
  parallaxLayers.push({ items: fgItems, factor: 1.32, minX: -18, span: 51 });

  // 3. Ambient windblown alpine snow
  const snowCount = 110;
  const snowPos = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = -14 + Math.random() * 34;
    snowPos[i * 3 + 1] = Math.random() * 9.5;
    snowPos[i * 3 + 2] = -6 + Math.random() * 9;
  }
  const snowGeom = new THREE.BufferGeometry();
  snowGeom.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowPoints = new THREE.Points(
    snowGeom,
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.13, transparent: true, opacity: 0.75, depthWrite: false })
  );
  scene.add(snowPoints);

  // 4. Reusable 3D Burst & Footstep Dust Particles
  const MAX_PARTICLES = 90;
  const pGeom = new THREE.BoxGeometry(0.15, 0.15, 0.15);
  const particles = [];
  const pGroup = new THREE.Group();
  for (let i = 0; i < MAX_PARTICLES; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.35,
      roughness: 0.45,
      flatShading: true
    });
    const mesh = new THREE.Mesh(pGeom, mat);
    mesh.visible = false;
    pGroup.add(mesh);
    particles.push({
      mesh,
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.4,
      gravity: 11,
      rot: new THREE.Vector3()
    });
  }
  scene.add(pGroup);
  let pCursor = 0;

  function spawnBurst(origin, colorHex = 0xfbbf24, count = 12, speed = 4.2, scale = 1, gravity = 11.5) {
    for (let i = 0; i < count; i++) {
      const p = particles[pCursor];
      pCursor = (pCursor + 1) % MAX_PARTICLES;

      p.mesh.visible = true;
      p.mesh.position.copy(origin);
      p.mesh.scale.setScalar(scale * (0.6 + Math.random() * 0.7));
      p.mesh.material.color.setHex(colorHex);
      p.mesh.material.emissive.setHex(colorHex);
      p.mesh.material.emissiveIntensity = colorHex === 0xffffff ? 0.15 : 0.45;

      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.vel.set(Math.cos(ang) * spd - 1.2, Math.abs(Math.sin(ang)) * spd + 1.2, (Math.random() - 0.5) * 1.8);
      p.rot.set((Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11);
      p.gravity = gravity;
      p.maxLife = 0.34 + Math.random() * 0.28;
      p.life = p.maxLife;
    }
  }

  // 5. Kachi Side-View Character & Animation State Machine
  const runnerRoot = new THREE.Group();
  runnerRoot.position.set(RUNNER_2D_X, 0, 0);
  scene.add(runnerRoot);

  const runnerPivot = new THREE.Group();
  runnerRoot.add(runnerPivot);

  // Soft shadow disc dynamically tracks ground or elevated platform right beneath Kachi
  const blobShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.56, 20),
    new THREE.MeshBasicMaterial({ color: 0x0f2537, transparent: true, opacity: 0.32, depthWrite: false })
  );
  blobShadow.rotation.x = -Math.PI / 2;
  blobShadow.position.set(RUNNER_2D_X, 0.02, 0);
  scene.add(blobShadow);

  const model = asset.model;
  const mixer = new THREE.AnimationMixer(model);

  const runAction = mixer.clipAction(asset.clips.run);
  runAction.setLoop(THREE.LoopRepeat, Infinity);

  const jumpAction = mixer.clipAction(asset.clips.jump);
  jumpAction.setLoop(THREE.LoopOnce, 1);
  jumpAction.clampWhenFinished = true;

  const rollAction = mixer.clipAction(asset.clips.roll);
  rollAction.setLoop(THREE.LoopOnce, 1);
  rollAction.clampWhenFinished = false;

  const fallAction = mixer.clipAction(asset.clips.fall);
  fallAction.setLoop(THREE.LoopOnce, 1);
  fallAction.clampWhenFinished = true;

  const actions = { run: runAction, jump: jumpAction, roll: rollAction, fall: fallAction };
  let activeAction = runAction;
  let activeState = 'run';

  // Side-scroller physics state
  let runnerY = 0;
  let velocityY = 0;
  let grounded = true;
  let jumpsUsed = 0;
  let coyoteTimer = 0;
  let jumpBufferTimer = 0;
  let rollTimer = 0;
  let isDead = false;
  let runTimeScale = 1.2;
  let stepDustTimer = 0;
  let speed = BASE_SPEED_2D;
  let shakeIntensity = 0;

  function attachModel() {
    runnerPivot.add(model);
    model.position.set(0, 0, 0);
    // runner.glb faces +Z by default -> +PI/2 faces +X (RIGHT); +0.14 rad gives rich 3/4 side depth!
    model.rotation.set(0, Math.PI / 2 + 0.14, 0);
    model.scale.setScalar(MODEL_SCALE_2D);
  }

  function switchAnim(stateName, fadeDuration = 0.1, timeScale = 1.0) {
    const next = actions[stateName];
    if (!next) return;
    if (activeAction === next && stateName === 'run') {
      next.setEffectiveTimeScale(timeScale);
      return;
    }
    next.reset();
    next.enabled = true;
    next.setEffectiveTimeScale(timeScale);
    next.setEffectiveWeight(1);
    if (activeAction && activeAction !== next) {
      next.crossFadeFrom(activeAction, fadeDuration, false);
    }
    next.play();
    activeAction = next;
    activeState = stateName;
  }

  // 6. Pooled 2.5D Obstacles, Elevated 3D Platforms & Collectibles
  const pools = { hurdle: [], boulder: [], pine: [], beam: [], platform: [], coin: [], gem: [] };
  const activeObstacles = [];
  const activePlatforms = [];
  const activeCollectibles = [];

  function initPool(type, count, factory, meta) {
    for (let i = 0; i < count; i++) {
      const mesh = factory(i);
      mesh.visible = false;
      scene.add(mesh);
      pools[type].push({ type, mesh, ...meta });
    }
  }

  initPool('hurdle', 8, () => createSideHurdle(), { minY: 0, maxY: 0.72, halfW: 0.28 });
  initPool('boulder', 8, () => createSideBoulder(), { minY: 0, maxY: 1.15, halfW: 0.44 });
  initPool('pine', 8, (i) => createPineTree(0.84 + (i % 2) * 0.08, i), { minY: 0, maxY: 1.72, halfW: 0.38 });
  initPool('beam', 8, () => createSideOverheadBeam(), { minY: 0.92, maxY: 1.92, halfW: 0.34 });
  initPool('platform', 8, () => createPlatformMesh(4.4), { length: 4.4, halfW: 2.2, topY: 1.65 });
  initPool('coin', 56, () => createSideCoin(), { value: 10, isBonus: false, radius: 0.52 });
  initPool('gem', 12, () => createSideStarGem(), { value: 50, isBonus: true, radius: 0.62 });

  function spawnObstacle(type, x) {
    const pool = pools[type];
    if (!pool || pool.length === 0) return null;
    const item = pool.pop();
    item.hit = false;
    item.mesh.position.set(x, 0, 0);
    item.mesh.visible = true;
    activeObstacles.push(item);
    return item;
  }

  function spawnPlatform(x, topY, scaleX = 1) {
    const pool = pools.platform;
    if (pool.length === 0) return null;
    const plat = pool.pop();
    plat.topY = topY;
    plat.halfW = 2.2 * scaleX;
    plat.mesh.scale.set(scaleX, 1, 1);
    plat.mesh.position.set(x, topY, 0);
    plat.mesh.visible = true;
    activePlatforms.push(plat);
    return plat;
  }

  function spawnCollectible(type, x, y) {
    const pool = pools[type];
    if (!pool || pool.length === 0) return null;
    const item = pool.pop();
    item.baseY = y;
    item.phase = x * 0.6;
    item.collected = false;
    item.mesh.position.set(x, y, 0);
    item.mesh.visible = true;
    activeCollectibles.push(item);
    return item;
  }

  function spawnArc(centerX, baseY, peakY, count = 5, spread = 3.8, crownGem = false) {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const u = (t - 0.5) * 2; // -1..+1
      const x = centerX + u * (spread * 0.5);
      const y = baseY + (peakY - baseY) * (1 - u * u);
      const isCrown = crownGem && i === Math.floor(count / 2);
      spawnCollectible(isCrown ? 'gem' : 'coin', x, y);
    }
  }

  // Curated, guaranteed-solvable 2.5D rhythm patterns!
  let nextSpawnDist = 4.5;
  let patternIndex = 0;

  function spawnPattern(difficulty) {
    patternIndex++;
    const x0 = SPAWN_X;
    const roll = Math.random();
    let patternLength = 10.5;

    if (roll < 0.20) {
      // Pattern 1: Low hurdle with classic jump coin parabola + apex star
      spawnObstacle('hurdle', x0);
      spawnArc(x0, 0.72, 2.05, 5, 4.4, patternIndex % 2 === 0);
      patternLength = 9.5;
    } else if (roll < 0.38) {
      // Pattern 2: Overhead timber gate — dive-roll UNDER to sweep a low coin ribbon!
      spawnObstacle('beam', x0);
      for (let i = -2; i <= 2; i++) {
        const isMid = i === 0 && patternIndex % 3 === 0;
        spawnCollectible(isMid ? 'gem' : 'coin', x0 + i * 0.95, 0.52);
      }
      patternLength = 9.8;
    } else if (roll < 0.58) {
      // Pattern 3: Elevated 3D wooden bridge with high-road coin jackpot & ground boulder underneath!
      const bridgeCenter = x0 + 2.6;
      spawnPlatform(bridgeCenter, 1.62, 1.15); // 5.06m wide bridge
      spawnObstacle('boulder', bridgeCenter + 0.3);
      // Entry jump coins leading onto bridge
      spawnCollectible('coin', x0 - 0.3, 1.15);
      // Bridge top coins + crown star gem
      for (let i = -2; i <= 2; i++) {
        spawnCollectible(i === 2 ? 'gem' : 'coin', bridgeCenter + i * 0.95, 2.22);
      }
      patternLength = 13.5;
    } else if (roll < 0.74) {
      // Pattern 4: Jump -> Land -> Dive Rhythm Combo!
      spawnObstacle('hurdle', x0);
      spawnArc(x0, 0.72, 1.88, 3, 2.8, false);
      const beamX = x0 + 5.6 + difficulty * 1.1;
      spawnObstacle('beam', beamX);
      for (let i = -1; i <= 1; i++) {
        spawnCollectible(i === 0 ? 'gem' : 'coin', beamX + i * 1.0, 0.52);
      }
      patternLength = 14.5 + difficulty * 1.2;
    } else if (roll < 0.88) {
      // Pattern 5: Tall Pine Vault (double-jump sky arc!)
      spawnObstacle('pine', x0);
      spawnArc(x0, 1.15, 2.95, 5, 5.2, true);
      patternLength = 11.2;
    } else {
      // Pattern 6: Twin-Tier 3D Sky Platforms (jump -> platform 1 -> jump -> high sky deck!)
      const p1X = x0 + 1.8;
      const p2X = x0 + 7.2;
      spawnPlatform(p1X, 1.48, 0.95);
      spawnPlatform(p2X, 2.52, 1.05);
      spawnObstacle('boulder', p1X + 2.9);
      spawnObstacle('hurdle', p2X + 0.4);
      // Lower bridge coins
      for (let i = -1; i <= 1; i++) {
        spawnCollectible('coin', p1X + i * 1.05, 2.08);
      }
      // Upper sky deck reward trail + double bonus gems!
      spawnCollectible('coin', p2X - 1.3, 3.12);
      spawnCollectible('gem', p2X, 3.22);
      spawnCollectible('coin', p2X + 1.3, 3.12);
      patternLength = 17.0;
    }

    const gap = THREE.MathUtils.lerp(4.4, 3.1, difficulty) + Math.random() * 1.6;
    nextSpawnDist = patternLength + gap;
  }

  function clearEntities() {
    while (activeObstacles.length) {
      const o = activeObstacles.pop();
      o.mesh.visible = false;
      pools[o.type].push(o);
    }
    while (activePlatforms.length) {
      const p = activePlatforms.pop();
      p.mesh.visible = false;
      pools.platform.push(p);
    }
    while (activeCollectibles.length) {
      const c = activeCollectibles.pop();
      c.mesh.visible = false;
      pools[c.type].push(c);
    }
    nextSpawnDist = 4.5;
    patternIndex = 0;
  }

  function executeJump(callbacks) {
    const isDouble = !grounded && coyoteTimer <= 0;
    grounded = false;
    coyoteTimer = 0;
    jumpBufferTimer = 0;
    rollTimer = 0;

    if (!isDouble) {
      jumpsUsed = 1;
      velocityY = JUMP_VY;
      switchAnim('jump', 0.06, 0.86);
      spawnBurst(new THREE.Vector3(RUNNER_2D_X - 0.15, runnerY + 0.08, 0), 0xeef7ff, 8, 2.4, 0.72, 9);
      callbacks?.onJump?.(false);
    } else {
      jumpsUsed = 2;
      velocityY = DOUBLE_JUMP_VY;
      switchAnim('jump', 0.05, 1.02);
      spawnBurst(new THREE.Vector3(RUNNER_2D_X, runnerY + 0.1, 0), 0x7dd3fc, 12, 3.4, 0.85, 6);
      callbacks?.onJump?.(true);
    }
  }

  function requestJump(callbacks) {
    if (isDead) return false;
    if (grounded || coyoteTimer > 0) {
      executeJump(callbacks);
      return true;
    }
    if (jumpsUsed < 2) {
      executeJump(callbacks);
      return true;
    }
    // Buffer jump right before touching down
    jumpBufferTimer = JUMP_BUFFER_TIME;
    return false;
  }

  function requestDiveRoll() {
    if (isDead) return false;
    if (!grounded) {
      velocityY = Math.min(velocityY, FAST_DROP_VY);
      rollTimer = ROLL_DURATION_2D;
      switchAnim('roll', 0.06, 1.38);
      return true;
    }
    if (rollTimer > 0.14) return false;
    rollTimer = ROLL_DURATION_2D;
    switchAnim('roll', 0.06, 1.32);
    spawnBurst(new THREE.Vector3(RUNNER_2D_X - 0.25, runnerY + 0.1, 0), 0xe2f1ff, 7, 2.2, 0.65, 9);
    return true;
  }

  function triggerCrash(hitPos) {
    if (isDead) return;
    isDead = true;
    rollTimer = 0;
    shakeIntensity = 0.46;
    switchAnim('fall', 0.08, 1.5);
    if (hitPos) spawnBurst(hitPos, 0xf87171, 20, 5.2, 1.15);
    spawnBurst(new THREE.Vector3(RUNNER_2D_X, runnerY + 0.6, 0), 0xffffff, 16, 4.0, 0.9);
  }

  function reset() {
    attachModel();
    clearEntities();

    runnerY = 0;
    velocityY = 0;
    grounded = true;
    jumpsUsed = 0;
    coyoteTimer = 0;
    jumpBufferTimer = 0;
    rollTimer = 0;
    isDead = false;
    speed = BASE_SPEED_2D;
    shakeIntensity = 0;
    runTimeScale = 1.2;

    runnerRoot.position.set(RUNNER_2D_X, 0, 0);
    runnerPivot.rotation.set(0, 0, 0);

    mixer.stopAllAction();
    activeAction = runAction;
    activeState = 'run';
    runAction.reset();
    runAction.setEffectiveTimeScale(runTimeScale);
    runAction.setEffectiveWeight(1);
    runAction.play();
  }

  function scrollEnvironment(dx, dt) {
    // Scroll ground tiles
    for (const tile of groundTiles) {
      tile.position.x -= dx;
      if (tile.position.x < -TILE_W * 1.5) {
        tile.position.x += TILE_W * TILE_COUNT;
      }
    }

    // Scroll 3D parallax scenery layers
    for (const layer of parallaxLayers) {
      const layerDx = dx * layer.factor;
      for (const item of layer.items) {
        item.position.x -= layerDx;
        if (item.position.x < layer.minX) {
          item.position.x += layer.span;
        }
      }
    }

    // Blow ambient snow diagonally across the 2D view
    const attr = snowGeom.attributes.position;
    const windX = (3.0 + dx / Math.max(dt, 0.001) * 0.55) * dt;
    for (let i = 0; i < snowCount; i++) {
      let sx = attr.getX(i) - windX;
      let sy = attr.getY(i) - 0.95 * dt;
      if (sx < -15 || sy < -0.5) {
        sx = 12 + Math.random() * 10;
        sy = 2.0 + Math.random() * 8.0;
      }
      attr.setX(i, sx);
      attr.setY(i, sy);
    }
    attr.needsUpdate = true;

    // Update burst/dust particles
    for (const p of particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.position.x -= dx * 0.35;
      p.mesh.rotation.x += p.rot.x * dt;
      p.mesh.rotation.y += p.rot.y * dt;
      p.mesh.rotation.z += p.rot.z * dt;
      p.mesh.scale.setScalar(Math.max(0.01, p.life / p.maxLife));
    }
  }

  function update(dt, elapsed, gameState, callbacks) {
    let distanceDelta = 0;

    if (gameState === 'menu') {
      const dx = MENU_SPEED_2D * dt;
      scrollEnvironment(dx, dt);
      runAction.setEffectiveTimeScale(0.9);
      mixer.update(dt);

      // Gentle breathing camera framing Kachi in heroic side profile
      camera.position.set(1.8 + Math.sin(elapsed * 0.55) * 0.4, 2.95, 13.8);
      camera.lookAt(1.8, 1.9, 0);
      blobShadow.position.set(RUNNER_2D_X, 0.02, 0);
      return { distanceDelta: 0 };
    }

    if (gameState === 'playing') {
      speed = Math.min(MAX_SPEED_2D, speed + SPEED_RAMP_2D * dt);
      const speedFactor = speed / BASE_SPEED_2D;
      const dx = speed * dt;
      distanceDelta = dx;

      scrollEnvironment(dx, dt);

      // Spawn next rhythm chunk based on distance covered
      nextSpawnDist -= dx;
      if (nextSpawnDist <= 0) {
        const diff = THREE.MathUtils.clamp((speedFactor - 1) / 0.8, 0, 1);
        spawnPattern(diff);
      }

      // Move platforms & recycle
      for (let i = activePlatforms.length - 1; i >= 0; i--) {
        const p = activePlatforms[i];
        p.mesh.position.x -= dx;
        if (p.mesh.position.x + p.halfW < DESPAWN_X) {
          p.mesh.visible = false;
          activePlatforms.splice(i, 1);
          pools.platform.push(p);
        }
      }

      // Runner vertical physics + one-way 3D platform landing
      const prevY = runnerY;
      if (grounded) {
        coyoteTimer = COYOTE_TIME;
      } else {
        coyoteTimer = Math.max(0, coyoteTimer - dt);
      }
      if (jumpBufferTimer > 0) {
        jumpBufferTimer -= dt;
      }

      // Check floor surface under Kachi (either ground y=0 or an elevated platform!)
      let supportY = 0;
      let highestPlatformBelow = 0;
      for (const p of activePlatforms) {
        const px = p.mesh.position.x;
        if (RUNNER_2D_X + 0.34 > px - p.halfW && RUNNER_2D_X - 0.34 < px + p.halfW) {
          if (p.topY > highestPlatformBelow && prevY >= p.topY - 0.16) {
            highestPlatformBelow = p.topY;
          }
          if (prevY >= p.topY - 0.16 && velocityY <= 0) {
            supportY = Math.max(supportY, p.topY);
          }
        }
      }

      if (!grounded) {
        runnerY += velocityY * dt;
        velocityY -= GRAVITY_2D * dt;

        if (runnerY <= supportY && velocityY <= 0) {
          runnerY = supportY;
          velocityY = 0;
          grounded = true;
          jumpsUsed = 0;
          spawnBurst(new THREE.Vector3(RUNNER_2D_X, runnerY + 0.06, 0), 0xeef7ff, 7, 2.1, 0.62, 10);
          if (jumpBufferTimer > 0) {
            executeJump(callbacks);
          } else if (rollTimer <= 0) {
            switchAnim('run', 0.08, runTimeScale);
          }
        }
      } else if (runnerY > supportY + 0.04) {
        // Walked off edge of elevated platform!
        grounded = false;
        velocityY = 0;
      } else {
        runnerY = supportY;
      }

      // Roll timer & footstep dust
      if (rollTimer > 0) {
        rollTimer -= dt;
        if (rollTimer <= 0 && grounded) {
          rollTimer = 0;
          switchAnim('run', 0.12, runTimeScale);
        }
      }

      if (grounded) {
        stepDustTimer -= dt;
        if (stepDustTimer <= 0) {
          stepDustTimer = 0.22 / speedFactor;
          spawnBurst(new THREE.Vector3(RUNNER_2D_X - 0.32, runnerY + 0.06, 0), 0xf1f9ff, 2, 1.3, 0.46, 6);
        }
      }

      if (activeState === 'run') {
        runTimeScale = 1.2 + (speedFactor - 1) * 0.7;
        runAction.setEffectiveTimeScale(runTimeScale);
      }
      mixer.update(dt);

      runnerRoot.position.set(RUNNER_2D_X, runnerY, 0);
      // Subtle athletic forward pitch while jumping/falling
      const targetTiltZ = grounded ? 0 : THREE.MathUtils.clamp(velocityY * 0.014, -0.14, 0.14);
      runnerPivot.rotation.z = THREE.MathUtils.lerp(runnerPivot.rotation.z, targetTiltZ, 10 * dt);

      // Dynamic shadow tracks exact platform or ground directly underneath Kachi
      const shadowSurfaceY = highestPlatformBelow;
      const heightAboveShadow = Math.max(0, runnerY - shadowSurfaceY);
      blobShadow.position.set(RUNNER_2D_X, shadowSurfaceY + 0.025, 0);
      const sScale = THREE.MathUtils.clamp(1 - heightAboveShadow * 0.22, 0.36, 1.05);
      blobShadow.scale.setScalar(sScale);
      blobShadow.material.opacity = 0.34 * sScale;

      // Runner hitbox in 2D plane
      const isRolling = rollTimer > 0 && grounded;
      const rMinY = runnerY;
      const rMaxY = runnerY + (isRolling ? 0.66 : 1.32);
      const rHalfW = 0.32;

      // Update & collect coins / star gems
      for (let i = activeCollectibles.length - 1; i >= 0; i--) {
        const c = activeCollectibles[i];
        c.mesh.position.x -= dx;
        const spinner = c.mesh.userData.spinner;
        if (spinner) {
          spinner.rotation.y += (c.isBonus ? 3.4 : 2.7) * dt;
          spinner.position.y = Math.sin(elapsed * 4.8 + c.phase) * 0.09;
        }

        if (c.mesh.position.x < DESPAWN_X) {
          c.mesh.visible = false;
          activeCollectibles.splice(i, 1);
          pools[c.type].push(c);
          continue;
        }

        if (!c.collected) {
          const distX = Math.abs(c.mesh.position.x - RUNNER_2D_X);
          const runnerMidY = (rMinY + rMaxY) * 0.5;
          const distY = Math.abs(c.baseY - runnerMidY);
          if (distX < c.radius + rHalfW && distY < c.radius + (rMaxY - rMinY) * 0.52) {
            c.collected = true;
            const pickupPos = c.mesh.position.clone();
            c.mesh.visible = false;
            activeCollectibles.splice(i, 1);
            pools[c.type].push(c);
            spawnBurst(pickupPos, c.isBonus ? 0x2dd4bf : 0xfbbf24, c.isBonus ? 18 : 10, c.isBonus ? 4.6 : 3.4, c.isBonus ? 1.05 : 0.8);
            callbacks?.onCollect?.(c, pickupPos);
          }
        }
      }

      // Update & collide obstacles
      for (let i = activeObstacles.length - 1; i >= 0; i--) {
        const obs = activeObstacles[i];
        obs.mesh.position.x -= dx;
        if (obs.mesh.position.x < DESPAWN_X) {
          obs.mesh.visible = false;
          activeObstacles.splice(i, 1);
          pools[obs.type].push(obs);
          continue;
        }

        if (!obs.hit) {
          const dxHit = Math.abs(obs.mesh.position.x - RUNNER_2D_X);
          if (dxHit < obs.halfW + rHalfW - 0.08) {
            const overlapY = rMaxY > obs.minY + 0.06 && rMinY < obs.maxY - 0.06;
            if (overlapY) {
              obs.hit = true;
              const hitPos = obs.mesh.position.clone().add(new THREE.Vector3(0, (obs.minY + obs.maxY) * 0.5, 0));
              triggerCrash(hitPos);
              callbacks?.onHit?.(obs, hitPos);
              break;
            }
          }
        }
      }

      // Smooth 2.5D follow camera (lifts gently when running across upper 3D platforms!)
      const targetCamY = 3.1 + Math.max(0, runnerY - 0.6) * 0.46;
      const targetCamZ = 15.2 + (speedFactor - 1) * 1.4;
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, 2.5, 5 * dt);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, 5.5 * dt);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, 3.5 * dt);
      camera.lookAt(2.5, 1.95 + Math.max(0, runnerY - 0.6) * 0.35, 0);
    } else if (gameState === 'gameover') {
      // Decelerate smoothly while fall.001 plays out in side profile
      speed = THREE.MathUtils.lerp(speed, 0, 1 - Math.exp(-5.5 * dt));
      scrollEnvironment(speed * dt, dt);
      mixer.update(dt);

      // Drop gently to ground if hit mid-air
      if (runnerY > 0) {
        velocityY -= GRAVITY_2D * dt;
        runnerY = Math.max(0, runnerY + velocityY * dt);
        runnerRoot.position.y = runnerY;
      }

      // Camera shake decay + subtle zoom toward Kachi
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, RUNNER_2D_X + 2.6, 3 * dt);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 2.7, 3 * dt);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, 13.4, 3 * dt);
      if (shakeIntensity > 0.004) {
        camera.position.x += (Math.random() - 0.5) * shakeIntensity;
        camera.position.y += (Math.random() - 0.5) * shakeIntensity;
        shakeIntensity *= Math.exp(-7 * dt);
      }
      camera.lookAt(RUNNER_2D_X + 1.8, 1.6, 0);
    }

    return { distanceDelta };
  }

  function resize(width, height) {
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  return {
    scene,
    camera,
    reset,
    attachModel,
    requestJump,
    requestDiveRoll,
    update,
    resize,
    get state() {
      return activeState;
    },
    get runnerY() {
      return runnerY;
    },
    get jumpsUsed() {
      return jumpsUsed;
    }
  };
}
