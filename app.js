"use strict";

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

const STORE_KEY = "daybook.v1";

const QUOTES = [
  { text: "It is not that we have a short time to live, but that we waste a lot of it.", author: "Seneca" },
  { text: "What you do every day matters more than what you do once in a while.", author: "Gretchen Rubin" },
  { text: "You do not rise to the level of your goals. You fall to the level of your systems.", author: "James Clear" },
  { text: "Concentrate all your thoughts upon the work in hand. The sun's rays do not burn until brought to a focus.", author: "Alexander Graham Bell" },
  { text: "How we spend our days is, of course, how we spend our lives.", author: "Annie Dillard" },
  { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
  { text: "Amateurs sit and wait for inspiration. The rest of us just get up and go to work.", author: "Stephen King" },
  { text: "Simplicity boils down to two steps: identify the essential, eliminate the rest.", author: "Leo Babauta" },
  { text: "Until we can manage time, we can manage nothing else.", author: "Peter Drucker" },
  { text: "The best way out is always through.", author: "Robert Frost" },
  { text: "Beware the barrenness of a busy life.", author: "Socrates" },
  { text: "Nothing is less productive than to make more efficient what should not be done at all.", author: "Peter Drucker" },
  { text: "Action is the foundational key to all success.", author: "Pablo Picasso" },
  { text: "Focus is a matter of deciding what things you're not going to do.", author: "John Carmack" },
  { text: "A year from now you may wish you had started today.", author: "Karen Lamb" },
  { text: "Well begun is half done.", author: "Aristotle" },
  { text: "It always seems impossible until it's done.", author: "Nelson Mandela" },
  { text: "Small deeds done are better than great deeds planned.", author: "Peter Marshall" },
  { text: "Energy and persistence conquer all things.", author: "Benjamin Franklin" },
  { text: "If you spend too much time thinking about a thing, you'll never get it done.", author: "Bruce Lee" },
  { text: "Ordinary things done consistently produce extraordinary results.", author: "Keith Cunningham" },
  { text: "You can do anything, but not everything.", author: "David Allen" },
  { text: "Lost time is never found again.", author: "Benjamin Franklin" },
  { text: "Start where you are. Use what you have. Do what you can.", author: "Arthur Ashe" },
];

const DEFAULT_STATE = {
  tasks: [],
  events: [],
  notes: [],
  sessions: [],
  settings: { work: 25, short: 5, long: 15, cycles: 4 },
  timer: { kind: "idle", phase: "work", running: false, startedAt: 0, accumMs: 0, taskId: "", cycleCount: 0 },
};

let state = loadState();

const ui = {
  selectedDate: todayISO(),
  calY: new Date().getFullYear(),
  calM: new Date().getMonth(),
  selectedNoteId: null,
  editingTaskId: null,
  focusMode: "pomodoro",
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return Object.assign(structuredClone(DEFAULT_STATE), parsed);
  } catch (e) {
    console.error("Could not load saved data, starting fresh.", e);
    return structuredClone(DEFAULT_STATE);
  }
}

function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function todayISO() {
  const d = new Date();
  return toISO(d);
}

function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fromISO(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function fmtLong(iso) {
  return fromISO(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

function fmtShort(iso) {
  return fromISO(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function dailyQuote() {
  const d = new Date();
  const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  return QUOTES[seed % QUOTES.length];
}

function taskById(id) {
  return state.tasks.find((t) => t.id === id);
}

function taskPomos(taskId) {
  return state.sessions.filter((s) => s.taskId === taskId && s.type === "pomodoro").length;
}

function taskHasNote(taskId) {
  return state.notes.some((n) => n.taskId === taskId);
}

function sessionsToday() {
  const t = todayISO();
  return state.sessions.filter((s) => s.date === t);
}

/* ------------------------------------------------------------------ */
/* Timer engine                                                        */
/* ------------------------------------------------------------------ */

const DIAL_C = 2 * Math.PI * 112; // circumference of the dial arc

function timerElapsed(now = Date.now()) {
  const t = state.timer;
  return t.accumMs + (t.running ? now - t.startedAt : 0);
}

function phaseDurMs() {
  const s = state.settings;
  const p = state.timer.phase;
  const mins = p === "work" ? s.work : p === "short" ? s.short : s.long;
  return Math.max(0.05, mins) * 60000;
}

function startTimer(kind) {
  state.timer.kind = kind;
  state.timer.phase = "work";
  state.timer.running = true;
  state.timer.startedAt = Date.now();
  state.timer.accumMs = 0;
  if (kind === "pomodoro") state.timer.cycleCount = 0;
  save();
  render();
}

function pauseTimer() {
  const t = state.timer;
  if (!t.running) return;
  t.accumMs = timerElapsed();
  t.running = false;
  save();
  render();
}

function resumeTimer() {
  const t = state.timer;
  if (t.running || t.kind === "idle") return;
  t.startedAt = Date.now();
  t.running = true;
  save();
  render();
}

function resetTimer() {
  const t = state.timer;
  state.timer = { kind: "idle", phase: "work", running: false, startedAt: 0, accumMs: 0, taskId: t.taskId, cycleCount: 0 };
  save();
  render();
}

function endFocusSession() {
  const mins = Math.round(timerElapsed() / 60000);
  if (mins >= 1) logSession("focus", mins, state.timer.taskId);
  resetTimer();
}

function logSession(type, minutes, taskId) {
  state.sessions.push({ id: uid(), type, minutes, taskId: taskId || "", date: todayISO(), endedAt: Date.now() });
  save();
}

function completePomodoroPhase() {
  const t = state.timer;
  if (t.phase === "work") {
    logSession("pomodoro", state.settings.work, t.taskId);
    t.cycleCount += 1;
    t.phase = t.cycleCount % Math.max(1, state.settings.cycles) === 0 ? "long" : "short";
  } else {
    t.phase = "work";
  }
  t.accumMs = 0;
  t.startedAt = Date.now();
  save();
  beep();
}

function skipPhase() {
  const t = state.timer;
  if (t.kind !== "pomodoro") return;
  if (t.phase === "work") {
    t.cycleCount += 1;
    t.phase = t.cycleCount % Math.max(1, state.settings.cycles) === 0 ? "long" : "short";
  } else {
    t.phase = "work";
  }
  t.accumMs = 0;
  t.startedAt = Date.now();
  save();
  render();
}

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  } catch (e) {
    /* sound is optional */
  }
}

function tick() {
  const t = state.timer;
  if (t.kind === "pomodoro" && t.running) {
    let guard = 0;
    let changed = false;
    while (timerElapsed() >= phaseDurMs() && guard < 20) {
      completePomodoroPhase();
      changed = true;
      guard += 1;
    }
    if (changed && currentRoute() === "focus") {
      render();
      return;
    }
  }
  updateTimerDisplays();
}

function fmtClock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function phaseLabel() {
  const t = state.timer;
  if (t.kind === "focus") return "Focus session";
  if (t.phase === "work") return "Work";
  return t.phase === "short" ? "Short break" : "Long break";
}

function updateTimerDisplays() {
  const t = state.timer;
  const clock = document.getElementById("dial-clock");
  const phaseEl = document.getElementById("dial-phase");
  const arc = document.getElementById("dial-arc");
  const mini = document.getElementById("mini-timer");

  let display = "00:00";
  let progress = 0;
  if (t.kind === "pomodoro") {
    const remaining = phaseDurMs() - timerElapsed();
    display = fmtClock(remaining);
    progress = Math.min(1, timerElapsed() / phaseDurMs());
  } else if (t.kind === "focus") {
    display = fmtClock(timerElapsed());
    progress = (timerElapsed() % 3600000) / 3600000;
  } else if (ui.focusMode === "pomodoro") {
    display = fmtClock(state.settings.work * 60000);
  }

  if (clock) clock.textContent = display;
  if (phaseEl) phaseEl.textContent = t.kind === "idle" ? (ui.focusMode === "pomodoro" ? "Ready to work" : "Ready to focus") : phaseLabel() + (t.running ? "" : " · paused");
  if (arc) {
    arc.style.strokeDashoffset = String(DIAL_C * (1 - progress));
    const onBreak = t.kind === "pomodoro" && t.phase !== "work";
    arc.style.stroke = onBreak ? "var(--ember)" : "var(--cobalt)";
  }

  if (mini) {
    const active = t.kind !== "idle";
    mini.hidden = !active;
    if (active) {
      mini.classList.toggle("break", t.kind === "pomodoro" && t.phase !== "work");
      document.getElementById("mini-timer-phase").textContent = phaseLabel() + (t.running ? "" : " ⏸");
      document.getElementById("mini-timer-time").textContent = display;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

const VIEWS = { today: renderToday, tasks: renderTasks, calendar: renderCalendar, notes: renderNotes, focus: renderFocus };

function currentRoute() {
  const r = (location.hash || "#/today").replace("#/", "");
  return VIEWS[r] ? r : "today";
}

function render() {
  const route = currentRoute();
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === route));
  document.getElementById("main").innerHTML = VIEWS[route]();
  updateTimerDisplays();
}

/* ------------------------------------------------------------------ */
/* Shared components                                                   */
/* ------------------------------------------------------------------ */

function dueChip(task) {
  if (!task.due) return "";
  const today = todayISO();
  if (task.done) return `<span class="chip">${fmtShort(task.due)}</span>`;
  if (task.due < today) return `<span class="chip overdue">Overdue · ${fmtShort(task.due)}</span>`;
  if (task.due === today) return `<span class="chip due-today">Today</span>`;
  return `<span class="chip">${fmtShort(task.due)}</span>`;
}

function prioChip(task) {
  const labels = { high: "High", med: "Med", low: "Low" };
  return `<span class="chip prio-${task.priority}">${labels[task.priority] || "Med"}</span>`;
}

function taskRow(task) {
  if (ui.editingTaskId === task.id) {
    return `
      <li class="task-item">
        <form class="task-edit-form" data-form="save-task" data-id="${task.id}">
          <input type="text" name="title" value="${escapeHtml(task.title)}" required aria-label="Task title" />
          <input type="date" name="due" value="${task.due || ""}" aria-label="Due date" />
          <select name="priority" aria-label="Priority">
            <option value="high" ${task.priority === "high" ? "selected" : ""}>High</option>
            <option value="med" ${task.priority === "med" ? "selected" : ""}>Med</option>
            <option value="low" ${task.priority === "low" ? "selected" : ""}>Low</option>
          </select>
          <button class="btn btn-primary" type="submit">Save</button>
          <button class="btn" type="button" data-action="cancel-edit">Cancel</button>
        </form>
      </li>`;
  }
  const pomos = taskPomos(task.id);
  return `
    <li class="task-item ${task.done ? "done" : ""}">
      <input type="checkbox" class="task-check" data-id="${task.id}" ${task.done ? "checked" : ""} aria-label="Complete ${escapeHtml(task.title)}" />
      <span class="task-title">${escapeHtml(task.title)}</span>
      <span class="task-meta">
        ${pomos ? `<span class="chip pomos">🍅 ${pomos}</span>` : ""}
        ${taskHasNote(task.id) ? `<span class="chip" title="Has a linked note">✎ note</span>` : ""}
        ${dueChip(task)}
        ${prioChip(task)}
        <button class="btn-ghost" data-action="edit-task" data-id="${task.id}" aria-label="Edit task">Edit</button>
        <button class="btn-ghost btn-danger-ghost" data-action="delete-task" data-id="${task.id}" aria-label="Delete task">✕</button>
      </span>
    </li>`;
}

function taskOptions(selectedId) {
  const open = state.tasks.filter((t) => !t.done);
  return `<option value="">No task — just time</option>` + open.map((t) => `<option value="${t.id}" ${t.id === selectedId ? "selected" : ""}>${escapeHtml(t.title)}</option>`).join("");
}

/* ------------------------------------------------------------------ */
/* Today view                                                          */
/* ------------------------------------------------------------------ */

function renderToday() {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const today = todayISO();
  const quote = dailyQuote();

  const todays = state.tasks.filter((t) => t.due === today && !t.done);
  const overdue = state.tasks.filter((t) => t.due && t.due < today && !t.done);
  const doneToday = state.tasks.filter((t) => t.done && t.due === today);
  const events = state.events.filter((e) => e.date === today).sort((a, b) => (a.time || "99") < (b.time || "99") ? -1 : 1);
  const mins = sessionsToday().reduce((sum, s) => sum + s.minutes, 0);
  const pomos = sessionsToday().filter((s) => s.type === "pomodoro").length;

  const taskItems = [...overdue, ...todays];

  return `
    <p class="eyebrow">${fmtLong(today)}</p>
    <h1>${greeting}</h1>
    <p class="page-sub">Here's your day at a glance.</p>
    <div class="stack">
      <div class="card quote-card">
        <p class="eyebrow" style="color:#c8a179">Quote of the day</p>
        <p class="quote-text">${escapeHtml(quote.text)}</p>
        <p class="quote-author">— ${escapeHtml(quote.author)}</p>
      </div>
      <div class="today-grid">
        <div class="stack">
          <div class="card">
            <h2>Today's tasks</h2>
            ${taskItems.length === 0 && doneToday.length === 0
              ? `<p class="empty">Nothing due today. Add one from <a href="#/tasks">Tasks</a>.</p>`
              : `<ul class="task-list">${taskItems.map(taskRow).join("")}${doneToday.map(taskRow).join("")}</ul>`}
          </div>
          <div class="card">
            <h2>Today's schedule</h2>
            ${events.length === 0
              ? `<p class="empty">No events today. Plan one in the <a href="#/calendar">Calendar</a>.</p>`
              : `<div class="day-panel">${events.map((e) => `
                  <div class="day-item">
                    <span class="day-kind event"></span>
                    <span class="day-item-time">${e.time || "—"}</span>
                    <span class="day-item-title">${escapeHtml(e.title)}</span>
                  </div>`).join("")}</div>`}
          </div>
        </div>
        <div class="stack">
          <div class="card">
            <h2>Focus so far</h2>
            <div class="stat-row">
              <div class="stat"><span class="stat-num">${mins}</span><span class="stat-label">minutes focused</span></div>
              <div class="stat"><span class="stat-num">${pomos}</span><span class="stat-label">pomodoros</span></div>
            </div>
            <p style="margin-bottom:0"><a class="btn btn-primary" style="display:inline-block;text-decoration:none;margin-top:14px" href="#/focus">Start a session</a></p>
          </div>
        </div>
      </div>
    </div>`;
}

/* ------------------------------------------------------------------ */
/* Tasks view                                                          */
/* ------------------------------------------------------------------ */

function buildRemindersExport(onlyNew) {
  const pool = state.tasks.filter((t) => !t.done && (!onlyNew || !t.exportedAt));
  const text = pool.map((t) => (t.due ? `${t.title} | ${t.due}` : t.title)).join("\n");
  return { pool, text };
}

function openRemindersModal(onlyNew) {
  closeRemindersModal();
  const { pool, text } = buildRemindersExport(onlyNew);
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.id = "reminders-modal";
  overlay.dataset.openedAt = String(Date.now());
  overlay.innerHTML = `
    <div class="modal-card" role="dialog" aria-label="Send tasks to Reminders">
      <h2>Send tasks to Reminders</h2>
      ${pool.length === 0
        ? `<p class="empty">No new tasks to send — everything open has already been exported.</p>
           <p><button class="btn" data-action="export-all">Include already-sent tasks</button></p>`
        : `<p class="modal-status" id="export-status">Copying to clipboard…</p>
           <textarea readonly aria-label="Tasks to export"></textarea>
           <p style="display:flex;gap:8px;margin:12px 0 0">
             <button class="btn btn-primary" data-action="export-copy">Copy</button>
             <button class="btn" data-action="export-all">Include already-sent tasks</button>
           </p>`}
      <details class="shortcut-steps">
        <summary>One-time setup: the "Daybook → Reminders" shortcut</summary>
        <ol>
          <li>Open the <strong>Shortcuts</strong> app (Mac or iPhone) and create a new shortcut named <strong>Daybook → Reminders</strong>.</li>
          <li>Add <strong>Get Clipboard</strong>.</li>
          <li>Add <strong>Split Text</strong> — set the separator to <strong>New Lines</strong>.</li>
          <li>Add <strong>Repeat with Each</strong> (over the split text).</li>
          <li>Inside the repeat, add <strong>Split Text</strong> on the Repeat Item with custom separator <code>&nbsp;|&nbsp;</code> (space, pipe, space).</li>
          <li>Add <strong>Add New Reminder</strong>: title = the split's <em>Item 1</em>, list = <strong>Daybook</strong> (create it once in Reminders), and under "Show More" set the date to <em>Item 2</em>.</li>
        </ol>
        <p>After that: tap the button here, run the shortcut, and your tasks (with due dates) land in Reminders — which iCloud then syncs to your iPhone.</p>
      </details>
      <p style="text-align:right;margin:14px 0 0"><button class="btn" data-action="export-close">Close</button></p>
    </div>`;
  document.body.appendChild(overlay);
  const ta = overlay.querySelector("textarea");
  if (ta) {
    ta.value = text;
    copyExportText(text, pool);
  }
}

function copyExportText(text, pool) {
  const status = document.getElementById("export-status");
  const markSent = () => {
    pool.forEach((t) => { t.exportedAt = Date.now(); });
    save();
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      if (status) status.textContent = `Copied ${pool.length} task${pool.length === 1 ? "" : "s"} — now run the "Daybook → Reminders" shortcut.`;
      markSent();
    }).catch(() => {
      if (status) status.textContent = "Couldn't reach the clipboard — press Copy below.";
    });
  } else if (status) {
    status.textContent = "Press Copy below, then run the shortcut.";
  }
}

function closeRemindersModal() {
  const m = document.getElementById("reminders-modal");
  if (m) m.remove();
}

function renderTasks() {
  const today = todayISO();
  const open = state.tasks.filter((t) => !t.done);
  const groups = [
    { title: "Overdue", items: open.filter((t) => t.due && t.due < today) },
    { title: "Today", items: open.filter((t) => t.due === today) },
    { title: "Upcoming", items: open.filter((t) => t.due && t.due > today).sort((a, b) => a.due < b.due ? -1 : 1) },
    { title: "Someday", items: open.filter((t) => !t.due) },
    { title: "Done", items: state.tasks.filter((t) => t.done) },
  ];

  return `
    <div class="page-head">
      <div>
        <h1>Tasks</h1>
        <p class="page-sub">Tasks with a due date show up on your calendar and Today view.</p>
      </div>
      <button class="btn" data-action="export-reminders">Send to Reminders</button>
    </div>
    <form class="task-form" data-form="add-task">
      <input type="text" name="title" placeholder="What needs doing?" required aria-label="New task title" />
      <input type="date" name="due" aria-label="Due date" />
      <select name="priority" aria-label="Priority">
        <option value="med">Med priority</option>
        <option value="high">High priority</option>
        <option value="low">Low priority</option>
      </select>
      <button class="btn btn-primary" type="submit">Add task</button>
    </form>
    ${state.tasks.length === 0 ? `<p class="empty">No tasks yet. Add your first one above.</p>` : ""}
    ${groups.filter((g) => g.items.length > 0).map((g) => `
      <section class="task-group">
        <h2 class="task-group-title">${g.title} · ${g.items.length}</h2>
        <ul class="task-list">${g.items.map(taskRow).join("")}</ul>
      </section>`).join("")}`;
}

/* ------------------------------------------------------------------ */
/* Calendar view                                                       */
/* ------------------------------------------------------------------ */

function renderCalendar() {
  const y = ui.calY;
  const m = ui.calM;
  const today = todayISO();
  const monthName = new Date(y, m, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const first = new Date(y, m, 1);
  const startOffset = (first.getDay() + 6) % 7; // Monday-start
  const gridStart = new Date(y, m, 1 - startOffset);

  let cells = "";
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const iso = toISO(d);
    const inMonth = d.getMonth() === m;
    const hasTask = state.tasks.some((t) => t.due === iso);
    const hasEvent = state.events.some((e) => e.date === iso);
    const hasNote = state.notes.some((n) => n.date === iso);
    cells += `
      <button class="cal-cell ${inMonth ? "" : "other-month"} ${iso === today ? "is-today" : ""} ${iso === ui.selectedDate ? "selected" : ""}"
              data-action="select-day" data-date="${iso}" aria-label="${fmtLong(iso)}">
        <span class="cal-daynum">${d.getDate()}</span>
        <span class="cal-dots">
          ${hasEvent ? `<span class="cal-dot event"></span>` : ""}
          ${hasTask ? `<span class="cal-dot task"></span>` : ""}
          ${hasNote ? `<span class="cal-dot note"></span>` : ""}
        </span>
      </button>`;
  }

  const sel = ui.selectedDate;
  const dayEvents = state.events.filter((e) => e.date === sel).sort((a, b) => (a.time || "99") < (b.time || "99") ? -1 : 1);
  const dayTasks = state.tasks.filter((t) => t.due === sel);
  const dayNotes = state.notes.filter((n) => n.date === sel);

  return `
    <h1>Calendar</h1>
    <p class="page-sub">Events, due tasks, and dated notes, month by month. Click a day to plan it.</p>
    <div class="cal-layout">
      <div class="card">
        <div class="cal-head">
          <h2 class="cal-title">${monthName}</h2>
          <div class="cal-nav">
            <button class="btn" data-action="cal-prev" aria-label="Previous month">‹</button>
            <button class="btn" data-action="cal-today">Today</button>
            <button class="btn" data-action="cal-next" aria-label="Next month">›</button>
          </div>
        </div>
        <div class="cal-grid">
          ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<span class="cal-dow">${d}</span>`).join("")}
          ${cells}
        </div>
      </div>
      <div class="card day-panel">
        <p class="eyebrow">Selected day</p>
        <h2>${fmtLong(sel)}</h2>
        ${dayEvents.length + dayTasks.length + dayNotes.length === 0 ? `<p class="empty">Nothing planned yet.</p>` : ""}
        ${dayEvents.map((e) => `
          <div class="day-item">
            <span class="day-kind event"></span>
            <span class="day-item-time">${e.time || "—"}</span>
            <span class="day-item-title">${escapeHtml(e.title)}</span>
            <button class="btn-ghost btn-danger-ghost" data-action="delete-event" data-id="${e.id}" aria-label="Delete event">✕</button>
          </div>`).join("")}
        ${dayTasks.map((t) => `
          <div class="day-item">
            <span class="day-kind task"></span>
            <input type="checkbox" class="task-check" data-id="${t.id}" ${t.done ? "checked" : ""} aria-label="Complete ${escapeHtml(t.title)}" />
            <span class="day-item-title ${t.done ? "done" : ""}">${escapeHtml(t.title)}</span>
            ${prioChip(t)}
          </div>`).join("")}
        ${dayNotes.map((n) => `
          <div class="day-item">
            <span class="day-kind note"></span>
            <a class="day-item-title" href="#/notes" data-action="open-note" data-id="${n.id}">${escapeHtml(n.title || "Untitled note")}</a>
          </div>`).join("")}
        <form class="quick-add" data-form="quick-event">
          <input type="text" name="title" placeholder="Add an event…" required aria-label="Event title" />
          <input type="time" name="time" aria-label="Event time" />
          <button class="btn btn-primary" type="submit">Add</button>
        </form>
        <form class="quick-add" data-form="quick-task">
          <input type="text" name="title" placeholder="Add a task due this day…" required aria-label="Task title" />
          <button class="btn" type="submit">Add</button>
        </form>
      </div>
    </div>`;
}

/* ------------------------------------------------------------------ */
/* Notes view                                                          */
/* ------------------------------------------------------------------ */

function renderNotes() {
  const notes = [...state.notes].sort((a, b) => b.updatedAt - a.updatedAt);
  const sel = state.notes.find((n) => n.id === ui.selectedNoteId);

  return `
    <h1>Notes</h1>
    <p class="page-sub">Notes can link to a task or a date, so they show up where you need them.</p>
    <div class="notes-layout">
      <div>
        <button class="btn btn-primary" data-action="add-note" style="width:100%;margin-bottom:12px">+ New note</button>
        ${notes.length === 0 ? `<p class="empty">No notes yet.</p>` : ""}
        <ul class="note-list">
          ${notes.map((n) => `
            <li>
              <button class="note-card ${n.id === ui.selectedNoteId ? "selected" : ""}" data-action="select-note" data-id="${n.id}" data-note-card="${n.id}">
                <span class="note-card-title">${escapeHtml(n.title || "Untitled note")}</span>
                <span class="note-card-preview">${escapeHtml((n.body || "").slice(0, 60)) || "Empty note"}</span>
                <span style="display:flex;gap:5px;margin-top:6px">
                  ${n.taskId && taskById(n.taskId) ? `<span class="chip">✓ ${escapeHtml(taskById(n.taskId).title.slice(0, 18))}</span>` : ""}
                  ${n.date ? `<span class="chip">${fmtShort(n.date)}</span>` : ""}
                </span>
              </button>
            </li>`).join("")}
        </ul>
      </div>
      <div class="card">
        ${!sel ? `<p class="empty">Select a note on the left, or create a new one.</p>` : `
          <div class="note-editor">
            <input type="text" id="note-title" value="${escapeHtml(sel.title)}" placeholder="Note title" aria-label="Note title" />
            <textarea id="note-body" placeholder="Write anything…" aria-label="Note body">${escapeHtml(sel.body)}</textarea>
            <div class="note-links">
              <label>Link to task
                <select id="note-task-link">${`<option value="">None</option>` + state.tasks.map((t) => `<option value="${t.id}" ${t.id === sel.taskId ? "selected" : ""}>${escapeHtml(t.title)}</option>`).join("")}</select>
              </label>
              <label>Link to date
                <input type="date" id="note-date-link" value="${sel.date || ""}" />
              </label>
            </div>
            <div class="note-editor-actions">
              <span class="empty" id="note-saved-hint">Saved automatically</span>
              <button class="btn btn-ghost btn-danger-ghost" data-action="delete-note" data-id="${sel.id}">Delete note</button>
            </div>
          </div>`}
      </div>
    </div>`;
}

/* ------------------------------------------------------------------ */
/* Focus view                                                          */
/* ------------------------------------------------------------------ */

function renderFocus() {
  const t = state.timer;
  const active = t.kind !== "idle";
  const mode = active ? t.kind : ui.focusMode;
  const s = state.settings;
  const mins = sessionsToday().reduce((sum, x) => sum + x.minutes, 0);
  const pomos = sessionsToday().filter((x) => x.type === "pomodoro").length;
  const recent = [...state.sessions].sort((a, b) => b.endedAt - a.endedAt).slice(0, 8);

  let controls = "";
  if (!active) {
    controls = `<button class="btn btn-primary" data-action="timer-start">${mode === "pomodoro" ? "Start pomodoro" : "Start focus"}</button>`;
  } else {
    controls = `
      ${t.running
        ? `<button class="btn btn-primary" data-action="timer-pause">Pause</button>`
        : `<button class="btn btn-primary" data-action="timer-resume">Resume</button>`}
      ${t.kind === "focus" ? `<button class="btn" data-action="timer-end">End &amp; log</button>` : `<button class="btn" data-action="timer-skip">Skip phase</button>`}
      <button class="btn" data-action="timer-reset">Reset</button>`;
  }

  const cycleInfo = mode === "pomodoro" && active
    ? `<p class="empty" style="margin:0">Pomodoro ${(t.cycleCount % Math.max(1, s.cycles)) + (t.phase === "work" ? 1 : 0) || s.cycles} of ${s.cycles} · long break every ${s.cycles}</p>`
    : mode === "pomodoro"
      ? `<p class="empty" style="margin:0">${s.work} min work · ${s.short} min break · ${s.long} min long break every ${s.cycles}</p>`
      : `<p class="empty" style="margin:0">Open-ended stopwatch. End the session to log the time.</p>`;

  return `
    <h1>Focus</h1>
    <p class="page-sub">Pick a task, start the dial, and the time logs itself.</p>
    <div class="focus-layout">
      <div class="card timer-card">
        <div class="mode-tabs" role="tablist">
          <button role="tab" class="${mode === "pomodoro" ? "active" : ""}" data-action="mode-pomodoro">Pomodoro</button>
          <button role="tab" class="${mode === "focus" ? "active" : ""}" data-action="mode-focus">Focus timer</button>
        </div>
        <div class="dial-wrap">
          <svg viewBox="0 0 260 260" width="260" height="260" aria-hidden="true">
            <circle cx="130" cy="130" r="112" fill="none" stroke="var(--line)" stroke-width="10" />
            ${[0, 90, 180, 270].map((a) => {
              const rad = ((a - 90) * Math.PI) / 180;
              const x1 = 130 + Math.cos(rad) * 103, y1 = 130 + Math.sin(rad) * 103;
              const x2 = 130 + Math.cos(rad) * 121, y2 = 130 + Math.sin(rad) * 121;
              return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--bg)" stroke-width="4" />`;
            }).join("")}
            <circle id="dial-arc" class="dial-arc" cx="130" cy="130" r="112" fill="none" stroke="var(--cobalt)" stroke-width="10"
                    stroke-linecap="round" stroke-dasharray="${DIAL_C.toFixed(2)}" stroke-dashoffset="${DIAL_C.toFixed(2)}"
                    transform="rotate(-90 130 130)" />
          </svg>
          <div class="dial-time">
            <span class="dial-clock" id="dial-clock">00:00</span>
            <span class="dial-phase" id="dial-phase"></span>
          </div>
        </div>
        <div class="timer-controls">${controls}</div>
        <div class="timer-task-row">
          <label for="timer-task">Working on</label>
          <select id="timer-task" data-action-change="timer-task">${taskOptions(t.taskId)}</select>
        </div>
        <div style="margin-top:12px">${cycleInfo}</div>
      </div>
      <div class="stack">
        <div class="card">
          <h2>Today</h2>
          <div class="stat-row">
            <div class="stat"><span class="stat-num">${mins}</span><span class="stat-label">minutes focused</span></div>
            <div class="stat"><span class="stat-num">${pomos}</span><span class="stat-label">pomodoros</span></div>
          </div>
        </div>
        <div class="card">
          <h2>Pomodoro settings</h2>
          <div class="pomo-settings">
            <label>Work (min)<input type="number" min="1" max="120" value="${s.work}" data-setting="work" /></label>
            <label>Break (min)<input type="number" min="1" max="60" value="${s.short}" data-setting="short" /></label>
            <label>Long break<input type="number" min="1" max="90" value="${s.long}" data-setting="long" /></label>
            <label>Cycles<input type="number" min="1" max="12" value="${s.cycles}" data-setting="cycles" /></label>
          </div>
        </div>
        <div class="card">
          <h2>Recent sessions</h2>
          ${recent.length === 0 ? `<p class="empty">Finished sessions will appear here.</p>` : `
            <ul class="session-list">
              ${recent.map((x) => `
                <li>
                  <span>${x.type === "pomodoro" ? "🍅" : "◔"} ${x.taskId && taskById(x.taskId) ? escapeHtml(taskById(x.taskId).title) : "Untargeted time"}</span>
                  <span class="session-mins">${x.minutes} min · ${fmtShort(x.date)}</span>
                </li>`).join("")}
            </ul>`}
        </div>
      </div>
    </div>`;
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  const id = el.dataset.id;

  switch (action) {
    case "delete-task":
      state.tasks = state.tasks.filter((t) => t.id !== id);
      state.notes.forEach((n) => { if (n.taskId === id) n.taskId = ""; });
      if (state.timer.taskId === id) state.timer.taskId = "";
      save(); render();
      break;
    case "edit-task":
      ui.editingTaskId = id;
      render();
      break;
    case "cancel-edit":
      ui.editingTaskId = null;
      render();
      break;
    case "cal-prev":
      ui.calM -= 1;
      if (ui.calM < 0) { ui.calM = 11; ui.calY -= 1; }
      render();
      break;
    case "cal-next":
      ui.calM += 1;
      if (ui.calM > 11) { ui.calM = 0; ui.calY += 1; }
      render();
      break;
    case "cal-today":
      ui.calY = new Date().getFullYear();
      ui.calM = new Date().getMonth();
      ui.selectedDate = todayISO();
      render();
      break;
    case "select-day":
      ui.selectedDate = el.dataset.date;
      render();
      break;
    case "delete-event":
      state.events = state.events.filter((ev) => ev.id !== id);
      save(); render();
      break;
    case "add-note": {
      const note = { id: uid(), title: "", body: "", taskId: "", date: "", updatedAt: Date.now() };
      state.notes.push(note);
      ui.selectedNoteId = note.id;
      save(); render();
      const titleEl = document.getElementById("note-title");
      if (titleEl) titleEl.focus();
      break;
    }
    case "select-note":
      ui.selectedNoteId = id;
      render();
      break;
    case "open-note":
      ui.selectedNoteId = id;
      break; // href="#/notes" handles navigation
    case "delete-note":
      state.notes = state.notes.filter((n) => n.id !== id);
      if (ui.selectedNoteId === id) ui.selectedNoteId = null;
      save(); render();
      break;
    case "mode-pomodoro":
    case "mode-focus": {
      const target = action === "mode-pomodoro" ? "pomodoro" : "focus";
      if (state.timer.kind !== "idle" && state.timer.kind !== target) resetTimer();
      ui.focusMode = target;
      render();
      break;
    }
    case "timer-start":
      startTimer(ui.focusMode);
      break;
    case "timer-pause":
      pauseTimer();
      break;
    case "timer-resume":
      resumeTimer();
      break;
    case "timer-reset":
      resetTimer();
      break;
    case "timer-end":
      endFocusSession();
      break;
    case "timer-skip":
      skipPhase();
      break;
    case "export-reminders":
      openRemindersModal(true);
      break;
    case "export-all":
      openRemindersModal(false);
      break;
    case "export-copy": {
      const ta = document.querySelector("#reminders-modal textarea");
      if (ta) {
        ta.select();
        document.execCommand("copy");
        const onlyListed = ta.value.split("\n").filter(Boolean);
        state.tasks.forEach((t) => {
          if (!t.done && onlyListed.some((line) => line === t.title || line.startsWith(t.title + " | "))) t.exportedAt = Date.now();
        });
        save();
        const status = document.getElementById("export-status");
        if (status) status.textContent = `Copied ${onlyListed.length} task${onlyListed.length === 1 ? "" : "s"} — now run the "Daybook → Reminders" shortcut.`;
      }
      break;
    }
    case "export-close":
      closeRemindersModal();
      break;
  }
  if (e.target.id === "reminders-modal" && Date.now() - Number(e.target.dataset.openedAt) > 300) {
    closeRemindersModal();
  }
});

document.addEventListener("submit", (e) => {
  const form = e.target.closest("[data-form]");
  if (!form) return;
  e.preventDefault();
  const kind = form.dataset.form;
  const fd = new FormData(form);

  if (kind === "add-task") {
    state.tasks.push({
      id: uid(),
      title: String(fd.get("title")).trim(),
      due: String(fd.get("due") || ""),
      priority: String(fd.get("priority") || "med"),
      done: false,
      createdAt: Date.now(),
    });
    save(); render();
  } else if (kind === "save-task") {
    const task = taskById(form.dataset.id);
    if (task) {
      task.title = String(fd.get("title")).trim() || task.title;
      task.due = String(fd.get("due") || "");
      task.priority = String(fd.get("priority") || "med");
    }
    ui.editingTaskId = null;
    save(); render();
  } else if (kind === "quick-event") {
    state.events.push({ id: uid(), title: String(fd.get("title")).trim(), date: ui.selectedDate, time: String(fd.get("time") || "") });
    save(); render();
  } else if (kind === "quick-task") {
    state.tasks.push({ id: uid(), title: String(fd.get("title")).trim(), due: ui.selectedDate, priority: "med", done: false, createdAt: Date.now() });
    save(); render();
  }
});

document.addEventListener("change", (e) => {
  const t = e.target;

  if (t.classList.contains("task-check")) {
    const task = taskById(t.dataset.id);
    if (task) {
      task.done = t.checked;
      task.completedAt = t.checked ? Date.now() : null;
      save(); render();
    }
    return;
  }

  if (t.dataset.actionChange === "timer-task") {
    state.timer.taskId = t.value;
    save();
    return;
  }

  if (t.dataset.setting) {
    const v = parseInt(t.value, 10);
    if (!Number.isNaN(v) && v > 0) {
      state.settings[t.dataset.setting] = v;
      save();
      updateTimerDisplays();
    }
    return;
  }

  if (t.id === "note-task-link" || t.id === "note-date-link") {
    const note = state.notes.find((n) => n.id === ui.selectedNoteId);
    if (note) {
      if (t.id === "note-task-link") note.taskId = t.value;
      else note.date = t.value;
      note.updatedAt = Date.now();
      save();
    }
  }
});

document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.id !== "note-title" && t.id !== "note-body") return;
  const note = state.notes.find((n) => n.id === ui.selectedNoteId);
  if (!note) return;
  if (t.id === "note-title") note.title = t.value;
  else note.body = t.value;
  note.updatedAt = Date.now();
  save();
  const card = document.querySelector(`[data-note-card="${note.id}"]`);
  if (card) {
    card.querySelector(".note-card-title").textContent = note.title || "Untitled note";
    card.querySelector(".note-card-preview").textContent = (note.body || "").slice(0, 60) || "Empty note";
  }
});

window.addEventListener("hashchange", render);

/* Debug/testing hooks */
window.__daybook = {
  get state() { return state; },
  save,
  render,
  tick,
  fastForward(mins) {
    state.timer.startedAt -= mins * 60000;
    tick();
  },
  resetAll() {
    localStorage.removeItem(STORE_KEY);
    state = loadState();
    render();
  },
};

/* Boot */
render();
setInterval(tick, 500);
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    /* offline support is progressive enhancement */
  });
}
