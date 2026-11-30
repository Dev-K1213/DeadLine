import { formatDueDate, getLocalDateKey } from './dateUtils.js';

export const PRIORITY_RANK = {
  high: 3,
  medium: 2,
  low: 1
};

// Baseline estimated study hours per priority tier before distributing across days.
const ESTIMATED_HOURS_BY_PRIORITY = {
  high: 3.0,
  medium: 2.0,
  low: 1.0
};

const PLANNING_HORIZON_DAYS = 14;
const MS_PER_HOUR = 1000 * 60 * 60;

/**
 * Adds study hours for a task onto a given day bucket.
 * If multiple allocation passes assign chunks of the same task to the same day,
 * their hours are combined into one row rather than creating duplicate entries.
 */
function addOrMergeStudyBlock(dayBucket, task, hoursToAdd) {
  dayBucket.usedHours += hoursToAdd;

  const existingBlock = dayBucket.blocks.find((block) => block.taskId === task.id);
  if (existingBlock) {
    existingBlock.hours += hoursToAdd;
    return;
  }

  dayBucket.blocks.push({
    blockId: `${task.id}_${dayBucket.key}`,
    taskId: task.id,
    title: task.title,
    course: task.course,
    priority: task.priority,
    hours: hoursToAdd,
    dueLabel: formatDueDate(task.due)
  });
}

// Floors remaining daily capacity to 0.5h increments to keep study blocks clean and readable.
function roundDownHalfHour(hours) {
  return Math.floor(hours * 2) / 2;
}

/**
 * Generates a day-by-day study plan for incomplete assignments over the next 14 days.
 * Uses three passes so work is spread evenly first, then backfilled into open slots
 * before the deadline, and finally overflowed onto the due date instead of being dropped.
 */
export function buildStudySchedule(assignments, activeCourse, maxDailyHours) {
  const safeDailyCap = Math.max(0.5, Number(maxDailyHours) || 3);

  const prioritizedTasks = assignments
    .filter((item) => !item.completed && (activeCourse === 'all' || item.course === activeCourse))
    .map((item) => {
      const dueDate = new Date(item.due);
      const priority = item.priority || 'medium';
      const rank = PRIORITY_RANK[priority] || 2;
      const estimatedHours = ESTIMATED_HOURS_BY_PRIORITY[priority] || 2.0;

      // Combines priority tier with inverse hours-until-due so an urgent medium-priority
      // assignment due tomorrow is scheduled ahead of a low-urgency task due next week.
      const hoursUntilDue = Math.max(1, (dueDate.getTime() - Date.now()) / MS_PER_HOUR);
      const urgencyScore = rank * 100 + 1000 / hoursUntilDue;

      return { ...item, dueDate, priority, estimatedHours, urgencyScore };
    })
    .filter((item) => !Number.isNaN(item.dueDate.getTime()))
    .sort((a, b) => b.urgencyScore - a.urgencyScore);

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const dayBuckets = Array.from({ length: PLANNING_HORIZON_DAYS }, (_, offset) => {
    const date = new Date(todayStart);
    date.setDate(todayStart.getDate() + offset);
    return {
      key: getLocalDateKey(date),
      date,
      usedHours: 0,
      blocks: []
    };
  });

  let overflowHours = 0;

  prioritizedTasks.forEach((task) => {
    let remainingHours = task.estimatedHours;

    const dueDayStart = new Date(task.dueDate);
    dueDayStart.setHours(0, 0, 0, 0);

    // Overdue assignments clamp to todayStart so they still appear on today's study plan.
    const latestAllowedTime = Math.max(todayStart.getTime(), dueDayStart.getTime());
    const eligibleDays = dayBuckets.filter((day) => day.date.getTime() <= latestAllowedTime);
    const targetDays = eligibleDays.length > 0 ? eligibleDays : [dayBuckets[0]];

    // Ideal chunk rounds up to the nearest 0.5h so a multi-day task splits evenly.
    const idealDailyChunk = Math.max(
      0.5,
      Math.ceil((remainingHours / targetDays.length) * 2) / 2
    );

    // Pass 1: Distribute balanced chunks across eligible days before the deadline.
    for (const day of targetDays) {
      if (remainingHours <= 0) break;
      const spareCapacity = roundDownHalfHour(safeDailyCap - day.usedHours);
      if (spareCapacity <= 0) continue;

      const allocation = Math.min(remainingHours, spareCapacity, idealDailyChunk);
      if (allocation > 0) {
        addOrMergeStudyBlock(day, task, allocation);
        remainingHours -= allocation;
      }
    }

    // Pass 2: If ideal chunks left hours unallocated because some days hit their cap,
    // sweep remaining spare capacity across eligible days before the due date.
    for (const day of targetDays) {
      if (remainingHours <= 0) break;
      const spareCapacity = roundDownHalfHour(safeDailyCap - day.usedHours);
      if (spareCapacity <= 0) continue;

      const allocation = Math.min(remainingHours, spareCapacity);
      if (allocation > 0) {
        addOrMergeStudyBlock(day, task, allocation);
        remainingHours -= allocation;
      }
    }

    // Pass 3: If all days before the deadline are full, attach remaining hours to the
    // deadline day and track overflow so the UI can warn the user about the daily cap.
    if (remainingHours > 0) {
      overflowHours += remainingHours;
      const deadlineDay = targetDays[targetDays.length - 1];
      addOrMergeStudyBlock(deadlineDay, task, remainingHours);
    }
  });

  return {
    dayBuckets,
    taskCount: prioritizedTasks.length,
    overflowHours,
    maxDailyHours: safeDailyCap
  };
}