const STORAGE_KEYS = {
  assignments: 'deadline_assignments_v1',
  completedBlocks: 'deadline_completed_blocks_v1',
  dailyHours: 'deadline_daily_hours_v1'
};

/**
 * Safely reads and JSON-parses a value from localStorage.
 * Storage can hold malformed JSON from manual edits or throw in restricted browser
 * contexts, so returning a clean fallback prevents the whole UI from failing on load.
 */
function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch (error) {
    console.warn(`Failed to parse localStorage key "${key}", resetting to default.`, error);
    return fallback;
  }
}

/**
 * Serializes and writes a value to localStorage.
 * Wrapped in try/catch because storage quotas or privacy modes can reject writes
 * even when reads succeed.
 */
function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`Failed to persist localStorage key "${key}".`, error);
  }
}

// Validates that loaded assignment data is an array so downstream .filter()/.sort() calls never throw.
export function loadAssignments() {
  const items = readJson(STORAGE_KEYS.assignments, []);
  return Array.isArray(items) ? items : [];
}

export function saveAssignments(assignments) {
  writeJson(STORAGE_KEYS.assignments, assignments);
}

// Ensures completed study-block state is a plain object map keyed by blockId.
export function loadCompletedBlocks() {
  const blocks = readJson(STORAGE_KEYS.completedBlocks, {});
  return typeof blocks === 'object' && blocks !== null ? blocks : {};
}

export function saveCompletedBlocks(completedBlocks) {
  writeJson(STORAGE_KEYS.completedBlocks, completedBlocks);
}

// Guards against NaN, negative numbers, or tiny fractions that would break daily schedule caps.
export function loadDailyHours(defaultHours = 3) {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.dailyHours);
    const parsed = parseFloat(raw);
    return Number.isFinite(parsed) && parsed >= 0.5 ? parsed : defaultHours;
  } catch {
    return defaultHours;
  }
}

export function saveDailyHours(hours) {
  try {
    localStorage.setItem(STORAGE_KEYS.dailyHours, String(hours));
  } catch (error) {
    console.warn('Failed to persist daily study hours.', error);
  }
}