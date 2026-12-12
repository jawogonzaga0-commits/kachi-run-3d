import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import runnerModelUrl from '../runner.glb?url';

/**
 * Strip horizontal root motion (X/Z translation drift) from Hips position tracks
 * so animations play cleanly in-place without sliding away or snapping on loop.
 */
export function stripHorizontalRootMotion(clip, { keepSwayX = true, restX = 0.002, restZ = 0.053 } = {}) {
  const cloned = clip.clone();
  for (const track of cloned.tracks) {
    const lower = track.name.toLowerCase();
    if (lower.includes('hips') && lower.endsWith('.position')) {
      const vals = track.values;
      const count = vals.length / 3;
      if (count <= 0) continue;

      let sumX = 0;
      for (let i = 0; i < count; i++) sumX += vals[i * 3];
      const avgX = sumX / count;

      for (let i = 0; i < count; i++) {
        vals[i * 3] = keepSwayX ? restX + (vals[i * 3] - avgX) * 0.5 : restX;
        // Preserve vertical Y bobbing/crouch (vals[i * 3 + 1]), lock forward Z to restZ
        vals[i * 3 + 2] = restZ;
      }
    }
  }
  return cloned;
}

/**
 * Load runner.glb once and prepare all 4 cleaned AnimationClips ready for any view mode.
 */
export async function loadRunnerAsset() {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(runnerModelUrl);

  const model = gltf.scene;
  model.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = false;
      if (child.material) {
        child.material.roughness = Math.min(child.material.roughness ?? 0.85, 0.82);
        child.material.envMapIntensity = 0.85;
      }
    }
  });

  const findClip = (pattern) =>
    gltf.animations.find((c) => c.name.toLowerCase().includes(pattern)) || gltf.animations[0];

  const rawRun = findClip('run');
  const rawJump = gltf.animations.find((c) => c.name.toLowerCase().startsWith('jump.')) || findClip('jump');
  const rawJumpDown = findClip('jump_down');
  const rawFall = findClip('fall');

  const runClip = stripHorizontalRootMotion(rawRun, { keepSwayX: true });

  const cleanJumpFull = stripHorizontalRootMotion(rawJump, { keepSwayX: false });
  const jumpClip =
    rawJump.duration > 1.1
      ? THREE.AnimationUtils.subclip(cleanJumpFull, 'jump_hop', 12, 26, 24)
      : cleanJumpFull;

  // Frames 52..73 start right at standing height (Y=0.302), tuck to Y=0.131, recover to Y=0.317
  const cleanRollFull = stripHorizontalRootMotion(rawJumpDown, { keepSwayX: false });
  const rollClip =
    rawJumpDown.duration > 3.1
      ? THREE.AnimationUtils.subclip(cleanRollFull, 'dive_roll', 52, 73, 24)
      : cleanRollFull;

  const fallClip =
    rawFall.duration > 2.0
      ? THREE.AnimationUtils.subclip(rawFall, 'crash_fall', 15, 72, 24)
      : rawFall.clone();

  return {
    model,
    rawNames: gltf.animations.map((a) => a.name),
    clips: {
      run: runClip,
      jump: jumpClip,
      roll: rollClip,
      fall: fallClip
    }
  };
}
