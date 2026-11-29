const STORAGE_KEY = 'deadline_assignments_v1';

// Priority weights for sorting (higher number = higher priority)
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

const statusFilters = document.getElementById('status-filters');
const courseFilters = document.getElementById('course-filters');
const sortSelect = document.getElementById('sort-select');
const assignmentList = document.getElementById('assignment-list');
const clearBtn = document.getElementById('clear-btn');

const statRemaining = document.getElementById('stat-remaining');
const statUrgent = document.getElementById('stat-urgent');

// App State
let assignments = [];
let activeStatus = 'all';
let activeCourse = 'all';
let activeSort = 'due';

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

// Render Dynamic Course Filter Buttons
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

// Main Render
function render() {
  renderCourseButtons();

  // Update Header Stats
  const remainingCount = assignments.filter(a => !a.completed).length;
  const urgentCount = assignments.filter(a => !a.completed && getUrgency(a.due, false).urgent).length;
  statRemaining.textContent = `${remainingCount} remaining`;
  statUrgent.textContent = `${urgentCount} due soon`;

  // Filter & Sort Assignments
  const visible = assignments
    .filter(item => {
      if (activeCourse !== 'all' && item.course !== activeCourse) return false;
      if (activeStatus === 'completed') return item.completed;
      if (activeStatus === 'due-soon') return !item.completed && getUrgency(item.due, false).urgent;
      return true;
    })
    .sort((a, b) => {
      // Completed tasks always go to the bottom
      if (a.completed !== b.completed) return a.completed ? 1 : -1;

      const timeA = new Date(a.due).getTime();
      const timeB = new Date(b.due).getTime();

      if (activeSort === 'priority') {
        const rankA = PRIORITY_RANK[a.priority || 'medium'] || 2;
        const rankB = PRIORITY_RANK[b.priority || 'medium'] || 2;
        // Sort highest priority first, then earliest due date as tie-breaker
        if (rankB !== rankA) return rankB - rankA;
        return timeA - timeB;
      }

      // Default: Sort by due date first, then priority as tie-breaker
      if (timeA !== timeB) return timeA - timeB;
      const rankA = PRIORITY_RANK[a.priority || 'medium'] || 2;
      const rankB = PRIORITY_RANK[b.priority || 'medium'] || 2;
      return rankB - rankA;
    });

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

    // Safely insert user text
    li.querySelector('.assignment-title').textContent = item.title;
    li.querySelector('.course-tag').textContent = item.course;

    assignmentList.appendChild(li);
  });
}

// 1. Add Button (Form Submit)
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

  saveAssignments();
  titleInput.value = '';
  priorityInput.value = 'medium';
  render();
});

// 2. Checkbox Toggle & Delete Buttons (Event Delegation)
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

// 3. Status Filter Buttons
statusFilters.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;

  statusFilters.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  activeStatus = btn.dataset.filter;
  render();
});

// 4. Course Filter Buttons
courseFilters.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;

  activeCourse = btn.dataset.course;
  render();
});

// 5. Sort Dropdown
sortSelect.addEventListener('change', (e) => {
  activeSort = e.target.value;
  render();
});

// 6. Clear Completed Button
clearBtn.addEventListener('click', () => {
  assignments = assignments.filter(a => !a.completed);
  saveAssignments();
  render();
});

// Initialize
loadAssignments();
render();