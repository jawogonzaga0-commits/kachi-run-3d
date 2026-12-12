import * as THREE from 'three';
import {
  PATH_ANGLE_VALUES,
  RUNNER_Z,
  WORLD_RADIUS,
  createPineTree,
  placeOnSphere
} from './world.js';

// Spawn angle ahead of crest (worldZ ~ -14.5, emerging cleanly out of the horizon fog)
// Recall alpha = theta + sphere.rotation.x. Crest is 3*PI/2 (~4.712); runner is ~4.820.
// Spawning at alpha = 4.02 puts objects over the curved horizon ahead of the runner!
const SPAWN_ALPHA = 4.02;
const DESPAWN_Z = 7.4;

const _tmpPos = new THREE.Vector3();

/**
 * Low hurdle obstacle (wooden barrier + striped warning beam): JUMP OVER or switch lanes
 */
function createHurdleMesh() {
  const group = new THREE.Group();

  const postMat = new THREE.MeshStandardMaterial({
    color: 0x8b5a2b,
    roughness: 0.88,
    flatShading: true
  });
  const barMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.55,
    flatShading: true
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.5,
    flatShading: true
  });

  // Two side supports
  for (const sx of [-0.52, 0.52]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.16), postMat);
    post.position.set(sx, 0.31, 0);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);
  }

  // Horizontal jump bar
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.22, 0.18), barMat);
  bar.position.set(0, 0.48, 0);
  bar.castShadow = true;
  bar.receiveShadow = true;
  group.add(bar);

  // Accent warning chevrons
  for (const sx of [-0.34, 0, 0.34]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.23, 0.2), stripeMat);
    stripe.position.set(sx, 0.48, 0);
    group.add(stripe);
  }

  return group;
}

/**
 * Overhead timber gate: DIVE / ROLL UNDER (Down / S) or switch lanes
 */
function createArchGateMesh() {
  const group = new THREE.Group();

  const timberMat = new THREE.MeshStandardMaterial({
    color: 0x7c4a26,
    roughness: 0.88,
    flatShading: true
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.6,
    flatShading: true
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    roughness: 0.45,
    flatShading: true
  });

  // Tall side pillars framing the lane edges
  for (const sx of [-0.62, 0.62]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.85, 6), timberMat);
    pillar.position.set(sx, 0.925, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);
  }

  // Thick overhead beam sitting at y = 0.84..1.65 (leaves 0..0.78 clearance for diving!)
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.52, 0.24), bannerMat);
  beam.position.set(0, 1.24, 0);
  beam.castShadow = true;
  beam.receiveShadow = true;
  group.add(beam);

  // Lower yellow warning bar to visually signal "duck under!"
  const lowerTrim = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.12, 0.27), trimMat);
  lowerTrim.position.set(0, 0.96, 0);
  group.add(lowerTrim);

  // Top roof timber
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.14, 0.3), timberMat);
  topCap.position.set(0, 1.56, 0);
  topCap.castShadow = true;
  group.add(topCap);

  return group;
}

/**
 * Sharp alpine crystal-rock obstacle: tall & solid — dodge left/right
 */
function createBoulderObstacleMesh() {
  const group = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.86,
    flatShading: true
  });
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0369a1,
    emissiveIntensity: 0.22,
    roughness: 0.28,
    metalness: 0.15,
    flatShading: true
  });

  const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 0), rockMat);
  mainRock.scale.set(1.05, 1.45, 0.95);
  mainRock.position.set(0, 0.62, 0);
  mainRock.castShadow = true;
  mainRock.receiveShadow = true;
  group.add(mainRock);

  // Glowing ice crystal shard jutting out for crisp silhouette contrast
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), iceMat);
  crystal.scale.set(0.75, 1.75, 0.75);
  crystal.position.set(0.18, 1.15, 0.06);
  crystal.rotation.z = -0.22;
  crystal.castShadow = true;
  group.add(crystal);

  return group;
}

/**
 * Spinning Golden Point Coin (+10 pts)
 */
function createCoinMesh() {
  const group = new THREE.Group();

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.35,
    metalness: 0.65,
    roughness: 0.25,
    flatShading: true
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.4,
    metalness: 0.7,
    roughness: 0.2
  });

  const spinner = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12), goldMat);
  disc.rotation.x = Math.PI / 2;
  disc.castShadow = true;
  spinner.add(disc);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), rimMat);
  core.scale.set(1, 1, 0.55);
  spinner.add(core);

  group.add(spinner);
  group.userData.spinner = spinner;
  return group;
}

/**
 * Spinning Bonus Star Gem (+50 pts)
 */
function createStarGemMesh() {
  const group = new THREE.Group();
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x0d9488,
    emissiveIntensity: 0.55,
    metalness: 0.35,
    roughness: 0.15,
    flatShading: true
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.5,
    roughness: 0.25
  });

  const spinner = new THREE.Group();
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), gemMat);
  gem.scale.set(0.95, 1.3, 0.95);
  gem.castShadow = true;
  spinner.add(gem);

  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 6, 16), ringMat);
  halo.rotation.x = Math.PI / 3;
  spinner.add(halo);

  group.add(spinner);
  group.userData.spinner = spinner;
  return group;
}

/**
 * Pooled Obstacle & Collectible Points Manager on the rolling world sphere.
 */
export function createObstacleManager(rollingGroundSphere) {
  const pools = {
    tree: [],
    hurdle: [],
    boulder: [],
    arch: [],
    coin: [],
    gem: []
  };

  const activeObstacles = [];
  const activeCollectibles = [];

  function initPool(type, count, factory, meta) {
    for (let i = 0; i < count; i++) {
      const mesh = factory(i);
      mesh.visible = false;
      rollingGroundSphere.add(mesh);
      pools[type].push({
        type,
        mesh,
        lane: 1,
        ...meta
      });
    }
  }

  // Pre-allocate object pools (zero runtime GC spikes!)
  initPool('tree', 18, (i) => createPineTree(0.95 + (i % 3) * 0.08, i), {
    minY: 0,
    maxY: 2.3,
    halfWidth: 0.44,
    halfDepth: 0.46
  });
  initPool('boulder', 12, () => createBoulderObstacleMesh(), {
    minY: 0,
    maxY: 1.55,
    halfWidth: 0.48,
    halfDepth: 0.48
  });
  initPool('hurdle', 12, () => createHurdleMesh(), {
    minY: 0,
    maxY: 0.58, // Easily cleared with a jump!
    halfWidth: 0.55,
    halfDepth: 0.28
  });
  initPool('arch', 10, () => createArchGateMesh(), {
    minY: 0.82, // Cleared cleanly when diving/rolling (runner height drops to 0.62)!
    maxY: 1.8,
    halfWidth: 0.56,
    halfDepth: 0.34
  });
  initPool('coin', 48, () => createCoinMesh(), {
    value: 10,
    isBonus: false,
    heightOffset: 0.55,
    radius: 0.58
  });
  initPool('gem', 10, () => createStarGemMesh(), {
    value: 50,
    isBonus: true,
    heightOffset: 0.72,
    radius: 0.64
  });

  function spawnObstacle(type, lane, thetaOffset = 0) {
    const pool = pools[type];
    if (!pool || pool.length === 0) return null;
    const item = pool.pop();
    item.lane = lane;
    item.hit = false;

    const theta = SPAWN_ALPHA - rollingGroundSphere.rotation.x + thetaOffset;
    const extraYaw = type === 'tree' || type === 'boulder' ? Math.random() * Math.PI * 2 : 0;
    placeOnSphere(item.mesh, WORLD_RADIUS - 0.06, PATH_ANGLE_VALUES[lane], theta, extraYaw);
    item.mesh.visible = true;
    activeObstacles.push(item);
    return item;
  }

  function spawnCollectible(type, lane, heightOffset = 0.55, thetaOffset = 0) {
    const pool = pools[type];
    if (!pool || pool.length === 0) return null;
    const item = pool.pop();
    item.lane = lane;
    item.heightOffset = heightOffset;
    item.collected = false;
    item.phase = Math.random() * Math.PI * 2;

    const theta = SPAWN_ALPHA - rollingGroundSphere.rotation.x + thetaOffset;
    placeOnSphere(item.mesh, WORLD_RADIUS + heightOffset, PATH_ANGLE_VALUES[lane], theta, 0);
    item.mesh.visible = true;
    activeCollectibles.push(item);
    return item;
  }

  /**
   * Spawn a curated, guaranteed-solvable wave of obstacles & inviting coin/gem trails
   */
  let lastFreeLane = 1;
  let waveIndex = 0;

  function spawnWave(difficulty = 0) {
    waveIndex++;
    const lanes = [0, 1, 2];

    // Always guarantee a reachable open lane (at most 1 lane away from previous free lane at high speed)
    const reachable = lanes.filter((l) => Math.abs(l - lastFreeLane) <= 1);
    const safeLane = reachable[Math.floor(Math.random() * reachable.length)];
    const otherLanes = lanes.filter((l) => l !== safeLane);

    const roll = Math.random();

    if (roll < 0.28) {
      // Pattern 1: Classic pine trees in 1 or 2 lanes + coin trail down the open lane
      spawnObstacle('tree', otherLanes[0]);
      if (Math.random() < 0.48 + difficulty * 0.28) {
        spawnObstacle(Math.random() < 0.65 ? 'tree' : 'boulder', otherLanes[1]);
      }
      // 3-coin line in safe lane
      for (let k = 0; k < 3; k++) {
        spawnCollectible('coin', safeLane, 0.56, 0.065 - k * 0.065);
      }
    } else if (roll < 0.54) {
      // Pattern 2: Jumpable hurdle with an inviting arc of coins + bonus star at apex!
      const hurdleLane = otherLanes[0];
      spawnObstacle('hurdle', hurdleLane);
      // Put a tall tree or boulder in the third lane so player can either jump OR take safeLane
      if (Math.random() < 0.65) {
        spawnObstacle('tree', otherLanes[1]);
      }
      // Jump arc over hurdle: entry coin -> high apex gem/coin -> exit coin
      spawnCollectible('coin', hurdleLane, 0.64, 0.085);
      spawnCollectible(waveIndex % 3 === 0 ? 'gem' : 'coin', hurdleLane, 1.38, 0);
      spawnCollectible('coin', hurdleLane, 0.64, -0.085);
    } else if (roll < 0.76) {
      // Pattern 3: Overhead timber gate (dive-roll under!) with coins underneath!
      const archLane = otherLanes[0];
      spawnObstacle('arch', archLane);
      if (Math.random() < 0.6) {
        spawnObstacle('boulder', otherLanes[1]);
      }
      // Low coin ribbon rewarding a clean dive-roll under the arch
      spawnCollectible('coin', archLane, 0.42, 0.065);
      spawnCollectible(waveIndex % 4 === 0 ? 'gem' : 'coin', archLane, 0.42, 0);
      spawnCollectible('coin', archLane, 0.42, -0.065);
    } else if (roll < 0.90) {
      // Pattern 4: Double hurdle + tall pine (jump over either hurdle OR weave into open lane)
      spawnObstacle('hurdle', safeLane);
      spawnObstacle('tree', otherLanes[0]);
      if (Math.random() < 0.55) {
        spawnObstacle('hurdle', otherLanes[1]);
      }
      spawnCollectible('coin', safeLane, 1.36, 0);
      spawnCollectible('coin', safeLane, 0.6, -0.085);
    } else {
      // Pattern 5: Crystal boulder cluster + bonus gem streak in the clear lane!
      spawnObstacle('boulder', otherLanes[0]);
      spawnObstacle('tree', otherLanes[1]);
      spawnCollectible('coin', safeLane, 0.56, 0.065);
      spawnCollectible('gem', safeLane, 0.72, 0);
      spawnCollectible('coin', safeLane, 0.56, -0.065);
    }

    lastFreeLane = safeLane;
  }

  function clearAll() {
    while (activeObstacles.length > 0) {
      const item = activeObstacles.pop();
      item.mesh.visible = false;
      pools[item.type].push(item);
    }
    while (activeCollectibles.length > 0) {
      const item = activeCollectibles.pop();
      item.mesh.visible = false;
      pools[item.type].push(item);
    }
    lastFreeLane = 1;
    waveIndex = 0;
  }

  /**
   * Update spinning animations, recycle passed objects, and check collisions against runner.
   */
  function update(dt, elapsed, runnerCollider, callbacks) {
    // Ensure sphere world matrices are current before sampling world positions
    rollingGroundSphere.updateMatrixWorld(true);

    // 1. Update & check collectibles
    for (let i = activeCollectibles.length - 1; i >= 0; i--) {
      const c = activeCollectibles[i];
      const spinner = c.mesh.userData.spinner;
      if (spinner) {
        spinner.rotation.y += (c.isBonus ? 3.2 : 2.6) * dt;
        spinner.position.y = Math.sin(elapsed * 4.5 + c.phase) * 0.08;
      }

      c.mesh.getWorldPosition(_tmpPos);

      if (_tmpPos.z > DESPAWN_Z) {
        c.mesh.visible = false;
        activeCollectibles.splice(i, 1);
        pools[c.type].push(c);
        continue;
      }

      if (!c.collected && Math.abs(_tmpPos.z - RUNNER_Z) < 0.78) {
        const dx = Math.abs(_tmpPos.x - runnerCollider.x);
        const runnerMidY = (runnerCollider.minY + runnerCollider.maxY) * 0.5;
        const dy = Math.abs(c.heightOffset - runnerMidY);

        if (dx < c.radius + runnerCollider.halfWidth * 0.6 && dy < 0.88) {
          c.collected = true;
          c.mesh.visible = false;
          activeCollectibles.splice(i, 1);
          pools[c.type].push(c);
          callbacks.onCollect?.(c, _tmpPos.clone());
        }
      }
    }

    // 2. Update & check obstacles
    for (let i = activeObstacles.length - 1; i >= 0; i--) {
      const obs = activeObstacles[i];
      obs.mesh.getWorldPosition(_tmpPos);

      if (_tmpPos.z > DESPAWN_Z) {
        obs.mesh.visible = false;
        activeObstacles.splice(i, 1);
        pools[obs.type].push(obs);
        continue;
      }

      if (!obs.hit && Math.abs(_tmpPos.z - RUNNER_Z) < obs.halfDepth + 0.24) {
        const dx = Math.abs(_tmpPos.x - runnerCollider.x);
        if (dx < obs.halfWidth + runnerCollider.halfWidth - 0.12) {
          // Check vertical interval overlap (handles jumping over hurdles AND diving under arches!)
          const verticalOverlap =
            runnerCollider.maxY > obs.minY + 0.06 && runnerCollider.minY < obs.maxY - 0.06;

          if (verticalOverlap) {
            obs.hit = true;
            callbacks.onHit?.(obs, _tmpPos.clone());
          }
        }
      }
    }
  }

  return {
    spawnWave,
    clearAll,
    update,
    get activeCount() {
      return activeObstacles.length + activeCollectibles.length;
    }
  };
}
