import { buildMonthGridCells, formatDueDate, getLocalDateKey } from './dateUtils.js';

// Includes 5-minute steps plus 59 so 11:59 PM is selectable with one click or scroll.
const MINUTE_OPTIONS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 59];

/**
 * Custom date + scrollable time picker popover used by the assignment form.
 * Native <input type="datetime-local"> styling and scroll behavior vary heavily across
 * browsers, so a lightweight popover gives predictable UX and easy date pre-filling.
 */
export function createDateTimePicker() {
  const wrapper = document.getElementById('datetime-picker-wrapper');
  const triggerBtn = document.getElementById('due-picker-trigger');
  const displaySpan = document.getElementById('due-picker-display');
  const hiddenDueInput = document.getElementById('assignment-due');
  const popover = document.getElementById('due-picker-popover');

  const prevMonthBtn = document.getElementById('picker-prev-month');
  const nextMonthBtn = document.getElementById('picker-next-month');
  const monthLabel = document.getElementById('picker-month-label');
  const daysGrid = document.getElementById('picker-days-grid');

  const hourList = document.getElementById('picker-hour-list');
  const minuteList = document.getElementById('picker-minute-list');
  const ampmList = document.getElementById('picker-ampm-list');
  const eodBtn = document.getElementById('picker-eod-btn');
  const doneBtn = document.getElementById('picker-done-btn');

  // Default to tomorrow at 11:59 PM since most course deadlines fall at end-of-day.
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  const state = {
    viewYear: tomorrow.getFullYear(),
    viewMonth: tomorrow.getMonth(),
    selectedDateKey: getLocalDateKey(tomorrow),
    hour12: 11,
    minute: 59,
    ampm: 'PM'
  };

  // Builds the scrollable 12-hour and minute option lists once on initialization.
  function populateTimeColumns() {
    hourList.innerHTML = '';
    for (let hour = 1; hour <= 12; hour++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'time-option';
      btn.dataset.hour = String(hour);
      btn.textContent = String(hour).padStart(2, '0');
      hourList.appendChild(btn);
    }

    minuteList.innerHTML = '';
    MINUTE_OPTIONS.forEach((minute) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'time-option';
      btn.dataset.minute = String(minute);
      btn.textContent = String(minute).padStart(2, '0');
      minuteList.appendChild(btn);
    });
  }

  /**
   * Converts the 12-hour + AM/PM picker state into a 24-hour local ISO string,
   * writes it to the hidden form input, and updates active highlights in the lists.
   */
  function syncSelection(scrollActiveIntoView = false) {
    // 12 AM is 00:xx and 12 PM stays 12:xx, while 1-11 PM add 12 hours.
    let hour24 = state.hour12 % 12;
    if (state.ampm === 'PM') hour24 += 12;

    const paddedHour = String(hour24).padStart(2, '0');
    const paddedMinute = String(state.minute).padStart(2, '0');
    const isoLocal = `${state.selectedDateKey}T${paddedHour}:${paddedMinute}`;

    hiddenDueInput.value = isoLocal;
    displaySpan.textContent = formatDueDate(isoLocal);

    hourList.querySelectorAll('.time-option').forEach((btn) => {
      const isSelected = Number(btn.dataset.hour) === state.hour12;
      btn.classList.toggle('active', isSelected);
      if (isSelected && scrollActiveIntoView) {
        btn.scrollIntoView({ block: 'nearest' });
      }
    });

    minuteList.querySelectorAll('.time-option').forEach((btn) => {
      const isSelected = Number(btn.dataset.minute) === state.minute;
      btn.classList.toggle('active', isSelected);
      if (isSelected && scrollActiveIntoView) {
        btn.scrollIntoView({ block: 'nearest' });
      }
    });

    ampmList.querySelectorAll('.time-option').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.ampm === state.ampm);
    });
  }

  // Renders the mini-calendar month view inside the popover.
  function renderMiniCalendar() {
    monthLabel.textContent = new Date(state.viewYear, state.viewMonth, 1).toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric'
    });

    const todayKey = getLocalDateKey(new Date());
    const cells = buildMonthGridCells(state.viewYear, state.viewMonth);
    daysGrid.innerHTML = '';

    cells.forEach((cell) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-day-btn';
      if (cell.isOtherMonth) btn.classList.add('other-month');
      if (cell.dateKey === todayKey) btn.classList.add('today');
      if (cell.dateKey === state.selectedDateKey) btn.classList.add('selected');

      btn.dataset.date = cell.dateKey;
      btn.textContent = String(cell.dayNumber);
      daysGrid.appendChild(btn);
    });
  }

  function open() {
    popover.classList.remove('hidden');
    triggerBtn.setAttribute('aria-expanded', 'true');
    renderMiniCalendar();
    syncSelection(true);
  }

  function close() {
    popover.classList.add('hidden');
    triggerBtn.setAttribute('aria-expanded', 'false');
  }

  // Updates selected date and shifts the visible month if the user clicks an adjacent-month day.
  function selectDate(dateKey) {
    const [year, month] = dateKey.split('-').map(Number);
    if (!year || !month) return;

    state.selectedDateKey = dateKey;
    state.viewYear = year;
    state.viewMonth = month - 1;
    renderMiniCalendar();
    syncSelection(false);
  }

  triggerBtn.addEventListener('click', () => {
    if (popover.classList.contains('hidden')) {
      open();
    } else {
      close();
    }
  });

  prevMonthBtn.addEventListener('click', () => {
    const prev = new Date(state.viewYear, state.viewMonth - 1, 1);
    state.viewYear = prev.getFullYear();
    state.viewMonth = prev.getMonth();
    renderMiniCalendar();
  });

  nextMonthBtn.addEventListener('click', () => {
    const next = new Date(state.viewYear, state.viewMonth + 1, 1);
    state.viewYear = next.getFullYear();
    state.viewMonth = next.getMonth();
    renderMiniCalendar();
  });

  daysGrid.addEventListener('click', (event) => {
    const btn = event.target.closest('.mini-day-btn');
    if (btn?.dataset.date) selectDate(btn.dataset.date);
  });

  hourList.addEventListener('click', (event) => {
    const btn = event.target.closest('.time-option');
    if (!btn) return;
    state.hour12 = Number(btn.dataset.hour);
    syncSelection(false);
  });

  minuteList.addEventListener('click', (event) => {
    const btn = event.target.closest('.time-option');
    if (!btn) return;
    state.minute = Number(btn.dataset.minute);
    syncSelection(false);
  });

  ampmList.addEventListener('click', (event) => {
    const btn = event.target.closest('.time-option');
    if (!btn) return;
    state.ampm = btn.dataset.ampm;
    syncSelection(false);
  });

  // Quick preset for end-of-day deadlines (11:59 PM).
  eodBtn.addEventListener('click', () => {
    state.hour12 = 11;
    state.minute = 59;
    state.ampm = 'PM';
    syncSelection(true);
  });

  doneBtn.addEventListener('click', close);

  // Close popover on outside clicks or Escape so it never blocks the rest of the form.
  document.addEventListener('click', (event) => {
    if (!wrapper.contains(event.target)) close();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });

  populateTimeColumns();
  renderMiniCalendar();
  syncSelection(false);

  return { open, close, selectDate };
}