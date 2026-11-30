import {
  addWeeksToLocalIso,
  buildMonthGridCells,
  formatDueDate,
  getLocalDateKey,
  getUrgencyBadge
} from './dateUtils.js';
import { createDateTimePicker } from './picker.js';
import { buildStudySchedule, PRIORITY_RANK } from './scheduler.js';
import {
  loadAssignments,
  loadCompletedBlocks,
  loadDailyHours,
  saveAssignments,
  saveCompletedBlocks,
  saveDailyHours
} from './storage.js';

// Centralized DOM references so view renderers and event handlers share consistent element lookups.
const DOM = {
  form: document.getElementById('assignment-form'),
  titleInput: document.getElementById('assignment-title'),
  courseInput: document.getElementById('assignment-course'),
  dueInput: document.getElementById('assignment-due'),
  priorityInput: document.getElementById('assignment-priority'),
  repeatSelect: document.getElementById('assignment-repeat'),
  repeatWeeksInput: document.getElementById('repeat-weeks'),

  viewToggle: document.querySelector('.view-toggle'),
  statusFilters: document.getElementById('status-filters'),
  courseFilters: document.getElementById('course-filters'),
  sortSelect: document.getElementById('sort-select'),

  assignmentList: document.getElementById('assignment-list'),
  calendarView: document.getElementById('calendar-view'),
  calendarMonthLabel: document.getElementById('calendar-month-label'),
  calendarGrid: document.getElementById('calendar-grid'),
  prevMonthBtn: document.getElementById('prev-month-btn'),
  nextMonthBtn: document.getElementById('next-month-btn'),
  todayBtn: document.getElementById('today-btn'),

  scheduleView: document.getElementById('schedule-view'),
  dailyHoursInput: document.getElementById('daily-hours-input'),
  regenerateScheduleBtn: document.getElementById('regenerate-schedule-btn'),
  scheduleSummary: document.getElementById('schedule-summary'),
  scheduleDays: document.getElementById('schedule-days'),

  clearRecurringBtn: document.getElementById('clear-recurring-btn'),
  clearBtn: document.getElementById('clear-btn'),
  statRemaining: document.getElementById('stat-remaining'),
  statUrgent: document.getElementById('stat-urgent')
};

// Single source of truth for UI state; persisted slices are hydrated from localStorage on startup.
const state = {
  assignments: loadAssignments(),
  completedBlocks: loadCompletedBlocks(),
  activeView: 'list',
  activeStatus: 'all',
  activeCourse: 'all',
  activeSort: 'due',
  calendarMonth: new Date()
};

DOM.dailyHoursInput.value = String(loadDailyHours(3));
const dateTimePicker = createDateTimePicker();

/**
 * Applies active course and status filters, then sorts remaining items by either
 * due date or priority while keeping completed assignments grouped at the bottom.
 */
function getFilteredAndSortedAssignments() {
  return state.assignments
    .filter((item) => {
      if (state.activeCourse !== 'all' && item.course !== state.activeCourse) return false;
      if (state.activeStatus === 'completed') return item.completed;
      if (state.activeStatus === 'due-soon') {
        return !item.completed && getUrgencyBadge(item.due, false).isUrgent;
      }
      return true;
    })
    .sort((a, b) => {
      // Completed items move to the bottom so active deadlines stay immediately visible.
      if (a.completed !== b.completed) return a.completed ? 1 : -1;

      const timeA = new Date(a.due).getTime();
      const timeB = new Date(b.due).getTime();
      const rankA = PRIORITY_RANK[a.priority || 'medium'] || 2;
      const rankB = PRIORITY_RANK[b.priority || 'medium'] || 2;

      if (state.activeSort === 'priority') {
        return rankB !== rankA ? rankB - rankA : timeA - timeB;
      }
      return timeA !== timeB ? timeA - timeB : rankB - rankA;
    });
}

// Rebuilds course filter buttons dynamically from existing assignments so new courses appear automatically.
function renderCourseFilters() {
  const uniqueCourses = Array.from(new Set(state.assignments.map((item) => item.course))).sort();

  // Reset active filter to "all" if the user deleted the last assignment for that course.
  if (state.activeCourse !== 'all' && !uniqueCourses.includes(state.activeCourse)) {
    state.activeCourse = 'all';
  }

  DOM.courseFilters.innerHTML = '';

  const buildFilterButton = (courseValue, label) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `filter-btn ${state.activeCourse === courseValue ? 'active' : ''}`;
    btn.dataset.course = courseValue;
    btn.textContent = label;
    return btn;
  };

  DOM.courseFilters.appendChild(buildFilterButton('all', 'All Courses'));
  uniqueCourses.forEach((course) => {
    DOM.courseFilters.appendChild(buildFilterButton(course, course));
  });
}

// Shared empty-state helper used across list and study-plan containers.
function renderEmptyState(container, message, tagName = 'div') {
  const emptyEl = document.createElement(tagName);
  emptyEl.className = 'assignment-item';
  emptyEl.style.justifyContent = 'center';
  emptyEl.style.color = 'var(--muted)';
  emptyEl.textContent = message;
  container.appendChild(emptyEl);
}

// Renders the chronological or priority-sorted assignment list.
function renderListView(visibleAssignments) {
  DOM.assignmentList.innerHTML = '';

  if (visibleAssignments.length === 0) {
    renderEmptyState(DOM.assignmentList, 'No assignments found.', 'li');
    return;
  }

  visibleAssignments.forEach((item) => {
    const urgency = getUrgencyBadge(item.due, item.completed);
    const priority = item.priority || 'medium';
    const isWeekly = item.repeat === 'weekly';
    const weekLabel = isWeekly && item.seriesIndex && item.seriesTotal
      ? `Weekly (${item.seriesIndex}/${item.seriesTotal})`
      : 'Weekly';

    const li = document.createElement('li');
    li.className = `assignment-item ${item.completed ? 'completed' : ''}`;
    li.dataset.id = item.id;

    li.innerHTML = `
      <input type="checkbox" ${item.completed ? 'checked' : ''} aria-label="Mark assignment complete">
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

    // Set user-entered title and course via textContent to avoid HTML injection from untrusted strings.
    li.querySelector('.assignment-title').textContent = item.title;
    li.querySelector('.course-tag').textContent = item.course;

    DOM.assignmentList.appendChild(li);
  });
}

// Renders the monthly calendar grid and groups assignments onto their due dates.
function renderCalendarView(visibleAssignments) {
  const year = state.calendarMonth.getFullYear();
  const month = state.calendarMonth.getMonth();

  DOM.calendarMonthLabel.textContent = new Date(year, month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric'
  });

  const assignmentsByDate = {};
  visibleAssignments.forEach((item) => {
    const dueDate = new Date(item.due);
    if (Number.isNaN(dueDate.getTime())) return;
    const key = getLocalDateKey(dueDate);
    if (!assignmentsByDate[key]) assignmentsByDate[key] = [];
    assignmentsByDate[key].push(item);
  });

  const todayKey = getLocalDateKey(new Date());
  const cells = buildMonthGridCells(year, month);
  DOM.calendarGrid.innerHTML = '';

  cells.forEach((cell) => {
    const dayEl = document.createElement('div');
    dayEl.className = 'calendar-day';
    if (cell.isOtherMonth) dayEl.classList.add('other-month');
    if (cell.dateKey === todayKey) dayEl.classList.add('today');
    dayEl.dataset.date = cell.dateKey;

    const numEl = document.createElement('div');
    numEl.className = 'day-number';
    numEl.textContent = String(cell.dayNumber);
    dayEl.appendChild(numEl);

    const dayEvents = assignmentsByDate[cell.dateKey] || [];
    dayEvents.forEach((item) => {
      const priority = item.priority || 'medium';
      const prefix = item.repeat === 'weekly' ? '↻ ' : '';

      const eventChip = document.createElement('div');
      eventChip.className = `cal-event priority-${priority} ${item.completed ? 'completed' : ''}`;
      eventChip.dataset.id = item.id;
      eventChip.title = `${item.course}: ${item.title} (${formatDueDate(item.due)}) — Click to toggle done`;
      eventChip.textContent = `${prefix}${item.course}: ${item.title}`;
      dayEl.appendChild(eventChip);
    });

    DOM.calendarGrid.appendChild(dayEl);
  });
}

// Computes and renders daily study blocks based on the current daily hour cap and course filter.
function renderStudyScheduleView() {
  const maxDailyHours = Math.max(0.5, parseFloat(DOM.dailyHoursInput.value) || 3);
  saveDailyHours(maxDailyHours);

  const schedule = buildStudySchedule(state.assignments, state.activeCourse, maxDailyHours);
  const activeDays = schedule.dayBuckets.filter((day) => day.blocks.length > 0);
  const totalWorkloadHours = activeDays.reduce((sum, day) => sum + day.usedHours, 0);

  DOM.scheduleSummary.innerHTML = `
    <span class="summary-pill">${schedule.taskCount} pending assignments</span>
    <span class="summary-pill">${totalWorkloadHours.toFixed(1)} hrs total workload</span>
    <span class="summary-pill">${activeDays.length} study days scheduled</span>
    ${schedule.overflowHours > 0
      ? `<span class="summary-pill warn">+${schedule.overflowHours.toFixed(1)} hrs exceeds ${schedule.maxDailyHours}h/day cap</span>`
      : ''}
  `;

  DOM.scheduleDays.innerHTML = '';

  if (activeDays.length === 0) {
    renderEmptyState(DOM.scheduleDays, 'No pending assignments to schedule.');
    return;
  }

  const todayKey = getLocalDateKey(new Date());

  activeDays.forEach((day) => {
    const card = document.createElement('div');
    card.className = 'schedule-day-card';

    const formattedDay = day.date.toLocaleDateString('en-US', {
      weekday: day.key === todayKey ? 'short' : 'long',
      month: 'short',
      day: 'numeric'
    });
    const headingText = day.key === todayKey ? `Today — ${formattedDay}` : formattedDay;

    const header = document.createElement('div');
    header.className = 'schedule-day-header';
    header.innerHTML = `
      <span>${headingText}</span>
      <span class="schedule-day-hours">${day.usedHours.toFixed(1)} / ${schedule.maxDailyHours} hrs</span>
    `;
    card.appendChild(header);

    const blocksList = document.createElement('div');
    blocksList.className = 'schedule-blocks';

    day.blocks.forEach((block) => {
      const isDone = Boolean(state.completedBlocks[block.blockId]);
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
      blocksList.appendChild(row);
    });

    card.appendChild(blocksList);
    DOM.scheduleDays.appendChild(card);
  });
}

// Coordinates header counters, filter bar visibility, and the active main view.
function render() {
  renderCourseFilters();

  const remainingCount = state.assignments.filter((item) => !item.completed).length;
  const urgentCount = state.assignments.filter(
    (item) => !item.completed && getUrgencyBadge(item.due, false).isUrgent
  ).length;

  DOM.statRemaining.textContent = `${remainingCount} remaining`;
  DOM.statUrgent.textContent = `${urgentCount} due soon`;

  const visibleAssignments = getFilteredAndSortedAssignments();

  DOM.assignmentList.classList.add('hidden');
  DOM.calendarView.classList.add('hidden');
  DOM.scheduleView.classList.add('hidden');

  if (state.activeView === 'calendar') {
    DOM.calendarView.classList.remove('hidden');
    DOM.sortSelect.classList.add('hidden');
    DOM.statusFilters.classList.remove('hidden');
    renderCalendarView(visibleAssignments);
  } else if (state.activeView === 'schedule') {
    // Sort and completion filters do not apply to the generated pending-work study plan.
    DOM.scheduleView.classList.remove('hidden');
    DOM.sortSelect.classList.add('hidden');
    DOM.statusFilters.classList.add('hidden');
    renderStudyScheduleView();
  } else {
    DOM.assignmentList.classList.remove('hidden');
    DOM.sortSelect.classList.remove('hidden');
    DOM.statusFilters.classList.remove('hidden');
    renderListView(visibleAssignments);
  }
}

// Event Listeners
DOM.viewToggle.addEventListener('click', (event) => {
  const btn = event.target.closest('.filter-btn');
  if (!btn?.dataset.view) return;

  DOM.viewToggle.querySelectorAll('.filter-btn').forEach((el) => el.classList.remove('active'));
  btn.classList.add('active');
  state.activeView = btn.dataset.view;
  render();
});

// Reveal the week-count input only when the user selects weekly recurrence.
DOM.repeatSelect.addEventListener('change', () => {
  DOM.repeatWeeksInput.classList.toggle('hidden', DOM.repeatSelect.value !== 'weekly');
});

DOM.form.addEventListener('submit', (event) => {
  event.preventDefault();

  const title = DOM.titleInput.value.trim();
  const course = DOM.courseInput.value.trim().toUpperCase();
  const due = DOM.dueInput.value;
  const priority = DOM.priorityInput.value;
  const repeat = DOM.repeatSelect.value;

  if (!title || !course || !due) return;

  // Clamp weekly occurrences to [2, 20] so accidental inputs cannot generate huge series.
  const occurrences = repeat === 'weekly'
    ? Math.min(20, Math.max(2, parseInt(DOM.repeatWeeksInput.value, 10) || 6))
    : 1;

  const baseTimestamp = Date.now();
  const seriesId = repeat === 'weekly' ? `series_${baseTimestamp}` : null;

  for (let index = 0; index < occurrences; index++) {
    state.assignments.push({
      id: `${baseTimestamp}_${index}`,
      title: occurrences > 1 ? `${title} #${index + 1}` : title,
      course,
      due: index === 0 ? due : addWeeksToLocalIso(due, index),
      priority,
      repeat,
      seriesId,
      seriesIndex: index + 1,
      seriesTotal: occurrences,
      completed: false
    });
  }

  // Navigate the calendar view to the newly created assignment's month so the user sees it immediately.
  const parsedDue = new Date(due);
  if (!Number.isNaN(parsedDue.getTime())) {
    state.calendarMonth = new Date(parsedDue.getFullYear(), parsedDue.getMonth(), 1);
  }

  saveAssignments(state.assignments);
  DOM.titleInput.value = '';
  DOM.priorityInput.value = 'medium';
  DOM.repeatSelect.value = 'none';
  DOM.repeatWeeksInput.classList.add('hidden');
  DOM.repeatWeeksInput.value = '6';
  dateTimePicker.close();
  render();
});

// Delegated click handler for completion checkboxes and delete buttons on list rows.
DOM.assignmentList.addEventListener('click', (event) => {
  const row = event.target.closest('.assignment-item');
  const id = row?.dataset.id;
  if (!id) return;

  if (event.target.matches('input[type="checkbox"]')) {
    const target = state.assignments.find((item) => item.id === id);
    if (target) {
      target.completed = event.target.checked;
      saveAssignments(state.assignments);
      render();
    }
  } else if (event.target.matches('.delete-btn')) {
    state.assignments = state.assignments.filter((item) => item.id !== id);
    saveAssignments(state.assignments);
    render();
  }
});

// Clicking an assignment chip toggles completion; clicking a day cell pre-selects that date in the picker.
DOM.calendarGrid.addEventListener('click', (event) => {
  const eventChip = event.target.closest('.cal-event');
  if (eventChip?.dataset.id) {
    const target = state.assignments.find((item) => item.id === eventChip.dataset.id);
    if (target) {
      target.completed = !target.completed;
      saveAssignments(state.assignments);
      render();
    }
    return;
  }

  const dayCell = event.target.closest('.calendar-day');
  if (dayCell?.dataset.date) {
    dateTimePicker.selectDate(dayCell.dataset.date);
    dateTimePicker.open();
    DOM.titleInput.focus();
  }
});

DOM.scheduleDays.addEventListener('change', (event) => {
  if (!event.target.matches('input[type="checkbox"][data-block-id]')) return;
  const blockId = event.target.dataset.blockId;
  state.completedBlocks[blockId] = event.target.checked;
  saveCompletedBlocks(state.completedBlocks);
  renderStudyScheduleView();
});

DOM.dailyHoursInput.addEventListener('change', renderStudyScheduleView);
DOM.regenerateScheduleBtn.addEventListener('click', renderStudyScheduleView);

DOM.prevMonthBtn.addEventListener('click', () => {
  state.calendarMonth = new Date(
    state.calendarMonth.getFullYear(),
    state.calendarMonth.getMonth() - 1,
    1
  );
  render();
});

DOM.nextMonthBtn.addEventListener('click', () => {
  state.calendarMonth = new Date(
    state.calendarMonth.getFullYear(),
    state.calendarMonth.getMonth() + 1,
    1
  );
  render();
});

DOM.todayBtn.addEventListener('click', () => {
  state.calendarMonth = new Date();
  render();
});

DOM.statusFilters.addEventListener('click', (event) => {
  const btn = event.target.closest('.filter-btn');
  if (!btn?.dataset.filter) return;

  DOM.statusFilters.querySelectorAll('.filter-btn').forEach((el) => el.classList.remove('active'));
  btn.classList.add('active');
  state.activeStatus = btn.dataset.filter;
  render();
});

DOM.courseFilters.addEventListener('click', (event) => {
  const btn = event.target.closest('.filter-btn');
  if (!btn?.dataset.course) return;

  state.activeCourse = btn.dataset.course;
  render();
});

DOM.sortSelect.addEventListener('change', (event) => {
  state.activeSort = event.target.value;
  render();
});

DOM.clearRecurringBtn.addEventListener('click', () => {
  state.assignments = state.assignments.filter((item) => item.repeat !== 'weekly');
  saveAssignments(state.assignments);
  render();
});

DOM.clearBtn.addEventListener('click', () => {
  state.assignments = state.assignments.filter((item) => !item.completed);
  saveAssignments(state.assignments);
  render();
});

render();