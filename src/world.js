import * as THREE from 'three';

export const WORLD_RADIUS = 26;
export const WORLD_CENTER_Y = -24;
export const WORLD_CENTER_Z = 2;
export const RUNNER_Z = 4.8;
export const LANE_WIDTH = 1.45;
export const LANE_X = [-LANE_WIDTH, 0, LANE_WIDTH];
// Exact spherical polar angles phi matching worldX = WORLD_RADIUS * cos(phi)
export const PATH_ANGLE_VALUES = LANE_X.map((x) => Math.acos(x / WORLD_RADIUS));

const _tmpOut = new THREE.Vector3();
const _tmpRight = new THREE.Vector3();
const _tmpBack = new THREE.Vector3();
const _tmpMat = new THREE.Matrix4();
const _localWorldXAxis = new THREE.Vector3(0, 1, 0); // Under sphere.rotation.z = -PI/2, local +Y maps to world +X

/**
 * Exact sphere surface Y coordinate at world (x, z)
 */
export function getSurfaceY(x, z = RUNNER_Z) {
  const dz = z - WORLD_CENTER_Z;
  const r2 = WORLD_RADIUS * WORLD_RADIUS - x * x - dz * dz;
  return WORLD_CENTER_Y + Math.sqrt(Math.max(1, r2));
}

/**
 * Exact forward pitch (radians) matching the sphere slope at z
 */
export function getSurfacePitch(z = RUNNER_Z) {
  const dz = z - WORLD_CENTER_Z;
  const dy = Math.sqrt(Math.max(1, WORLD_RADIUS * WORLD_RADIUS - dz * dz));
  return Math.atan2(dz, dy);
}

/**
 * Place and orient any Object3D upright on the rolling sphere surface.
 * Local +Y points radially outward from sphere center; local +X aligns with world +X (lanes);
 * local +Z points along +Z (toward camera at crest).
 */
export function placeOnSphere(obj, radius, phi, theta, extraYaw = 0) {
  const sinPhi = Math.sin(phi);
  obj.position.set(
    radius * sinPhi * Math.sin(theta),
    radius * Math.cos(phi),
    radius * sinPhi * Math.cos(theta)
  );

  _tmpOut.copy(obj.position).normalize();
  // Project local (0,1,0) onto tangent plane perpendicular to outward normal
  _tmpRight.copy(_localWorldXAxis).addScaledVector(_tmpOut, -_localWorldXAxis.dot(_tmpOut)).normalize();
  _tmpBack.crossVectors(_tmpRight, _tmpOut).normalize();

  _tmpMat.makeBasis(_tmpRight, _tmpOut, _tmpBack);
  obj.quaternion.setFromRotationMatrix(_tmpMat);
  if (extraYaw !== 0) {
    obj.rotateY(extraYaw);
  }
}

/**
 * Create a low-poly tiered pine tree inspired by Juwal Bose's ThreeJSEndlessRunner3D,
 * modernized for Three.js BufferGeometry with crisp flat shading and subtle snow caps.
 */
export function createPineTree(scale = 1, variant = 0) {
  const tree = new THREE.Group();

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x7c4f2b,
    roughness: 0.92,
    flatShading: true
  });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.62, 6), trunkMat);
  trunk.position.y = 0.31;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const foliageColors = [0x1f8a5b, 0x269b62, 0x1a7450, 0x2ea46b];
  const baseColor = foliageColors[variant % foliageColors.length];
  const leafMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: 0.85,
    flatShading: true
  });

  const tiers = [
    { r: 0.62, h: 0.78, y: 0.88 },
    { r: 0.48, h: 0.72, y: 1.38 },
    { r: 0.32, h: 0.64, y: 1.82 }
  ];

  tiers.forEach((t, idx) => {
    const geom = new THREE.ConeGeometry(t.r, t.h, 7, 1);
    const pos = geom.attributes.position;
    // Slight organic low-poly jitter on base vertices (preserving apex and seam integrity)
    for (let i = 0; i < pos.count; i++) {
      const vy = pos.getY(i);
      if (vy < 0) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const angle = Math.atan2(vz, vx);
        const wobble = 1 + Math.sin(angle * 3 + idx * 1.7 + variant) * 0.09;
        pos.setX(i, vx * wobble);
        pos.setZ(i, vz * wobble);
      }
    }
    geom.computeVertexNormals();

    const cone = new THREE.Mesh(geom, leafMat);
    cone.position.y = t.y;
    cone.rotation.y = idx * 0.45 + variant * 0.3;
    cone.castShadow = true;
    cone.receiveShadow = true;
    tree.add(cone);
  });

  // Crisp snow-dusted tip
  const snowTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.15, 0.28, 7),
    new THREE.MeshStandardMaterial({ color: 0xf4fbff, roughness: 0.72, flatShading: true })
  );
  snowTip.position.y = 2.04;
  snowTip.castShadow = false;
  tree.add(snowTip);

  tree.scale.setScalar(scale);
  return tree;
}

/**
 * Create a low-poly boulder for border scenery
 */
function createBorderRock(scale = 1) {
  const geom = new THREE.DodecahedronGeometry(0.45 * scale, 0);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, pos.getY(i) * 0.72);
  }
  geom.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0x8ea0b2,
    roughness: 0.9,
    flatShading: true
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.y = 0.22 * scale;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Build the curved rolling world sphere with faceted terrain, clear 3-lane alpine path,
 * border forest, sky dome, clouds, ambient snowflakes, and burst particle system.
 */
export function createWorld(scene) {
  // 1. Displaced faceted world sphere with vertex colors marking the 3-lane track
  const widthSegments = 56;
  const heightSegments = 48;
  const sphereGeom = new THREE.SphereGeometry(WORLD_RADIUS, widthSegments, heightSegments);

  // Convert to non-indexed for crisp low-poly flat facets & clean per-vertex coloring
  const posAttr = sphereGeom.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const color = new THREE.Color();

  // Deterministic pseudo-noise based on rounded vertex direction so seams never crack
  const hash3 = (x, y, z) => {
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
    return h - Math.floor(h);
  };

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i); // Remember: local Y maps to world X (lane lateral position)!
    const vz = posAttr.getZ(i);
    const absLane = Math.abs(vy);

    // Subtle quantized direction key keeps seam vertices identical
    const qx = Math.round((vx / WORLD_RADIUS) * 100);
    const qy = Math.round((vy / WORLD_RADIUS) * 100);
    const qz = Math.round((vz / WORLD_RADIUS) * 100);
    const n = hash3(qx, qy, qz);

    // Keep the central 3-lane running path smooth; make outer mountainside bumpier
    const isTrack = absLane < 2.28;
    const bumpAmp = isTrack ? 0.045 : 0.34;
    const radialOffset = (n - 0.5) * bumpAmp;

    const len = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
    const newR = WORLD_RADIUS + radialOffset;
    posAttr.setXYZ(i, (vx / len) * newR, (vy / len) * newR, (vz / len) * newR);

    // Color bands: warm packed alpine trail in the center with subtle lane guides, snowy meadow outside
    if (absLane < 2.15) {
      // Subtle lane divider stripe hint at +/- 0.72
      const nearDivider = Math.abs(absLane - 0.72) < 0.11;
      if (nearDivider) {
        color.setRGB(0.84, 0.91, 0.96);
      } else {
        color.setRGB(0.92 + n * 0.04, 0.95 + n * 0.03, 0.99);
      }
    } else if (absLane < 2.55) {
      // Soft trail border curb
      color.setRGB(0.76 + n * 0.05, 0.87 + n * 0.05, 0.93);
    } else {
      // Snowy alpine hillside with subtle cool-mint/icy facets
      color.setRGB(0.86 + n * 0.09, 0.94 + n * 0.05, 0.98);
    }

    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  sphereGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  sphereGeom.computeVertexNormals();

  const sphereMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true
  });

  const rollingGroundSphere = new THREE.Mesh(sphereGeom, sphereMat);
  rollingGroundSphere.receiveShadow = true;
  rollingGroundSphere.castShadow = false;
  rollingGroundSphere.rotation.z = -Math.PI / 2;
  rollingGroundSphere.position.set(0, WORLD_CENTER_Y, WORLD_CENTER_Z);
  scene.add(rollingGroundSphere);

  // Subtle glowing track edge markers along the sphere circumference so lanes read clearly
  const railGeom = new THREE.TorusGeometry(WORLD_RADIUS + 0.04, 0.045, 6, 96);
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.25,
    roughness: 0.5
  });
  [-2.25, 2.25].forEach((offsetX) => {
    const rEffective = Math.sqrt(WORLD_RADIUS * WORLD_RADIUS - offsetX * offsetX);
    const rail = new THREE.Mesh(railGeom, railMat);
    const scaleRatio = rEffective / WORLD_RADIUS;
    rail.scale.set(scaleRatio, scaleRatio, 1);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = offsetX; // local Y = world X
    rollingGroundSphere.add(rail);
  });

  // 2. Dense border pine forest + occasional rocks flanking both sides of the path
  const borderTreeRings = 44;
  const thetaStep = (Math.PI * 2) / borderTreeRings;
  for (let i = 0; i < borderTreeRings; i++) {
    const theta = i * thetaStep;
    for (const side of [-1, 1]) {
      // Inner forest line
      const innerOffset = side * (2.9 + Math.random() * 1.3);
      const innerPhi = Math.acos(THREE.MathUtils.clamp(innerOffset / WORLD_RADIUS, -0.95, 0.95));
      const tree = createPineTree(0.88 + Math.random() * 0.52, i + (side > 0 ? 1 : 0));
      placeOnSphere(tree, WORLD_RADIUS - 0.12, innerPhi, theta + (Math.random() - 0.5) * 0.06, Math.random() * Math.PI * 2);
      rollingGroundSphere.add(tree);

      // Outer forest backdrop
      if (i % 2 === 0) {
        const outerOffset = side * (4.6 + Math.random() * 2.4);
        const outerPhi = Math.acos(THREE.MathUtils.clamp(outerOffset / WORLD_RADIUS, -0.95, 0.95));
        const farTree = createPineTree(1.15 + Math.random() * 0.65, i + 2);
        placeOnSphere(farTree, WORLD_RADIUS - 0.15, outerPhi, theta + 0.04, Math.random() * Math.PI * 2);
        rollingGroundSphere.add(farTree);
      }

      // Scattered border boulders
      if (i % 4 === 1) {
        const rockOffset = side * (2.6 + Math.random() * 0.7);
        const rockPhi = Math.acos(THREE.MathUtils.clamp(rockOffset / WORLD_RADIUS, -0.95, 0.95));
        const rock = createBorderRock(0.75 + Math.random() * 0.55);
        placeOnSphere(rock, WORLD_RADIUS - 0.08, rockPhi, theta + 0.03, Math.random() * Math.PI * 2);
        rollingGroundSphere.add(rock);
      }
    }
  }

  // 3. Gradient Sky Dome
  const skyGeom = new THREE.SphereGeometry(140, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x3898ec) },
      horizonColor: { value: new THREE.Color(0xdaf2ff) },
      bottomColor: { value: new THREE.Color(0xfff5ec) }
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition).y;
        vec3 col = mix(horizonColor, topColor, pow(max(h, 0.0), 0.65));
        col = mix(col, bottomColor, smoothstep(0.0, -0.25, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const skyDome = new THREE.Mesh(skyGeom, skyMat);
  scene.add(skyDome);

  // 4. Floating low-poly clouds in the sky
  const cloudGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    flatShading: true,
    transparent: true,
    opacity: 0.9
  });
  for (let c = 0; c < 8; c++) {
    const cloud = new THREE.Group();
    const puffs = 3 + (c % 2);
    for (let p = 0; p < puffs; p++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95 - Math.abs(p - 1) * 0.18, 0), cloudMat);
      puff.position.set((p - 1) * 0.95, (p % 2) * 0.25, (Math.random() - 0.5) * 0.35);
      puff.scale.set(1.25, 0.72, 0.9);
      cloud.add(puff);
    }
    cloud.position.set(
      (c - 3.5) * 4.8 + (Math.random() - 0.5) * 2,
      7.2 + Math.random() * 3.8,
      -18 - Math.random() * 14
    );
    cloud.userData.driftSpeed = 0.25 + Math.random() * 0.35;
    cloudGroup.add(cloud);
  }
  scene.add(cloudGroup);

  // 5. Ambient floating alpine snow / wind sparkles
  const snowCount = 130;
  const snowPositions = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 14;
    snowPositions[i * 3 + 1] = 1.6 + Math.random() * 7.5;
    snowPositions[i * 3 + 2] = -12 + Math.random() * 20;
  }
  const snowGeom = new THREE.BufferGeometry();
  snowGeom.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  const snowMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.11,
    transparent: true,
    opacity: 0.72,
    depthWrite: false
  });
  const snowPoints = new THREE.Points(snowGeom, snowMat);
  scene.add(snowPoints);

  // 6. Reusable 3D Burst Particles (for coin pickups & crash explosions)
  const MAX_BURST = 72;
  const burstGeom = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  const burstParticles = [];
  const burstGroup = new THREE.Group();
  for (let i = 0; i < MAX_BURST; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.4,
      roughness: 0.4,
      flatShading: true
    });
    const mesh = new THREE.Mesh(burstGeom, mat);
    mesh.visible = false;
    burstGroup.add(mesh);
    burstParticles.push({
      mesh,
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.5,
      rotSpeed: new THREE.Vector3()
    });
  }
  scene.add(burstGroup);

  let burstCursor = 0;

  function spawnBurst(origin, colorHex = 0xfbbf24, count = 14, speed = 4.2, scale = 1) {
    for (let i = 0; i < count; i++) {
      const p = burstParticles[burstCursor];
      burstCursor = (burstCursor + 1) % MAX_BURST;

      p.mesh.visible = true;
      p.mesh.position.copy(origin);
      p.mesh.scale.setScalar(scale * (0.65 + Math.random() * 0.75));
      p.mesh.material.color.setHex(colorHex);
      p.mesh.material.emissive.setHex(colorHex);
      p.mesh.material.emissiveIntensity = 0.45;

      const theta = Math.random() * Math.PI * 2;
      const up = 0.35 + Math.random() * 0.95;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.vel.set(Math.cos(theta) * spd, up * spd, Math.sin(theta) * spd);
      p.rotSpeed.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
      p.maxLife = 0.38 + Math.random() * 0.32;
      p.life = p.maxLife;
    }
  }

  function updateAtmosphere(dt, worldSpeed) {
    // Drift clouds gently
    for (const cloud of cloudGroup.children) {
      cloud.position.x += cloud.userData.driftSpeed * dt;
      if (cloud.position.x > 22) cloud.position.x = -22;
    }

    // Stream ambient snow past camera for sensation of speed
    const attr = snowGeom.attributes.position;
    const zFlow = (3.5 + worldSpeed * 420) * dt;
    for (let i = 0; i < snowCount; i++) {
      let y = attr.getY(i) - 0.75 * dt;
      let z = attr.getZ(i) + zFlow;
      if (z > 8.5 || y < 1.2) {
        attr.setX(i, (Math.random() - 0.5) * 14);
        y = 4.5 + Math.random() * 4.5;
        z = -12 + Math.random() * 5;
      }
      attr.setY(i, y);
      attr.setZ(i, z);
    }
    attr.needsUpdate = true;

    // Update burst particles
    for (const p of burstParticles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 11.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.rotSpeed.x * dt;
      p.mesh.rotation.y += p.rotSpeed.y * dt;
      p.mesh.rotation.z += p.rotSpeed.z * dt;
      const ratio = p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, ratio));
    }
  }

  return {
    rollingGroundSphere,
    spawnBurst,
    updateAtmosphere
  };
}
