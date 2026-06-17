// ============================================================
// app.js v2 — Tareas + Hábitos + Calendario + Notificaciones
// ============================================================

// ---- ESTADO GLOBAL ----
let tasks  = JSON.parse(localStorage.getItem('todo-tasks')  || '[]');
let habits = JSON.parse(localStorage.getItem('todo-habits') || '[]');
let activeFilter  = 'todas';
let activeView    = 'tareas';
let calYear, calMonth, calSelected;

const today = new Date();
calYear     = today.getFullYear();
calMonth    = today.getMonth();
calSelected = toDateStr(today);


// ---- PERSISTENCIA ----
function save() {
  localStorage.setItem('todo-tasks',  JSON.stringify(tasks));
  localStorage.setItem('todo-habits', JSON.stringify(habits));
}


// ============================================================
// NAVEGACIÓN
// ============================================================
document.querySelectorAll('.nav-btn[data-view]').forEach(btn => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

function switchView(view) {
  activeView = view;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`view-${view}`).classList.add('active');
  document.querySelector(`.nav-btn[data-view="${view}"]`).classList.add('active');
  if (view === 'calendario') renderCalendar();
  if (view === 'habitos')    renderHabits();
  if (view === 'semana')     renderWeek();
}


// ============================================================
// TEMA DARK / LIGHT
// ============================================================
// Cargamos preferencia guardada o del sistema operativo
const savedTheme = localStorage.getItem('todo-theme')
  || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
setTheme(savedTheme);

document.getElementById('theme-toggle').addEventListener('click', () => {
  const current = document.documentElement.dataset.theme;
  setTheme(current === 'dark' ? 'light' : 'dark');
});

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('todo-theme', theme);
}


// ============================================================
// HELPERS DE FECHA
// ============================================================

// Convierte un Date a string 'YYYY-MM-DD'
function toDateStr(date) {
  return date.toISOString().split('T')[0];
}

// 'YYYY-MM-DD' → 'DD/MM/YYYY'
function formatDate(str) {
  if (!str) return null;
  const [y, m, d] = str.split('-');
  return `${d}/${m}/${y}`;
}

// Saludo según hora del día
function getGreeting() {
  const h = new Date().getHours();
  if (h < 13) return 'Buenos días';
  if (h < 21) return 'Buenas tardes';
  return 'Buenas noches';
}

// Nombre del mes en español
const MONTHS_ES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
                   'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const DAYS_ES   = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];

// Formatea la fecha de hoy en largo: 'Sábado, 23 de mayo de 2026'
function formatTodayLong() {
  const d = new Date();
  return `${DAYS_ES[d.getDay()]}, ${d.getDate()} de ${MONTHS_ES[d.getMonth()].toLowerCase()} de ${d.getFullYear()}`;
}

// ¿Tiene la tarea fecha vencida?
function isVencida(task) {
  if (!task.date || task.done) return false;
  return new Date(task.date + 'T23:59:59') < new Date();
}

// ¿La tarea es de hoy?
function isToday(task) {
  return task.date === toDateStr(new Date());
}

// Escapa HTML para evitar XSS
function esc(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// Etiqueta de repetición legible
function repeatLabel(r) {
  return { daily: '↻ Diario', weekly: '↻ Semanal', monthly: '↻ Mensual' }[r] || '';
}

// Texto de días de la semana para un hábito
const DAY_LABELS = ['D','L','M','X','J','V','S'];
function habitDaysLabel(days) {
  if (days.length === 7) return 'Todos los días';
  if (JSON.stringify([...days].sort()) === JSON.stringify([1,2,3,4,5].map(String).sort()) ||
      JSON.stringify([...days].sort((a,b)=>a-b)) === '[1,2,3,4,5]') return 'Lun–Vie';
  return days.map(d => DAY_LABELS[d]).join(' ');
}


// ============================================================
// TAREAS — AÑADIR
// ============================================================
function addTask() {
  const titleEl  = document.getElementById('t-title');
  const dateEl   = document.getElementById('t-date');
  const timeEl   = document.getElementById('t-time');
  const prioEl   = document.getElementById('t-prio');
  const repeatEl = document.getElementById('t-repeat');

  const title = titleEl.value.trim();
  if (!title) { titleEl.focus(); return; }

  const task = {
    id:       Date.now(),
    title,
    date:     dateEl.value,
    time:     timeEl.value,
    prio:     prioEl.value,
    repeat:   repeatEl.value,
    done:     false,
    createdAt: new Date().toISOString()
  };

  tasks.unshift(task);
  save();

  // Programar notificación si tiene fecha + hora
  if (task.date && task.time) scheduleNotification(task);

  // Resetear form
  titleEl.value  = '';
  dateEl.value   = '';
  timeEl.value   = '';
  repeatEl.value = '';
  titleEl.focus();

  render();
}

document.getElementById('t-title').addEventListener('keydown', e => {
  if (e.key === 'Enter') addTask();
});


// ============================================================
// TAREAS — TOGGLE / DELETE
// ============================================================
function toggleDone(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.done = !task.done;

  // Si tiene repetición y se marca como hecha, creamos la siguiente ocurrencia
  if (task.done && task.repeat) createNextOccurrence(task);

  save();
  render();
}

function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  save();
  render();
}

// Crea la siguiente tarea repetida automáticamente
function createNextOccurrence(task) {
  if (!task.date) return;
  const d = new Date(task.date + 'T12:00:00');
  if (task.repeat === 'daily')   d.setDate(d.getDate() + 1);
  if (task.repeat === 'weekly')  d.setDate(d.getDate() + 7);
  if (task.repeat === 'monthly') d.setMonth(d.getMonth() + 1);

  const next = {
    ...task,
    id:   Date.now() + 1,
    done: false,
    date: toDateStr(d),
    createdAt: new Date().toISOString()
  };
  tasks.unshift(next);
  if (next.date && next.time) scheduleNotification(next);
}


// ============================================================
// TAREAS — FILTRADO
// ============================================================
function getFiltered() {
  switch (activeFilter) {
    case 'hoy':        return tasks.filter(isToday);
    case 'pendientes': return tasks.filter(t => !t.done);
    case 'hechas':     return tasks.filter(t => t.done);
    case 'alta':       return tasks.filter(t => t.prio === 'alta' && !t.done);
    case 'vencidas':   return tasks.filter(isVencida);
    default:           return tasks;
  }
}

document.getElementById('filters').addEventListener('click', e => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;
  activeFilter = btn.dataset.filter;
  document.querySelectorAll('.filter-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.filter === activeFilter)
  );
  render();
});


// ============================================================
// RENDER PRINCIPAL
// ============================================================
function render() {
  renderHeader();
  renderStats();
  renderTaskList();
}

function renderHeader() {
  const el = document.getElementById('greeting');
  if (el) el.innerHTML = getGreeting() + '<span class="dot">.</span>';
  const sub = document.getElementById('date-today');
  if (sub) sub.textContent = formatTodayLong();
}

function renderStats() {
  const total      = tasks.length;
  const hechas     = tasks.filter(t => t.done).length;
  const pendientes = total - hechas;
  const vencidas   = tasks.filter(isVencida).length;
  document.getElementById('stats').innerHTML = `
    <div class="stat"><span class="stat-n">${total}</span><span class="stat-l">Total</span></div>
    <div class="stat"><span class="stat-n">${pendientes}</span><span class="stat-l">Pendientes</span></div>
    <div class="stat"><span class="stat-n">${hechas}</span><span class="stat-l">Hechas</span></div>
    <div class="stat"><span class="stat-n">${vencidas}</span><span class="stat-l">Vencidas</span></div>
  `;
}

function renderTaskList() {
  const list   = document.getElementById('task-list');
  const empty  = document.getElementById('empty-tasks');
  const visible = getFiltered();

  if (!visible.length) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  list.innerHTML = visible.map(buildTaskHTML).join('');
}

function buildTaskHTML(task) {
  const vencida = isVencida(task);
  const dateStr = task.date ? formatDate(task.date) : null;

  const dateMeta = dateStr
    ? `<span class="meta-chip ${vencida ? 'vencida' : ''}">
        ${vencida ? '⚠' : '○'} ${dateStr}${task.time ? ' · ' + task.time : ''}
       </span>` : '';

  const repeatMeta = task.repeat
    ? `<span class="meta-chip repeat">${repeatLabel(task.repeat)}</span>` : '';

  return `
    <li class="task ${task.done ? 'done' : ''}" data-id="${task.id}">
      <button class="task-check" onclick="toggleDone(${task.id})"
        aria-label="${task.done ? 'Marcar pendiente' : 'Marcar hecha'}"></button>
      <div class="task-body">
        <p class="task-title">${esc(task.title)}</p>
        <div class="task-meta">
          <span class="badge ${task.prio}">${task.prio}</span>
          ${dateMeta}${repeatMeta}
        </div>
      </div>
      <button class="btn-del" onclick="deleteTask(${task.id})" aria-label="Eliminar">×</button>
    </li>`;
}


// ============================================================
// HÁBITOS
// ============================================================
function openHabitModal() {
  document.getElementById('habit-modal').classList.remove('hidden');
  document.getElementById('h-name').focus();
}
function closeHabitModal() {
  document.getElementById('habit-modal').classList.add('hidden');
  document.getElementById('h-name').value = '';
  document.getElementById('h-time').value = '';
}

// Toggle días en el modal
document.getElementById('days-picker').addEventListener('click', e => {
  const btn = e.target.closest('.day-btn');
  if (btn) btn.classList.toggle('active');
});

function addHabit() {
  const name = document.getElementById('h-name').value.trim();
  if (!name) { document.getElementById('h-name').focus(); return; }

  const days = [...document.querySelectorAll('.day-btn.active')]
    .map(b => parseInt(b.dataset.day));

  const habit = {
    id:       Date.now(),
    name,
    time:     document.getElementById('h-time').value,
    days,
    streak:   0,
    doneToday: false,
    lastDone:  null,
    createdAt: new Date().toISOString()
  };

  habits.push(habit);
  save();
  closeHabitModal();
  renderHabits();
}

function toggleHabit(id) {
  const habit = habits.find(h => h.id === id);
  if (!habit) return;

  const todayStr = toDateStr(new Date());
  habit.doneToday = !habit.doneToday;

  if (habit.doneToday) {
    // Calculamos racha
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const wasYesterday = habit.lastDone === toDateStr(yesterday);
    habit.streak = wasYesterday ? (habit.streak || 0) + 1 : 1;
    habit.lastDone = todayStr;
  } else {
    // Deshacer: reducimos racha si era de hoy
    if (habit.lastDone === todayStr) {
      habit.streak = Math.max(0, (habit.streak || 1) - 1);
    }
  }
  save();
  renderHabits();
}

function deleteHabit(id) {
  habits = habits.filter(h => h.id !== id);
  save();
  renderHabits();
}

// Reseteamos doneToday a medianoche
function resetHabitsIfNewDay() {
  const todayStr = toDateStr(new Date());
  const lastReset = localStorage.getItem('todo-last-reset');
  if (lastReset !== todayStr) {
    habits.forEach(h => { h.doneToday = false; });
    localStorage.setItem('todo-last-reset', todayStr);
    save();
  }
}

function renderHabits() {
  const todayDayOfWeek = new Date().getDay(); // 0 = domingo
  // Solo hábitos que tocan hoy
  const todayHabits = habits.filter(h => h.days.includes(todayDayOfWeek));

  const list  = document.getElementById('habits-list');
  const empty = document.getElementById('empty-habits');

  if (!todayHabits.length) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
  } else {
    empty.classList.add('hidden');
    list.innerHTML = todayHabits.map(h => `
      <li class="habit-item ${h.doneToday ? 'done-today' : ''}">
        <button class="habit-check" onclick="toggleHabit(${h.id})"
          aria-label="${h.doneToday ? 'Desmarcar' : 'Completar'}"></button>
        <span class="habit-name">${esc(h.name)}</span>
        ${h.time ? `<span class="habit-time">${h.time}</span>` : ''}
        <span class="habit-days">${habitDaysLabel(h.days)}</span>
        <button class="btn-del-habit" onclick="deleteHabit(${h.id})" aria-label="Eliminar">×</button>
      </li>`).join('');
  }

  // Rachas
  const streaks = document.getElementById('streaks-list');
  if (!habits.length) {
    streaks.innerHTML = '<p style="font-size:13px;color:var(--text-3)">Sin hábitos todavía.</p>';
    return;
  }
  streaks.innerHTML = habits.map(h => `
    <div class="streak-row">
      <span class="habit-name streak-name">${esc(h.name)}</span>
      <span class="streak-fire">${h.streak >= 7 ? '🔥' : '○'}</span>
      <div>
        <div class="streak-count">${h.streak || 0}</div>
        <div class="streak-unit">días</div>
      </div>
    </div>`).join('');
}


// ============================================================
// CALENDARIO
// ============================================================
function calPrev() { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(); }
function calNext() { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(); }

function renderCalendar() {
  document.getElementById('cal-month-label').textContent =
    `${MONTHS_ES[calMonth]} ${calYear}`;

  const grid = document.getElementById('calendar-grid');

  // Cabeceras de días
  const headers = ['L','M','X','J','V','S','D']
    .map(d => `<div class="cal-day-header">${d}</div>`).join('');

  // Primer día del mes (ajustado a lunes = 0)
  const firstDay = new Date(calYear, calMonth, 1);
  let startDow = firstDay.getDay(); // 0 = domingo
  startDow = startDow === 0 ? 6 : startDow - 1; // convertir a lunes = 0

  const daysInMonth  = new Date(calYear, calMonth + 1, 0).getDate();
  const daysInPrev   = new Date(calYear, calMonth, 0).getDate();

  const todayStr = toDateStr(new Date());

  // Set de fechas con tareas para marcar el punto
  const taskDates = new Set(tasks.filter(t => t.date && !t.done).map(t => t.date));

  let cells = '';

  // Días del mes anterior (relleno)
  for (let i = startDow - 1; i >= 0; i--) {
    const day = daysInPrev - i;
    const dateStr = `${calYear}-${String(calMonth).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    cells += `<div class="cal-day other-month" onclick="selectDay('${dateStr}')">${day}</div>`;
  }

  // Días del mes actual
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${calYear}-${String(calMonth+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const isT     = dateStr === todayStr;
    const isSel   = dateStr === calSelected;
    const hasTasks = taskDates.has(dateStr);
    cells += `<div class="cal-day ${isT ? 'today' : ''} ${isSel ? 'selected' : ''} ${hasTasks ? 'has-tasks' : ''}"
      onclick="selectDay('${dateStr}')">${d}</div>`;
  }

  // Días del mes siguiente (relleno para completar la cuadrícula)
  const total = startDow + daysInMonth;
  const remaining = total % 7 === 0 ? 0 : 7 - (total % 7);
  for (let d = 1; d <= remaining; d++) {
    const m = calMonth + 2 > 12 ? 1 : calMonth + 2;
    const y = calMonth + 2 > 12 ? calYear + 1 : calYear;
    const dateStr = `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    cells += `<div class="cal-day other-month" onclick="selectDay('${dateStr}')">${d}</div>`;
  }

  grid.innerHTML = headers + cells;
  renderCalDetail();
}

function selectDay(dateStr) {
  calSelected = dateStr;
  renderCalendar();
}

function renderCalDetail() {
  if (!calSelected) return;
  const [y, m, d] = calSelected.split('-');
  document.getElementById('cal-detail-label').textContent =
    `${parseInt(d)} de ${MONTHS_ES[parseInt(m)-1]} de ${y}`;

  const dayTasks = tasks.filter(t => t.date === calSelected);
  const list  = document.getElementById('cal-detail-list');
  const empty = document.getElementById('cal-empty');

  if (!dayTasks.length) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  list.innerHTML = dayTasks.map(buildTaskHTML).join('');
}


// ============================================================
// NOTIFICACIONES DEL NAVEGADOR
// ============================================================
function requestNotifications() {
  if (!('Notification' in window)) {
    alert('Tu navegador no soporta notificaciones.');
    return;
  }
  Notification.requestPermission().then(perm => {
    const btn = document.getElementById('btn-notif');
    if (perm === 'granted') {
      btn.textContent = '✓ Activadas';
      btn.disabled = true;
      // Comprobamos si hay tareas próximas para notificar
      checkUpcomingNotifications();
    } else {
      btn.textContent = 'Denegado';
    }
  });
}

function scheduleNotification(task) {
  if (Notification.permission !== 'granted') return;
  if (!task.date || !task.time) return;

  const fireAt = new Date(`${task.date}T${task.time}:00`).getTime();
  const now    = Date.now();
  const delay  = fireAt - now;

  if (delay <= 0) return; // ya pasó

  setTimeout(() => {
    new Notification('📋 Tarea pendiente', {
      body: task.title,
      tag:  String(task.id)
    });
  }, delay);
}

function checkUpcomingNotifications() {
  tasks.filter(t => !t.done && t.date && t.time).forEach(scheduleNotification);
}

// Al cargar, si ya teníamos permisos, reprogramamos
if (Notification.permission === 'granted') {
  document.getElementById('btn-notif').textContent = '✓ Activadas';
  document.getElementById('btn-notif').disabled = true;
  checkUpcomingNotifications();
}


// ============================================================
// GOOGLE CALENDAR — EXPORTAR
// ============================================================
// Abre la URL de creación de evento de Google Calendar para cada tarea pendiente.
// El usuario solo tiene que darle a "Guardar" en Google.
function exportToGoogleCalendar() {
  const pending = tasks.filter(t => !t.done && t.date);

  if (!pending.length) {
    alert('No tienes tareas pendientes con fecha para exportar.');
    return;
  }

  // Confirmación si son muchas
  if (pending.length > 5) {
    const ok = confirm(`Se abrirán ${pending.length} pestañas (una por tarea). ¿Continuar?`);
    if (!ok) return;
  }

  pending.forEach((task, i) => {
    // Formato de fecha para Google: YYYYMMDD o YYYYMMDDTHHmmssZ
    const dateBase = task.date.replace(/-/g, '');
    let dates;
    if (task.time) {
      // Evento con hora (duración 1h)
      const start = new Date(`${task.date}T${task.time}:00`);
      const end   = new Date(start.getTime() + 60 * 60 * 1000);
      const fmt = d => d.toISOString().replace(/[-:]/g,'').split('.')[0] + 'Z';
      dates = `${fmt(start)}/${fmt(end)}`;
    } else {
      // Evento de día completo
      dates = `${dateBase}/${dateBase}`;
    }

    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text:   task.title,
      dates,
      details: `Prioridad: ${task.prio}${task.repeat ? ' · Repetición: ' + task.repeat : ''}`,
    });

    // Pequeño delay para que el navegador no bloquee múltiples popups
    setTimeout(() => {
      window.open(`https://calendar.google.com/calendar/render?${params}`, '_blank');
    }, i * 400);
  });
}


// ============================================================
// AJUSTES — EXPORTAR DATOS / BORRAR TODO
// ============================================================
function exportData() {
  const data = { tasks, habits, exportedAt: new Date().toISOString() };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `tareas-${toDateStr(new Date())}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function clearAll() {
  if (!confirm('¿Seguro que quieres borrar todas las tareas y hábitos? Esto no se puede deshacer.')) return;
  tasks  = [];
  habits = [];
  save();
  render();
  renderHabits();
  renderCalendar();
}


// ============================================================
// VISTA SEMANA
// ============================================================

// Estado del rango de la semana
let weekFrom = null;
let weekTo   = null;

// Inicializa inputs y establece "esta semana" por defecto
function initWeekInputs() {
  const fromEl = document.getElementById('week-from');
  const toEl   = document.getElementById('week-to');

  // Listener para cuando el usuario cambia fechas manualmente
  fromEl.addEventListener('change', () => {
    weekFrom = fromEl.value;
    renderWeek();
  });
  toEl.addEventListener('change', () => {
    weekTo = toEl.value;
    renderWeek();
  });

  // Por defecto: esta semana
  weekThisWeek();
}

// Fija el rango a la semana actual (lunes–domingo)
function weekThisWeek() {
  const now = new Date();
  const dow = now.getDay(); // 0 domingo
  const diffToMonday = dow === 0 ? -6 : 1 - dow;

  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  weekFrom = toDateStr(monday);
  weekTo   = toDateStr(sunday);

  const fromEl = document.getElementById('week-from');
  const toEl   = document.getElementById('week-to');
  if (fromEl) fromEl.value = weekFrom;
  if (toEl)   toEl.value   = weekTo;

  renderWeek();
}

// Fija el rango a los próximos 7 días desde hoy
function weekNext7() {
  const now  = new Date();
  const end  = new Date(now);
  end.setDate(now.getDate() + 6);

  weekFrom = toDateStr(now);
  weekTo   = toDateStr(end);

  const fromEl = document.getElementById('week-from');
  const toEl   = document.getElementById('week-to');
  if (fromEl) fromEl.value = weekFrom;
  if (toEl)   toEl.value   = weekTo;

  renderWeek();
}

// Genera el array de fechas entre from y to (inclusive)
function dateRange(from, to) {
  const dates = [];
  const cur = new Date(from + 'T12:00:00');
  const end = new Date(to   + 'T12:00:00');
  while (cur <= end) {
    dates.push(toDateStr(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

// Nombre del día de la semana en español
const DOW_ES = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];

function renderWeek() {
  if (!weekFrom || !weekTo) return;

  // Actualiza label de cabecera
  const label = document.getElementById('week-range-label');
  if (label) {
    const [fy, fm, fd] = weekFrom.split('-');
    const [ty, tm, td] = weekTo.split('-');
    label.textContent = `${parseInt(fd)} ${MONTHS_ES[parseInt(fm)-1].toLowerCase()} — ${parseInt(td)} ${MONTHS_ES[parseInt(tm)-1].toLowerCase()} ${ty}`;
  }

  const dates   = dateRange(weekFrom, weekTo);
  const todayStr = toDateStr(new Date());
  const timeline = document.getElementById('week-timeline');
  if (!timeline) return;

  timeline.innerHTML = dates.map(dateStr => {
    const d    = new Date(dateStr + 'T12:00:00');
    const dow  = DOW_ES[d.getDay()];
    const num  = d.getDate();
    const isT  = dateStr === todayStr;

    // Tareas de este día
    const dayTasks = tasks.filter(t => t.date === dateStr);

    const taskCards = dayTasks.length
      ? dayTasks.map(t => buildWeekTaskHTML(t)).join('')
      : `<div class="week-empty">Sin tareas</div>`;

    return `
      <div class="week-col">
        <div class="week-col-header ${isT ? 'is-today' : ''}">
          <div class="week-dow">${dow}</div>
          <div class="week-date">${num}</div>
        </div>
        ${taskCards}
        <button class="week-add-btn" onclick="weekQuickAdd('${dateStr}')" title="Añadir tarea">+</button>
      </div>`;
  }).join('');
}

function buildWeekTaskHTML(task) {
  const timeMeta = task.time
    ? `<span class="week-task-time">${task.time}</span>` : '';
  return `
    <div class="week-task ${task.done ? 'done' : ''}">
      <div style="display:flex;align-items:flex-start;gap:6px">
        <button class="week-task-check" onclick="toggleDone(${task.id});renderWeek()"
          aria-label="Toggle"></button>
        <p class="week-task-title">${esc(task.title)}</p>
      </div>
      <div class="week-task-meta">
        <span class="badge ${task.prio}">${task.prio}</span>
        ${timeMeta}
      </div>
    </div>`;
}

// Quick add: rellena el form de tareas con la fecha y salta a esa vista
function weekQuickAdd(dateStr) {
  switchView('tareas');
  document.getElementById('t-date').value = dateStr;
  document.getElementById('t-title').focus();
}


// ============================================================
// ARRANQUE
// ============================================================
resetHabitsIfNewDay();
initWeekInputs();
render();

// ============================================================
// IA — AÑADIR TAREA CON LENGUAJE NATURAL (via JONI backend)
// ============================================================
// Llama al backend de JONI en Flask para no exponer la API key.
// Si no tienes el backend corriendo, cambia JONI_URL a null
// y usará un parser local de fallback.

const JONI_URL = 'http://localhost:5000/ai_tarea'; // ← tu backend Flask

async function addTaskWithAI() {
  const input  = document.getElementById('ai-prompt');
  const status = document.getElementById('ai-status');
  const btn    = document.getElementById('ai-btn');
  const prompt = input.value.trim();

  if (!prompt) { input.focus(); return; }

  btn.disabled    = true;
  btn.textContent = '...';
  status.textContent = '';
  status.className = 'ai-status';

  const hoy = new Date().toISOString().split('T')[0];

  try {
    let parsed = null;

    // Intentar con el backend de JONI primero
    try {
      const res = await fetch(JONI_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, hoy }),
        signal: AbortSignal.timeout(8000)
      });
      if (res.ok) parsed = await res.json();
    } catch (_) {
      // Backend no disponible — usamos parser local
      parsed = parseLocalTask(prompt, hoy);
    }

    if (!parsed || !parsed.title) throw new Error('Sin título');

    const task = {
      id:        Date.now(),
      title:     parsed.title,
      date:      parsed.date  || '',
      time:      parsed.time  || '',
      prio:      ['alta','media','baja'].includes(parsed.prio) ? parsed.prio : 'media',
      repeat:    '',
      done:      false,
      createdAt: new Date().toISOString()
    };

    tasks.unshift(task);
    save();
    if (task.date && task.time) scheduleNotification(task);
    render();

    const dateMsg = task.date ? ` · ${formatDate(task.date)}` : '';
    const timeMsg = task.time ? ` ${task.time}` : '';
    status.textContent = `✓ Añadida: "${task.title}"${dateMsg}${timeMsg} — ${task.prio}`;
    input.value = '';

  } catch (err) {
    status.className   = 'ai-status error';
    status.textContent = '✗ No he podido interpretar eso. Prueba a ser más específico.';
    console.error('AI task error:', err);
  } finally {
    btn.disabled    = false;
    btn.textContent = 'Añadir con IA';
  }
}

// Parser local (sin IA) para cuando el backend no está disponible.
// Detecta palabras clave básicas en español.
function parseLocalTask(prompt, hoy) {
  const p = prompt.toLowerCase();
  const title = prompt.replace(/\b(mañana|hoy|el lunes|el martes|el miércoles|el jueves|el viernes|el sábado|el domingo|urgente|importante|alta prioridad)\b/gi,'').replace(/\s+/,' ').trim();

  // Fecha
  let date = null;
  const base = new Date(hoy + 'T12:00:00');
  if (p.includes('mañana')) {
    base.setDate(base.getDate() + 1);
    date = base.toISOString().split('T')[0];
  } else if (p.includes('hoy')) {
    date = hoy;
  } else {
    const days = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
    for (let i = 0; i < days.length; i++) {
      if (p.includes(days[i])) {
        const now = new Date(hoy + 'T12:00:00');
        const diff = (i - now.getDay() + 7) % 7 || 7;
        now.setDate(now.getDate() + diff);
        date = now.toISOString().split('T')[0];
        break;
      }
    }
  }

  // Hora (detecta "a las X" o "X:XX")
  let time = null;
  const hourMatch = prompt.match(/a las (\d{1,2})(?::(\d{2}))?/i);
  if (hourMatch) {
    const h = hourMatch[1].padStart(2,'0');
    const m = (hourMatch[2] || '00').padStart(2,'0');
    time = `${h}:${m}`;
  }

  // Prioridad
  let prio = 'media';
  if (p.includes('urgente') || p.includes('alta prioridad') || p.includes('importante')) prio = 'alta';
  if (p.includes('cuando pueda') || p.includes('sin prisa')) prio = 'baja';

  return { title: title || prompt, date, time, prio };
}

document.getElementById('ai-prompt').addEventListener('keydown', e => {
  if (e.key === 'Enter') addTaskWithAI();
});