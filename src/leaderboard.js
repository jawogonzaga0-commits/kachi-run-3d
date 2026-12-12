import { isSupabaseConfigured, supabase } from './supabase.js';

const PLAYER_NAME_KEY = 'kachi_run_player_name';
const CLIENT_ID_KEY = 'kachi_run_client_id';
const TABLE = 'leaderboard_runs';

export function isLeaderboardEnabled() {
  return isSupabaseConfigured && Boolean(supabase);
}

export function sanitizePlayerName(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
}

export function getSavedPlayerName() {
  try {
    return sanitizePlayerName(localStorage.getItem(PLAYER_NAME_KEY) || '');
  } catch {
    return '';
  }
}

export function savePlayerName(raw) {
  const clean = sanitizePlayerName(raw);
  try {
    if (clean) {
      localStorage.setItem(PLAYER_NAME_KEY, clean);
    } else {
      localStorage.removeItem(PLAYER_NAME_KEY);
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
  return clean;
}

export function getClientId() {
  try {
    let existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing && existing.length <= 64) return existing;
    existing =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `kr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(CLIENT_ID_KEY, existing);
    return existing;
  } catch {
    return null;
  }
}

export async function fetchTopScores(mode, limit = 10) {
  if (!isLeaderboardEnabled()) {
    return { rows: [], error: 'Leaderboard is not configured.' };
  }
  if (mode !== '2d' && mode !== '3d') {
    return { rows: [], error: 'Invalid mode.' };
  }

  const { data, error } = await supabase
    .from(TABLE)
    .select('id, player_name, mode, score, points, distance_m, client_id, created_at')
    .eq('mode', mode)
    .order('score', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) {
    return { rows: [], error: error.message || 'Could not load leaderboard.' };
  }

  return { rows: data || [], error: null };
}

export async function fetchRecentRuns(mode, limit = 8) {
  if (!isLeaderboardEnabled()) {
    return { rows: [], error: 'Leaderboard is not configured.' };
  }
  const clientId = getClientId();
  if (!clientId) {
    return { rows: [], error: null };
  }

  const { data, error } = await supabase
    .from(TABLE)
    .select('id, player_name, mode, score, points, distance_m, client_id, created_at')
    .eq('mode', mode)
    .eq('client_id', clientId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    return { rows: [], error: error.message || 'Could not load your run history.' };
  }

  return { rows: data || [], error: null };
}

export async function submitRunScore({ playerName, mode, score, points, distanceMeters }) {
  if (!isLeaderboardEnabled()) {
    return { entry: null, rank: null, error: 'Leaderboard is not configured.' };
  }

  const cleanName = sanitizePlayerName(playerName);
  if (!cleanName) {
    return { entry: null, rank: null, error: 'Please enter a runner name first.' };
  }

  const safeScore = Math.max(0, Math.min(10000000, Math.floor(Number(score) || 0)));
  const safePoints = Math.max(0, Math.min(10000000, Math.floor(Number(points) || 0)));
  const safeDistance = Math.max(0, Math.min(1000000, Math.floor(Number(distanceMeters) || 0)));

  if (safeScore <= 0) {
    return { entry: null, rank: null, error: 'Score must be greater than 0 to post.' };
  }
  if (mode !== '2d' && mode !== '3d') {
    return { entry: null, rank: null, error: 'Invalid mode.' };
  }

  savePlayerName(cleanName);
  const clientId = getClientId();

  const { data, error } = await supabase
    .from(TABLE)
    .insert({
      player_name: cleanName,
      mode,
      score: safeScore,
      points: safePoints,
      distance_m: safeDistance,
      client_id: clientId
    })
    .select('id, player_name, mode, score, points, distance_m, client_id, created_at')
    .single();

  if (error) {
    return { entry: null, rank: null, error: error.message || 'Could not save score.' };
  }

  // Compute live global rank for this mode
  let rank = null;
  try {
    const { count: higherCount } = await supabase
      .from(TABLE)
      .select('id', { count: 'exact', head: true })
      .eq('mode', mode)
      .gt('score', safeScore);

    const { count: earlierTieCount } = await supabase
      .from(TABLE)
      .select('id', { count: 'exact', head: true })
      .eq('mode', mode)
      .eq('score', safeScore)
      .lt('id', data.id);

    if (typeof higherCount === 'number') {
      rank = higherCount + (typeof earlierTieCount === 'number' ? earlierTieCount : 0) + 1;
    }
  } catch {
    // Non-fatal if rank count fails
  }

  return { entry: data, rank, error: null };
}
