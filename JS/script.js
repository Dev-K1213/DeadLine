const STORAGE_KEY = 'deadline_assignments_v1';
const COMPLETED_BLOCKS_KEY = 'deadline_completed_blocks_v1';
const DAILY_HOURS_KEY = 'deadline_daily_hours_v1';

const PRIORITY_RANK = {
  high: 3,
  medium: 2,
  low: 1
};

const PRIORITY_HOURS = {
  high: 3.0,
  medium: 2.0,
  low: 1.0
};

// DOM Elements
const form = document.getElementById('assignment-form');
const titleInput = document.getElementById('assignment-title');
const courseInput = document.getElementById('assignment-course');
const dueInput = document.getElementById('assignment-due');
const priorityInput = document.getElementById('assignment-priority');
const repeatSelect = document.getElementById('assignment-repeat');
const repeatWeeksInput = document.getElementById('repeat-weeks');

// Custom Date & Time Picker Elements
const pickerWrapper = document.getElementById('datetime-picker-wrapper');
const pickerTrigger = document.getElementById('due-picker-trigger');
const pickerDisplay = document.getElementById('due-picker-display');
const pickerPopover = document.getElementById('due-picker-popover');
const pickerPrevMonthBtn = document.getElementById('picker-prev-month');
const pickerNextMonthBtn = document.getElementById('picker-next-month');
const pickerMonthLabel = document.getElementById('picker-month-label');
const pickerDaysGrid = document.getElementById('picker-days-grid');
const pickerHourList = document.getElementById('picker-hour-list');
const pickerMinuteList = document.getElementById('picker-minute-list');
const pickerAmpmList = document.getElementById('picker-ampm-list');
const pickerEodBtn = document.getElementById('picker-eod-btn');
const pickerDoneBtn = document.getElementById('picker-done-btn');

const viewToggle = document.querySelector('.view-toggle');
const statusFilters = document.getElementById('status-filters');
const courseFilters = document.getElementById('course-filters');
const sortSelect = document.getElementById('sort-select');

const assignmentList = document.getElementById('assignment-list');
const calendarView = document.getElementById('calendar-view');
const calendarMonthLabel = document.getElementById('calendar-month-label');
const calendarGrid = document.getElementById('calendar-grid');
const prevMonthBtn = document.getElementById('prev-month-btn');
const nextMonthBtn = document.getElementById('next-month-btn');
const todayBtn = document.getElementById('today-btn');

const scheduleView = document.getElementById('schedule-view');
const dailyHoursInput = document.getElementById('daily-hours-input');
const regenerateScheduleBtn = document.getElementById('regenerate-schedule-btn');
const scheduleSummary = document.getElementById('schedule-summary');
const scheduleDays = document.getElementById('schedule-days');

const clearRecurringBtn = document.getElementById('clear-recurring-btn');
const clearBtn = document.getElementById('clear-btn');
const statRemaining = document.getElementById('stat-remaining');
const statUrgent = document.getElementById('stat-urgent');

// App State
let assignments = [];
let completedBlocks = {};
let activeView = 'list';
let activeStatus = 'all';
let activeCourse = 'all';
let activeSort = 'due';
let calendarDate = new Date();

// Date/Time Picker State (defaults to tomorrow at 11:59 PM)
const defaultTomorrow = new Date();
defaultTomorrow.setDate(defaultTomorrow.getDate() + 1);

let pickerState = {
  viewYear: defaultTomorrow.getFullYear(),
  viewMonth: defaultTomorrow.getMonth(),
  selectedDateKey: getDateKey(defaultTomorrow),
  hour12: 11,
  minute: 59,
  ampm: 'PM'
};

// Load & Save
function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  assignments = saved ? JSON.parse(saved) : [];

  const savedBlocks = localStorage.getItem(COMPLETED_BLOCKS_KEY);
  completedBlocks = savedBlocks ? JSON.parse(savedBlocks) : {};

  const savedHours = localStorage.getItem(DAILY_HOURS_KEY);
  if (savedHours) {
    dailyHoursInput.value = savedHours;
  }
}

function saveAssignments() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(assignments));
}

function saveCompletedBlocks() {
  localStorage.setItem(COMPLETED_BLOCKS_KEY, JSON.stringify(completedBlocks));
}

// Helpers
function getDateKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toLocalIsoString(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const mm = String(dateObj.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

function addWeeksToIso(isoLocalStr, weeksToAdd) {
  const base = new Date(isoLocalStr);
  if (isNaN(base.getTime())) return isoLocalStr;
  const next = new Date(base.getTime());
  next.setDate(base.getDate() + weeksToAdd * 7);
  return toLocalIsoString(next);
}

function getUrgency(dueStr, completed) {
  if (completed) {
    return { label: 'Done', badgeClass: 'badge-done', urgent: false };
  }

  const diffMs = new Date(dueStr).getTime() - Date.now();
  const diffHours = diffMs / (1000 * 60 * 60);

  if (diffMs < 0) {
    return { label: 'Overdue', badgeClass: 'badge-overdue', urgent: true };
  }
  if (diffHours <= 48) {
    const hours = Math.max(1, Math.round(diffHours));
    return { label: `Due in ${hours}h`, badgeClass: 'badge-soon', urgent: true };
  }

  const days = Math.round(diffHours / 24);
  return { label: `Due in ${days}d`, badgeClass: 'badge-normal', urgent: false };
}

function formatDueDate(dueStr) {
  const date = new Date(dueStr);
  if (isNaN(date.getTime())) return dueStr;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

// Custom Calendar + Scrollable Time Picker Logic
function initTimeScrollLists() {
  pickerHourList.innerHTML = '';
  for (let h = 1; h <= 12; h++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'time-option';
    btn.dataset.hour = String(h);
    btn.textContent = String(h).padStart(2, '0');
    pickerHourList.appendChild(btn);
  }

  pickerMinuteList.innerHTML = '';
  const minutes = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 59];
  minutes.forEach(m => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'time-option';
    btn.dataset.minute = String(m);
    btn.textContent = String(m).padStart(2, '0');
    pickerMinuteList.appendChild(btn);
  });
}

function syncPickerValue(scrollIntoView = false) {
  let hour24 = pickerState.hour12 % 12;
  if (pickerState.ampm === 'PM') hour24 += 12;

  const hh = String(hour24).padStart(2, '0');
  const mm = String(pickerState.minute).padStart(2, '0');
  const isoLocal = `${pickerState.selectedDateKey}T${hh}:${mm}`;

  dueInput.value = isoLocal;
  pickerDisplay.textContent = formatDueDate(isoLocal);

  pickerHourList.querySelectorAll('.time-option').forEach(btn => {
    const active = Number(btn.dataset.hour) === pickerState.hour12;
    btn.classList.toggle('active', active);
    if (active && scrollIntoView) {
      btn.scrollIntoView({ block: 'nearest' });
    }
  });

  pickerMinuteList.querySelectorAll('.time-option').forEach(btn => {
    const active = Number(btn.dataset.minute) === pickerState.minute;
    btn.classList.toggle('active', active);
    if (active && scrollIntoView) {
      btn.scrollIntoView({ block: 'nearest' });
    }
  });

  pickerAmpmList.querySelectorAll('.time-option').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.ampm === pickerState.ampm);
  });
}

function renderMiniCalendar() {
  const year = pickerState.viewYear;
  const month = pickerState.viewMonth;

  pickerMonthLabel.textContent = new Date(year, month, 1).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric'
  });

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();
  const todayKey = getDateKey(new Date());

  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;
  pickerDaysGrid.innerHTML = '';

  for (let i = 0; i < totalCells; i++) {
    let cellDate;
    let isOtherMonth = false;

    if (i < firstDay) {
      cellDate = new Date(year, month - 1, daysInPrevMonth - firstDay + i + 1);
      isOtherMonth = true;
    } else if (i >= firstDay + daysInMonth) {
      cellDate = new Date(year, month + 1, i - (firstDay + daysInMonth) + 1);
      isOtherMonth = true;
    } else {
      cellDate = new Date(year, month, i - firstDay + 1);
    }

    const key = getDateKey(cellDate);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mini-day-btn';
    if (isOtherMonth) btn.classList.add('other-month');
    if (key === todayKey) btn.classList.add('today');
    if (key === pickerState.selectedDateKey) btn.classList.add('selected');

    btn.dataset.date = key;
    btn.textContent = cellDate.getDate();
    pickerDaysGrid.appendChild(btn);
  }
}

function openPicker() {
  pickerPopover.classList.remove('hidden');
  pickerTrigger.setAttribute('aria-expanded', 'true');
  renderMiniCalendar();
  syncPickerValue(true);
}

function closePicker() {
  pickerPopover.classList.add('hidden');
  pickerTrigger.setAttribute('aria-expanded', 'false');
}

function setPickerDateFromKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  pickerState.selectedDateKey = dateKey;
  pickerState.viewYear = y;
  pickerState.viewMonth = m - 1;
  renderMiniCalendar();
  syncPickerValue(false);
}

// Picker Event Listeners
pickerTrigger.addEventListener('click', () => {
  if (pickerPopover.classList.contains('hidden')) {
    openPicker();
  } else {
    closePicker();
  }
});

pickerPrevMonthBtn.addEventListener('click', () => {
  const d = new Date(pickerState.viewYear, pickerState.viewMonth - 1, 1);
  pickerState.viewYear = d.getFullYear();
  pickerState.viewMonth = d.getMonth();
  renderMiniCalendar();
});

pickerNextMonthBtn.addEventListener('click', () => {
  const d = new Date(pickerState.viewYear, pickerState.viewMonth + 1, 1);
  pickerState.viewYear = d.getFullYear();
  pickerState.viewMonth = d.getMonth();
  renderMiniCalendar();
});

pickerDaysGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('.mini-day-btn');
  if (!btn) return;
  setPickerDateFromKey(btn.dataset.date);
});

pickerHourList.addEventListener('click', (e) => {
  const btn = e.target.closest('.time-option');
  if (!btn) return;
  pickerState.hour12 = Number(btn.dataset.hour);
  syncPickerValue(false);
});

pickerMinuteList.addEventListener('click', (e) => {
  const btn = e.target.closest('.time-option');
  if (!btn) return;
  pickerState.minute = Number(btn.dataset.minute);
  syncPickerValue(false);
});

pickerAmpmList.addEventListener('click', (e) => {
  const btn = e.target.closest('.time-option');
  if (!btn) return;
  pickerState.ampm = btn.dataset.ampm;
  syncPickerValue(false);
});

pickerEodBtn.addEventListener('click', () => {
  pickerState.hour12 = 11;
  pickerState.minute = 59;
  pickerState.ampm = 'PM';
  syncPickerValue(true);
});

pickerDoneBtn.addEventListener('click', () => {
  closePicker();
});

repeatSelect.addEventListener('change', () => {
  repeatWeeksInput.classList.toggle('hidden', repeatSelect.value !== 'weekly');
});

document.addEventListener('click', (e) => {
  if (!pickerWrapper.contains(e.target)) {
    closePicker();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closePicker();
  }
});

// Filtering & Sorting
function getFilteredAndSorted() {
  return assignments
    .filter(item => {
      if (activeCourse !== 'all' && item.course !== activeCourse) return false;
      if (activeStatus === 'completed') return item.completed;
      if (activeStatus === 'due-soon') return !item.completed && getUrgency(item.due, false).urgent;
      return true;
    })
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;

      const timeA = new Date(a.due).getTime();
      const timeB = new Date(b.due).getTime();

      if (activeSort === 'priority') {
        const rankA = PRIORITY_RANK[a.priority || 'medium'] || 2;
        const rankB = PRIORITY_RANK[b.priority || 'medium'] || 2;
        if (rankB !== rankA) return rankB - rankA;
        return timeA - timeB;
      }

      if (timeA !== timeB) return timeA - timeB;
      const rankA = PRIORITY_RANK[a.priority || 'medium'] || 2;
      const rankB = PRIORITY_RANK[b.priority || 'medium'] || 2;
      return rankB - rankA;
    });
}

function renderCourseButtons() {
  const uniqueCourses = Array.from(new Set(assignments.map(a => a.course))).sort();

  if (activeCourse !== 'all' && !uniqueCourses.includes(activeCourse)) {
    activeCourse = 'all';
  }

  courseFilters.innerHTML = '';

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = `filter-btn ${activeCourse === 'all' ? 'active' : ''}`;
  allBtn.dataset.course = 'all';
  allBtn.textContent = 'All Courses';
  courseFilters.appendChild(allBtn);

  uniqueCourses.forEach(course => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `filter-btn ${activeCourse === course ? 'active' : ''}`;
    btn.dataset.course = course;
    btn.textContent = course;
    courseFilters.appendChild(btn);
  });
}

// Render List View
function renderList(visible) {
  assignmentList.innerHTML = '';

  if (visible.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'assignment-item';
    empty.style.justifyContent = 'center';
    empty.style.color = 'var(--muted)';
    empty.textContent = 'No assignments found.';
    assignmentList.appendChild(empty);
    return;
  }

  visible.forEach(item => {
    const urgency = getUrgency(item.due, item.completed);
    const priority = item.priority || 'medium';
    const isWeekly = item.repeat === 'weekly';
    const weekLabel = isWeekly && item.seriesIndex && item.seriesTotal
      ? `Weekly (${item.seriesIndex}/${item.seriesTotal})`
      : 'Weekly';

    const li = document.createElement('li');
    li.className = `assignment-item ${item.completed ? 'completed' : ''}`;
    li.dataset.id = item.id;

    li.innerHTML = `
      <input type="checkbox" ${item.completed ? 'checked' : ''} aria-label="Mark ${item.title} complete">
      <div class="assignment-info">
        <div class="assignment-title"></div>
        <div class="assignment-meta">
          <span class="course-tag"></span>
          <span class="priority-tag priority-${priority}">${priority}</span>
          ${isWeekly ? `<span class="repeat-tag">${weekLabel}</span>` : ''}
          <span>${formatDueDate(item.due)}</span>
        </div>
      </div>
      <span class="badge ${urgency.badgeClass}">${urgency.label}</span>
      <button type="button" class="delete-btn">Delete</button>
    `;

    li.querySelector('.assignment-title').textContent = item.title;
    li.querySelector('.course-tag').textContent = item.course;

    assignmentList.appendChild(li);
  });
}

// Render Main Calendar View
function renderCalendar(visible) {
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();

  calendarMonthLabel.textContent = new Date(year, month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric'
  });

  const byDate = {};
  visible.forEach(item => {
    const d = new Date(item.due);
    if (isNaN(d.getTime())) return;
    const key = getDateKey(d);
    if (!byDate[key]) byDate[key] = [];
    byDate[key].push(item);
  });

  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();
  const todayKey = getDateKey(new Date());

  const totalCells = Math.ceil((firstDayOfMonth + daysInMonth) / 7) * 7;
  calendarGrid.innerHTML = '';

  for (let i = 0; i < totalCells; i++) {
    const cell = document.createElement('div');
    cell.className = 'calendar-day';

    let cellDate;
    if (i < firstDayOfMonth) {
      const dayNum = daysInPrevMonth - firstDayOfMonth + i + 1;
      cellDate = new Date(year, month - 1, dayNum);
      cell.classList.add('other-month');
    } else if (i >= firstDayOfMonth + daysInMonth) {
      const dayNum = i - (firstDayOfMonth + daysInMonth) + 1;
      cellDate = new Date(year, month + 1, dayNum);
      cell.classList.add('other-month');
    } else {
      const dayNum = i - firstDayOfMonth + 1;
      cellDate = new Date(year, month, dayNum);
    }

    const key = getDateKey(cellDate);
    if (key === todayKey) {
      cell.classList.add('today');
    }

    cell.dataset.date = key;

    const numEl = document.createElement('div');
    numEl.className = 'day-number';
    numEl.textContent = cellDate.getDate();
    cell.appendChild(numEl);

    const dayEvents = byDate[key] || [];
    dayEvents.forEach(item => {
      const priority = item.priority || 'medium';
      const prefix = item.repeat === 'weekly' ? '↻ ' : '';
      const ev = document.createElement('div');
      ev.className = `cal-event priority-${priority} ${item.completed ? 'completed' : ''}`;
      ev.dataset.id = item.id;
      ev.title = `${item.course}: ${item.title} (${formatDueDate(item.due)}) — Click to toggle done`;
      ev.textContent = `${prefix}${item.course}: ${item.title}`;
      cell.appendChild(ev);
    });

    calendarGrid.appendChild(cell);
  }
}

// Automatic Study Schedule Generator
function generateStudySchedule() {
  const maxDailyHours = Math.max(0.5, parseFloat(dailyHoursInput.value) || 3);
  localStorage.setItem(DAILY_HOURS_KEY, String(maxDailyHours));

  const pending = assignments
    .filter(a => !a.completed && (activeCourse === 'all' || a.course === activeCourse))
    .map(a => {
      const dueDate = new Date(a.due);
      const priority = a.priority || 'medium';
      const rank = PRIORITY_RANK[priority] || 2;
      const estHours = PRIORITY_HOURS[priority] || 2.0;

      const hoursUntilDue = Math.max(1, (dueDate.getTime() - Date.now()) / (1000 * 60 * 60));
      const urgencyScore = (rank * 100) + (1000 / hoursUntilDue);

      return { ...a, dueDate, priority, rank, estHours, urgencyScore };
    })
    .sort((a, b) => b.urgencyScore - a.urgencyScore);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const days = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    days.push({
      key: getDateKey(d),
      date: d,
      usedHours: 0,
      blocks: []
    });
  }

  let unscheduledHours = 0;

  pending.forEach(task => {
    let remainingHours = task.estHours;

    const dueDay = new Date(task.dueDate);
    dueDay.setHours(0, 0, 0, 0);

    const eligibleDays = days.filter(day => day.date.getTime() <= Math.max(today.getTime(), dueDay.getTime()));
    const targetDays = eligibleDays.length > 0 ? eligibleDays : [days[0]];

    const idealChunk = Math.max(0.5, Math.ceil((remainingHours / targetDays.length) * 2) / 2);

    for (const day of targetDays) {
      if (remainingHours <= 0) break;
      const spare = Math.round((maxDailyHours - day.usedHours) * 2) / 2;
      if (spare <= 0) continue;

      const alloc = Math.min(remainingHours, spare, idealChunk);
      if (alloc > 0) {
        day.usedHours += alloc;
        remainingHours -= alloc;
        day.blocks.push({
          blockId: `${task.id}_${day.key}`,
          taskId: task.id,
          title: task.title,
          course: task.course,
          priority: task.priority,
          hours: alloc,
          dueLabel: formatDueDate(task.due)
        });
      }
    }

    for (const day of targetDays) {
      if (remainingHours <= 0) break;
      const spare = Math.round((maxDailyHours - day.usedHours) * 2) / 2;
      if (spare <= 0) continue;

      const alloc = Math.min(remainingHours, spare);
      day.usedHours += alloc;
      remainingHours -= alloc;

      const existing = day.blocks.find(b => b.taskId === task.id);
      if (existing) {
        existing.hours += alloc;
      } else {
        day.blocks.push({
          blockId: `${task.id}_${day.key}`,
          taskId: task.id,
          title: task.title,
          course: task.course,
          priority: task.priority,
          hours: alloc,
          dueLabel: formatDueDate(task.due)
        });
      }
    }

    if (remainingHours > 0) {
      unscheduledHours += remainingHours;
      const fallbackDay = targetDays[targetDays.length - 1];
      fallbackDay.usedHours += remainingHours;
      const existing = fallbackDay.blocks.find(b => b.taskId === task.id);
      if (existing) {
        existing.hours += remainingHours;
      } else {
        fallbackDay.blocks.push({
          blockId: `${task.id}_${fallbackDay.key}`,
          taskId: task.id,
          title: task.title,
          course: task.course,
          priority: task.priority,
          hours: remainingHours,
          dueLabel: formatDueDate(task.due)
        });
      }
    }
  });

  renderSchedule(days, pending.length, unscheduledHours, maxDailyHours);
}

function renderSchedule(days, taskCount, overflowHours, maxDailyHours) {
  const activeDays = days.filter(d => d.blocks.length > 0);
  const totalPlannedHours = activeDays.reduce((sum, d) => sum + d.usedHours, 0);

  scheduleSummary.innerHTML = `
    <span class="summary-pill">${taskCount} pending assignments</span>
    <span class="summary-pill">${totalPlannedHours.toFixed(1)} hrs total workload</span>
    <span class="summary-pill">${activeDays.length} study days scheduled</span>
    ${overflowHours > 0 ? `<span class="summary-pill warn">+${overflowHours.toFixed(1)} hrs exceeds ${maxDailyHours}h/day cap</span>` : ''}
  `;

  scheduleDays.innerHTML = '';

  if (activeDays.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'assignment-item';
    empty.style.justifyContent = 'center';
    empty.style.color = 'var(--muted)';
    empty.textContent = 'No pending assignments to schedule.';
    scheduleDays.appendChild(empty);
    return;
  }

  const todayKey = getDateKey(new Date());

  activeDays.forEach(day => {
    const card = document.createElement('div');
    card.className = 'schedule-day-card';

    const isToday = day.key === todayKey;
    const dateLabel = isToday
      ? `Today — ${day.date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}`
      : day.date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

    const header = document.createElement('div');
    header.className = 'schedule-day-header';
    header.innerHTML = `
      <span>${dateLabel}</span>
      <span class="schedule-day-hours">${day.usedHours.toFixed(1)} / ${maxDailyHours} hrs</span>
    `;
    card.appendChild(header);

    const blocksWrap = document.createElement('div');
    blocksWrap.className = 'schedule-blocks';

    day.blocks.forEach(block => {
      const isDone = Boolean(completedBlocks[block.blockId]);
      const row = document.createElement('div');
      row.className = `study-block ${isDone ? 'done' : ''}`;

      row.innerHTML = `
        <div class="study-block-left">
          <input type="checkbox" data-block-id="${block.blockId}" ${isDone ? 'checked' : ''}>
          <span class="course-tag"></span>
          <span class="block-title"></span>
        </div>
        <div class="study-block-right">
          <span class="priority-tag priority-${block.priority}">${block.priority}</span>
          <span class="duration-pill">${block.hours.toFixed(1)}h</span>
        </div>
      `;

      row.querySelector('.course-tag').textContent = block.course;
      row.querySelector('.block-title').textContent = block.title;
      blocksWrap.appendChild(row);
    });

    card.appendChild(blocksWrap);
    scheduleDays.appendChild(card);
  });
}

// Main Render
function render() {
  renderCourseButtons();

  const remainingCount = assignments.filter(a => !a.completed).length;
  const urgentCount = assignments.filter(a => !a.completed && getUrgency(a.due, false).urgent).length;
  statRemaining.textContent = `${remainingCount} remaining`;
  statUrgent.textContent = `${urgentCount} due soon`;

  const visible = getFilteredAndSorted();

  assignmentList.classList.add('hidden');
  calendarView.classList.add('hidden');
  scheduleView.classList.add('hidden');

  if (activeView === 'calendar') {
    calendarView.classList.remove('hidden');
    sortSelect.classList.add('hidden');
    statusFilters.classList.remove('hidden');
    renderCalendar(visible);
  } else if (activeView === 'schedule') {
    scheduleView.classList.remove('hidden');
    sortSelect.classList.add('hidden');
    statusFilters.classList.add('hidden');
    generateStudySchedule();
  } else {
    assignmentList.classList.remove('hidden');
    sortSelect.classList.remove('hidden');
    statusFilters.classList.remove('hidden');
    renderList(visible);
  }
}

// Event Listeners
viewToggle.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;

  viewToggle.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  activeView = btn.dataset.view;
  render();
});

form.addEventListener('submit', (e) => {
  e.preventDefault();

  const title = titleInput.value.trim();
  const course = courseInput.value.trim().toUpperCase();
  const due = dueInput.value;
  const priority = priorityInput.value;
  const repeat = repeatSelect.value;
  const count = repeat === 'weekly'
    ? Math.min(20, Math.max(2, parseInt(repeatWeeksInput.value, 10) || 6))
    : 1;

  if (!title || !course || !due) return;

  const seriesId = repeat === 'weekly' ? `series_${Date.now()}` : null;
  const baseTimestamp = Date.now();

  for (let i = 0; i < count; i++) {
    const occurrenceDue = i === 0 ? due : addWeeksToIso(due, i);
    const occurrenceTitle = count > 1 ? `${title} #${i + 1}` : title;

    assignments.push({
      id: `${baseTimestamp}_${i}`,
      title: occurrenceTitle,
      course,
      due: occurrenceDue,
      priority,
      repeat,
      seriesId,
      seriesIndex: i + 1,
      seriesTotal: count,
      completed: false
    });
  }

  const parsedDue = new Date(due);
  if (!isNaN(parsedDue.getTime())) {
    calendarDate = new Date(parsedDue.getFullYear(), parsedDue.getMonth(), 1);
  }

  saveAssignments();
  titleInput.value = '';
  priorityInput.value = 'medium';
  repeatSelect.value = 'none';
  repeatWeeksInput.classList.add('hidden');
  repeatWeeksInput.value = '6';
  closePicker();
  render();
});

assignmentList.addEventListener('click', (e) => {
  const itemEl = e.target.closest('.assignment-item');
  if (!itemEl || !itemEl.dataset.id) return;

  const id = itemEl.dataset.id;

  if (e.target.matches('input[type="checkbox"]')) {
    const target = assignments.find(a => a.id === id);
    if (target) {
      target.completed = e.target.checked;
      saveAssignments();
      render();
    }
  }

  if (e.target.matches('.delete-btn')) {
    assignments = assignments.filter(a => a.id !== id);
    saveAssignments();
    render();
  }
});

calendarGrid.addEventListener('click', (e) => {
  const ev = e.target.closest('.cal-event');
  if (ev && ev.dataset.id) {
    const target = assignments.find(a => a.id === ev.dataset.id);
    if (target) {
      target.completed = !target.completed;
      saveAssignments();
      render();
    }
    return;
  }

  const dayCell = e.target.closest('.calendar-day');
  if (dayCell && dayCell.dataset.date) {
    setPickerDateFromKey(dayCell.dataset.date);
    openPicker();
    titleInput.focus();
  }
});

scheduleDays.addEventListener('change', (e) => {
  if (e.target.matches('input[type="checkbox"][data-block-id]')) {
    const blockId = e.target.dataset.blockId;
    completedBlocks[blockId] = e.target.checked;
    saveCompletedBlocks();
    generateStudySchedule();
  }
});

dailyHoursInput.addEventListener('change', () => {
  generateStudySchedule();
});

regenerateScheduleBtn.addEventListener('click', () => {
  generateStudySchedule();
});

prevMonthBtn.addEventListener('click', () => {
  calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1);
  render();
});

nextMonthBtn.addEventListener('click', () => {
  calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1);
  render();
});

todayBtn.addEventListener('click', () => {
  calendarDate = new Date();
  render();
});

statusFilters.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;

  statusFilters.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  activeStatus = btn.dataset.filter;
  render();
});

courseFilters.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;

  activeCourse = btn.dataset.course;
  render();
});

sortSelect.addEventListener('change', (e) => {
  activeSort = e.target.value;
  render();
});

clearRecurringBtn.addEventListener('click', () => {
  assignments = assignments.filter(a => a.repeat !== 'weekly');
  saveAssignments();
  render();
});

clearBtn.addEventListener('click', () => {
  assignments = assignments.filter(a => !a.completed);
  saveAssignments();
  render();
});

// Initialize
loadState();
initTimeScrollLists();
renderMiniCalendar();
syncPickerValue(false);
render();