import * as THREE from 'three';
import { LANE_X, RUNNER_Z, WORLD_RADIUS, getSurfacePitch, getSurfaceY } from './world.js';

const MODEL_SCALE = 1.28;
const JUMP_VELOCITY = 8.4;
const GRAVITY = 24.5;
const FAST_DROP_GRAVITY = 56.0;
const ROLL_DURATION = 0.68;

/**
 * 3D Chase / Curved-Sphere Runner Controller using the shared preloaded runner.glb asset.
 */
export function createRunner(scene, asset) {
  const root = new THREE.Group();
  root.position.set(0, getSurfaceY(0, RUNNER_Z), RUNNER_Z);
  scene.add(root);

  const visualPivot = new THREE.Group();
  visualPivot.rotation.order = 'YXZ';
  root.add(visualPivot);

  const model = asset.model;

  // Soft grounded shadow blob directly on the curved planet surface beneath Kachi
  const shadowGeom = new THREE.CircleGeometry(0.46, 20);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x0f2537,
    transparent: true,
    opacity: 0.32,
    depthWrite: false
  });
  const blobShadow = new THREE.Mesh(shadowGeom, shadowMat);
  blobShadow.rotation.x = -Math.PI / 2 + getSurfacePitch(RUNNER_Z);
  scene.add(blobShadow);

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

  const actions = {
    run: runAction,
    jump: jumpAction,
    roll: rollAction,
    fall: fallAction
  };

  let activeState = 'run';
  let activeAction = runAction;

  let laneIndex = 1;
  let currentX = LANE_X[1];
  let jumpHeight = 0;
  let velocityY = 0;
  let isJumping = false;
  let fastDropping = false;
  let rollTimer = 0;
  let isDead = false;
  let bankAngle = 0;
  let runTimeScale = 1.15;

  const basePitch = getSurfacePitch(RUNNER_Z);

  function attachModel() {
    visualPivot.add(model);
    model.position.set(0, 0, 0);
    model.rotation.set(0, Math.PI, 0);
    model.scale.setScalar(MODEL_SCALE);
  }

  function switchAnim(stateName, fadeDuration = 0.12, timeScale = 1.0) {
    const nextAction = actions[stateName];
    if (!nextAction) return;

    if (activeAction === nextAction && stateName === 'run') {
      nextAction.timeScale = timeScale;
      return;
    }

    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveTimeScale(timeScale);
    nextAction.setEffectiveWeight(1);

    if (activeAction && activeAction !== nextAction) {
      nextAction.crossFadeFrom(activeAction, fadeDuration, false);
    }
    nextAction.play();
    activeAction = nextAction;
    activeState = stateName;
  }

  function reset() {
    attachModel();
    laneIndex = 1;
    currentX = LANE_X[1];
    jumpHeight = 0;
    velocityY = 0;
    isJumping = false;
    fastDropping = false;
    rollTimer = 0;
    isDead = false;
    bankAngle = 0;
    runTimeScale = 1.15;

    root.position.set(currentX, getSurfaceY(currentX, RUNNER_Z), RUNNER_Z);
    visualPivot.rotation.set(basePitch, 0, 0);
    visualPivot.position.set(0, 0, 0);

    mixer.stopAllAction();
    activeAction = runAction;
    activeState = 'run';
    runAction.reset();
    runAction.setEffectiveTimeScale(runTimeScale);
    runAction.setEffectiveWeight(1);
    runAction.play();
  }

  function moveLane(delta) {
    if (isDead) return false;
    const target = THREE.MathUtils.clamp(laneIndex + delta, 0, 2);
    if (target === laneIndex) return false;
    laneIndex = target;
    return true;
  }

  function jump() {
    if (isDead) return false;
    if (isJumping && jumpHeight > 0.18) return false;

    isJumping = true;
    fastDropping = false;
    rollTimer = 0;
    velocityY = JUMP_VELOCITY;
    switchAnim('jump', 0.08, 0.85);
    return true;
  }

  function diveRoll() {
    if (isDead) return false;
    if (isJumping) {
      fastDropping = true;
      velocityY = Math.min(velocityY, -9.5);
      rollTimer = ROLL_DURATION;
      switchAnim('roll', 0.08, 1.38);
      return true;
    }
    if (rollTimer > 0.15) return false;
    rollTimer = ROLL_DURATION;
    switchAnim('roll', 0.08, 1.32);
    return true;
  }

  function triggerCrash() {
    if (isDead) return;
    isDead = true;
    rollTimer = 0;
    fastDropping = false;
    switchAnim('fall', 0.1, 1.5);
  }

  function update(dt, speedFactor = 1, isPlaying = true) {
    if (!isDead && activeState === 'run') {
      runTimeScale = isPlaying ? 1.15 + (speedFactor - 1) * 0.72 : 0.85;
      runAction.setEffectiveTimeScale(runTimeScale);
    }
    mixer.update(dt);

    const targetX = LANE_X[laneIndex];
    const prevX = currentX;
    if (!isDead) {
      const lerpAlpha = 1 - Math.exp(-15 * dt);
      currentX = THREE.MathUtils.lerp(currentX, targetX, lerpAlpha);
    }

    if (isJumping) {
      const g = fastDropping ? FAST_DROP_GRAVITY : GRAVITY;
      jumpHeight += velocityY * dt;
      velocityY -= g * dt;

      if (jumpHeight <= 0) {
        jumpHeight = 0;
        velocityY = 0;
        isJumping = false;
        fastDropping = false;
        if (!isDead && rollTimer <= 0) {
          switchAnim('run', 0.1, runTimeScale);
        }
      }
    }

    if (rollTimer > 0 && !isDead) {
      rollTimer -= dt;
      if (rollTimer <= 0 && !isJumping) {
        rollTimer = 0;
        switchAnim('run', 0.14, runTimeScale);
      }
    }

    const surfaceY = getSurfaceY(currentX, RUNNER_Z);
    root.position.set(currentX, surfaceY + jumpHeight, RUNNER_Z);

    const lateralSpeed = (currentX - prevX) / Math.max(dt, 0.001);
    const targetBank = isDead ? 0 : THREE.MathUtils.clamp(-lateralSpeed * 0.036, -0.32, 0.32);
    bankAngle = THREE.MathUtils.lerp(bankAngle, targetBank, 1 - Math.exp(-14 * dt));

    const curveRoll = -currentX / WORLD_RADIUS;
    visualPivot.rotation.z = bankAngle + curveRoll;
    visualPivot.rotation.x = isDead ? basePitch * 0.35 : basePitch + (isJumping ? -velocityY * 0.015 : 0);
    visualPivot.rotation.y = isDead ? 0 : THREE.MathUtils.clamp(-lateralSpeed * 0.025, -0.22, 0.22);

    blobShadow.position.set(currentX, surfaceY + 0.03, RUNNER_Z);
    const shadowScale = THREE.MathUtils.clamp(1 - jumpHeight * 0.28, 0.42, 1.05);
    blobShadow.scale.setScalar(shadowScale);
    blobShadow.material.opacity = isDead ? 0.2 : 0.34 * shadowScale;
  }

  function getCollider() {
    const isRolling = rollTimer > 0 && !isJumping;
    return {
      x: currentX,
      z: RUNNER_Z,
      minY: jumpHeight,
      maxY: jumpHeight + (isRolling ? 0.62 : 1.15),
      halfWidth: 0.34,
      isRolling,
      isJumping
    };
  }

  return {
    root,
    model,
    animations: asset.rawNames,
    attachModel,
    reset,
    moveLane,
    jump,
    diveRoll,
    triggerCrash,
    update,
    getCollider,
    get laneIndex() {
      return laneIndex;
    },
    get state() {
      return activeState;
    },
    get worldPosition() {
      return root.position;
    }
  };
}
