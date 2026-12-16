import * as THREE from 'three';
import './style.css';
import { createSoundEngine } from './audio.js';
import { createMode2D } from './mode2d.js';
import { createObstacleManager } from './obstacles.js';
import { createRunner } from './runner.js';
import { loadRunnerAsset } from './runnerAsset.js';
import { RUNNER_Z, WORLD_RADIUS, createWorld } from './world.js';
import {
  fetchRecentRuns,
  fetchTopScores,
  getClientId,
  getSavedPlayerName,
  isLeaderboardEnabled,
  sanitizePlayerName,
  savePlayerName,
  submitRunScore
} from './leaderboard.js';

const BEST_KEY_2D = 'kachi_run_2d_best_score';
const BEST_KEY_3D = 'kachi_run_3d_best_score';

// 3D Sphere Mode speed parameters
const BASE_ANGULAR_SPEED = 0.42;
const MAX_ANGULAR_SPEED = 0.80;
const SPEED_RAMP_PER_SEC = 0.0052;
const MENU_IDLE_SPEED = 0.16;

// DOM Elements
const container = document.getElementById('game-container');
const popupLayer = document.getElementById('popup-layer');
const hud = document.getElementById('hud');
const hudScore = document.getElementById('hud-score');
const hudPoints = document.getElementById('hud-points');
const hudCombo = document.getElementById('hud-combo');
const hudBest = document.getElementById('hud-best');
const hudDistance = document.getElementById('hud-distance');

const loadingOverlay = document.getElementById('loading-overlay');
const loadingStatus = document.getElementById('loading-status');
const startOverlay = document.getElementById('start-overlay');
const startEyebrow = document.getElementById('start-eyebrow');
const startSubtitle = document.getElementById('start-subtitle');
const startBestRow = document.getElementById('start-best-row');
const startBestValue = document.getElementById('start-best-value');
const controls2d = document.getElementById('controls-2d');
const controls3d = document.getElementById('controls-3d');
const modeBtn2d = document.getElementById('mode-btn-2d');
const modeBtn3d = document.getElementById('mode-btn-3d');
const btnHudMode = document.getElementById('btn-hud-mode');
const btnSwitchGameover = document.getElementById('btn-switch-gameover');
const gameoverEyebrow = document.getElementById('gameover-eyebrow');

const pauseOverlay = document.getElementById('pause-overlay');
const gameoverOverlay = document.getElementById('gameover-overlay');
const finalScoreEl = document.getElementById('final-score');
const finalPointsEl = document.getElementById('final-points');
const finalDistanceEl = document.getElementById('final-distance');
const finalBestEl = document.getElementById('final-best');
const newBestTag = document.getElementById('new-best-tag');

const btnStart = document.getElementById('btn-start');
const btnPause = document.getElementById('btn-pause');
const btnResume = document.getElementById('btn-resume');
const btnRestartPause = document.getElementById('btn-restart-pause');
const btnRestart = document.getElementById('btn-restart');
const btnSound = document.getElementById('btn-sound');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');

// Leaderboard UI Elements
const startLbSection = document.getElementById('start-lb-section');
const startPlayerNameInput = document.getElementById('start-player-name');
const btnOpenLbStart = document.getElementById('btn-open-lb-start');
const startLbList = document.getElementById('start-lb-list');

const gameoverLbPanel = document.getElementById('gameover-lb-panel');
const gameoverSubmitForm = document.getElementById('gameover-submit-form');
const gameoverPlayerNameInput = document.getElementById('gameover-player-name');
const btnSubmitScore = document.getElementById('btn-submit-score');
const gameoverLbStatus = document.getElementById('gameover-lb-status');
const btnOpenLbGameover = document.getElementById('btn-open-lb-gameover');
const gameoverLbList = document.getElementById('gameover-lb-list');

const leaderboardOverlay = document.getElementById('leaderboard-overlay');
const btnCloseLb = document.getElementById('btn-close-lb');
const btnBackLb = document.getElementById('btn-back-lb');
const btnRefreshLb = document.getElementById('btn-refresh-lb');
const lbMode2dBtn = document.getElementById('lb-mode-2d');
const lbMode3dBtn = document.getElementById('lb-mode-3d');
const lbScopeGlobalBtn = document.getElementById('lb-scope-global');
const lbScopeMineBtn = document.getElementById('lb-scope-mine');
const lbModalList = document.getElementById('lb-modal-list');

const sound = createSoundEngine();

// Shared WebGL Renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

// --- 3D SPHERE MODE SCENE ---
const scene3D = new THREE.Scene();
scene3D.fog = new THREE.FogExp2(0xd8f1ff, 0.052);

const camera3D = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 220);
const baseCamPos3D = new THREE.Vector3(0, 4.15, 8.2);
const baseCamLook3D = new THREE.Vector3(0, 2.35, -3.5);
camera3D.position.copy(baseCamPos3D);
camera3D.lookAt(baseCamLook3D);

scene3D.add(new THREE.HemisphereLight(0xf0f9ff, 0x64748b, 1.15));
const sunLight3D = new THREE.DirectionalLight(0xfff4e0, 1.75);
sunLight3D.position.set(11, 16, 7);
sunLight3D.castShadow = true;
sunLight3D.shadow.mapSize.set(2048, 2048);
sunLight3D.shadow.camera.near = 1;
sunLight3D.shadow.camera.far = 45;
sunLight3D.shadow.camera.left = -10;
sunLight3D.shadow.camera.right = 10;
sunLight3D.shadow.camera.top = 12;
sunLight3D.shadow.camera.bottom = -10;
sunLight3D.shadow.bias = -0.0005;
scene3D.add(sunLight3D);

const rimLight3D = new THREE.DirectionalLight(0x7dd3fc, 0.55);
rimLight3D.position.set(-7, 6, -8);
scene3D.add(rimLight3D);

const world3D = createWorld(scene3D);
const obstacles3D = createObstacleManager(world3D.rollingGroundSphere);

// Mode instances (initialized after runner.glb loads)
let runner3D = null;
let mode2D = null;

// Default directly to the requested 2D side-view with 3D theme!
let viewMode = '2d'; // '2d' | '3d'
let gameState = 'loading'; // 'loading' | 'menu' | 'playing' | 'paused' | 'gameover'

let angularSpeed = BASE_ANGULAR_SPEED;
let distanceMeters = 0;
let bonusPoints = 0;
let totalScore = 0;
let comboCount = 0;
let comboTimer = 0;
let rotSinceLastWave = 0;
let shakeIntensity3D = 0;
let gameOverDelay = 0;
let gameOverShown = false;

// Leaderboard state
const clientId = getClientId();
let leaderboardOpen = false;
let lbModalMode = '2d';
let lbModalScope = 'global'; // 'global' | 'mine'
let startLbReqId = 0;
let gameoverLbReqId = 0;
let modalLbReqId = 0;
let runSubmitToken = 0;
let lastRunSummary = null;
let lastSubmittedEntryId = null;
let isSubmittingScore = false;

const bestScores = {
  '2d': Number(localStorage.getItem(BEST_KEY_2D) || 0),
  '3d': Number(localStorage.getItem(BEST_KEY_3D) || 0)
};

const _projVec = new THREE.Vector3();

function getActiveSceneAndCamera() {
  if (viewMode === '2d' && mode2D) {
    return { scene: mode2D.scene, camera: mode2D.camera };
  }
  return { scene: scene3D, camera: camera3D };
}

function updateModeUI() {
  const is2D = viewMode === '2d';
  modeBtn2d.classList.toggle('active', is2D);
  modeBtn2d.setAttribute('aria-selected', String(is2D));
  modeBtn3d.classList.toggle('active', !is2D);
  modeBtn3d.setAttribute('aria-selected', String(!is2D));

  controls2d.classList.toggle('hidden', !is2D);
  controls3d.classList.toggle('hidden', is2D);

  startEyebrow.textContent = is2D
    ? '2D SIDE VIEW • PC WORTH CITY'
    : '3D CURVED WORLD • ENDLESS RUNNER';
  startSubtitle.textContent = is2D
    ? 'Sprint past the PC Worth store! Double-jump onto sky bridges, dive under beams, and grab GPUs, CPUs, RAM and motherboards for bonus points.'
    : 'Dodge pines, leap over hurdles, dive under gates, and grab GPUs, CPUs, RAM and motherboards across the rolling 3D mountain!';

  btnHudMode.textContent = is2D ? '2.5D SIDE' : '3D SPHERE';
  gameoverEyebrow.textContent = is2D
    ? 'RUN COMPLETE • 2.5D SIDE VIEW'
    : 'RUN COMPLETE • 3D SPHERE VIEW';
  btnSwitchGameover.textContent = is2D ? 'TRY 3D VIEW' : 'TRY 2.5D VIEW';

  updateBestDisplays();
  if (gameState === 'menu') {
    refreshStartLeaderboard();
  }
}

function formatRelativeTime(iso) {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function renderLeaderboardRows(containerEl, rows, { scope = 'global', highlightEntryId = null, emptyMessage = 'No runs posted yet — be #1!' } = {}) {
  containerEl.replaceChildren();
  if (!rows || rows.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'lb-empty';
    empty.textContent = emptyMessage;
    containerEl.appendChild(empty);
    return;
  }

  rows.forEach((row, idx) => {
    const el = document.createElement('div');
    const isMine = Boolean(clientId && row.client_id && row.client_id === clientId);
    const isFresh = Boolean(highlightEntryId && row.id === highlightEntryId);
    el.className = `lb-row${isMine ? ' is-mine' : ''}${isFresh ? ' is-fresh' : ''}`;

    const rankEl = document.createElement('span');
    if (scope === 'global') {
      const rankNum = idx + 1;
      rankEl.className = `lb-rank${rankNum <= 3 ? ` rank-${rankNum}` : ''}`;
      rankEl.textContent = `#${rankNum}`;
    } else {
      rankEl.className = 'lb-rank';
      rankEl.textContent = formatRelativeTime(row.created_at);
    }

    const nameWrap = document.createElement('div');
    nameWrap.className = 'lb-name-wrap';

    const nameEl = document.createElement('span');
    nameEl.className = 'lb-name';
    nameEl.textContent = row.player_name;
    nameWrap.appendChild(nameEl);

    if (isMine && scope === 'global') {
      const chip = document.createElement('span');
      chip.className = 'lb-you-chip';
      chip.textContent = 'YOU';
      nameWrap.appendChild(chip);
    }

    const metaEl = document.createElement('span');
    metaEl.className = 'lb-meta';
    metaEl.textContent = `${Number(row.distance_m || 0).toLocaleString()}m`;

    const scoreEl = document.createElement('span');
    scoreEl.className = 'lb-score';
    scoreEl.textContent = Number(row.score || 0).toLocaleString();

    el.append(rankEl, nameWrap, metaEl, scoreEl);
    containerEl.appendChild(el);
  });
}

function setGameOverStatus(message, { variant = 'ok', retryName = null } = {}) {
  gameoverLbStatus.replaceChildren();
  gameoverLbStatus.className = `lb-status${variant === 'error' ? ' error' : variant === 'pending' ? ' pending' : ''}`;

  const span = document.createElement('span');
  span.textContent = message;
  gameoverLbStatus.appendChild(span);

  if (retryName) {
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'lb-retry-btn';
    retryBtn.textContent = 'Retry';
    retryBtn.addEventListener('click', () => submitLastRun(retryName));
    gameoverLbStatus.appendChild(retryBtn);
  }
  gameoverLbStatus.classList.remove('hidden');
}

async function refreshStartLeaderboard() {
  if (!isLeaderboardEnabled()) return;
  const reqId = ++startLbReqId;
  const mode = viewMode;
  const { rows, error } = await fetchTopScores(mode, 3);
  if (reqId !== startLbReqId) return;
  if (error) {
    renderLeaderboardRows(startLbList, [], { emptyMessage: 'Unable to reach leaderboard right now.' });
    return;
  }
  renderLeaderboardRows(startLbList, rows, {
    scope: 'global',
    emptyMessage: `No ${mode === '2d' ? '2.5D' : '3D'} runs yet — be #1!`
  });
}

async function refreshGameOverLeaderboard(mode = viewMode, highlightId = lastSubmittedEntryId) {
  if (!isLeaderboardEnabled()) return;
  const reqId = ++gameoverLbReqId;
  const { rows, error } = await fetchTopScores(mode, 5);
  if (reqId !== gameoverLbReqId) return;
  if (error) {
    renderLeaderboardRows(gameoverLbList, [], { emptyMessage: 'Unable to load scores.' });
    return;
  }
  renderLeaderboardRows(gameoverLbList, rows, {
    scope: 'global',
    highlightEntryId: highlightId,
    emptyMessage: `No ${mode === '2d' ? '2.5D' : '3D'} runs yet — post yours!`
  });
}

async function submitLastRun(rawName) {
  if (!isLeaderboardEnabled() || !lastRunSummary || isSubmittingScore) return;
  const cleanName = sanitizePlayerName(rawName);
  if (!cleanName) {
    gameoverSubmitForm.classList.remove('hidden');
    setGameOverStatus('Enter a runner name (1–20 characters) to post your score.', { variant: 'error' });
    gameoverPlayerNameInput.focus();
    return;
  }

  const token = runSubmitToken;
  const run = { ...lastRunSummary };
  isSubmittingScore = true;
  btnSubmitScore.disabled = true;
  gameoverSubmitForm.classList.add('hidden');
  setGameOverStatus('Saving run to Global Leaderboard...', { variant: 'pending' });

  savePlayerName(cleanName);
  startPlayerNameInput.value = cleanName;
  gameoverPlayerNameInput.value = cleanName;

  const { entry, rank, error } = await submitRunScore({
    playerName: cleanName,
    mode: run.mode,
    score: run.score,
    points: run.points,
    distanceMeters: run.distanceMeters
  });

  if (token !== runSubmitToken) {
    isSubmittingScore = false;
    btnSubmitScore.disabled = false;
    return;
  }

  isSubmittingScore = false;
  btnSubmitScore.disabled = false;

  if (error || !entry) {
    setGameOverStatus(`Could not save score: ${error || 'Network error'}`, {
      variant: 'error',
      retryName: cleanName
    });
    return;
  }

  lastSubmittedEntryId = entry.id;
  const rankText = typeof rank === 'number' ? ` · Global Rank #${rank}` : '';
  setGameOverStatus(`Saved as ${entry.player_name}${rankText}`, { variant: 'ok' });
  refreshGameOverLeaderboard(run.mode, entry.id);
  refreshStartLeaderboard();
}

function updateLeaderboardModalTabs() {
  const is2D = lbModalMode === '2d';
  lbMode2dBtn.classList.toggle('active', is2D);
  lbMode2dBtn.setAttribute('aria-selected', String(is2D));
  lbMode3dBtn.classList.toggle('active', !is2D);
  lbMode3dBtn.setAttribute('aria-selected', String(!is2D));

  const isGlobal = lbModalScope === 'global';
  lbScopeGlobalBtn.classList.toggle('active', isGlobal);
  lbScopeGlobalBtn.setAttribute('aria-selected', String(isGlobal));
  lbScopeMineBtn.classList.toggle('active', !isGlobal);
  lbScopeMineBtn.setAttribute('aria-selected', String(!isGlobal));
}

async function refreshLeaderboardModal() {
  if (!isLeaderboardEnabled()) return;
  const reqId = ++modalLbReqId;
  lbModalList.replaceChildren();
  const loading = document.createElement('div');
  loading.className = 'lb-empty';
  loading.textContent = 'Loading rankings...';
  lbModalList.appendChild(loading);

  const mode = lbModalMode;
  const scope = lbModalScope;
  const result =
    scope === 'global' ? await fetchTopScores(mode, 10) : await fetchRecentRuns(mode, 10);

  if (reqId !== modalLbReqId) return;
  if (result.error) {
    renderLeaderboardRows(lbModalList, [], { emptyMessage: `Error: ${result.error}` });
    return;
  }

  renderLeaderboardRows(lbModalList, result.rows, {
    scope,
    highlightEntryId: lastSubmittedEntryId,
    emptyMessage:
      scope === 'global'
        ? `No ${mode === '2d' ? '2.5D' : '3D'} scores recorded yet — claim #1!`
        : `You haven't posted any ${mode === '2d' ? '2.5D' : '3D'} runs from this device yet.`
  });
}

function openLeaderboardModal(mode = viewMode, scope = 'global') {
  if (!isLeaderboardEnabled()) return;
  lbModalMode = mode;
  lbModalScope = scope;
  leaderboardOpen = true;
  startOverlay.classList.add('hidden');
  gameoverOverlay.classList.add('hidden');
  leaderboardOverlay.classList.remove('hidden');
  updateLeaderboardModalTabs();
  refreshLeaderboardModal();
}

function closeLeaderboardModal() {
  if (!leaderboardOpen) return;
  leaderboardOpen = false;
  leaderboardOverlay.classList.add('hidden');
  if (gameState === 'menu') {
    startOverlay.classList.remove('hidden');
  } else if (gameState === 'gameover' && gameOverShown) {
    gameoverOverlay.classList.remove('hidden');
  }
}

function updateBestDisplays() {
  const best = bestScores[viewMode];
  hudBest.textContent = best.toLocaleString();
  if (best > 0) {
    startBestRow.classList.remove('hidden');
    startBestValue.textContent = best.toLocaleString();
  } else {
    startBestRow.classList.add('hidden');
  }
}

function setViewMode(nextMode, autoStart = false) {
  if (nextMode !== '2d' && nextMode !== '3d') return;
  viewMode = nextMode;

  if (viewMode === '2d' && mode2D) {
    mode2D.reset();
  } else if (viewMode === '3d' && runner3D) {
    obstacles3D.clearAll();
    runner3D.reset();
  }

  updateModeUI();

  if (autoStart) {
    startRun();
  } else if (gameState === 'playing' || gameState === 'paused' || gameState === 'gameover') {
    // Switching view live during a run smoothly restarts in the new perspective
    startRun();
  }
}

function spawnFloatingPopup(worldPos, text, isBonus = false) {
  const { camera } = getActiveSceneAndCamera();
  _projVec.copy(worldPos).project(camera);
  if (_projVec.z > 1) return;
  const sx = (_projVec.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-_projVec.y * 0.5 + 0.5) * window.innerHeight;

  const el = document.createElement('div');
  el.className = isBonus ? 'point-popup bonus' : 'point-popup';
  el.textContent = text;
  el.style.left = `${sx}px`;
  el.style.top = `${sy}px`;
  popupLayer.appendChild(el);
  setTimeout(() => el.remove(), 780);
}

function getComboMultiplier() {
  if (comboCount >= 12) return 5;
  if (comboCount >= 7) return 3;
  if (comboCount >= 3) return 2;
  return 1;
}

function syncHUD() {
  totalScore = Math.floor(distanceMeters) + bonusPoints;
  hudScore.textContent = totalScore.toLocaleString();
  hudPoints.textContent = bonusPoints.toLocaleString();
  hudDistance.textContent = `${Math.floor(distanceMeters)}m`;

  const mult = getComboMultiplier();
  if (mult > 1 && comboTimer > 0) {
    hudCombo.textContent = `x${mult}`;
    hudCombo.classList.remove('hidden');
  } else {
    hudCombo.classList.add('hidden');
  }
}

function handleCollectible(item, pos) {
  comboCount++;
  comboTimer = 3.2;
  const mult = getComboMultiplier();
  const gained = item.value * mult;
  bonusPoints += gained;

  if (item.isBonus) {
    sound.playBonusGem();
    spawnFloatingPopup(pos, item.part ? `+${gained} ${item.part}` : `+${gained} ★`, true);
  } else {
    sound.playCoin(comboCount);
    spawnFloatingPopup(pos, `+${gained}`, false);
  }
}

function startRun() {
  if (!mode2D || !runner3D) return;
  sound.playStart();

  distanceMeters = 0;
  bonusPoints = 0;
  totalScore = 0;
  comboCount = 0;
  comboTimer = 0;
  gameOverDelay = 0;
  gameOverShown = false;

  if (viewMode === '2d') {
    mode2D.reset();
  } else {
    obstacles3D.clearAll();
    runner3D.reset();
    angularSpeed = BASE_ANGULAR_SPEED;
    rotSinceLastWave = 0.22;
    shakeIntensity3D = 0;
  }

  gameState = 'playing';
  leaderboardOpen = false;
  runSubmitToken++;
  lastRunSummary = null;
  lastSubmittedEntryId = null;
  isSubmittingScore = false;
  startOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  gameoverOverlay.classList.add('hidden');
  leaderboardOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  updateModeUI();
  syncHUD();
}

function togglePause() {
  if (gameState === 'playing') {
    gameState = 'paused';
    pauseOverlay.classList.remove('hidden');
  } else if (gameState === 'paused') {
    gameState = 'playing';
    pauseOverlay.classList.add('hidden');
  }
}

function triggerGameOver(hitPos) {
  if (gameState !== 'playing') return;
  gameState = 'gameover';
  gameOverDelay = 0.88;
  gameOverShown = false;

  sound.playCrash();

  if (viewMode === '3d') {
    shakeIntensity3D = 0.42;
    runner3D.triggerCrash();
    world3D.spawnBurst(hitPos, 0xf87171, 22, 5.4, 1.15);
    world3D.spawnBurst(runner3D.worldPosition.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xffffff, 16, 4.2, 0.9);
  }

  totalScore = Math.floor(distanceMeters) + bonusPoints;
  const key = viewMode === '2d' ? BEST_KEY_2D : BEST_KEY_3D;
  const isNewBest = totalScore > bestScores[viewMode];
  if (isNewBest) {
    bestScores[viewMode] = totalScore;
    localStorage.setItem(key, String(bestScores[viewMode]));
    updateBestDisplays();
  }

  finalScoreEl.textContent = totalScore.toLocaleString();
  finalPointsEl.textContent = bonusPoints.toLocaleString();
  finalDistanceEl.textContent = `${Math.floor(distanceMeters)}m`;
  finalBestEl.textContent = bestScores[viewMode].toLocaleString();
  newBestTag.classList.toggle('hidden', !isNewBest);

  runSubmitToken++;
  lastSubmittedEntryId = null;
  lastRunSummary = {
    mode: viewMode,
    score: totalScore,
    points: bonusPoints,
    distanceMeters: Math.floor(distanceMeters)
  };

  if (isLeaderboardEnabled()) {
    refreshGameOverLeaderboard(viewMode, null);
    if (totalScore > 0) {
      const savedName = sanitizePlayerName(startPlayerNameInput.value || getSavedPlayerName());
      if (savedName) {
        submitLastRun(savedName);
      } else {
        gameoverPlayerNameInput.value = '';
        gameoverLbStatus.classList.add('hidden');
        gameoverSubmitForm.classList.remove('hidden');
      }
    } else {
      gameoverSubmitForm.classList.add('hidden');
      setGameOverStatus('Score over 0 to post to the leaderboard.', { variant: 'pending' });
    }
  }
}

// Unified Gameplay Action Handler
function handleAction(action) {
  if (gameState !== 'playing') return;

  if (viewMode === '2d' && mode2D) {
    if (action === 'jump') {
      mode2D.requestJump({
        onJump(isDouble) {
          if (isDouble) sound.playDoubleJump();
          else sound.playJump();
        }
      });
    } else if (action === 'roll') {
      if (mode2D.requestDiveRoll()) sound.playDiveRoll();
    }
    return;
  }

  if (viewMode === '3d' && runner3D) {
    if (action === 'left') {
      if (runner3D.moveLane(-1)) sound.playLaneSwitch();
    } else if (action === 'right') {
      if (runner3D.moveLane(1)) sound.playLaneSwitch();
    } else if (action === 'jump') {
      if (runner3D.jump()) sound.playJump();
    } else if (action === 'roll') {
      if (runner3D.diveRoll()) sound.playDiveRoll();
    }
  }
}

// Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;

  const isTyping =
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLTextAreaElement ||
    e.target?.isContentEditable;

  if (isTyping) {
    if (e.code === 'Escape') {
      e.target.blur();
    } else if (e.code === 'Enter' && e.target === startPlayerNameInput && gameState === 'menu') {
      e.preventDefault();
      savePlayerName(startPlayerNameInput.value);
      startPlayerNameInput.blur();
      startRun();
    }
    return;
  }

  if (leaderboardOpen) {
    if (e.code === 'Escape') {
      e.preventDefault();
      closeLeaderboardModal();
    }
    return;
  }

  if (e.code === 'KeyM') {
    const muted = sound.toggleMute();
    iconSoundOn.classList.toggle('hidden', muted);
    iconSoundOff.classList.toggle('hidden', !muted);
    return;
  }

  if (e.code === 'KeyV' && gameState !== 'loading') {
    e.preventDefault();
    setViewMode(viewMode === '2d' ? '3d' : '2d', false);
    return;
  }

  if (gameState === 'menu') {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      startRun();
    }
    return;
  }

  if (gameState === 'gameover') {
    if (gameOverShown && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR')) {
      e.preventDefault();
      startRun();
    }
    return;
  }

  if (e.code === 'Escape' || e.code === 'KeyP') {
    e.preventDefault();
    togglePause();
    return;
  }

  if (gameState !== 'playing') return;

  switch (e.code) {
    case 'ArrowLeft':
    case 'KeyA':
      e.preventDefault();
      handleAction('left');
      break;
    case 'ArrowRight':
    case 'KeyD':
      e.preventDefault();
      handleAction('right');
      break;
    case 'ArrowUp':
    case 'KeyW':
    case 'Space':
      e.preventDefault();
      handleAction('jump');
      break;
    case 'ArrowDown':
    case 'KeyS':
      e.preventDefault();
      handleAction('roll');
      break;
    default:
      break;
  }
});

// Canvas Click = Quick Jump in 2.5D Side View!
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') return; // Handled by touch swipe handler below
  if (gameState === 'playing' && viewMode === '2d') {
    handleAction('jump');
  }
});

// Touch / Swipe Controls
let touchStartX = 0;
let touchStartY = 0;
let touchActive = false;

window.addEventListener(
  'touchstart',
  (e) => {
    if (gameState !== 'playing' || e.touches.length === 0) return;
    if (e.target.closest('button, input, a, .card')) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchActive = true;
  },
  { passive: true }
);

window.addEventListener(
  'touchend',
  (e) => {
    if (!touchActive || gameState !== 'playing' || e.changedTouches.length === 0) return;
    touchActive = false;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (Math.max(absX, absY) < 26) {
      // Quick tap jumps in 2.5D Side View
      if (viewMode === '2d') handleAction('jump');
      return;
    }

    if (viewMode === '2d') {
      handleAction(dy > 0 ? 'roll' : 'jump');
    } else if (absX > absY) {
      handleAction(dx < 0 ? 'left' : 'right');
    } else {
      handleAction(dy < 0 ? 'jump' : 'roll');
    }
  },
  { passive: true }
);

// UI Button Bindings
btnStart.addEventListener('click', startRun);
btnPause.addEventListener('click', togglePause);
btnResume.addEventListener('click', togglePause);
btnRestartPause.addEventListener('click', startRun);
btnRestart.addEventListener('click', startRun);

modeBtn2d.addEventListener('click', () => setViewMode('2d', false));
modeBtn3d.addEventListener('click', () => setViewMode('3d', false));
btnHudMode.addEventListener('click', () => setViewMode(viewMode === '2d' ? '3d' : '2d', true));
btnSwitchGameover.addEventListener('click', () => setViewMode(viewMode === '2d' ? '3d' : '2d', true));

btnSound.addEventListener('click', () => {
  const muted = sound.toggleMute();
  iconSoundOn.classList.toggle('hidden', muted);
  iconSoundOff.classList.toggle('hidden', !muted);
});

// Leaderboard & Player Name Bindings
startPlayerNameInput.addEventListener('input', () => {
  const clean = savePlayerName(startPlayerNameInput.value);
  gameoverPlayerNameInput.value = clean;
});
startPlayerNameInput.addEventListener('blur', () => {
  const clean = savePlayerName(startPlayerNameInput.value);
  startPlayerNameInput.value = clean;
  gameoverPlayerNameInput.value = clean;
});

gameoverSubmitForm.addEventListener('submit', (e) => {
  e.preventDefault();
  submitLastRun(gameoverPlayerNameInput.value);
});

btnOpenLbStart.addEventListener('click', () => openLeaderboardModal(viewMode, 'global'));
btnOpenLbGameover.addEventListener('click', () => openLeaderboardModal(viewMode, 'global'));
btnCloseLb.addEventListener('click', closeLeaderboardModal);
btnBackLb.addEventListener('click', closeLeaderboardModal);
btnRefreshLb.addEventListener('click', refreshLeaderboardModal);
leaderboardOverlay.addEventListener('click', (e) => {
  if (e.target === leaderboardOverlay) closeLeaderboardModal();
});

lbMode2dBtn.addEventListener('click', () => {
  lbModalMode = '2d';
  updateLeaderboardModalTabs();
  refreshLeaderboardModal();
});
lbMode3dBtn.addEventListener('click', () => {
  lbModalMode = '3d';
  updateLeaderboardModalTabs();
  refreshLeaderboardModal();
});
lbScopeGlobalBtn.addEventListener('click', () => {
  lbModalScope = 'global';
  updateLeaderboardModalTabs();
  refreshLeaderboardModal();
});
lbScopeMineBtn.addEventListener('click', () => {
  lbModalScope = 'mine';
  updateLeaderboardModalTabs();
  refreshLeaderboardModal();
});

// Resize
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera3D.aspect = w / h;
  camera3D.updateProjectionMatrix();
  mode2D?.resize(w, h);
  renderer.setSize(w, h);
});

// Main Render Loop
const clock = new THREE.Clock();
let elapsed = 0;
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();

function update3DMode(dt) {
  if (!runner3D) return;

  if (gameState === 'menu') {
    world3D.rollingGroundSphere.rotation.x += MENU_IDLE_SPEED * dt;
    runner3D.update(dt, 0.9, false);
    world3D.updateAtmosphere(dt, MENU_IDLE_SPEED / 60);

    const sway = Math.sin(elapsed * 0.55) * 0.85;
    camera3D.position.set(sway, 3.65, 7.35);
    camera3D.lookAt(0, 2.35, RUNNER_Z - 1.8);
  } else if (gameState === 'playing') {
    angularSpeed = Math.min(MAX_ANGULAR_SPEED, angularSpeed + SPEED_RAMP_PER_SEC * dt);
    const speedFactor = angularSpeed / BASE_ANGULAR_SPEED;
    const deltaRot = angularSpeed * dt;

    world3D.rollingGroundSphere.rotation.x += deltaRot;
    distanceMeters += deltaRot * WORLD_RADIUS;

    rotSinceLastWave += deltaRot;
    const difficulty = THREE.MathUtils.clamp((speedFactor - 1) / 0.85, 0, 1);
    const waveSpacingRad = THREE.MathUtils.lerp(0.36, 0.45, difficulty);
    if (rotSinceLastWave >= waveSpacingRad) {
      rotSinceLastWave = 0;
      obstacles3D.spawnWave(difficulty);
    }

    runner3D.update(dt, speedFactor, true);
    world3D.updateAtmosphere(dt, deltaRot);

    obstacles3D.update(dt, elapsed, runner3D.getCollider(), {
      onCollect(item, pos) {
        world3D.spawnBurst(
          pos,
          item.isBonus ? 0x2dd4bf : 0xfbbf24,
          item.isBonus ? 18 : 10,
          item.isBonus ? 4.6 : 3.4,
          item.isBonus ? 1.05 : 0.8
        );
        handleCollectible(item, pos);
      },
      onHit(_obs, pos) {
        triggerGameOver(pos);
      }
    });

    const targetFov = 58 + (speedFactor - 1) * 9.5;
    if (Math.abs(camera3D.fov - targetFov) > 0.05) {
      camera3D.fov = THREE.MathUtils.lerp(camera3D.fov, targetFov, 4 * dt);
      camera3D.updateProjectionMatrix();
    }

    const rPos = runner3D.worldPosition;
    _camTargetPos.set(rPos.x * 0.42, baseCamPos3D.y + Math.max(0, rPos.y - 1.85) * 0.25, baseCamPos3D.z);
    camera3D.position.lerp(_camTargetPos, 1 - Math.exp(-7 * dt));
    _camTargetLook.set(rPos.x * 0.25, baseCamLook3D.y, baseCamLook3D.z);
    camera3D.lookAt(_camTargetLook);
  } else if (gameState === 'gameover') {
    angularSpeed = THREE.MathUtils.lerp(angularSpeed, 0, 1 - Math.exp(-5 * dt));
    world3D.rollingGroundSphere.rotation.x += angularSpeed * dt;
    runner3D.update(dt, 1, false);
    world3D.updateAtmosphere(dt, angularSpeed * dt);

    const rPos = runner3D.worldPosition;
    _camTargetPos.set(rPos.x * 0.45, baseCamPos3D.y + 0.55, baseCamPos3D.z + 1.15);
    camera3D.position.lerp(_camTargetPos, 1 - Math.exp(-3.5 * dt));
    if (shakeIntensity3D > 0.005) {
      camera3D.position.x += (Math.random() - 0.5) * shakeIntensity3D;
      camera3D.position.y += (Math.random() - 0.5) * shakeIntensity3D;
      shakeIntensity3D *= Math.exp(-7 * dt);
    }
    camera3D.lookAt(rPos.x * 0.5, 2.0, RUNNER_Z - 0.5);
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  const { scene, camera } = getActiveSceneAndCamera();
  if (gameState === 'paused') {
    renderer.render(scene, camera);
    return;
  }

  elapsed += dt;

  if (gameState === 'playing' && comboTimer > 0) {
    comboTimer -= dt;
    if (comboTimer <= 0) comboCount = 0;
  }

  if (viewMode === '2d' && mode2D) {
    const res = mode2D.update(dt, elapsed, gameState, {
      onCollect(item, pos) {
        handleCollectible(item, pos);
      },
      onHit(_obs, pos) {
        triggerGameOver(pos);
      },
      onJump(isDouble) {
        if (isDouble) sound.playDoubleJump();
        else sound.playJump();
      }
    });
    if (gameState === 'playing') {
      distanceMeters += res.distanceDelta;
      syncHUD();
    }
  } else {
    update3DMode(dt);
    if (gameState === 'playing') {
      syncHUD();
    }
  }

  if (gameState === 'gameover' && !gameOverShown) {
    gameOverDelay -= dt;
    if (gameOverDelay <= 0) {
      gameOverShown = true;
      hud.classList.add('hidden');
      gameoverOverlay.classList.remove('hidden');
    }
  }

  renderer.render(scene, camera);
}

// Bootstrap: Load runner.glb once, initialize both modes, launch into 2.5D Side View!
async function init() {
  try {
    loadingStatus.textContent = 'Loading runner.glb & skeletal animations...';
    const asset = await loadRunnerAsset();

    runner3D = createRunner(scene3D, asset);
    mode2D = createMode2D(asset);

    // Start in 2.5D Side View with Kachi running across the live 3D alpine diorama!
    viewMode = '2d';
    mode2D.reset();
    updateModeUI();

    window.__kachiGame = {
      get viewMode() {
        return viewMode;
      },
      get state() {
        return gameState;
      },
      get score() {
        return totalScore;
      },
      get points() {
        return bonusPoints;
      },
      get distance() {
        return Math.floor(distanceMeters);
      },
      get runnerState() {
        return viewMode === '2d' ? mode2D?.state : runner3D?.state;
      },
      get animations() {
        return asset.rawNames;
      },
      setViewMode,
      startRun,
      handleAction,
      openLeaderboardModal,
      closeLeaderboardModal,
      leaderboardEnabled: isLeaderboardEnabled()
    };

    const initialName = getSavedPlayerName();
    startPlayerNameInput.value = initialName;
    gameoverPlayerNameInput.value = initialName;

    if (!isLeaderboardEnabled()) {
      startLbSection.classList.add('hidden');
      gameoverLbPanel.classList.add('hidden');
    } else {
      refreshStartLeaderboard();
    }

    loadingOverlay.classList.add('hidden');
    startOverlay.classList.remove('hidden');
    gameState = 'menu';
    animate();
  } catch (err) {
    console.error('Failed to initialize Kachi Run:', err);
    loadingStatus.textContent = `Error loading runner.glb: ${err?.message || err}`;
  }
}

init();
