/* ============================================================================
   LUMERA — script.js
   A private, offline-first AI day planner.
   Works entirely from static hosting (GitHub Pages) with no backend.
   Data is stored in the browser's localStorage only.
   ========================================================================== */
(function () {
  "use strict";

  /* ==========================================================================
     [PLACEHOLDER] SECTION 1 — REAL AI API CONFIGURATION (OPTIONAL)
     --------------------------------------------------------------------------
     The built-in OFFLINE planning engine already works with no keys at all.
     If you later want to connect a real AI model (OpenAI-compatible API),
     fill in the fields below and set "enabled" to true. Your key stays in
     this file on YOUR device/server — never commit it to a public repo.
     ========================================================================== */
  const AI_API_CONFIG = {
    enabled: false,      // <-- set to true only after filling the fields below
    endpoint: "",        // <-- [PASTE AI ENDPOINT] e.g. "https://api.openai.com/v1/chat/completions"
    apiKey: "",          // <-- [PASTE AI API KEY HERE] (kept locally; do NOT commit)
    model: ""            // <-- [PASTE MODEL NAME] e.g. "gpt-4o-mini"
  };

  /* ==========================================================================
     SECTION 2 — Small utilities
     ========================================================================== */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const esc = (s) =>
    String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

  const uid = () => "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  function isoFromDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
  const todayISO = () => isoFromDate(new Date());
  const addDays = (iso, n) => {
    const d = new Date(iso + "T12:00:00");
    d.setDate(d.getDate() + n);
    return isoFromDate(d);
  };

  const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function prettyDate(iso) {
    const d = new Date(iso + "T12:00:00");
    return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
  }
  function shortDay(iso) {
    const d = new Date(iso + "T12:00:00");
    return WEEKDAYS[d.getDay()].slice(0, 3);
  }

  function timeToMin(t) {
    const [h, m] = String(t || "09:00").split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  }
  function fmtTime(totalMin) {
    totalMin = ((totalMin % 1440) + 1440) % 1440;
    const h24 = Math.floor(totalMin / 60);
    const m = String(totalMin % 60).padStart(2, "0");
    const ampm = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${m} ${ampm}`;
  }
  function fmtDuration(min) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    if (h && m) return `${h}h ${m}m`;
    if (h) return `${h}h`;
    return `${m}m`;
  }

  /* ==========================================================================
     SECTION 3 — Data store (localStorage only)
     ========================================================================== */
  const STORE_KEY = "lumera-data-v1";
  const HABIT_COLORS = ["#8b5cf6", "#22d3ee", "#f472b6", "#34d399", "#fbbf24", "#60a5fa", "#f97316", "#a78bfa"];

  function defaultData() {
    return {
      version: 1,
      onboarded: false,
      user: { name: "" },
      settings: { theme: "dark", dayStart: "09:00" },
      tasks: [],
      habits: [],
      history: {}
    };
  }

  let db = (function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaultData();
      const parsed = JSON.parse(raw);
      const base = defaultData();
      return {
        ...base,
        ...parsed,
        user: { ...base.user, ...(parsed.user || {}) },
        settings: { ...base.settings, ...(parsed.settings || {}) },
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        habits: Array.isArray(parsed.habits) ? parsed.habits : [],
        history: parsed.history && typeof parsed.history === "object" ? parsed.history : {}
      };
    } catch (e) {
      console.warn("LUMERA: could not read saved data, starting fresh.", e);
      return defaultData();
    }
  })();

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(db));
    } catch (e) {
      console.error("LUMERA: could not save data.", e);
      toast("Could not save data — browser storage is full or blocked.", "error");
    }
  }

  /* ==========================================================================
     SECTION 4 — Toasts & confirm dialog
     ========================================================================== */
  function toast(message, type) {
    const wrap = $("#toasts");
    const t = document.createElement("div");
    t.className = "toast " + (type || "info");
    const icon = type === "success" ? "#i-check-circle" : type === "error" ? "#i-info" : "#i-star";
    t.innerHTML =
      `<svg class="icon"><use href="${icon}"/></svg><div>${esc(message)}</div>`;
    wrap.appendChild(t);
    setTimeout(() => {
      t.classList.add("leaving");
      setTimeout(() => t.remove(), 300);
    }, 3600);
  }

  let confirmAction = null;
  function askConfirm(title, message, onYes) {
    $("#confirmTitle").textContent = title;
    $("#confirmMsg").textContent = message;
    confirmAction = onYes;
    $("#confirmModal").hidden = false;
    $("#confirmYes").focus();
  }
  function closeConfirm() {
    $("#confirmModal").hidden = true;
    confirmAction = null;
  }

  /* ==========================================================================
     SECTION 5 — Theme
     ========================================================================== */
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    db.settings.theme = theme;
    save();
  }

  /* ==========================================================================
     SECTION 6 — Router (tab navigation)
     ========================================================================== */
  const VIEWS = ["dashboard", "planner", "habits", "analytics", "settings"];

  function showView(name) {
    if (!VIEWS.includes(name)) name = "dashboard";
    $$(".navbtn").forEach((b) => b.classList.toggle("active", b.dataset.view === name));
    $$(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + name));
    if (name === "dashboard") renderDashboard();
    if (name === "planner") { primeDueDate(); renderTasks(); }
    if (name === "habits") renderHabits();
    if (name === "analytics") renderAnalytics();
    if (name === "settings") renderCloudCard();
    try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) { window.scrollTo(0, 0); }
  }

  /* ==========================================================================
     SECTION 7 — Tasks
     ========================================================================== */
  const PRIO_RANK = { high: 0, med: 1, low: 2 };
  let taskFilter = "today";

  function activeTasks() { return db.tasks.filter((t) => !t.done); }

  function taskBuckets() {
    const today = todayISO();
    return {
      today: activeTasks().filter((t) => t.due <= today),
      upcoming: activeTasks().filter((t) => t.due > today),
      all: activeTasks(),
      done: db.tasks.filter((t) => t.done)
    };
  }

  function primeDueDate() {
    const due = $("#taskDue");
    if (!due.value) due.value = todayISO();
  }

  function addTask(e) {
    e.preventDefault();
    const title = $("#taskTitle").value.trim();
    if (!title) { $("#taskTitle").focus(); return; }
    const prio = ($("input[name=prio]:checked") || {}).value || "med";
    const estimate = clamp(parseInt($("#taskEstimate").value, 10) || 30, 5, 240);
    const due = $("#taskDue").value || todayISO();
    const tag = $("#taskTag").value.trim();
    db.tasks.unshift({
      id: uid(),
      title, priority: prio, estimate, due, tag,
      done: false, createdAt: Date.now(), completedAt: null
    });
    save();
    e.target.reset();
    $("#taskEstimate").value = 30;
    $("#taskDue").value = todayISO();
    $("#prioMed").checked = true;
    renderTasks();
    renderDashboard();
    toast("Task added.", "success");
  }

  function toggleTask(id) {
    const t = db.tasks.find((x) => x.id === id);
    if (!t) return;
    t.done = !t.done;
    if (t.done) {
      t.completedAt = Date.now();
      bumpHistory(todayISO(), 1);
      toast("Nice — one down.", "success");
    } else {
      t.completedAt = null;
      bumpHistory(todayISO(), -1);
    }
    save();
    renderTasks();
    renderDashboard();
  }

  function deleteTask(id) {
    const t = db.tasks.find((x) => x.id === id);
    if (!t) return;
    askConfirm("Delete task?", `“${t.title}” will be permanently removed.`, () => {
      if (t.done) bumpHistory(isoFromDate(new Date(t.completedAt || Date.now())), -1);
      db.tasks = db.tasks.filter((x) => x.id !== id);
      save();
      renderTasks();
      renderDashboard();
      toast("Task deleted.", "info");
    });
  }

  function startEdit(id) {
    const item = $(`#task-${id}`);
    if (!item || $(".edit-row", item)) return;
    const t = db.tasks.find((x) => x.id === id);
    if (!t) return;
    const body = $(".task-body", item);
    body.innerHTML = `
      <div class="edit-row">
        <input type="text" class="edit-title" value="${esc(t.title)}" maxlength="120" aria-label="Task title" />
        <select class="edit-prio" aria-label="Priority">
          <option value="high"${t.priority === "high" ? " selected" : ""}>High</option>
          <option value="med"${t.priority === "med" ? " selected" : ""}>Medium</option>
          <option value="low"${t.priority === "low" ? " selected" : ""}>Low</option>
        </select>
        <input type="number" class="edit-est" min="5" max="240" step="5" value="${t.estimate}" aria-label="Minutes" />
        <input type="date" class="edit-due" value="${esc(t.due)}" aria-label="Due date" />
        <button class="btn btn-primary btn-sm" data-act="save" type="button">Save</button>
        <button class="btn btn-ghost btn-sm" data-act="cancel" type="button">Cancel</button>
      </div>`;
    $(".edit-title", body).focus();
    body.addEventListener("click", (ev) => {
      const act = ev.target.closest("[data-act]");
      if (!act) return;
      if (act.dataset.act === "save") {
        const newTitle = $(".edit-title", body).value.trim();
        if (!newTitle) return;
        t.title = newTitle;
        t.priority = $(".edit-prio", body).value;
        t.estimate = clamp(parseInt($(".edit-est", body).value, 10) || t.estimate, 5, 240);
        t.due = $(".edit-due", body).value || t.due;
        save();
        renderTasks();
        renderDashboard();
        toast("Task updated.", "success");
      } else {
        renderTasks();
      }
    });
    body.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        const saveBtn = $('[data-act="save"]', body);
        if (saveBtn) saveBtn.click();
      }
    });
  }

  function taskItemHTML(t) {
    const today = todayISO();
    const overdue = !t.done && t.due < today;
    const dueLabel = t.due === today ? "Today" : t.due === addDays(today, 1) ? "Tomorrow" : prettyDate(t.due);
    return `
      <li class="task-item${t.done ? " done" : ""}" id="task-${t.id}">
        <button class="task-check" type="button" data-check="${t.id}" aria-label="${t.done ? "Mark as not done" : "Mark as done"}" aria-pressed="${t.done}">
          <svg class="icon"><use href="#i-check"/></svg>
        </button>
        <div class="task-body">
          <div class="task-title">${esc(t.title)}</div>
          <div class="task-meta">
            <span class="prio ${t.priority}">${t.priority === "med" ? "Medium" : t.priority}</span>
            <span>${t.estimate} min</span>
            <span class="due-chip${overdue ? " overdue" : ""}">
              <svg class="icon"><use href="#i-calendar"/></svg>${dueLabel}${overdue ? " · overdue" : ""}
            </span>
            ${t.tag ? `<span class="tag-chip">${esc(t.tag)}</span>` : ""}
          </div>
        </div>
        <div class="task-actions">
          <button class="icon-btn" type="button" data-edit="${t.id}" aria-label="Edit task"><svg class="icon"><use href="#i-edit"/></svg></button>
          <button class="icon-btn" type="button" data-del="${t.id}" aria-label="Delete task"><svg class="icon"><use href="#i-trash"/></svg></button>
        </div>
      </li>`;
  }

  function renderTaskFilters() {
    const b = taskBuckets();
    const defs = [
      ["today", "Today", b.today.length],
      ["upcoming", "Upcoming", b.upcoming.length],
      ["all", "All open", b.all.length],
      ["done", "Done", b.done.length]
    ];
    $("#taskFilters").innerHTML = defs.map(([key, label, n]) =>
      `<button class="chip${taskFilter === key ? " active" : ""}" type="button" data-filter="${key}">${label}<span class="count">${n}</span></button>`
    ).join("");
  }

  function renderTasks() {
    renderTaskFilters();
    const b = taskBuckets();
    const list = b[taskFilter] || b.today;

    const today = todayISO();
    const overdue = activeTasks().filter((t) => t.due < today);
    $("#overdueBanner").innerHTML = overdue.length && (taskFilter === "today" || taskFilter === "all")
      ? `<div class="overdue-banner"><svg class="icon"><use href="#i-info"/></svg><span>${overdue.length} overdue task${overdue.length > 1 ? "s" : ""} — they are included in today's plan.</span></div>`
      : "";

    const sorted = list.slice().sort((a, c) =>
      (a.due < today && !a.done) === (c.due < today && !c.done)
        ? (PRIO_RANK[a.priority] - PRIO_RANK[c.priority] || a.due.localeCompare(c.due) || c.estimate - a.estimate)
        : (a.due < today && !a.done ? -1 : 1)
    );

    $("#taskList").innerHTML = sorted.map(taskItemHTML).join("");
    const emptyMsgs = {
      today: "No tasks for today. A clean slate — add what matters most.",
      upcoming: "Nothing scheduled ahead yet.",
      all: "Your task list is empty. Add your first task above.",
      done: "No completed tasks yet — they will collect here."
    };
    $("#taskEmptyText").textContent = emptyMsgs[taskFilter] || emptyMsgs.all;
    $("#taskEmpty").hidden = sorted.length > 0;
  }

  /* ==========================================================================
     SECTION 8 — Habits
     ========================================================================== */
  function addHabit(e) {
    e.preventDefault();
    const name = $("#habitName").value.trim();
    if (!name) { $("#habitName").focus(); return; }
    db.habits.push({
      id: uid(),
      name,
      color: HABIT_COLORS[db.habits.length % HABIT_COLORS.length],
      createdAt: Date.now(),
      history: {}
    });
    save();
    e.target.reset();
    renderHabits();
    renderDashboard();
    toast("Habit added — small steps, big wins.", "success");
  }

  function habitDoneOn(h, iso) { return !!h.history[iso]; }

  function toggleHabit(id, iso) {
    const h = db.habits.find((x) => x.id === id);
    if (!h) return;
    if (h.history[iso]) delete h.history[iso];
    else h.history[iso] = 1;
    save();
    renderHabits();
    renderDashboard();
  }

  function deleteHabit(id) {
    const h = db.habits.find((x) => x.id === id);
    if (!h) return;
    askConfirm("Delete habit?", `“${h.name}” and its history will be removed.`, () => {
      db.habits = db.habits.filter((x) => x.id !== id);
      save();
      renderHabits();
      renderDashboard();
      toast("Habit removed.", "info");
    });
  }

  function habitStreak(h) {
    const today = todayISO();
    let streak = 0;
    let cursor = habitDoneOn(h, today) ? today : addDays(today, -1);
    while (habitDoneOn(h, cursor)) {
      streak++;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }

  function renderHabits() {
    const today = todayISO();
    $("#habitList").innerHTML = db.habits.map((h) => {
      const done = habitDoneOn(h, today);
      const streak = habitStreak(h);
      const dots = Array.from({ length: 7 }, (_, i) => {
        const iso = addDays(today, i - 6);
        return `<span class="dot${habitDoneOn(h, iso) ? " on" : ""}" title="${prettyDate(iso)}"></span>`;
      }).join("");
      return `
        <li class="habit-item">
          <button class="habit-check${done ? " done" : ""}" type="button" data-habit-check="${h.id}" aria-pressed="${done}" aria-label="${done ? "Uncheck habit for today" : "Check habit for today"}">
            <svg class="icon"><use href="#i-check"/></svg>
          </button>
          <div class="habit-info">
            <div class="habit-name"><span class="habit-color" style="background:${h.color}"></span>${esc(h.name)}</div>
            <div class="habit-streak"><svg class="icon"><use href="#i-habits"/></svg>${streak > 0 ? `${streak}-day streak` : "Start your streak today"}</div>
          </div>
          <div class="week-dots">${dots}</div>
          <button class="icon-btn" type="button" data-habit-del="${h.id}" aria-label="Delete habit"><svg class="icon"><use href="#i-trash"/></svg></button>
        </li>`;
    }).join("");
    $("#habitEmpty").hidden = db.habits.length > 0;
  }

  /* ==========================================================================
     SECTION 9 — History, stats and dashboard
     ========================================================================== */
  function bumpHistory(iso, delta) {
    if (!db.history[iso]) db.history[iso] = { done: 0 };
    db.history[iso].done = Math.max(0, (db.history[iso].done || 0) + delta);
    if (db.history[iso].done === 0) delete db.history[iso];
    save();
  }

  function doneOn(iso) { return (db.history[iso] && db.history[iso].done) || 0; }

  function taskStreak() {
    const today = todayISO();
    let cursor = doneOn(today) > 0 ? today : addDays(today, -1);
    let streak = 0;
    while (doneOn(cursor) > 0) {
      streak++;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }

  function statCard(icon, value, label) {
    return `
      <div class="stat">
        <span class="stat-icon"><svg class="icon"><use href="${icon}"/></svg></span>
        <span><span class="stat-value">${value}</span><span class="stat-label"><br>${esc(label)}</span></span>
      </div>`;
  }

  function renderDashboard() {
    const today = todayISO();
    const b = taskBuckets();
    const doneToday = doneOn(today);
    const plannedToday = b.today.length + doneToday;

    // Greeting
    const hour = new Date().getHours();
    const name = db.user.name ? `, ${db.user.name}` : "";
    $("#greeting").textContent = (hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening") + name;
    $("#greetingSub").textContent =
      `${prettyDate(today)} · ${b.today.length} open task${b.today.length === 1 ? "" : "s"} today` +
      (db.habits.length ? ` · ${db.habits.filter((h) => habitDoneOn(h, today)).length}/${db.habits.length} habits done` : "");

    // Stat cards
    const plannedMinutes = b.today.reduce((s, t) => s + t.estimate, 0);
    $("#dashStats").innerHTML = [
      statCard("#i-check-circle", doneToday, "done today"),
      statCard("#i-habits", taskStreak(), "day streak"),
      statCard("#i-habits", `${db.habits.filter((h) => habitDoneOn(h, today)).length}/${db.habits.length || 0}`, "habits today"),
      statCard("#i-clock", fmtDuration(plannedMinutes), "planned today")
    ].join("");

    // Focus list (top 3)
    const focus = b.today
      .slice()
      .sort((x, y) => PRIO_RANK[x.priority] - PRIO_RANK[y.priority] || x.due.localeCompare(y.due))
      .slice(0, 3);
    $("#focusList").innerHTML = focus.length
      ? focus.map((t) => `
          <div class="focus-item">
            <button class="task-check" type="button" data-check="${t.id}" aria-label="Mark as done">
              <svg class="icon"><use href="#i-check"/></svg>
            </button>
            <span class="task-title">${esc(t.title)}</span>
            <span class="prio ${t.priority}" style="margin-left:auto">${t.priority === "med" ? "Med" : t.priority}</span>
          </div>`).join("")
      : `<div class="empty" style="padding:22px"><p>Nothing scheduled for today. Add a task in the Planner, or ask the AI to plan your day.</p></div>`;

    // Progress ring
    const pct = plannedToday ? Math.round((doneToday / plannedToday) * 100) : 0;
    const C = 2 * Math.PI * 52;
    const ring = $("#ringVal");
    ring.style.strokeDashoffset = String(C * (1 - pct / 100));
    $("#ringPct").textContent = pct + "%";
    $("#ringText").textContent = plannedToday ? `${doneToday} of ${plannedToday} done` : "no tasks yet";
    $("#progressNote").textContent = plannedToday === 0
      ? "Add today's tasks to light up your momentum ring."
      : doneToday >= plannedToday
        ? "Perfect day — everything on your list is done."
        : `${plannedToday - doneToday} task${plannedToday - doneToday === 1 ? "" : "s"} left. You have got this.`;

    // Habits quick pills
    $("#dashHabits").innerHTML = db.habits.length
      ? db.habits.map((h) => {
          const done = habitDoneOn(h, today);
          return `
            <div class="habit-pill">
              <span class="left"><span class="habit-color" style="background:${h.color}"></span><span class="name">${esc(h.name)}</span></span>
              <button class="habit-dot${done ? " done" : ""}" type="button" data-habit-check="${h.id}" aria-pressed="${done}" aria-label="${done ? "Uncheck" : "Check"} ${esc(h.name)}">
                <svg class="icon"><use href="#i-check"/></svg>
              </button>
            </div>`;
        }).join("")
      : `<div class="empty" style="padding:18px"><p>No habits yet. Add one in the Habits tab.</p></div>`;

    // AI tip of the day (deterministic)
    $("#aiTip").innerHTML = buildDailyTip();
  }

  function buildDailyTip() {
    const today = todayISO();
    const b = taskBuckets();
    const overdue = activeTasks().filter((t) => t.due < today).length;
    const high = b.today.filter((t) => t.priority === "high").length;
    const habitsLeft = db.habits.filter((h) => !habitDoneOn(h, today)).length;
    const seed = today.split("-").reduce((s, p) => s + Number(p), 0) % 3;

    let tip;
    if (overdue > 0) {
      tip = `You have <strong>${overdue} overdue task${overdue > 1 ? "s" : ""}</strong>. Reschedule or finish them first — overdue work quietly drains focus.`;
    } else if (high > 0) {
      tip = `Start with your <strong>high-priority task${high > 1 ? "s" : ""}</strong> while your energy is fresh. Momentum is built in the first hour.`;
    } else if (b.today.length === 0) {
      tip = `A clear canvas. Pick <strong>one meaningful thing</strong> for today and let the rest follow.`;
    } else {
      tip = `You have <strong>${b.today.length} task${b.today.length === 1 ? "" : "s"}</strong> queued. Tap “Plan my day” and I will arrange them into a realistic schedule.`;
    }
    if (habitsLeft > 0 && seed === 0) {
      tip += ` Also, ${habitsLeft} habit${habitsLeft > 1 ? "s" : ""} still waiting today.`;
    }
    return tip;
  }

  /* ==========================================================================
     SECTION 10 — AI planning engine
     Offline by default; optional real AI API via AI_API_CONFIG above.
     ========================================================================== */
  const DAY_END_MIN = 21 * 60;
  const LUNCH_MIN = 13 * 60;
  const LUNCH_LEN = 40;
  const BREAK_LEN = 10;
  const WORK_CHUNK = 50;

  function generateOfflinePlan() {
    const today = todayISO();
    const pool = activeTasks()
      .filter((t) => t.due <= today)
      .sort((a, b) => {
        const ao = a.due < today ? 0 : 1, bo = b.due < today ? 0 : 1;
        return ao - bo || PRIO_RANK[a.priority] - PRIO_RANK[b.priority] || b.estimate - a.estimate;
      });

    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const roundNow = Math.ceil((nowMin + 2) / 5) * 5;
    let cursor = Math.max(timeToMin(db.settings.dayStart), Math.min(roundNow, DAY_END_MIN));
    let sinceBreak = 0, lunchDone = false, totalWork = 0;
    const blocks = [], overflow = [];

    for (const t of pool) {
      const est = clamp(t.estimate || 30, 10, 180);
      if (cursor + est > DAY_END_MIN) { overflow.push(t); continue; }
      if (!lunchDone && cursor < LUNCH_MIN && cursor + est > LUNCH_MIN) {
        blocks.push({ kind: "lunch", start: LUNCH_MIN, end: LUNCH_MIN + LUNCH_LEN, title: "Lunch break", sub: "Step away, refuel, reset." });
        cursor = LUNCH_MIN + LUNCH_LEN;
        lunchDone = true;
      }
      blocks.push({
        kind: "task", start: cursor, end: cursor + est,
        title: t.title, sub: `${t.priority === "med" ? "Medium" : t.priority === "high" ? "High" : "Low"} priority · ${est} min${t.tag ? " · " + t.tag : ""}`,
        taskId: t.id
      });
      cursor += est;
      totalWork += est;
      sinceBreak += est;
      if (sinceBreak >= WORK_CHUNK && cursor + BREAK_LEN < DAY_END_MIN) {
        blocks.push({ kind: "break", start: cursor, end: cursor + BREAK_LEN, title: "Breather", sub: "Stretch, hydrate, look away from the screen." });
        cursor += BREAK_LEN;
        sinceBreak = 0;
      }
    }

    // Tips based on the plan
    const tips = [];
    const highCount = pool.filter((t) => t.priority === "high").length;
    const overdueCount = activeTasks().filter((t) => t.due < today).length;
    const habitsLeft = db.habits.filter((h) => !habitDoneOn(h, today)).length;
    if (overdueCount) tips.push(`${overdueCount} overdue task${overdueCount > 1 ? "s" : ""} placed at the top — clear them before anything new.`);
    if (highCount) tips.push(`Tackle the ${highCount} high-priority block${highCount > 1 ? "s" : ""} early, when your focus is strongest.`);
    if (totalWork > 240) tips.push(`That is ${fmtDuration(totalWork)} of focused work — ambitious. Protect the breaks.`);
    if (overflow.length) tips.push(`${overflow.length} task${overflow.length > 1 ? "s" : ""} did not fit before 9 PM — move them to another day or drop them.`);
    if (habitsLeft) tips.push(`Slot your ${habitsLeft} remaining habit${habitsLeft > 1 ? "s" : ""} right after a work block — habits ride on existing momentum.`);
    if (!tips.length) tips.push("A light day. Use the space for deep thinking or genuine rest.");

    return { pool, blocks, overflow, tips, totalWork, engine: "offline" };
  }

  function planBlocksHTML(plan) {
    if (!plan.blocks.length) {
      return `
        <div class="ai-empty">
          <svg class="icon"><use href="#i-ai"/></svg>
          <p>No open tasks for today. Add tasks in the Planner (or move some up from Upcoming) and I will build your schedule.</p>
        </div>`;
    }
    const rows = plan.blocks.map((b) => `
      <div class="ai-block${b.kind === "break" || b.kind === "lunch" ? " break" : ""}">
        <span class="ai-time">${fmtTime(b.start)}<br>${fmtTime(b.end)}</span>
        <span class="ai-task">${esc(b.title)}<small>${esc(b.sub || "")}</small></span>
      </div>`).join("");
    const overflowHTML = plan.overflow.length
      ? `<div class="ai-block overflow"><span class="ai-time">after 9 PM</span><span class="ai-task">${plan.overflow.map((t) => esc(t.title)).join(", ")}<small>Not scheduled today — reschedule in the Planner.</small></span></div>`
      : "";
    return `
      <p class="ai-intro">${plan.pool.length} task${plan.pool.length === 1 ? "" : "s"} arranged · about <strong>${fmtDuration(plan.totalWork)}</strong> of focus · ends around ${fmtTime(plan.blocks[plan.blocks.length - 1].end)}.</p>
      <div class="ai-plan">${rows}${overflowHTML}</div>
      <div class="ai-tips">
        <h3><svg class="icon"><use href="#i-ai"/></svg> Coach notes</h3>
        ${plan.tips.map((t) => `<div class="ai-tipitem"><svg class="icon"><use href="#i-star"/></svg><span>${esc(t)}</span></div>`).join("")}
      </div>`;
  }

  function showPlanModal() {
    $("#aiModal").hidden = false;
    document.body.style.overflow = "hidden";
    $("#aiModalClose").focus();
  }
  function hidePlanModal() {
    $("#aiModal").hidden = true;
    document.body.style.overflow = "";
  }

  function renderOfflinePlan() {
    const plan = generateOfflinePlan();
    $("#aiModalBody").innerHTML = planBlocksHTML(plan) +
      `<p class="ai-engine-note">Generated locally by the built-in LUMERA engine — no data ever leaves your device. To use a real AI model instead, see the marked AI API section at the top of script.js.</p>`;
    showPlanModal();
  }

  async function callRealAi() {
    const cfg = AI_API_CONFIG;
    if (!cfg.enabled || !cfg.endpoint || !cfg.apiKey) throw new Error("AI API is not configured");
    const today = todayISO();
    const pool = activeTasks().filter((t) => t.due <= today)
      .sort((a, b) => PRIO_RANK[a.priority] - PRIO_RANK[b.priority]);
    const taskList = pool.map((t) => `- ${t.title} (${t.priority} priority, ${t.estimate} min, due ${t.due}${t.tag ? ", tag " + t.tag : ""})`).join("\n") || "(no open tasks today)";
    const habits = db.habits.length ? `Habits pending: ${db.habits.filter((h) => !habitDoneOn(h, today)).map((h) => h.name).join(", ") || "none"}.` : "";

    const res = await fetch(cfg.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + cfg.apiKey },
      body: JSON.stringify({
        model: cfg.model || "gpt-4o-mini",
        messages: [
          { role: "system", content: "You are LUMERA, a warm, concise daily planning coach. Given a task list, produce a realistic time-blocked schedule for today with short motivating notes. Use plain text with clear line breaks. Keep it under 250 words." },
          { role: "user", content: `Today is ${prettyDate(today)}, current time ${fmtTime(new Date().getHours() * 60 + new Date().getMinutes())}. Tasks:\n${taskList}\n${habits}` }
        ],
        max_tokens: 600,
        temperature: 0.7
      }),
      signal: (() => { const c = new AbortController(); setTimeout(() => c.abort(), 30000); return c.signal; })()
    });
    if (!res.ok) throw new Error("AI API responded with status " + res.status);
    const data = await res.json();
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!text) throw new Error("AI API returned an empty response");
    return text;
  }

  async function planMyDay() {
    if (AI_API_CONFIG.enabled && AI_API_CONFIG.endpoint && AI_API_CONFIG.apiKey) {
      $("#aiModalBody").innerHTML = `<div class="ai-loading"><span class="spinner"></span><span>Asking your AI model for a plan…</span></div>`;
      showPlanModal();
      try {
        const text = await callRealAi();
        $("#aiModalBody").innerHTML =
          `<div class="ai-plan" style="gap:14px"><p class="ai-intro">Plan generated by <strong>${esc(AI_API_CONFIG.model || "your AI model")}</strong>:</p>` +
          `<div style="white-space:pre-wrap;font-size:14px;color:var(--text)">${esc(text)}</div></div>` +
          `<p class="ai-engine-note">Generated by your configured AI API. If it fails, the built-in offline engine takes over automatically.</p>`;
      } catch (err) {
        console.warn("LUMERA: real AI failed, falling back to offline engine.", err);
        toast("AI API unavailable — used the offline engine instead.", "error");
        renderOfflinePlan();
      }
    } else {
      renderOfflinePlan();
    }
  }

  /* ==========================================================================
     SECTION 11 — Analytics
     ========================================================================== */
  function renderAnalytics() {
    const today = todayISO();
    const totalDone = Object.values(db.history).reduce((s, d) => s + (d.done || 0), 0);
    const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
    const counts = week.map(doneOn);
    const busiest = counts.indexOf(Math.max(...counts));
    const busiestLabel = Math.max(...counts) > 0 ? `${shortDay(week[busiest])} · ${Math.max(...counts)} done` : "—";
    const habitsDoneToday = db.habits.filter((h) => habitDoneOn(h, today)).length;

    $("#analyticsStats").innerHTML = [
      statCard("#i-check-circle", totalDone, "tasks completed (all time)"),
      statCard("#i-habits", taskStreak(), "day streak"),
      statCard("#i-star", busiestLabel, "busiest day this week"),
      statCard("#i-habits", `${habitsDoneToday}/${db.habits.length || 0}`, "habits done today")
    ].join("");

    renderWeekChart(week, counts);
    renderHabitChart(week);
  }

  function renderWeekChart(week, counts) {
    const W = 700, H = 260, padB = 34, padT = 30, padL = 8, padR = 8;
    const innerW = W - padL - padR;
    const innerH = H - padB - padT;
    const dataMax = Math.max(...counts);
    const max = dataMax <= 4 ? 4 : Math.ceil(dataMax / 4) * 4; // gridlines stay unique
    const barW = 52, gap = (innerW - barW * 7) / 8;

    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Tasks completed per day">`;
    svg += `<defs><linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#8b5cf6"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>`;

    for (let g = 0; g <= 4; g++) {
      const y = padT + innerH - (innerH * g) / 4;
      svg += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="rgba(148,160,191,0.14)" stroke-dasharray="3 6"/>`;
      svg += `<text x="${padL + 2}" y="${y - 5}" fill="rgba(148,160,191,0.7)" font-size="11">${Math.round((max * g) / 4)}</text>`;
    }

    week.forEach((iso, i) => {
      const c = counts[i];
      const h = c ? Math.max(6, (innerH * c) / max) : 0;
      const x = padL + gap + i * (barW + gap);
      const y = padT + innerH - h;
      const isToday = iso === todayISO();
      if (c) {
        svg += `<rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="9" fill="${isToday ? "url(#barGrad)" : "rgba(139,92,246,0.32)"}"${isToday ? ` stroke="rgba(34,211,238,0.7)" stroke-width="1.5"` : ""}/>`;
        svg += `<text x="${x + barW / 2}" y="${y - 8}" text-anchor="middle" fill="${isToday ? "#22d3ee" : "rgba(154,165,196,0.9)"}" font-size="12" font-weight="700">${c}</text>`;
      } else {
        svg += `<rect x="${x + 14}" y="${padT + innerH - 6}" width="${barW - 28}" height="6" rx="3" fill="rgba(148,160,191,0.18)"/>`;
      }
      svg += `<text x="${x + barW / 2}" y="${H - 12}" text-anchor="middle" fill="${isToday ? "#22d3ee" : "rgba(154,165,196,0.85)"}" font-size="12" font-weight="${isToday ? 700 : 400}">${shortDay(iso)}</text>`;
    });

    svg += "</svg>";
    $("#weekChart").innerHTML = svg;
  }

  function renderHabitChart(week) {
    const wrap = $("#habitChart");
    if (!db.habits.length) {
      wrap.innerHTML = `<p class="habit-chart-empty">Add habits in the Habits tab to see your weekly consistency here.</p>`;
      return;
    }
    wrap.innerHTML = db.habits.map((h) => {
      const hits = week.filter((iso) => habitDoneOn(h, iso)).length;
      const pct = Math.round((hits / 7) * 100);
      return `
        <div class="habit-row">
          <span class="name"><span class="habit-color" style="background:${h.color};display:inline-block;margin-right:8px"></span>${esc(h.name)}</span>
          <span class="habit-bar"><span class="bar-fill" style="width:${pct}%"></span></span>
          <span class="pct">${pct}%</span>
        </div>`;
    }).join("");
  }

  /* ==========================================================================
     SECTION 12 — Settings, local backup / restore, cloud backup
     ========================================================================== */
  function exportData() {
    const stamp = todayISO().replace(/-/g, "");
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `lumera-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("Backup file downloaded.", "success");
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.habits)) {
          throw new Error("not a LUMERA backup");
        }
        askConfirm("Import backup?", "This replaces your current tasks, habits and history with the backup file.", () => {
          db = { ...defaultData(), ...parsed };
          save();
          applyTheme(db.settings.theme === "light" ? "light" : "dark");
          renderAll();
          toast("Backup restored.", "success");
        });
      } catch (err) {
        toast("That file is not a valid LUMERA backup.", "error");
      }
    };
    reader.onerror = () => toast("Could not read that file.", "error");
    reader.readAsText(file);
  }

  function clearAllData() {
    askConfirm("Erase everything?", "All tasks, habits, history and settings will be permanently deleted from this browser.", () => {
      localStorage.removeItem(STORE_KEY);
      db = defaultData();
      save();
      applyTheme("dark");
      renderAll();
      toast("All data erased. Fresh start.", "info");
    });
  }

  /* --- Firebase cloud backup (optional module, may not be present) --- */
  function renderCloudCard() {
    const statusEl = $("#cloudStatus");
    const controls = $("#cloudControls");
    const cloud = window.LumeraCloud;

    if (!cloud) {
      statusEl.innerHTML = `Firebase module not loaded — cloud backup unavailable. The app works fully without it.`;
      controls.hidden = true;
      return;
    }
    const summary = cloud.getConfigSummary();
    if (!cloud.isEnabled()) {
      statusEl.innerHTML =
        `<strong>Cloud backup is <span class="status-off">OFF</span>.</strong> ` +
        `Your project is ${summary.projectId ? `connected to <code>${esc(summary.projectId)}</code>, ` : ""}but the toggle is disabled. ` +
        `To enable: open <code>firebase-config.js</code>, set <code>FIREBASE_STORAGE_ENABLED = true</code>, save and reload. Nothing is uploaded until you do.`;
      controls.hidden = true;
      return;
    }
    statusEl.innerHTML =
      `<strong>Cloud backup is <span class="status-on">ON</span></strong> — connected to Firebase project <code>${esc(summary.projectId || "?")}</code>. ` +
      `Files are stored in <code>${esc(summary.storageFolder)}</code> in your own Firebase Storage.`;
    controls.hidden = false;
  }

  function setCloudMsg(text, kind) {
    const el = $("#cloudMsg");
    el.textContent = text || "";
    el.className = "cloud-msg" + (kind ? " " + kind : "");
  }

  function cloudProgress(pct) {
    const wrap = $("#cloudProgress");
    if (pct == null) { wrap.hidden = true; return; }
    wrap.hidden = false;
    $("#cloudProgressBar").style.width = clamp(Math.round(pct), 0, 100) + "%";
  }

  function showCloudUrl(url) {
    $("#cloudUrl").hidden = false;
    $("#cloudUrlInput").value = url;
    $("#cloudUrlLink").href = url;
  }

  async function backupDataToCloud() {
    const cloud = window.LumeraCloud;
    if (!cloud || !cloud.isEnabled()) { toast("Cloud backup is disabled — see firebase-config.js.", "error"); return; }
    cloudProgress(3); setCloudMsg("Preparing backup…", "pending");
    try {
      const result = await cloud.uploadJsonData(db, (p) => cloudProgress(p));
      cloudProgress(100);
      setCloudMsg("Backup uploaded successfully.", "success");
      showCloudUrl(result.url);
      toast("Cloud backup complete.", "success");
    } catch (err) {
      console.error("LUMERA cloud backup failed:", err);
      cloudProgress(null);
      setCloudMsg("Upload failed: " + (err && err.message ? err.message : "unknown error") + " — nothing was faked, your data is still safe locally.", "error");
      toast("Cloud backup failed — check the message in Settings.", "error");
    }
  }

  async function uploadArchiveToCloud(file) {
    const cloud = window.LumeraCloud;
    if (!cloud || !cloud.isEnabled()) { toast("Cloud backup is disabled — see firebase-config.js.", "error"); return; }
    if (!/\.zip$/i.test(file.name)) { setCloudMsg("Please choose a .zip archive.", "error"); return; }
    cloudProgress(3); setCloudMsg(`Uploading ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)…`, "pending");
    try {
      const result = await cloud.uploadProjectArchive(file, (p) => cloudProgress(p));
      cloudProgress(100);
      setCloudMsg("Archive uploaded successfully.", "success");
      showCloudUrl(result.url);
      toast("Project archive uploaded to the cloud.", "success");
    } catch (err) {
      console.error("LUMERA archive upload failed:", err);
      cloudProgress(null);
      setCloudMsg("Upload failed: " + (err && err.message ? err.message : "unknown error"), "error");
    }
  }

  /* ==========================================================================
     SECTION 13 — Onboarding
     ========================================================================== */
  function initOnboarding() {
    const ob = $("#onboarding");
    if (db.onboarded) { ob.hidden = true; return; }
    ob.hidden = false;
    $("#onboardingForm").addEventListener("submit", (e) => {
      e.preventDefault();
      db.user.name = $("#onboardingName").value.trim();
      db.onboarded = true;
      save();
      ob.hidden = true;
      renderDashboard();
      toast(db.user.name ? `Welcome to LUMERA, ${db.user.name}.` : "Welcome to LUMERA.", "success");
    });
  }

  /* ==========================================================================
     SECTION 14 — Global wiring
     ========================================================================== */
  function wireEvents() {
    // Navigation (desktop + mobile)
    $$(".navbtn").forEach((b) => b.addEventListener("click", () => showView(b.dataset.view)));

    // Theme
    $("#themeToggle").addEventListener("click", () => applyTheme(db.settings.theme === "dark" ? "light" : "dark"));
    $("#setThemeBtn").addEventListener("click", () => applyTheme(db.settings.theme === "dark" ? "light" : "dark"));

    // Tasks
    $("#taskForm").addEventListener("submit", addTask);
    $("#taskFilters").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-filter]");
      if (!chip) return;
      taskFilter = chip.dataset.filter;
      renderTasks();
    });
    $("#taskList").addEventListener("click", (e) => {
      const check = e.target.closest("[data-check]");
      const del = e.target.closest("[data-del]");
      const edit = e.target.closest("[data-edit]");
      if (check) toggleTask(check.dataset.check);
      if (del) deleteTask(del.dataset.del);
      if (edit) startEdit(edit.dataset.edit);
    });

    // Habits
    $("#habitForm").addEventListener("submit", addHabit);
    $("#habitList").addEventListener("click", (e) => {
      const chk = e.target.closest("[data-habit-check]");
      const del = e.target.closest("[data-habit-del]");
      if (chk) toggleHabit(chk.dataset.habitCheck, todayISO());
      if (del) deleteHabit(del.dataset.habitDel);
    });

    // Dashboard quick actions
    $("#dashStats").addEventListener("click", () => { /* stats are static */ });
    $("#btnPlanDay").addEventListener("click", planMyDay);
    $("#btnPlanDay2").addEventListener("click", planMyDay);
    $("#btnRegenPlan").addEventListener("click", planMyDay);
    $("#aiModalClose").addEventListener("click", hidePlanModal);
    $("#aiModalDone").addEventListener("click", hidePlanModal);
    document.addEventListener("click", (e) => {
      if (!$("#aiModal").hidden && e.target === $("#aiModal")) hidePlanModal();
      if (!$("#confirmModal").hidden && e.target === $("#confirmModal")) closeConfirm();
    });

    // Dashboard focus-list and habit pills (delegated)
    $("#view-dashboard").addEventListener("click", (e) => {
      const check = e.target.closest("[data-check]");
      if (check) toggleTask(check.dataset.check);
      const hchk = e.target.closest("[data-habit-check]");
      if (hchk) toggleHabit(hchk.dataset.habitCheck, todayISO());
    });

    // Confirm modal
    $("#confirmNo").addEventListener("click", closeConfirm);
    $("#confirmYes").addEventListener("click", () => {
      const fn = confirmAction;
      closeConfirm();
      if (fn) fn();
    });

    // Settings
    $("#setName").value = db.user.name;
    $("#setName").addEventListener("change", (e) => {
      db.user.name = e.target.value.trim();
      save();
      renderDashboard();
    });
    $("#setDayStart").value = db.settings.dayStart;
    $("#setDayStart").addEventListener("change", (e) => {
      db.settings.dayStart = e.target.value || "09:00";
      save();
      toast("Day start updated.", "info");
    });
    $("#btnExport").addEventListener("click", exportData);
    $("#importFile").addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) importData(f);
      e.target.value = "";
    });
    $("#btnClear").addEventListener("click", clearAllData);

    // Cloud backup
    $("#btnCloudBackup").addEventListener("click", backupDataToCloud);
    $("#cloudFile").addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      $("#btnCloudUpload").disabled = !f;
      if (f) setCloudMsg(`Selected ${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB). Ready to upload.`, "pending");
    });
    $("#btnCloudUpload").addEventListener("click", () => {
      const f = $("#cloudFile").files && $("#cloudFile").files[0];
      if (f) uploadArchiveToCloud(f);
    });
    $("#btnCopyUrl").addEventListener("click", () => {
      const input = $("#cloudUrlInput");
      input.select();
      try {
        navigator.clipboard ? navigator.clipboard.writeText(input.value) : document.execCommand("copy");
        toast("Cloud URL copied.", "success");
      } catch (err) {
        toast("Copy failed — select the text and copy manually.", "error");
      }
    });

    // Keyboard shortcuts (ignored while typing)
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!$("#aiModal").hidden) hidePlanModal();
        if (!$("#confirmModal").hidden) closeConfirm();
        return;
      }
      if (!$("#onboarding").hidden) return;
      const tag = (document.activeElement && document.activeElement.tagName) || "";
      if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        showView("planner");
        $("#taskTitle").focus();
      } else if (e.key === "p" || e.key === "P") {
        e.preventDefault();
        planMyDay();
      } else if (["1", "2", "3", "4", "5"].includes(e.key)) {
        showView(VIEWS[Number(e.key) - 1]);
      }
    });
  }

  /* ==========================================================================
     SECTION 15 — PWA service worker
     ========================================================================== */
  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    const http = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
    if (!http) return; // opened from disk (file://) — SW is not available there, app still works
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch((err) =>
        console.warn("LUMERA: service worker not registered.", err)
      );
    });
  }

  /* ==========================================================================
     SECTION 16 — Init
     ========================================================================== */
  function renderAll() {
    renderDashboard();
    renderTasks();
    renderHabits();
    renderAnalytics();
    renderCloudCard();
  }

  function init() {
    applyTheme(db.settings.theme === "light" ? "light" : "dark");
    const d = new Date();
    $("#topDate").textContent = `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()} ${d.getFullYear()}`;
    primeDueDate();
    wireEvents();
    initOnboarding();
    renderAll();
    registerServiceWorker();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
