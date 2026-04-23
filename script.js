/* ============================================================
   NOVA Discipline Tracker — script.js
   Features: LocalStorage persistence, real-time progress,
             rating system, calendar progress tracking,
             bad habit penalty system with negative scoring.
   ============================================================ */

'use strict';

/* ============================================================
   STORAGE KEYS
   ============================================================ */
const STORAGE_KEYS = {
  tasks:     'nova_tasks',
  habits:    'nova_habits',
  calendar:  'nova_daily_progress', // { "YYYY-MM-DD": { score, color } }
  penalties: 'nova_penalties',  // { "YYYY-MM-DD": [{ habitId, penalty }] }
  streak:    'nova_streak',     // { count: number, lastDate: "YYYY-MM-DD" }
  weekly:    'nova_weekly_plan',// { "Monday": [{id, name}], ... }
  lastDay:   'nova_last_loaded_day', // "YYYY-MM-DD"
  bonuses:   'nova_bonuses',    // { "YYYY-MM-DD": totalBonusPoints }
  productiveStreak: 'nova_productive_streak', // { currentStreak: number, lastUpdatedDate: "YYYY-MM-DD" }
  lastNotification: 'nova_last_notification', // { date: "YYYY-MM-DD", type: "daily|warning" }
};

/* ============================================================
   DOM REFS
   ============================================================ */
const taskInput    = document.getElementById('task-input');
const addTaskBtn   = document.getElementById('add-task-btn');
const taskList     = document.getElementById('task-list');
const tasksEmpty   = document.getElementById('tasks-empty');
const tasksCount   = document.getElementById('tasks-count');

const habitInput   = document.getElementById('habit-input');
const penaltyInput = document.getElementById('penalty-input');
const addHabitBtn  = document.getElementById('add-habit-btn');
const habitList    = document.getElementById('habit-list');
const habitsEmpty  = document.getElementById('habits-empty');
const habitsCount  = document.getElementById('habits-count');

const progressPercent = document.getElementById('progress-percent');
const progressRating  = document.getElementById('progress-rating');
const progressDate    = document.getElementById('progress-date');
const ringFill        = document.getElementById('ring-fill');

const statDone      = document.getElementById('stat-done');
const statTotal     = document.getElementById('stat-total');
const statPenalties = document.getElementById('stat-penalties');

const calendarGrid  = document.getElementById('calendar-grid');
const calMonthLabel = document.getElementById('calendar-month-label');
const streakBanner  = document.getElementById('streak-banner');

// ── Report section elements ──────────────────────────────────────
const reportDateLabel = document.getElementById('report-date-label');
const reportRingFill  = document.getElementById('report-ring-fill');
const reportFinalScore= document.getElementById('report-final-score');
const reportRating    = document.getElementById('report-rating');
const rptTotal        = document.getElementById('rpt-total');
const rptDone         = document.getElementById('rpt-done');
const rptMissed       = document.getElementById('rpt-missed');
const rptTaskPct      = document.getElementById('rpt-task-pct');
const rptPenalty      = document.getElementById('rpt-penalty');
const rptScore        = document.getElementById('rpt-score');
const rptCompletedList  = document.getElementById('rpt-completed-list');
const rptMissedList     = document.getElementById('rpt-missed-list');
const rptHabitsList     = document.getElementById('rpt-habits-list');
const rptHabitsEmpty    = document.getElementById('rpt-habits-empty');

// ── Mobile Navigation elements ────────────────────────────────
const hamburgerBtn   = document.getElementById('hamburger-btn');
const mobileNav      = document.getElementById('mobile-nav');
const closeNavBtn    = document.getElementById('close-nav-btn');
const navOverlay     = document.getElementById('nav-overlay');
const navLinks       = document.querySelectorAll('.nav-link');
const mobileSections = document.querySelectorAll('.mobile-section');

// ── Weekly plan modal elements ────────────────────────────────
const weeklyOverlay      = document.getElementById('weekly-overlay');
const weeklyPlanOpenBtn  = document.getElementById('weekly-plan-open-btn');
const weeklyCloseBtn     = document.getElementById('weekly-close-btn');
const weeklyTabs         = document.querySelectorAll('.weekly-tab');
const weeklyTaskInput    = document.getElementById('weekly-task-input');
const addWeeklyTaskBtn   = document.getElementById('add-weekly-task-btn');
const weeklyTaskList     = document.getElementById('weekly-task-list');
const weeklyTasksEmpty   = document.getElementById('weekly-tasks-empty');

// ── Timer elements ──────────────────────────────────────
const timerDisplay = document.getElementById('timer-display');
const timerStatus  = document.getElementById('timer-status');
const timerPresets = document.querySelectorAll('.timer-preset-btn');
const timerStartBtn= document.getElementById('timer-start-btn');
const timerPauseBtn= document.getElementById('timer-pause-btn');
const timerResetBtn= document.getElementById('timer-reset-btn');

// ── Growth Analytics elements ─────────────────────────────
const growthWeeklyVal = document.getElementById('growth-weekly-val');
const growthMonthlyVal = document.getElementById('growth-monthly-val');
const growthYearlyVal = document.getElementById('growth-yearly-val');
const growthBarWeekly = document.getElementById('growth-bar-weekly');
const growthBarMonthly = document.getElementById('growth-bar-monthly');
const growthBarYearly = document.getElementById('growth-bar-yearly');

const productiveStreakVal = document.getElementById('productive-streak-val');
const productiveStreakCard = document.getElementById('productive-streak-card');

// ── Session system elements ─────────────────────────────
const sessionOverlay        = document.getElementById('session-overlay');
const startSessionOpenBtn   = document.getElementById('start-session-open-btn');
const sessionCloseBtn       = document.getElementById('session-close-btn');
const sessionTaskSelect     = document.getElementById('session-task-select');
const sessionNoTasks        = document.getElementById('session-no-tasks');
const sessionDurationBtns   = document.querySelectorAll('.session-duration-btn');
const sessionConfirmBtn     = document.getElementById('session-confirm-btn');

const sessionCompleteOverlay = document.getElementById('session-complete-overlay');
const sessionMarkCompleteBtn = document.getElementById('session-mark-complete-btn');
const sessionAnotherBtn      = document.getElementById('session-another-btn');
const sessionExitBtn         = document.getElementById('session-exit-btn');

/* ============================================================
   STATE
   tasks    → [{ id: string, name: string, completed: boolean }]
   habits   → [{ id: string, name: string, penalty: number   }]
   Penalties are stored in LocalStorage per-day; not held in memory
   beyond what loadPenaltyData() / savePenaltyEntry() manage.
   ============================================================ */
let tasks  = [];
let habits = [];
let weeklyPlan = {};
let currentWeeklyDay = 'Monday';

/* ============================================================
   LOCAL STORAGE — PERSISTENCE LAYER
   ============================================================ */

/**
 * Validate a single task object.
 * Returns true only if it has a non-empty name string and a boolean completed.
 * @param {any} t
 * @returns {boolean}
 */
function isValidTask(t) {
  return (
    t !== null &&
    typeof t === 'object' &&
    typeof t.id === 'string' && t.id.trim() !== '' &&
    typeof t.name === 'string' && t.name.trim() !== '' &&
    typeof t.completed === 'boolean'
  );
}

/**
 * Validate a single habit object.
 * @param {any} h
 * @returns {boolean}
 */
function isValidHabit(h) {
  return (
    h !== null &&
    typeof h === 'object' &&
    typeof h.id === 'string' && h.id.trim() !== '' &&
    typeof h.name === 'string' && h.name.trim() !== '' &&
    typeof h.penalty === 'number'
  );
}

function loadWeeklyPlan() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.weekly));
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch (err) {
    console.warn('[NOVA] loadWeeklyPlan failed:', err);
    return {};
  }
}

function saveWeeklyPlan() {
  localStorage.setItem(STORAGE_KEYS.weekly, JSON.stringify(weeklyPlan));
}

/**
 * Read tasks array from LocalStorage.
 * Handles both the old flat array format and the new { date, tasks } structure.
 */
function loadTasks() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.tasks));
    console.log('[NOVA] Raw tasks from LocalStorage:', raw);
    
    let loadedTasks = [];

    // New format: { date: "...", tasks: [...] }
    if (raw && typeof raw === 'object' && Array.isArray(raw.tasks)) {
      loadedTasks = raw.tasks.filter(isValidTask);
    } 
    // Legacy format: [...]
    else if (Array.isArray(raw)) {
      loadedTasks = raw.filter(isValidTask);
    }
    
    console.log('[NOVA] Tasks after loading:', loadedTasks);
    return loadedTasks;
  } catch (err) {
    console.warn('[NOVA] loadTasks failed:', err);
    return [];
  }
}

/**
 * Read habits array from LocalStorage.
 * Validates every entry — corrupt entries are discarded.
 */
function loadHabits() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.habits));
    if (!Array.isArray(raw)) return [];
    const valid = raw.filter(isValidHabit);
    console.log(`[NOVA] Habits loaded: ${valid.length} valid, ${raw.length - valid.length} discarded`);
    return valid;
  } catch (err) {
    console.warn('[NOVA] loadHabits failed:', err);
    return [];
  }
}

/** Persist current tasks array to LocalStorage. */
function saveTasks() {
  console.log('[NOVA] Tasks before saving:', tasks);
  const data = {
    date: todayKey(),
    tasks: tasks
  };
  localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(data));
}

/** Persist current habits array to LocalStorage. */
function saveHabits() {
  localStorage.setItem(STORAGE_KEYS.habits, JSON.stringify(habits));
}

/**
 * Returns today's date key in YYYY-MM-DD format (local time).
 * @returns {string}
 */
function todayKey() {
  const d    = new Date();
  const yyyy = d.getFullYear();
  const mm   = String(d.getMonth() + 1).padStart(2, '0');
  const dd   = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/* ---- Calendar data (finalScore per day) ---- */

/**
 * Load calendar progress map from LocalStorage.
 * Structure: { "YYYY-MM-DD": { score, color } }
 */
function loadCalendarData() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.calendar));
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      return raw;
    }
    return {};
  } catch (err) {
    console.warn('[NOVA] loadCalendarData failed:', err);
    return {};
  }
}

/**
 * Save final score and color for today's date into the daily progress store.
 * @param {number} score 0–100
 */
function saveCalendarEntry(score) {
  const data = loadCalendarData();
  const key  = todayKey();
  
  // Assign color based on score
  let color = 'black';
  if (score === 100) color = 'green';
  else if (score >= 70) color = 'blue';

  data[key] = { score, color };
  localStorage.setItem(STORAGE_KEYS.calendar, JSON.stringify(data));
  console.log(`[NOVA] Daily Progress saved → ${key}: ${score}% (${color})`);
}

/* ---- Daily penalty data ---- */
/*
 * Storage shape (CHANGED from flat total to entry list):
 *   nova_penalties = {
 *     "YYYY-MM-DD": [ { habitId: string, penalty: number }, ... ]
 *   }
 * This allows precise removal when a habit is deleted.
 */

/**
 * Load the per-day penalty entry map from LocalStorage.
 * Returns {} on any error or unexpected shape.
 * @returns {{ [date: string]: Array<{ habitId: string, penalty: number }> }}
 */
function loadPenaltyData() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.penalties));
    // Accept only plain objects (not arrays, not null)
    if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
      // Sanitise: each day's value must be an array
      const clean = {};
      for (const [date, entries] of Object.entries(raw)) {
        clean[date] = Array.isArray(entries)
          ? entries.filter(e => e && typeof e.habitId === 'string' && typeof e.penalty === 'number')
          : [];
      }
      return clean;
    }
    return {};
  } catch (err) {
    console.warn('[NOVA] loadPenaltyData failed, resetting:', err);
    return {};
  }
}

/**
 * Return today's total penalty by summing all entries for today.
 * @returns {number}
 */
function getTodayPenalty() {
  const entries = loadPenaltyData()[todayKey()] || [];
  return entries.reduce((sum, e) => sum + e.penalty, 0);
}

/**
 * Record a triggered penalty entry for a specific habit today.
 * Multiple triggers of the same habit each add a separate entry.
 * @param {string} habitId
 * @param {number} penalty
 * @returns {number} new total penalty for today
 */
function addTodayPenalty(habitId, penalty) {
  const data = loadPenaltyData();
  const key  = todayKey();
  if (!Array.isArray(data[key])) data[key] = [];
  data[key].push({ habitId, penalty });
  localStorage.setItem(STORAGE_KEYS.penalties, JSON.stringify(data));
  const total = data[key].reduce((sum, e) => sum + e.penalty, 0);
  console.log(`[NOVA] Penalty entry added: habitId=${habitId} -${penalty}% → today total: ${total}%`);
  return total;
}

/**
 * Remove ALL penalty entries for a given habitId from today's list.
 * Called when a habit is deleted so its penalties don't linger.
 * @param {string} habitId
 * @returns {number} updated total penalty for today
 */
function removeTodayPenaltiesForHabit(habitId) {
  const data    = loadPenaltyData();
  const key     = todayKey();
  const before  = Array.isArray(data[key]) ? data[key] : [];
  data[key]     = before.filter(e => e.habitId !== habitId);
  localStorage.setItem(STORAGE_KEYS.penalties, JSON.stringify(data));
  const total = data[key].reduce((sum, e) => sum + e.penalty, 0);
  const removed = before.length - data[key].length;
  console.log(`[NOVA] Removed ${removed} penalty entries for habitId=${habitId} → today total: ${total}%`);
  return total;
}

/* ---- Daily bonus data ---- */

function loadBonusData() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.bonuses));
    if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) return raw;
    return {};
  } catch (err) {
    return {};
  }
}

function getTodayBonus() {
  const data = loadBonusData();
  return Number(data[todayKey()]) || 0;
}

function addTodayBonus(points) {
  const data = loadBonusData();
  const key  = todayKey();
  const current = Number(data[key]) || 0;
  data[key] = current + points;
  localStorage.setItem(STORAGE_KEYS.bonuses, JSON.stringify(data));
  console.log(`[NOVA] Bonus saved → ${key}: +${points} (Total: ${data[key]})`);
}

/* ---- Productive Streak data ---- */

function loadProductiveStreak() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.productiveStreak));
    if (raw && typeof raw.currentStreak === 'number' && typeof raw.lastUpdatedDate === 'string') {
      return raw;
    }
  } catch (err) {}
  return { currentStreak: 0, lastUpdatedDate: '' };
}

function saveProductiveStreak(streak) {
  localStorage.setItem(STORAGE_KEYS.productiveStreak, JSON.stringify(streak));
}

function getYesterdayKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const yyyy = d.getFullYear();
  const mm   = String(d.getMonth() + 1).padStart(2, '0');
  const dd   = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function updateProductiveStreak(finalScore) {
  const streakData = loadProductiveStreak();
  const today = todayKey();
  const yesterday = getYesterdayKey();

  // 1. If it's a new day and the last success wasn't yesterday, the streak is broken
  if (streakData.lastUpdatedDate !== '' && 
      streakData.lastUpdatedDate !== today && 
      streakData.lastUpdatedDate !== yesterday) {
    if (streakData.currentStreak > 0) {
      streakData.currentStreak = 0;
      saveProductiveStreak(streakData);
      console.log(`[NOVA] Productive streak reset: missed yesterday`);
    }
  }

  // 2. If today is successful (>= 70%) and we haven't updated yet today
  if (finalScore >= 70) {
    if (streakData.lastUpdatedDate !== today) {
      // If we succeeded yesterday or this is the first ever streak
      if (streakData.lastUpdatedDate === yesterday || streakData.lastUpdatedDate === '') {
        streakData.currentStreak += 1;
      } else {
        // They failed yesterday but reached 70% today -> start fresh
        streakData.currentStreak = 1;
      }
      streakData.lastUpdatedDate = today;
      saveProductiveStreak(streakData);
      console.log(`[NOVA] Productive streak: ${streakData.currentStreak}`);
    }
  }

  if (productiveStreakVal) {
    productiveStreakVal.textContent = streakData.currentStreak;
    updateRewardSystem(streakData.currentStreak);
  }
}

/**
 * Update the status label and motivational message based on current streak.
 * @param {number} streak
 */
function updateRewardSystem(streak) {
  const statusEl = document.getElementById('streak-status-val');
  const messageEl = document.getElementById('streak-message-val');
  const card = document.getElementById('productive-streak-card');
  
  if (!statusEl || !messageEl || !card) return;

  let status = "Getting Started";
  let message = "You're improving.";
  let levelClass = "streak-level-0";

  if (streak >= 7) {
    status = "Elite Focus";
    message = "Don't break the chain.";
    levelClass = "streak-level-3";
  } else if (streak >= 4) {
    status = "Consistent";
    message = "You're ahead of most people.";
    levelClass = "streak-level-2";
  } else if (streak >= 2) {
    status = "Building Discipline";
    message = "Keep pushing.";
    levelClass = "streak-level-1";
  }

  statusEl.textContent = status;
  messageEl.textContent = `"${message}"`;
  
  // Remove existing level classes
  card.classList.remove('streak-level-0', 'streak-level-1', 'streak-level-2', 'streak-level-3');
  card.classList.add(levelClass);
}

/* ---- Notification Management ---- */

const NotificationManager = {
  async requestPermission() {
    if (!('Notification' in window)) {
      console.warn('[NOVA] Notifications not supported');
      return false;
    }
    if (Notification.permission === 'granted') return true;
    if (Notification.permission !== 'denied') {
      const permission = await Notification.requestPermission();
      return permission === 'granted';
    }
    return false;
  },

  send(title, body) {
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body, icon: 'icon-192.png' });
      } catch (err) {
        console.error('[NOVA] Notification failed:', err);
        alert(`${title}\n\n${body}`);
      }
    } else {
      alert(`${title}\n\n${body}`);
    }
  }
};

function checkReminders() {
  const today = todayKey();
  const now = new Date();
  const currentHour = now.getHours();
  
  const lastNotifRaw = localStorage.getItem(STORAGE_KEYS.lastNotification);
  let lastNotif = { date: '', type: '' };
  try {
    if (lastNotifRaw) lastNotif = JSON.parse(lastNotifRaw);
  } catch (e) {}

  // 1. Daily Reminder (8 PM)
  if (currentHour >= 20 && lastNotif.date !== today) {
    const incompleteTasks = tasks.filter(t => !t.completed).length;
    if (incompleteTasks > 0) {
      NotificationManager.send("NOVA Reminder", "You still have tasks pending. Finish strong.");
      localStorage.setItem(STORAGE_KEYS.lastNotification, JSON.stringify({ date: today, type: 'daily' }));
      return; // Only one notification per check
    }
  }

  // 2. Missed Day Warning
  // We use the existing failure streak logic
  const finalScore = parseInt(progressPercent.textContent) || 0;
  const failStreak = computeFailureStreak(finalScore);
  
  if (failStreak >= 2 && (lastNotif.date !== today || lastNotif.type !== 'warning')) {
    NotificationManager.send("NOVA Alert", "You’re slipping. Get back on track.");
    localStorage.setItem(STORAGE_KEYS.lastNotification, JSON.stringify({ date: today, type: 'warning' }));
  }
}

/* ============================================================
   HELPERS
   ============================================================ */

/**
 * Show a temporary toast notification at the bottom of the screen.
 * @param {string} message
 */
function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className   = 'toast';
  toast.textContent = message;
  container.appendChild(toast);

  // Trigger entrance animation
  requestAnimationFrame(() => toast.classList.add('toast--visible'));

  // Auto-remove after 3 seconds
  setTimeout(() => {
    toast.classList.remove('toast--visible');
    toast.addEventListener('transitionend', () => toast.remove(), { once: true });
  }, 3000);
}

/** Generate a short unique id. */
const uid = () => Math.random().toString(36).slice(2, 9);

/**
 * Rating system based on completion percentage.
 * @param {number} pct - 0 to 100
 * @returns {string} Rating label
 */
function getRating(pct) {
  if (pct === 100) return '🏆 PERFECT DAY';
  if (pct >= 70)   return '⚡ GOOD DAY';
  if (pct >= 1)    return '⚠ NEEDS IMPROVEMENT';
  return '—';
}

/**
 * Show/hide the "empty state" message for a list.
 * @param {HTMLElement} list
 * @param {HTMLElement} emptyEl
 */
function toggleEmpty(list, emptyEl) {
  emptyEl.style.display = list.children.length === 0 ? 'block' : 'none';
}

/**
 * Shake an input element to signal invalid input.
 * @param {HTMLElement} el
 */
function shake(el) {
  el.style.animation = 'none';
  void el.offsetHeight; // force reflow
  el.style.animation = 'shakeInput .4s ease';
  el.addEventListener('animationend', () => { el.style.animation = ''; }, { once: true });
  el.focus();
}

/* ============================================================
   PROGRESS & RATING — REAL-TIME UPDATE
   ============================================================ */

/**
 * Recalculates progress from current state and updates all
 * progress-related DOM elements instantly.
 */
function updateProgress() {
  // ── Task completion percentage ──────────────────────────────
  const validTasks = tasks.filter(isValidTask);
  const total      = validTasks.length;
  const done       = validTasks.filter(t => t.completed).length;
  const taskPct    = total === 0 ? 0 : Math.round((done / total) * 100);

  // ── Daily penalty & bonus ────────────────────────────────────
  const todayPenalty = getTodayPenalty();
  const todayBonus   = getTodayBonus();

  // ── Final score: task % minus penalties plus bonus, clamped 0-100 ─────────
  let finalScore = taskPct - todayPenalty + todayBonus;
  finalScore = Math.max(0, Math.min(100, finalScore));

  const circumference = 314.16; // 2π × r(50)

  console.log(`[NOVA] Progress → done: ${done}/${total} = ${taskPct}% | penalty: ${todayPenalty} | bonus: ${todayBonus} | finalScore: ${finalScore}%`);

  // ── Progress ring (reflects finalScore) ────────────────────
  ringFill.style.strokeDashoffset = circumference - (circumference * finalScore / 100);

  // ── Percent label ───────────────────────────────────────────
  progressPercent.textContent = finalScore + '%';

  // ── Rating label ────────────────────────────────────────────
  progressRating.textContent = total === 0 ? '—' : getRating(finalScore);

  // ── Stat boxes ──────────────────────────────────────────────
  statDone.textContent      = done;
  statTotal.textContent     = total;
  statPenalties.textContent = todayPenalty;   // shows live accumulated penalty

  // ── Card badge counters ─────────────────────────────────────
  tasksCount.textContent  = total;
  habitsCount.textContent = habits.length;

  // ── Persist finalScore & refresh calendar ───────────────────
  saveCalendarEntry(finalScore);
  refreshCalendarCells();

  // ── Smart Punishment: update streak banner ───────────────────
  updateStreakBanner(finalScore);

  // ── Productive Streak ──────────────────────────
  updateProductiveStreak(finalScore);

  // ── Live-update report ────────────────────────
  buildReport(taskPct, todayPenalty, finalScore, done, total);

  // ── Growth Analytics ──────────────────────────
  updateGrowthAnalytics();
}

/**
 * Update Growth Analytics based on historical calendar data.
 */
function updateGrowthAnalytics() {
  const data = loadCalendarData();
  const today = new Date();
  
  let sum7 = 0, count7 = 0;
  let sum30 = 0, count30 = 0;
  let sum365 = 0, count365 = 0;

  // We loop once through 365 days for efficiency
  for (let i = 0; i < 365; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    
    const yyyy = d.getFullYear();
    const mm   = String(d.getMonth() + 1).padStart(2, '0');
    const dd   = String(d.getDate()).padStart(2, '0');
    const key  = `${yyyy}-${mm}-${dd}`;

    if (data[key] !== undefined) {
      // Handle both new {score, color} and legacy number formats
      const entry = data[key];
      const score = (typeof entry === 'object') ? Number(entry.score) : Number(entry);
      
      if (!isNaN(score)) {
        if (i < 7) {
          sum7 += score;
          count7++;
        }
        if (i < 30) {
          sum30 += score;
          count30++;
        }
        sum365 += score;
        count365++;
      }
    }
  }

  const avg7 = count7 > 0 ? Math.round(sum7 / count7) : 0;
  const avg30 = count30 > 0 ? Math.round(sum30 / count30) : 0;
  const avg365 = count365 > 0 ? Math.round(sum365 / count365) : 0;

  if (growthWeeklyVal) growthWeeklyVal.textContent = avg7 + '%';
  if (growthMonthlyVal) growthMonthlyVal.textContent = avg30 + '%';
  if (growthYearlyVal) growthYearlyVal.textContent = avg365 + '%';

  if (growthBarWeekly) growthBarWeekly.style.width = avg7 + '%';
  if (growthBarMonthly) growthBarMonthly.style.width = avg30 + '%';
  if (growthBarYearly) growthBarYearly.style.width = avg365 + '%';
}

/* ============================================================
   TASKS
   ============================================================ */

/**
 * Build and append a task <li> element.
 * Wires up checkbox (completion toggle) and delete button.
 * Does NOT mutate state — state is already updated before calling.
 * @param {{ id: string, name: string, completed: boolean }} task
 */
function renderTask(task) {
  const li = document.createElement('li');
  li.className = 'task-item' + (task.completed ? ' done' : '');
  li.dataset.id = task.id;

  // --- Checkbox ---
  const check = document.createElement('input');
  check.type      = 'checkbox';
  check.className = 'task-check';
  check.checked   = task.completed;
  check.setAttribute('aria-label', 'Mark task complete');

  check.addEventListener('change', () => {
    // 1. Update state
    task.completed = check.checked;

    // 2. Update tasks array entry (find by reference — task IS the object)
    // tasks array already holds the same reference, so no search needed.

    // 3. Persist
    saveTasks();

    // 4. Update UI
    li.classList.toggle('done', task.completed);
    updateProgress();
  });

  // --- Task name ---
  const name = document.createElement('span');
  name.className   = 'task-name';
  name.textContent = task.name;

  // --- Delete button ---
  const del = document.createElement('button');
  del.className = 'task-delete';
  del.innerHTML = '✕';
  del.setAttribute('aria-label', 'Delete task');

  del.addEventListener('click', () => {
    // Animate out
    li.style.animation = 'slideIn .3s reverse both';
    setTimeout(() => {
      // Remove from state
      tasks = tasks.filter(t => t.id !== task.id);
      // Persist
      saveTasks();
      // Remove from DOM
      li.remove();
      toggleEmpty(taskList, tasksEmpty);
      updateProgress();
    }, 280);
  });

  li.appendChild(check);
  li.appendChild(name);
  li.appendChild(del);
  taskList.appendChild(li);
}

/**
 * Read input, create task object, update state, persist, render.
 */
function addTask() {
  const name = taskInput.value.trim();
  if (!name) { shake(taskInput); return; }

  const task = { id: uid(), name, completed: false };

  // Update state
  tasks.push(task);

  // Persist
  saveTasks();

  // Render new item
  renderTask(task);

  // Reset input
  taskInput.value = '';
  taskInput.focus();

  toggleEmpty(taskList, tasksEmpty);
  updateProgress();
}

/* ============================================================
   HABITS (Bad Habits — "Avoid These")
   ============================================================ */

/**
 * Build and append a habit <li> element.
 * Includes a TRIGGER button that applies the penalty to today's score.
 * @param {{ id: string, name: string, penalty: number }} habit
 */
function renderHabit(habit) {
  const li = document.createElement('li');
  li.className = 'task-item habit-item';
  li.dataset.id = habit.id;

  // --- Habit name ---
  const name = document.createElement('span');
  name.className   = 'task-name';
  name.textContent = habit.name;

  // --- Penalty badge ---
  const pen = document.createElement('span');
  pen.className   = 'task-penalty';
  pen.textContent = `-${habit.penalty}%`;

  // --- Trigger button: clicking = "I did this bad habit" ---
  const trigger = document.createElement('button');
  trigger.className = 'habit-trigger-btn';
  trigger.textContent = 'TRIGGERED';
  trigger.setAttribute('aria-label', `Trigger penalty for: ${habit.name}`);

  trigger.addEventListener('click', () => {
    // 1. Record this specific habit's penalty as a named entry
    addTodayPenalty(habit.id, habit.penalty);

    // 2. Visual flash on the row
    li.classList.add('habit-triggered');
    setTimeout(() => li.classList.remove('habit-triggered'), 600);

    // 3. Show toast feedback
    showToast(`⚠ Penalty applied: -${habit.penalty}% for "${habit.name}"`);

    // 4. Instantly recalculate and update everything
    updateProgress();
  });

  // --- Delete button ---
  const del = document.createElement('button');
  del.className = 'task-delete';
  del.innerHTML = '✕';
  del.setAttribute('aria-label', 'Delete habit');

  del.addEventListener('click', () => {
    li.style.animation = 'slideIn .3s reverse both';
    setTimeout(() => {
      // Remove habit from state
      habits = habits.filter(h => h.id !== habit.id);
      saveHabits();

      // Purge this habit's penalty entries from today — no ghost penalties
      removeTodayPenaltiesForHabit(habit.id);

      li.remove();
      toggleEmpty(habitList, habitsEmpty);
      updateProgress(); // recalculates with cleaned penalty data
    }, 280);
  });

  li.appendChild(name);
  li.appendChild(pen);
  li.appendChild(trigger);
  li.appendChild(del);
  habitList.appendChild(li);
}

/**
 * Read inputs, create habit object, update state, persist, render.
 * Both name and a positive penalty value are required.
 */
function addHabit() {
  const name    = habitInput.value.trim();
  const penalty = parseInt(penaltyInput.value, 10);

  // Validate: both fields required; penalty must be a positive number
  if (!name)                          { shake(habitInput);   return; }
  if (!penalty || penalty <= 0)       { shake(penaltyInput); return; }

  const habit = { id: uid(), name, penalty };

  habits.push(habit);
  saveHabits();

  renderHabit(habit);

  habitInput.value   = '';
  penaltyInput.value = '';
  habitInput.focus();

  toggleEmpty(habitList, habitsEmpty);
  updateProgress();
}

/* ============================================================
   CALENDAR — build grid + colour cells from stored progress
   ============================================================ */

/**
 * Colour class derived from a stored percentage.
 * @param {number} pct
 * @returns {string} CSS class name
 */
/**
 * Colour class derived from stored color name.
 * @param {string} color - 'green', 'blue', 'black'
 * @returns {string} CSS class name
 */
function progressClass(color) {
  if (color === 'green') return 'cal-perfect';
  if (color === 'blue')  return 'cal-good';
  if (color === 'black') return 'cal-black';
  return '';
}

/**
 * Build the full calendar grid for the current month.
 * Call once on init; use refreshCalendarCells() for real-time updates.
 */
function buildCalendar() {
  const now   = new Date();
  const year  = now.getFullYear();
  const month = now.getMonth();
  const today = now.getDate();

  calMonthLabel.textContent = now
    .toLocaleString('default', { month: 'long', year: 'numeric' })
    .toUpperCase();

  const firstDay    = new Date(year, month, 1).getDay(); // 0 = Sunday
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const offset      = firstDay === 0 ? 6 : firstDay - 1; // Mon = col 0

  console.log(`[NOVA Debug] Calendar Month: ${month + 1}, Days In Month: ${daysInMonth}, Grid Offset: ${offset}`);

  // Clear existing cells
  calendarGrid.innerHTML = '';

  // Load stored progress data
  const calData = loadCalendarData();
  const yyyy    = String(year);
  const mm      = String(month + 1).padStart(2, '0');

  // Empty leading cells
  for (let i = 0; i < offset; i++) {
    const cell = document.createElement('div');
    cell.className = 'calendar-day empty';
    calendarGrid.appendChild(cell);
  }

  // Day cells
  console.log(`[NOVA Debug] Generating ${daysInMonth} calendar days...`);
  for (let d = 1; d <= daysInMonth; d++) {
    const cell    = document.createElement('div');
    const dateKey = `${yyyy}-${mm}-${String(d).padStart(2, '0')}`;
    const entry   = calData[dateKey];
    
    // Support both new {score, color} and legacy format during build
    let color = '';
    let score = null;
    if (entry !== undefined) {
      if (typeof entry === 'object') {
        color = entry.color;
        score = entry.score;
      } else {
        // Legacy fallback logic
        const pct = Number(entry);
        score = pct;
        if (pct === 100) color = 'green';
        else if (pct >= 70) color = 'blue';
        else if (pct >= 1) color = 'black'; 
      }
    }

    const pctCls  = color ? progressClass(color) : '';
    const todayCls = (d === today) ? ' today' : '';

    cell.className   = `calendar-day${todayCls}${pctCls ? ' ' + pctCls : ''}`;
    cell.textContent = d;
    cell.dataset.date = dateKey;
    cell.setAttribute('aria-label', `Day ${d}${score !== null ? ': ' + score + '%' : ''}`);
    calendarGrid.appendChild(cell);
  }
  console.log('[NOVA Debug] Calendar generation complete.');
}

/**
 * Re-colour only the existing day cells using latest stored progress.
 * Called by updateProgress() on every change — avoids full rebuild.
 */
function refreshCalendarCells() {
  const calData = loadCalendarData();
  const dayCells = calendarGrid.querySelectorAll('.calendar-day:not(.empty)');

  dayCells.forEach(cell => {
    const key    = cell.dataset.date;
    const entry  = calData[key];

    // Remove old progress classes
    cell.classList.remove('cal-perfect', 'cal-good', 'cal-partial', 'cal-black');

    if (entry !== undefined) {
      let color = '';
      let score = 0;

      if (typeof entry === 'object') {
        color = entry.color;
        score = entry.score;
      } else {
        // Legacy fallback
        score = Number(entry);
        if (score === 100) color = 'green';
        else if (score >= 70) color = 'blue';
        else color = 'black';
      }

      const cls = progressClass(color);
      if (cls) cell.classList.add(cls);
      cell.setAttribute('aria-label', `Day ${cell.textContent}: ${score}%`);
    }
  });
}

/* ============================================================
   DATE DISPLAY
   ============================================================ */

function setDateDisplay() {
  const now = new Date();
  progressDate.textContent = now.toLocaleDateString('en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  }).toUpperCase();
}

/* ============================================================
   SHAKE KEYFRAME — injected once at runtime
   ============================================================ */
(function injectShakeKeyframe() {
  const style = document.createElement('style');
  style.textContent = `
    @keyframes shakeInput {
      0%,100% { transform: translateX(0); }
      20%      { transform: translateX(-8px); }
      40%      { transform: translateX(8px); }
      60%      { transform: translateX(-5px); }
      80%      { transform: translateX(5px); }
    }
  `;
  document.head.appendChild(style);
})();

/* ============================================================
   SMART PUNISHMENT SYSTEM — Consecutive bad-day streak tracker
   ============================================================ */

/**
 * Load the streak object from LocalStorage.
 * Shape: { count: number, lastDate: "YYYY-MM-DD" }
 * @returns {{ count: number, lastDate: string }}
 */
function loadStreak() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.streak));
    if (
      raw !== null &&
      typeof raw === 'object' &&
      typeof raw.count    === 'number' &&
      typeof raw.lastDate === 'string'
    ) return raw;
  } catch { /* fall through */ }
  return { count: 0, lastDate: '' };
}

/**
 * Persist the streak object.
 * @param {{ count: number, lastDate: string }} streak
 */
function saveStreak(streak) {
  localStorage.setItem(STORAGE_KEYS.streak, JSON.stringify(streak));
}

/**
 * Compute the current failure streak using the stored calendar scores
 * going backwards from yesterday.  Today's score is passed in so we
 * don't need to wait for the next calendar write.
 *
 * Logic:
 *  - Walk backwards day-by-day through calendar data.
 *  - Count consecutive days where score < 70.
 *  - Stop at the first day with score >= 70 or with no stored data.
 *
 * @param {number} todayScore  0-100
 * @returns {number} consecutive bad-day count INCLUDING today
 */
function computeFailureStreak(todayScore) {
  const calData = loadCalendarData();
  let streak    = 0;
  const cursor  = new Date();

  // Walk backwards (today first, then yesterday, etc.)
  for (let i = 0; i < 365; i++) {
    const yyyy  = cursor.getFullYear();
    const mm    = String(cursor.getMonth() + 1).padStart(2, '0');
    const dd    = String(cursor.getDate()).padStart(2, '0');
    const key   = `${yyyy}-${mm}-${dd}`;

    // For today use the live score; for past days use stored calendar
    const score = (i === 0) ? todayScore : calData[key];

    // No record for this day → streak ends
    if (score === undefined || score === null) break;

    if (score < 70) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      // Good day found → streak ends (don't count this day)
      break;
    }
  }

  return streak;
}

/**
 * Update (or hide) the streak warning banner based on today's finalScore.
 * Called by updateProgress() on every change.
 * @param {number} finalScore  0-100
 */
function updateStreakBanner(finalScore) {
  if (!streakBanner) return;

  const streak = computeFailureStreak(finalScore);

  // Persist for potential future use (analytics, etc.)
  saveStreak({ count: streak, lastDate: todayKey() });
  console.log(`[NOVA] Failure streak: ${streak} day(s)`);

  // ── Determine which state to show ───────────────────────────

  // 🏆 Perfect day — neon green appreciation (takes highest priority)
  if (finalScore === 100) {
    streakBanner.className = 'streak-banner streak-banner--perfect';
    streakBanner.innerHTML = `
      <span class="streak-icon" aria-hidden="true">🏆</span>
      <div class="streak-msg-wrap">
        <span class="streak-msg">Outstanding! You achieved a perfect score today. Absolute discipline!</span>
        <span class="streak-sub">Elite performance. Keep this energy going tomorrow.</span>
      </div>
    `;
    return;
  }

  if (streak === 0) {
    // Good day — hide banner
    streakBanner.className = 'streak-banner streak-banner--hidden';
    streakBanner.innerHTML = '';
    return;
  }

  if (streak === 1) {
    streakBanner.className = 'streak-banner streak-banner--warning';
    streakBanner.innerHTML = `
      <span class="streak-icon" aria-hidden="true">⚡</span>
      <span class="streak-msg">Warning: You had a low productivity day. Stay focused tomorrow.</span>
    `;
    return;
  }

  // streak >= 2
  streakBanner.className = 'streak-banner streak-banner--alert';
  streakBanner.innerHTML = `
    <span class="streak-icon" aria-hidden="true">🚨</span>
    <div class="streak-msg-wrap">
      <span class="streak-msg">Alert: ${streak} consecutive low-performance days. Fix your discipline immediately.</span>
      <span class="streak-sub">Small improvements today prevent failure tomorrow.</span>
    </div>
  `;
}

/* ============================================================
   DAILY REPORT SYSTEM
   ============================================================ */

/**
 * Populate every slot in the report modal with fresh data.
 * Safe to call whether modal is open or closed.
 *
 * @param {number} taskPct      Raw task completion % (before penalties)
 * @param {number} todayPenalty Accumulated penalty total for today
 * @param {number} finalScore   Clamped final score (0–100)
 * @param {number} done         Count of completed tasks
 * @param {number} total        Count of all tasks
 */
function buildReport(taskPct, todayPenalty, finalScore, done, total) {
  const missed = total - done;
  const circumference = 263.89; // 2π × r(42)

  // ── Date label ──────────────────────────────────────────
  if (reportDateLabel) {
    reportDateLabel.textContent = new Date().toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'
    }).toUpperCase();
  }

  // ── Ring ────────────────────────────────────────────────
  if (reportRingFill) {
    reportRingFill.style.strokeDashoffset =
      circumference - (circumference * finalScore / 100);
    // Colour ring based on score
    const ringColor = finalScore === 100 ? '#00f07a'
                    : finalScore >= 70   ? '#00b4ff'
                    : '#ff3c5a';
    reportRingFill.style.stroke = ringColor;
    reportRingFill.style.filter = `drop-shadow(0 0 6px ${ringColor})`;
  }

  // ── Score + rating ───────────────────────────────────────
  if (reportFinalScore) reportFinalScore.textContent = finalScore + '%';
  if (reportRating) {
    const ratingText = total === 0 ? '—' : getRating(finalScore);
    reportRating.textContent = ratingText;
    // Colour the rating text
    reportRating.style.color = finalScore === 100 ? '#00f07a'
                             : finalScore >= 70   ? '#00b4ff'
                             : '#ff3c5a';
  }

  // ── Stats grid ──────────────────────────────────────────
  if (rptTotal)   rptTotal.textContent   = total;
  if (rptDone)    rptDone.textContent    = done;
  if (rptMissed)  rptMissed.textContent  = missed;
  if (rptTaskPct) rptTaskPct.textContent = taskPct + '%';
  if (rptPenalty) rptPenalty.textContent = todayPenalty;
  if (rptScore)   rptScore.textContent   = finalScore + '%';

  // ── Helper: render a breakdown list ─────────────────────────
  function fillList(ul, emptyEl, items) {
    if (!ul || !emptyEl) return;
    ul.innerHTML = '';
    if (items.length === 0) {
      emptyEl.style.display = 'block';
    } else {
      emptyEl.style.display = 'none';
      items.forEach(({ text, sub, color }) => {
        const li = document.createElement('li');
        li.className = 'report-list-item';
        li.innerHTML = `
          <span class="rli-dot" style="background:${color};box-shadow:0 0 6px ${color}"></span>
          <span class="rli-text">${text}</span>
          ${sub ? `<span class="rli-sub">${sub}</span>` : ''}
        `;
        ul.appendChild(li);
      });
    }
  }

  // ── Completed tasks ───────────────────────────────────────
  fillList(
    rptCompletedList, rptCompletedEmpty,
    tasks.filter(t => t.completed).map(t => ({ text: t.name, color: '#00dc78' }))
  );

  // ── Missed tasks ────────────────────────────────────────
  fillList(
    rptMissedList, rptMissedEmpty,
    tasks.filter(t => !t.completed).map(t => ({ text: t.name, color: '#ff3c5a' }))
  );

  // ── Triggered habits (from today's penalty entries) ───────────
  const penaltyEntries = loadPenaltyData()[todayKey()] || [];
  const habitItems = penaltyEntries.map(entry => {
    const habit = habits.find(h => h.id === entry.habitId);
    const name  = habit ? habit.name : `Unknown habit (id: ${entry.habitId})`;
    return { text: name, sub: `-${entry.penalty}%`, color: '#ffa000' };
  });
  fillList(rptHabitsList, rptHabitsEmpty, habitItems);
}

/* ============================================================
   MOBILE NAVIGATION
   ============================================================ */

function openMobileNav() {
  if (!mobileNav || !navOverlay) return;
  mobileNav.classList.add('open');
  navOverlay.hidden = false;
  // Trigger layout to allow transition
  void navOverlay.offsetWidth;
  navOverlay.classList.add('visible');
  document.body.style.overflow = 'hidden'; // prevent scroll
}

function closeMobileNav() {
  if (!mobileNav || !navOverlay) return;
  mobileNav.classList.remove('open');
  navOverlay.classList.remove('visible');
  setTimeout(() => {
    navOverlay.hidden = true;
    document.body.style.overflow = '';
  }, 300); // match CSS transition duration
}

function navigateTo(sectionId) {
  // Navigation guard for active sessions
  if (currentSession.active && sectionId !== 'timer') {
    abandonSession();
    return;
  }

  // Update active link
  navLinks.forEach(link => {
    if (link.dataset.target === sectionId) {
      link.classList.add('active');
    } else {
      link.classList.remove('active');
    }
  });

  // Update active section
  console.log(`[NOVA] Navigating to section: ${sectionId}`);
  mobileSections.forEach(section => {
    if (section.id === sectionId) {
      section.classList.add('active-section');
    } else {
      section.classList.remove('active-section');
    }
  });

  if (sectionId === 'calendar') {
    buildCalendar();
  }

  closeMobileNav();
}

/* ============================================================
   TIMER SYSTEM
   ============================================================ */

let timerInterval;
let timerSeconds = 15 * 60;
let timerRunning = false;
let currentPreset = 15;

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateTimerDisplay() {
  if (timerDisplay) {
    timerDisplay.textContent = formatTime(timerSeconds);
  }
}

function setTimerPreset(minutes) {
  currentPreset = minutes;
  timerSeconds = minutes * 60;
  timerRunning = false;
  clearInterval(timerInterval);
  
  if (timerStartBtn) timerStartBtn.style.display = 'inline-block';
  if (timerPauseBtn) timerPauseBtn.style.display = 'none';
  if (timerStatus) timerStatus.textContent = 'READY';
  if (timerDisplay) timerDisplay.classList.remove('flash');

  // Update preset buttons visually
  if (timerPresets) {
    timerPresets.forEach(btn => {
      if (parseInt(btn.dataset.time, 10) === minutes) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
  }

  updateTimerDisplay();
}

function startTimer() {
  if (timerRunning) return;
  if (timerSeconds <= 0) return;

  timerRunning = true;
  if (timerStartBtn) timerStartBtn.style.display = 'none';
  if (timerPauseBtn) timerPauseBtn.style.display = 'inline-block';
  if (timerStatus) timerStatus.textContent = 'FOCUS MODE ACTIVE';
  if (timerDisplay) timerDisplay.classList.remove('flash');

  timerInterval = setInterval(() => {
    timerSeconds--;
    updateTimerDisplay();

    if (timerSeconds <= 0) {
      completeTimer();
    }
  }, 1000);
}

function pauseTimer() {
  if (!timerRunning) return;
  timerRunning = false;
  clearInterval(timerInterval);
  if (timerStartBtn) timerStartBtn.style.display = 'inline-block';
  if (timerPauseBtn) timerPauseBtn.style.display = 'none';
  if (timerStatus) timerStatus.textContent = 'PAUSED';
}

function resetTimer() {
  setTimerPreset(currentPreset);
}

function completeTimer() {
  timerRunning = false;
  clearInterval(timerInterval);
  if (timerStartBtn) timerStartBtn.style.display = 'inline-block';
  if (timerPauseBtn) timerPauseBtn.style.display = 'none';
  if (timerStatus) timerStatus.textContent = 'SESSION COMPLETE';
  if (timerDisplay) timerDisplay.classList.add('flash');

  // Reward: +5%
  addTodayBonus(5);
  showToast('Timer Complete! +5% Bonus added to your score.');
  updateProgress();

  // If a session was active, show the complete screen
  if (currentSession.active) {
    showSessionComplete();
  }
}

/* ============================================================
   SESSION SYSTEM
   ============================================================ */

let currentSession = {
  active: false,
  taskId: null,
  duration: 15,
  startTime: null
};

function openSessionModal() {
  if (!sessionOverlay) return;
  
  // Populate tasks
  if (sessionTaskSelect) {
    sessionTaskSelect.innerHTML = '';
    const incompleteTasks = tasks.filter(t => !t.completed);
    
    if (incompleteTasks.length === 0) {
      sessionTaskSelect.style.display = 'none';
      if (sessionNoTasks) sessionNoTasks.style.display = 'block';
    } else {
      sessionTaskSelect.style.display = 'block';
      if (sessionNoTasks) sessionNoTasks.style.display = 'none';
      
      incompleteTasks.forEach(task => {
        const opt = document.createElement('option');
        opt.value = task.id;
        opt.textContent = task.name;
        sessionTaskSelect.appendChild(opt);
      });
    }
  }

  sessionOverlay.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeSessionModal() {
  if (!sessionOverlay) return;
  sessionOverlay.hidden = true;
  document.body.style.overflow = '';
}

function startSession() {
  const taskId = sessionTaskSelect.value;
  const durationBtn = document.querySelector('.session-duration-btn.active');
  const minutes = durationBtn ? parseInt(durationBtn.dataset.min, 10) : 15;

  if (!taskId) {
    showToast('Please select a task to focus on.');
    return;
  }

  currentSession = {
    active: true,
    taskId: taskId,
    duration: minutes,
    startTime: Date.now()
  };

  // Lock UI
  document.body.classList.add('session-active');
  closeSessionModal();

  // Initialize timer
  setTimerPreset(minutes);
  
  // Navigate to timer section and start
  navigateTo('timer');
  startTimer();

  showToast(`Session locked in: ${minutes} minutes of focus.`);
}

function showSessionComplete() {
  if (!sessionCompleteOverlay) return;
  sessionCompleteOverlay.hidden = false;
  document.body.style.overflow = 'hidden';
}

function exitSession() {
  currentSession.active = false;
  document.body.classList.remove('session-active');
  if (sessionCompleteOverlay) sessionCompleteOverlay.hidden = true;
  document.body.style.overflow = '';
  navigateTo('dashboard');
}

function markSessionTaskComplete() {
  if (currentSession.taskId) {
    const task = tasks.find(t => t.id === currentSession.taskId);
    if (task) {
      task.completed = true;
      saveTasks();
      
      // Update UI
      if (taskList) {
        const li = taskList.querySelector(`[data-id="${task.id}"]`);
        if (li) {
          const cb = li.querySelector('.task-check');
          if (cb) cb.checked = true;
          li.classList.add('completed');
        }
      }
      updateProgress();
      showToast('Task marked as complete!');
    }
  }
  exitSession();
}

function abandonSession() {
  if (confirm('Session in progress. Are you sure you want to abandon it? Progress will not be saved.')) {
    pauseTimer();
    currentSession.active = false;
    document.body.classList.remove('session-active');
    navigateTo('dashboard');
    showToast('Session abandoned.');
    return true;
  }
  return false;
}

/* ============================================================
   WEEKLY PLAN SYSTEM
   ============================================================ */

/**
 * Reliable weekday mapping.
 */
function getTodayName() {
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return days[new Date().getDay()];
}

/**
 * Check if the day has changed since last load.
 * If so, inject today's weekly template into active tasks.
 * This is now more of a safety backup, as snapshotting happens in init.
 */
function syncDailyTemplate() {
  const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.tasks));
  const today = todayKey();
  
  // If no data exists OR the date has changed, reload from template
  if (!raw || (raw.date && raw.date !== today) || (Array.isArray(raw))) {
    console.log('[NOVA] Day changed or no data, reloading from template...');
    reloadTodayTasksFromTemplate(false); // false = don't render yet
  }
}

/**
 * Reload active tasks from the current day's template and refresh UI.
 * Performs a deep copy of template tasks.
 */
function reloadTodayTasksFromTemplate(shouldRender = true) {
  const todayName = getTodayName();
  const todayDate = todayKey();
  const template  = weeklyPlan[todayName] || [];
  
  console.log(`[NOVA] Snapshotting template for ${todayName} (${todayDate})`);
  
  // Deep copy template tasks into active state
  tasks = template.map(t => ({ 
    id: uid(), 
    name: t.name, 
    completed: false 
  }));
  
  saveTasks();
  
  // Re-render UI if requested
  if (shouldRender) {
    if (taskList) taskList.innerHTML = '';
    tasks.forEach(renderTask);
    toggleEmpty(taskList, tasksEmpty);
    updateProgress();
  }
}

function renderWeeklyTasks() {
  if (!weeklyTaskList || !weeklyTasksEmpty) return;
  weeklyTaskList.innerHTML = '';
  const dayTasks = weeklyPlan[currentWeeklyDay] || [];
  
  dayTasks.forEach(task => {
    const li = document.createElement('li');
    li.className = 'task-item';
    li.dataset.id = task.id;
    
    const label = document.createElement('label');
    label.className = 'task-label';
    
    const name = document.createElement('span');
    name.className = 'task-name';
    name.textContent = task.name;
    
    label.appendChild(name);
    
    const del = document.createElement('button');
    del.className = 'task-delete';
    del.innerHTML = '&#10005;';
    del.setAttribute('aria-label', 'Delete template task');
    
    del.addEventListener('click', () => {
      li.style.animation = 'slideIn .3s reverse both';
      setTimeout(() => {
        weeklyPlan[currentWeeklyDay] = (weeklyPlan[currentWeeklyDay] || []).filter(t => t.id !== task.id);
        saveWeeklyPlan();
        li.remove();
        toggleEmpty(weeklyTaskList, weeklyTasksEmpty);
        
        console.log(`[NOVA] Deleted task from ${currentWeeklyDay} template`);
        if (currentWeeklyDay === getTodayName()) {
          reloadTodayTasksFromTemplate();
        }
      }, 280);
    });
    
    li.appendChild(label);
    li.appendChild(del);
    weeklyTaskList.appendChild(li);
  });
  
  toggleEmpty(weeklyTaskList, weeklyTasksEmpty);
}

function addWeeklyTask() {
  if (!weeklyTaskInput) return;
  const name = weeklyTaskInput.value.trim();
  if (!name) { 
    weeklyTaskInput.classList.remove('shake');
    void weeklyTaskInput.offsetWidth;
    weeklyTaskInput.classList.add('shake');
    return; 
  }
  
  if (!weeklyPlan[currentWeeklyDay]) {
    weeklyPlan[currentWeeklyDay] = [];
  }
  
  weeklyPlan[currentWeeklyDay].push({ id: uid(), name });
  saveWeeklyPlan();
  console.log(`[NOVA] Added task to ${currentWeeklyDay} template`);
  
  renderWeeklyTasks();
  
  if (currentWeeklyDay === getTodayName()) {
    reloadTodayTasksFromTemplate();
  }
  
  weeklyTaskInput.value = '';
  weeklyTaskInput.focus();
}

function openWeeklyPlan() {
  if (!weeklyOverlay) return;
  
  // Set to today's weekday initially
  const todayName = getTodayName();
  currentWeeklyDay = todayName;
  
  weeklyTabs.forEach(tab => {
    if (tab.dataset.day === currentWeeklyDay) {
      tab.classList.add('active');
    } else {
      tab.classList.remove('active');
    }
  });
  
  if (weeklyTaskInput) weeklyTaskInput.placeholder = `Enter a task for ${currentWeeklyDay}...`;
  renderWeeklyTasks();
  
  weeklyOverlay.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeWeeklyPlan() {
  if (!weeklyOverlay) return;
  weeklyOverlay.hidden = true;
  document.body.style.overflow = '';
}

/* ============================================================
   EVENT LISTENERS
   ============================================================ */
addTaskBtn.addEventListener('click', addTask);
taskInput.addEventListener('keydown', e => { if (e.key === 'Enter') addTask(); });

addHabitBtn.addEventListener('click', addHabit);
habitInput.addEventListener('keydown',   e => { if (e.key === 'Enter') addHabit(); });
penaltyInput.addEventListener('keydown', e => { if (e.key === 'Enter') addHabit(); });

// Mobile Navigation Events
if (hamburgerBtn) hamburgerBtn.addEventListener('click', openMobileNav);
if (closeNavBtn)  closeNavBtn.addEventListener('click', closeMobileNav);
if (navOverlay)   navOverlay.addEventListener('click', closeMobileNav);

navLinks.forEach(link => {
  link.addEventListener('click', (e) => {
    const target = e.currentTarget.dataset.target;
    navigateTo(target);
  });
});

// Timer events
if (timerStartBtn) timerStartBtn.addEventListener('click', startTimer);
if (timerPauseBtn) timerPauseBtn.addEventListener('click', pauseTimer);
if (timerResetBtn) timerResetBtn.addEventListener('click', resetTimer);

if (timerPresets) {
  timerPresets.forEach(btn => {
    btn.addEventListener('click', (e) => {
      const minutes = parseInt(e.currentTarget.dataset.time, 10);
      setTimerPreset(minutes);
    });
  });
}

// Weekly plan modal events
if (weeklyPlanOpenBtn) weeklyPlanOpenBtn.addEventListener('click', openWeeklyPlan);
if (weeklyCloseBtn)    weeklyCloseBtn.addEventListener('click', closeWeeklyPlan);
if (weeklyOverlay) {
  weeklyOverlay.addEventListener('click', e => {
    if (e.target === weeklyOverlay) closeWeeklyPlan();
  });
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && weeklyOverlay && !weeklyOverlay.hidden) closeWeeklyPlan();
});

if (addWeeklyTaskBtn) addWeeklyTaskBtn.addEventListener('click', addWeeklyTask);
if (weeklyTaskInput)  weeklyTaskInput.addEventListener('keydown', e => { if (e.key === 'Enter') addWeeklyTask(); });

// Session Events
if (startSessionOpenBtn) startSessionOpenBtn.addEventListener('click', openSessionModal);
if (sessionCloseBtn) sessionCloseBtn.addEventListener('click', closeSessionModal);
if (sessionConfirmBtn) sessionConfirmBtn.addEventListener('click', startSession);

if (sessionDurationBtns) {
  sessionDurationBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      sessionDurationBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
}

if (sessionMarkCompleteBtn) sessionMarkCompleteBtn.addEventListener('click', markSessionTaskComplete);
if (sessionAnotherBtn) sessionAnotherBtn.addEventListener('click', () => {
  if (sessionCompleteOverlay) sessionCompleteOverlay.hidden = true;
  openSessionModal();
});
if (sessionExitBtn) sessionExitBtn.addEventListener('click', exitSession);

weeklyTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    weeklyTabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    currentWeeklyDay = tab.dataset.day;
    if (weeklyTaskInput) weeklyTaskInput.placeholder = `Enter a task for ${currentWeeklyDay}...`;
    renderWeeklyTasks();
  });
});

/* ============================================================
   INIT — Load persisted data, render everything, update UI
   ============================================================ */
(function init() {
  const todayDate = todayKey();
  const todayName = getTodayName();
  console.log(`[NOVA] Init: ${todayName} (${todayDate})`);

  // 0. Load weekly plan and check if we need to sync today's template
  weeklyPlan = loadWeeklyPlan();
  syncDailyTemplate();

  // 1. Load state from LocalStorage
  tasks  = loadTasks();
  habits = loadHabits();

  const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.tasks));
  const source = (stored && stored.date === todayDate) ? 'STORAGE' : 'TEMPLATE (Syncing)';
  console.log(`[NOVA] Tasks loaded from ${source}`);

  // 2. Render persisted tasks
  tasks.forEach(renderTask);

  // 3. Render persisted habits
  habits.forEach(renderHabit);

  // 4. Show/hide empty states
  toggleEmpty(taskList,  tasksEmpty);
  toggleEmpty(habitList, habitsEmpty);

  // 5. Compute and display progress from loaded state
  //    (also triggers updateStreakBanner via updateProgress)
  updateProgress();

  // 6. Build calendar & date
  buildCalendar();
  setDateDisplay();

  // 7. Initial Timer display
  updateTimerDisplay();

  // 8. Notifications & Reminders
  NotificationManager.requestPermission();
  setInterval(checkReminders, 60000); // Check every minute
  checkReminders(); // Initial check
})();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("service-worker.js")
    .then(() => console.log("Service Worker Registered"));
}