import * as THREE from 'three';
import logoUrl from './assets/pcworth-logo.png';

const NAVY = 0x0d3049;
const RED = 0xd01519;

const LOGO_ASPECT = 1275 / 337;
// The laptop emblem occupies the left part of the logo image
const EMBLEM_U = 362 / 1275;
const EMBLEM_ASPECT = 362 / 337;

const std = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...opts });

function addBox(parent, mat, w, h, d, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// ---------------------------------------------------------------------------
// Logo
// ---------------------------------------------------------------------------
function createLogoMaterials() {
  const make = () => {
    const tex = new THREE.TextureLoader().load(logoUrl);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  };
  const emblemTex = make();
  emblemTex.repeat.set(EMBLEM_U, 1);

  // Unlit and un-tonemapped so the brand colours stay exact
  const opts = { transparent: true, toneMapped: false, fog: false, depthWrite: false };
  return {
    full: new THREE.MeshBasicMaterial({ map: make(), ...opts }),
    emblem: new THREE.MeshBasicMaterial({ map: emblemTex, ...opts }),
    panel: new THREE.MeshBasicMaterial({ color: NAVY, toneMapped: false, fog: false }),
    frame: std(RED, { emissive: RED, emissiveIntensity: 0.35, roughness: 0.5 })
  };
}

/** Navy sign board with a red frame; its front face carries the logo. */
function createSign(logo, kind, height) {
  const aspect = kind === 'full' ? LOGO_ASPECT : EMBLEM_ASPECT;
  const w = height * aspect;
  const sign = new THREE.Group();
  addBox(sign, logo.frame, w + 0.62, height + 0.46, 0.2, 0, 0, 0);
  addBox(sign, logo.panel, w + 0.42, height + 0.26, 0.2, 0, 0, 0.06);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, height), logo[kind]);
  face.position.z = 0.22;
  sign.add(face);
  return sign;
}

// ---------------------------------------------------------------------------
// Buildings
// ---------------------------------------------------------------------------
function createWindowTexture(wall, glass, lit) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = wall;
  g.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 4; x++) {
      g.fillStyle = (x * 7 + y * 5) % 6 === 0 ? lit : glass;
      g.fillRect(x * 32 + 6, y * 32 + 7, 20, 19);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** PC Worth flagship store: front face at local z = 0, street level at y = 0. */
function createStore(logo, mats) {
  const g = new THREE.Group();
  addBox(g, mats.wall, 17, 7.6, 4, 0, 2.8, -2);
  addBox(g, mats.red, 17.3, 0.3, 4.3, 0, 6.75, -2);
  addBox(g, mats.red, 17.1, 0.18, 0.3, 0, 3.2, 0.1);

  // Glazed shopfront with display shelves
  for (const x of [-6.4, -3.2, 3.2, 6.4]) {
    addBox(g, mats.trim, 2.9, 2.6, 0.12, x, 1.5, 0.02);
    addBox(g, mats.glass, 2.66, 2.36, 0.12, x, 1.5, 0.06);
    // Desktop towers and monitors on show
    addBox(g, mats.trim, 0.42, 0.95, 0.1, x - 0.75, 0.85, 0.12);
    addBox(g, mats.glow, 0.07, 0.75, 0.1, x - 0.68, 0.85, 0.15);
    addBox(g, mats.trim, 1.15, 0.72, 0.1, x + 0.35, 1.1, 0.12);
    addBox(g, mats.screen, 1.02, 0.59, 0.1, x + 0.35, 1.1, 0.14);
    addBox(g, mats.trim, 0.12, 0.4, 0.1, x + 0.35, 0.55, 0.12);
  }

  // Entrance
  addBox(g, mats.red, 2.6, 2.9, 0.2, 0, 1.45, 0.04);
  for (const x of [-0.56, 0.56]) addBox(g, mats.glass, 1.04, 2.5, 0.2, x, 1.25, 0.1);

  const sign = createSign(logo, 'full', 2.6);
  sign.position.set(0, 5.0, 0.16);
  g.add(sign);
  return g;
}

/** Lower neighbouring block with the laptop emblem on its roof. */
function createAnnex(logo, mats) {
  const g = new THREE.Group();
  addBox(g, mats.windows, 6.4, 4.8, 4, 0, 1.4, -2);
  addBox(g, mats.red, 6.6, 0.2, 4.2, 0, 3.85, -2);
  for (const x of [-0.9, 0.9]) addBox(g, mats.trim, 0.12, 0.6, 0.12, x, 4.1, -0.5);
  const sign = createSign(logo, 'emblem', 2.1);
  sign.position.set(0, 5.45, -0.4);
  g.add(sign);
  return g;
}

/**
 * PC Worth city scenery. Returns parallax layers in the shape mode2d scrolls:
 * { items, factor, minX, span }.
 */
export function createPCWorthScenery(scene) {
  const logo = createLogoMaterials();
  const layers = [];
  const addLayer = (count, spacing, factor, minX, factory) => {
    const items = [];
    for (let i = 0; i < count; i++) {
      const item = factory(i);
      item.position.x = minX + (i + 0.5) * spacing;
      scene.add(item);
      items.push(item);
    }
    layers.push({ items, factor, minX, span: count * spacing });
  };

  const mats = {
    wall: std(0xe6ebf0),
    trim: std(0x16232f),
    red: std(RED, { roughness: 0.6 }),
    glass: std(0x1f5673, { roughness: 0.25, metalness: 0.2 }),
    screen: std(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.6 }),
    glow: std(0xff4d4d, { emissive: 0xff2020, emissiveIntensity: 1 }),
    windows: std(0xffffff, { map: createWindowTexture('#34495c', '#7fa6bf', '#ffe2a0') })
  };

  // Street between the running track and the buildings
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(240, 60), std(0x9aa8b5, { roughness: 0.95 }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, -0.3, -31.6);
  plaza.receiveShadow = true;
  scene.add(plaza);

  // Near: store + annex pairs
  addLayer(3, 26, 0.6, -28, () => {
    const pair = new THREE.Group();
    const store = createStore(logo, mats);
    store.position.x = -4;
    const annex = createAnnex(logo, mats);
    annex.position.x = 9;
    pair.add(store, annex);
    pair.position.set(0, -0.3, -4.6);
    return pair;
  });

  // Street lamps
  addLayer(6, 9, 0.8, -22, () => {
    const lamp = new THREE.Group();
    addBox(lamp, mats.trim, 0.1, 3.4, 0.1, 0, 1.4, 0);
    addBox(lamp, mats.trim, 0.8, 0.08, 0.1, 0.35, 3.1, 0);
    addBox(lamp, mats.screen, 0.4, 0.08, 0.16, 0.55, 3.03, 0);
    lamp.position.z = -2.5;
    return lamp;
  });

  // Mid and far skyline
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const skyline = (count, spacing, factor, minX, z, baseH, textures) => {
    const towerMats = textures.map((map) => std(0xffffff, { map }));
    addLayer(count, spacing, factor, minX, (i) => {
      const tower = new THREE.Mesh(unitBox, towerMats[i % towerMats.length]);
      const h = baseH * (0.72 + ((i * 37) % 10) * 0.055);
      tower.scale.set(spacing * (0.7 + (i % 3) * 0.1), h, 5);
      tower.position.set(0, h / 2 - 1, z - (i % 2) * 3);
      return tower;
    });
  };
  skyline(14, 5.6, 0.34, -34, -15, 13, [
    createWindowTexture('#5f7f99', '#a9cbe0', '#ffe9b8'),
    createWindowTexture('#48657f', '#8fb5cf', '#ffe9b8'),
    createWindowTexture('#8a5a62', '#d8b3b0', '#ffe9b8')
  ]);
  skyline(14, 8, 0.12, -50, -32, 24, [
    createWindowTexture('#8fb2cb', '#b9d6e8', '#e6eef2'),
    createWindowTexture('#7fa3be', '#adcde2', '#e6eef2')
  ]);

  return layers;
}

// ---------------------------------------------------------------------------
// PC component pickups
// ---------------------------------------------------------------------------
export const PC_PARTS = ['GPU', 'CPU', 'RAM', 'MOTHERBOARD'];

function createCpuLabelTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#d8dee6';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#0d3049';
  g.font = 'bold 50px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('CPU', 64, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPartMaterials() {
  return {
    black: std(0x1b2430, { roughness: 0.5 }),
    grey: std(0x64748b, { roughness: 0.4, metalness: 0.4 }),
    silver: std(0xd8dee6, { roughness: 0.3, metalness: 0.35 }),
    gold: std(0xfbbf24, { emissive: 0xb45309, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.5 }),
    red: std(RED, { emissive: RED, emissiveIntensity: 0.4, roughness: 0.4 }),
    green: std(0x16a34a, { emissive: 0x166534, emissiveIntensity: 0.5, roughness: 0.6 }),
    board: std(0x1d5f8a, { emissive: 0x0d3049, emissiveIntensity: 0.6, roughness: 0.6 }),
    cyan: std(0x67e8f9, { emissive: 0x06b6d4, emissiveIntensity: 0.9 }),
    cpuLabel: std(0xffffff, { map: createCpuLabelTexture() }),
    ring: new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.85 })
  };
}
let partMats = null;

const PART_BUILDERS = {
  GPU(g, m) {
    addBox(g, m.black, 1.3, 0.62, 0.22, 0, 0, 0);
    addBox(g, m.red, 1.3, 0.07, 0.24, 0, 0.3, 0);
    addBox(g, m.silver, 0.05, 0.78, 0.3, -0.67, -0.03, 0);
    addBox(g, m.gold, 0.6, 0.09, 0.05, -0.15, -0.35, 0);
    for (const x of [-0.32, 0.32]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 6, 20), m.cyan);
      rim.position.set(x, -0.02, 0.12);
      g.add(rim);
      for (let b = 0; b < 3; b++) {
        addBox(g, m.grey, 0.42, 0.08, 0.03, x, -0.02, 0.125).rotation.z = (b * Math.PI) / 3;
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12), m.red);
      hub.rotation.x = Math.PI / 2;
      hub.position.set(x, -0.02, 0.14);
      g.add(hub);
    }
  },
  CPU(g, m) {
    addBox(g, m.green, 0.9, 0.9, 0.08, 0, 0, 0);
    addBox(g, m.silver, 0.64, 0.64, 0.1, 0, 0, 0.05);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), m.cpuLabel);
    label.position.z = 0.102;
    g.add(label);
    // Gold contacts around the edge
    for (let i = 0; i < 6; i++) {
      const o = -0.35 + i * 0.14;
      for (const s of [-0.4, 0.4]) {
        addBox(g, m.gold, 0.07, 0.07, 0.1, o, s, 0);
        addBox(g, m.gold, 0.07, 0.07, 0.1, s, o, 0);
      }
    }
  },
  RAM(g, m) {
    addBox(g, m.green, 1.4, 0.46, 0.06, 0, 0, 0);
    addBox(g, m.cyan, 1.4, 0.07, 0.1, 0, 0.25, 0);
    for (let i = 0; i < 6; i++) addBox(g, m.black, 0.16, 0.25, 0.12, -0.56 + i * 0.224, 0.04, 0);
    for (let i = 0; i < 12; i++) {
      if (i !== 5) addBox(g, m.gold, 0.07, 0.1, 0.08, -0.605 + i * 0.11, -0.2, 0);
    }
  },
  MOTHERBOARD(g, m) {
    addBox(g, m.board, 1.05, 1.15, 0.06, 0, 0, 0);
    addBox(g, m.silver, 0.36, 0.36, 0.08, -0.1, 0.25, 0.04);
    addBox(g, m.gold, 0.22, 0.22, 0.1, -0.1, 0.25, 0.04);
    for (const x of [0.25, 0.37]) addBox(g, m.black, 0.06, 0.56, 0.12, x, 0.24, 0.05);
    addBox(g, m.grey, 0.16, 0.5, 0.18, -0.42, 0.28, 0.06);
    addBox(g, m.red, 0.75, 0.07, 0.12, -0.1, -0.14, 0.05);
    addBox(g, m.black, 0.75, 0.07, 0.12, -0.1, -0.4, 0.05);
    addBox(g, m.grey, 0.24, 0.24, 0.12, 0.34, -0.27, 0.05);
  }
};

/** Bonus pickup shaped like a PC component, framed by a glowing ring. */
export function createPCPart(kind) {
  partMats ??= createPartMaterials();
  const group = new THREE.Group();
  const spinner = new THREE.Group();
  PART_BUILDERS[kind](spinner, partMats);
  spinner.rotation.x = 0.12;
  group.add(spinner);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.025, 6, 32), partMats.ring);
  ring.position.z = -0.35;
  group.add(ring);

  group.userData.spinner = spinner;
  return group;
}
