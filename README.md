
# DeadLine

A local-first assignment tracker, calendar, and priority-based study planner for students.

## The Problem

Course deadlines across syllabi, labs, and problem sets pile up quickly, and basic to-do lists only show what is due—not how to pace multi-day work or avoid re-entering weekly homework every week.

DeadLine aims to give students a simple, zero-backend planner that tracks deadlines, supports recurring weekly assignments, and automatically distributes remaining workload across available days.

## How It Works

DeadLine runs client-side in the browser and organizes your workload across three synchronized views (**List**, **Calendar**, and **Study Plan**):

1. **Assignment Entry & Recurrence:** Users enter an assignment title, course, priority (`Low`, `Medium`, `High`), recurrence (`Once` or `Weekly` for a set number of weeks), and due date/time using a pop-out mini-calendar and scrollable time picker.

2. **Filtering, Sorting & Calendar View:** Assignments filter by status (`All`, `Due Soon`, `Completed`) and course, sort by due date or priority, and render both in a sorted list and on a monthly calendar grid. Clicking a day pre-selects that date, while clicking an event toggles completion.

3. **Automatic Study Scheduling:** `buildStudySchedule` scores incomplete assignments by priority tier and inverse hours-until-due, then distributes estimated study hours across a 14-day window while respecting a configurable daily hour cap (`Max hrs/day`).

### System Diagram

![DeadLine System Diagram](./Docs/Deadline(FlowChart).jpg)

> **Architecture Note:** During development, the project was organized into focused ES modules (`js/app.js`, `js/scheduler.js`, `js/picker.js`, `js/dateUtils.js`, `js/storage.js`) and uses custom UI components and `localStorage` rather than Chart.js or a backend server.

## Tech Stack

- **Language & Markup:** HTML5, CSS3, Vanilla JavaScript (ES6 Modules)
- **Libraries / Frameworks:** None (zero external runtime dependencies)
- **Tools & Runtime:** Any modern web browser (Chrome, Safari, Firefox, Edge), Git, and Python 3 or Node.js (optional local static server)
- **Data Storage:** Browser `localStorage` (persists assignments, daily study hour cap, and completed study blocks locally in JSON)

## Setup & Usage

### Prerequisites

- **Git** (to clone the repository)
- **A modern web browser**
- **Python 3** (optional, recommended for serving ES modules over `http://localhost`)

### Steps to Run Locally

1. Clone the repository:

   ```bash
   git clone https://github.com/Dev-K1213/DeadLine.git
   ```

2. Navigate into the project directory:

   ```bash
   cd DeadLine
   ```

3. Start a local server:

   ```bash
   python3 -m http.server 8000
   ```

4. Open the following URL in your browser:

   ```text
   http://localhost:8000
   ```

## Example Input and Output

### Example Input

| Setting | Value |
|---|---|
| Assignment Name | Weekly HW |
| Course | CS 193 |
| Due Date & Time | Tomorrow at 11:59 PM |
| Priority | High |
| Repeat | Weekly for 4 weeks |
| Study Plan Cap | 3 hrs/day |

### Example Output

- Generates **4 weekly assignments** (`Weekly HW #1` through `Weekly HW #4`) spaced 7 days apart at 11:59 PM.
- Assignments are persisted in `localStorage` and displayed with **HIGH** and **WEEKLY (1/4)** tags in List view and on their due dates in Calendar view.
- In Study Plan view, distributes the 3.0h estimated workload for Weekly HW #1 across available days up to its deadline while keeping each day within the 3.0-hour cap.

## Roadmap

### Completed

- [x] Build core HTML/CSS layout and assignment CRUD (Add, complete checkbox, Delete, Clear Completed)
- [x] Add status and dynamic course filtering plus due-date and priority sorting
- [x] Implement monthly Calendar view with month navigation and click-to-toggle/pre-fill interactions
- [x] Build 3-pass priority-and-deadline Study Plan generator with adjustable daily hour cap and block checkboxes
- [x] Add pop-out mini-calendar and scrollable time picker for date/time selection
- [x] Add recurring weekly assignment series creation and Clear Weekly action

### Planned

- [ ] Add inline assignment editing and quick +1d due-date bump buttons
- [ ] Add JSON export/import and sample-data reset controls
- [ ] Add keyboard shortcuts (N to focus new assignment, Esc to close popovers)

## Demo

Watch the **DeadLine project walkthrough**:

[![DeadLine Project Walkthrough](https://img.youtube.com/vi/VVamU1-Sgwc/maxresdefault.jpg)](https://www.youtube.com/watch?v=VVamU1-Sgwc)
