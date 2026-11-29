const STORAGE_KEY = 'deadline_assignments_v1';

const PRIORITY_RANK = {
  high: 3,
  medium: 2,
  low: 1
};

// DOM Elements
const form = document.getElementById('assignment-form');
const titleInput = document.getElementById('assignment-title');
const courseInput = document.getElementById('assignment-course');
const dueInput = document.getElementById('assignment-due');
const priorityInput = document.getElementById('assignment-priority');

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

const clearBtn = document.getElementById('clear-btn');
const statRemaining = document.getElementById('stat-remaining');
const statUrgent = document.getElementById('stat-urgent');

// App State
let assignments = [];
let activeView = 'list';
let activeStatus = 'all';
let activeCourse = 'all';
let activeSort = 'due';
let calendarDate = new Date(); // Tracks displayed month/year

// Load & Save
function loadAssignments() {
  const saved = localStorage.getItem(STORAGE_KEY);
  assignments = saved ? JSON.parse(saved) : [];
}

function saveAssignments() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(assignments));
}

// Helpers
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

function getDateKey(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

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

// Render Course Filter Buttons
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

// Render Calendar View
function renderCalendar(visible) {
  const year = calendarDate.getFullYear();
  const month = calendarDate.getMonth();

  calendarMonthLabel.textContent = new Date(year, month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric'
  });

  // Group filtered assignments by YYYY-MM-DD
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

  // Build 35 or 42 cell grid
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

    // Clicking an empty day pre-fills the due date input
    cell.dataset.date = key;

    const numEl = document.createElement('div');
    numEl.className = 'day-number';
    numEl.textContent = cellDate.getDate();
    cell.appendChild(numEl);

    const dayEvents = byDate[key] || [];
    dayEvents.forEach(item => {
      const priority = item.priority || 'medium';
      const ev = document.createElement('div');
      ev.className = `cal-event priority-${priority} ${item.completed ? 'completed' : ''}`;
      ev.dataset.id = item.id;
      ev.title = `${item.course}: ${item.title} (${formatDueDate(item.due)}) — Click to toggle done`;
      ev.textContent = `${item.course}: ${item.title}`;
      cell.appendChild(ev);
    });

    calendarGrid.appendChild(cell);
  }
}

// Main Render
function render() {
  renderCourseButtons();

  const remainingCount = assignments.filter(a => !a.completed).length;
  const urgentCount = assignments.filter(a => !a.completed && getUrgency(a.due, false).urgent).length;
  statRemaining.textContent = `${remainingCount} remaining`;
  statUrgent.textContent = `${urgentCount} due soon`;

  const visible = getFilteredAndSorted();

  if (activeView === 'calendar') {
    assignmentList.classList.add('hidden');
    calendarView.classList.remove('hidden');
    sortSelect.classList.add('hidden');
    renderCalendar(visible);
  } else {
    calendarView.classList.add('hidden');
    assignmentList.classList.remove('hidden');
    sortSelect.classList.remove('hidden');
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

  if (!title || !course || !due) return;

  assignments.push({
    id: String(Date.now()),
    title,
    course,
    due,
    priority,
    completed: false
  });

  // Jump calendar to the newly added assignment's month
  const parsedDue = new Date(due);
  if (!isNaN(parsedDue.getTime())) {
    calendarDate = new Date(parsedDue.getFullYear(), parsedDue.getMonth(), 1);
  }

  saveAssignments();
  titleInput.value = '';
  priorityInput.value = 'medium';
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
    dueInput.value = `${dayCell.dataset.date}T23:59`;
    titleInput.focus();
  }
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

clearBtn.addEventListener('click', () => {
  assignments = assignments.filter(a => !a.completed);
  saveAssignments();
  render();
});

// Initialize
loadAssignments();
render();