const MS_PER_HOUR = 1000 * 60 * 60;
const URGENT_WINDOW_HOURS = 48;

/**
 * Builds a YYYY-MM-DD string using the user's local clock rather than UTC.
 * Date.prototype.toISOString() converts to UTC first, which shifts evening local
 * times (such as 11:59 PM EST) into the next calendar day in YYYY-MM-DD format.
 */
export function getLocalDateKey(dateObj) {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Produces a local YYYY-MM-DDTHH:mm string compatible with assignment due timestamps and recurrence math.
export function toLocalIsoDateTime(dateObj) {
  const dateKey = getLocalDateKey(dateObj);
  const hours = String(dateObj.getHours()).padStart(2, '0');
  const minutes = String(dateObj.getMinutes()).padStart(2, '0');
  return `${dateKey}T${hours}:${minutes}`;
}

/**
 * Advances a local date-time string by N weeks while preserving time of day.
 * Using setDate(+7 * weeksToAdd) lets JavaScript handle month rollovers and leap years
 * accurately without manually tracking varying month lengths.
 */
export function addWeeksToLocalIso(isoLocalStr, weeksToAdd) {
  const baseDate = new Date(isoLocalStr);
  if (Number.isNaN(baseDate.getTime())) return isoLocalStr;

  const shifted = new Date(baseDate.getTime());
  shifted.setDate(baseDate.getDate() + weeksToAdd * 7);
  return toLocalIsoDateTime(shifted);
}

// Formats stored ISO timestamps into a compact student-friendly label (e.g., "Nov 30, 11:59 PM").
export function formatDueDate(dueStr) {
  const date = new Date(dueStr);
  if (Number.isNaN(date.getTime())) return dueStr;

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

/**
 * Computes the status badge and urgency flag shown in the list and header stats.
 * Assignments due within 48 hours (or already past due) are treated as urgent so
 * students get early warning on near-term work without flagging distant tasks.
 */
export function getUrgencyBadge(dueStr, isCompleted) {
  if (isCompleted) {
    return { label: 'Done', badgeClass: 'badge-done', isUrgent: false };
  }

  const dueTime = new Date(dueStr).getTime();
  if (Number.isNaN(dueTime)) {
    return { label: 'Invalid date', badgeClass: 'badge-normal', isUrgent: false };
  }

  const diffMs = dueTime - Date.now();
  const diffHours = diffMs / MS_PER_HOUR;

  if (diffMs < 0) {
    return { label: 'Overdue', badgeClass: 'badge-overdue', isUrgent: true };
  }
  if (diffHours <= URGENT_WINDOW_HOURS) {
    const roundedHours = Math.max(1, Math.round(diffHours));
    return { label: `Due in ${roundedHours}h`, badgeClass: 'badge-soon', isUrgent: true };
  }

  const roundedDays = Math.round(diffHours / 24);
  return { label: `Due in ${roundedDays}d`, badgeClass: 'badge-normal', isUrgent: false };
}

/**
 * Builds padded Sunday-to-Saturday cell metadata for a given month.
 * Leading and trailing days from adjacent months are included so the CSS 7-column grid
 * forms complete rows with no awkward empty boxes at the start or end of a month.
 */
export function buildMonthGridCells(year, month) {
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  const cells = [];
  for (let index = 0; index < totalCells; index++) {
    let cellDate;
    let isOtherMonth = false;

    if (index < firstWeekday) {
      const dayNumber = daysInPrevMonth - firstWeekday + index + 1;
      cellDate = new Date(year, month - 1, dayNumber);
      isOtherMonth = true;
    } else if (index >= firstWeekday + daysInMonth) {
      const dayNumber = index - (firstWeekday + daysInMonth) + 1;
      cellDate = new Date(year, month + 1, dayNumber);
      isOtherMonth = true;
    } else {
      const dayNumber = index - firstWeekday + 1;
      cellDate = new Date(year, month, dayNumber);
    }

    cells.push({
      date: cellDate,
      dateKey: getLocalDateKey(cellDate),
      dayNumber: cellDate.getDate(),
      isOtherMonth
    });
  }

  return cells;
}