const STORAGE_KEY  = 'nutrition_tracker';
const SETTINGS_KEY = 'nutrition_settings';
const WATER_KEY    = 'nutrition_water';

const GLASS_ML    = 250;
const KCAL_PER_KG = 7700;

let currentDate   = todayStr();
let pendingResult = null;

// ── Datum ──────────────────────────────────────────────────────────────────

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(str) {
  const d = new Date(str + 'T12:00:00');
  return d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
}

// ── Mahlzeiten-Storage ─────────────────────────────────────────────────────

function loadData()      { return JSON.parse(localStorage.getItem(STORAGE_KEY)  || '{}'); }
function saveData(data)  { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
function getMeals(date)  { return loadData()[date] || []; }

function addMeal(date, meal) {
  const data = loadData();
  if (!data[date]) data[date] = [];
  data[date].push({ ...meal, id: Date.now() });
  saveData(data);
}

function deleteMeal(date, id) {
  const data = loadData();
  if (!data[date]) return;
  data[date] = data[date].filter(m => m.id !== id);
  saveData(data);
}

// ── Wasser-Storage ─────────────────────────────────────────────────────────

function loadWater()    { return JSON.parse(localStorage.getItem(WATER_KEY) || '{}'); }
function getWater(date) { return loadWater()[date] || 0; }

function setWater(date, ml) {
  const data = loadWater();
  data[date] = Math.max(0, ml);
  localStorage.setItem(WATER_KEY, JSON.stringify(data));
}

// ── Einstellungen ──────────────────────────────────────────────────────────

function loadSettings()         { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null'); }
function saveSettings(settings) { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }

function calcGoals(s) {
  if (!s || !s.weight || !s.height || !s.age) return null;

  const bmr = s.gender === 'female'
    ? 10 * s.weight + 6.25 * s.height - 5 * s.age - 161
    : 10 * s.weight + 6.25 * s.height - 5 * s.age + 5;

  const tdee     = bmr * parseFloat(s.activity || 1.55);
  const calories = Math.round(tdee + parseInt(s.goal || 0));
  const protein  = Math.round(s.weight * 2);
  const fat      = Math.round((calories * 0.28) / 9);
  const carbs    = Math.round((calories - protein * 4 - fat * 9) / 4);
  const water    = Math.round(s.weight * 35 / 50) * 50; // auf 50ml gerundet

  return {
    calories: s.manualCalories || calories,
    protein:  s.manualProtein  || protein,
    carbs:    s.manualCarbs    || carbs,
    fat:      s.manualFat      || fat,
    water:    s.manualWater    || water,
    deficit:  parseInt(s.goal || 0),
  };
}

function calcTimeline(s, goals) {
  if (!s || !s.targetWeight || !s.weight || !goals) return null;
  const diff = s.weight - s.targetWeight;
  if (diff === 0) return null;
  if (goals.deficit === 0) return null;
  const dailyDeficit = Math.abs(goals.deficit);
  const days = Math.round((Math.abs(diff) * KCAL_PER_KG) / dailyDeficit);
  const target = new Date();
  target.setDate(target.getDate() + days);
  const dateStr = target.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
  const dir = diff > 0 ? 'abnehmen' : 'zunehmen';
  return `Ziel ${Math.abs(diff).toFixed(1)} kg ${dir} → ca. ${days} Tage (${dateStr})`;
}

// ── Render-Helpers ─────────────────────────────────────────────────────────

const RING_CIRC = 2 * Math.PI * 68; // 427.26

function setRing(value, goal) {
  const ring = document.getElementById('ring-calories');
  if (!ring) return;
  const pct = goal ? Math.min(value / goal, 1) : 0;
  const offset = RING_CIRC * (1 - pct);
  ring.style.strokeDashoffset = offset;
  ring.classList.toggle('over', goal > 0 && value > goal * 1.05);
}

function setBar(barId, value, goal) {
  const bar = document.getElementById(barId);
  if (!bar) return;
  const pct = goal ? Math.min((value / goal) * 100, 100) : 0;
  bar.style.width = pct + '%';
  bar.classList.toggle('over', goal > 0 && value > goal * 1.05);
}

function setWaterBar(value, goal) {
  const bar = document.getElementById('bar-water');
  if (!bar) return;
  const pct = goal ? Math.min((value / goal) * 100, 100) : 0;
  bar.style.width = pct + '%';
}

// ── Render ─────────────────────────────────────────────────────────────────

function renderSummary() {
  const meals  = getMeals(currentDate);
  const totals = meals.reduce((acc, m) => {
    acc.calories += m.calories || 0;
    acc.protein  += m.protein  || 0;
    acc.carbs    += m.carbs    || 0;
    acc.fat      += m.fat      || 0;
    return acc;
  }, { calories: 0, protein: 0, carbs: 0, fat: 0 });

  document.getElementById('total-calories').textContent = Math.round(totals.calories);
  document.getElementById('total-protein').textContent  = Math.round(totals.protein);
  document.getElementById('total-carbs').textContent    = Math.round(totals.carbs);
  document.getElementById('total-fat').textContent      = Math.round(totals.fat);

  const goals = calcGoals(loadSettings());
  document.getElementById('goal-calories').textContent = goals ? goals.calories : '–';
  document.getElementById('goal-protein').textContent  = goals ? goals.protein  : '–';
  document.getElementById('goal-carbs').textContent    = goals ? goals.carbs    : '–';
  document.getElementById('goal-fat').textContent      = goals ? goals.fat      : '–';

  setRing(totals.calories, goals?.calories);
  setBar('bar-protein', totals.protein, goals?.protein);
  setBar('bar-carbs',   totals.carbs,   goals?.carbs);
  setBar('bar-fat',     totals.fat,     goals?.fat);
}

function renderWater() {
  const s     = loadSettings();
  const goals = calcGoals(s);
  const ml    = getWater(currentDate);
  const goal  = goals?.water || 0;
  const glasses = goal ? Math.round(goal / GLASS_ML) : 8;

  document.getElementById('water-current').textContent = ml;
  document.getElementById('water-goal').textContent    = goal || '–';
  setWaterBar(ml, goal);

  const filled    = Math.round(ml / GLASS_ML);
  const container = document.getElementById('water-glasses');
  container.innerHTML = '';
  for (let i = 0; i < glasses; i++) {
    const span = document.createElement('span');
    span.className = 'glass' + (i < filled ? ' filled' : '');
    span.textContent = '💧';
    container.appendChild(span);
  }
}

function renderGoalBanner() {
  const s      = loadSettings();
  const goals  = calcGoals(s);
  const banner = document.getElementById('goal-banner');
  const text   = calcTimeline(s, goals);

  if (text) {
    document.getElementById('goal-banner-text').textContent = text;
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
}

function renderMeals() {
  const list  = document.getElementById('meals-list');
  const meals = getMeals(currentDate);
  list.innerHTML = '';

  if (meals.length === 0) {
    list.innerHTML = '<li class="empty-state">Noch keine Mahlzeiten eingetragen.</li>';
    return;
  }

  meals.forEach(m => {
    const li = document.createElement('li');
    li.className = 'meal-item';
    li.innerHTML = `
      <div class="meal-info">
        <span class="meal-name">${m.name}</span>
        <span class="meal-macros">P: ${Math.round(m.protein)}g · KH: ${Math.round(m.carbs)}g · F: ${Math.round(m.fat)}g</span>
      </div>
      <div class="meal-right">
        <span class="meal-calories">${Math.round(m.calories)} kcal</span>
        <button class="meal-delete" data-id="${m.id}" title="Löschen">✕</button>
      </div>
    `;
    list.appendChild(li);
  });

  list.querySelectorAll('.meal-delete').forEach(btn => {
    btn.addEventListener('click', () => {
      deleteMeal(currentDate, parseInt(btn.dataset.id));
      render();
    });
  });
}

function render() {
  document.getElementById('current-date').textContent = formatDate(currentDate);
  renderSummary();
  renderWater();
  renderGoalBanner();
  renderMeals();
}

// ── Wasser-Buttons ─────────────────────────────────────────────────────────

document.querySelectorAll('.water-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const delta = parseInt(btn.dataset.ml);
    setWater(currentDate, getWater(currentDate) + delta);
    renderWater();
  });
});

// ── Upload / Analyse ───────────────────────────────────────────────────────

function resetUpload() {
  pendingResult = null;
  document.getElementById('image-input').value = '';
  document.getElementById('preview-image').classList.add('hidden');
  document.getElementById('upload-placeholder').classList.remove('hidden');
  document.getElementById('analyze-area').classList.add('hidden');
  document.getElementById('result-card').classList.add('hidden');
  document.getElementById('loading').classList.add('hidden');
}

function showResult(data) {
  pendingResult = data;
  document.getElementById('r-name').value         = data.name;
  document.getElementById('r-calories').value     = Math.round(data.calories);
  document.getElementById('r-protein').value      = Math.round(data.protein);
  document.getElementById('r-carbs').value        = Math.round(data.carbs);
  document.getElementById('r-fat').value          = Math.round(data.fat);
  document.getElementById('r-confidence').textContent = `Konfidenz: ${data.confidence}`;
  document.getElementById('r-notes').textContent  = data.notes || '';
  document.getElementById('result-card').classList.remove('hidden');
  document.getElementById('analyze-area').classList.add('hidden');
}

document.getElementById('image-input').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const img = document.getElementById('preview-image');
  img.src = URL.createObjectURL(file);
  img.classList.remove('hidden');
  document.getElementById('upload-placeholder').classList.add('hidden');
  document.getElementById('analyze-area').classList.remove('hidden');
  document.getElementById('result-card').classList.add('hidden');
});

document.getElementById('analyze-btn').addEventListener('click', async () => {
  const file = document.getElementById('image-input').files[0];
  if (!file) return;

  document.getElementById('analyze-area').classList.add('hidden');
  document.getElementById('loading').classList.remove('hidden');

  const formData = new FormData();
  formData.append('image', file);

  try {
    const res  = await fetch('/api/analyze', { method: 'POST', body: formData });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    document.getElementById('loading').classList.add('hidden');
    showResult(data);
  } catch (err) {
    document.getElementById('loading').classList.add('hidden');
    document.getElementById('analyze-area').classList.remove('hidden');
    alert('Fehler bei der Analyse: ' + err.message);
  }
});

document.getElementById('save-btn').addEventListener('click', () => {
  const meal = {
    name:     document.getElementById('r-name').value.trim() || 'Mahlzeit',
    calories: parseFloat(document.getElementById('r-calories').value) || 0,
    protein:  parseFloat(document.getElementById('r-protein').value)  || 0,
    carbs:    parseFloat(document.getElementById('r-carbs').value)    || 0,
    fat:      parseFloat(document.getElementById('r-fat').value)      || 0,
  };
  addMeal(currentDate, meal);
  resetUpload();
  render();
});

document.getElementById('discard-btn').addEventListener('click', resetUpload);
document.getElementById('reset-btn').addEventListener('click', resetUpload);

// ── Datum-Navigation ───────────────────────────────────────────────────────

document.getElementById('prev-day').addEventListener('click', () => {
  const d = new Date(currentDate + 'T12:00:00');
  d.setDate(d.getDate() - 1);
  currentDate = d.toISOString().slice(0, 10);
  render();
});

document.getElementById('next-day').addEventListener('click', () => {
  const d = new Date(currentDate + 'T12:00:00');
  d.setDate(d.getDate() + 1);
  currentDate = d.toISOString().slice(0, 10);
  render();
});

// ── Einstellungs-Modal ─────────────────────────────────────────────────────

function openSettings() {
  const s    = loadSettings() || {};
  const form = document.getElementById('settings-form');

  form.gender.value          = s.gender         || 'male';
  form.age.value             = s.age            || '';
  form.height.value          = s.height         || '';
  form.weight.value          = s.weight         || '';
  form.targetWeight.value    = s.targetWeight   || '';
  form.activity.value        = s.activity       || '1.55';
  form.goal.value            = s.goal           || '0';
  form.manualCalories.value  = s.manualCalories || '';
  form.manualProtein.value   = s.manualProtein  || '';
  form.manualCarbs.value     = s.manualCarbs    || '';
  form.manualFat.value       = s.manualFat      || '';
  form.manualWater.value     = s.manualWater    || '';

  // Touch-Flags zurücksetzen damit berechnete Werte wieder eingetragen werden
  ['manualCalories','manualProtein','manualCarbs','manualFat','manualWater'].forEach(name => {
    delete form[name].dataset.touched;
  });

  updateCalcPreview();
  document.getElementById('settings-modal').classList.remove('hidden');
}

function closeSettings() {
  document.getElementById('settings-modal').classList.add('hidden');
}

function updateCalcPreview() {
  const form = document.getElementById('settings-form');
  const s = {
    gender:       form.gender.value,
    age:          parseFloat(form.age.value),
    height:       parseFloat(form.height.value),
    weight:       parseFloat(form.weight.value),
    targetWeight: parseFloat(form.targetWeight.value) || null,
    activity:     form.activity.value,
    goal:         form.goal.value,
  };
  const goals   = calcGoals(s);
  const preview = document.getElementById('calculated-preview');

  if (goals) {
    const chips = [
      { color: '#22C55E', label: 'Kalorien', value: goals.calories + ' kcal' },
      { color: '#60A5FA', label: 'Protein',  value: goals.protein  + ' g' },
      { color: '#FBBF24', label: 'Kohlenhydrate', value: goals.carbs + ' g' },
      { color: '#F472B6', label: 'Fett',     value: goals.fat      + ' g' },
      { color: '#38BDF8', label: 'Wasser',   value: goals.water    + ' ml' },
    ];
    const chipsEl = document.getElementById('calc-text');
    chipsEl.innerHTML = chips.map(c => `
      <div class="calc-chip">
        <span class="calc-chip-dot" style="background:${c.color}"></span>
        <span class="calc-chip-label">${c.label}</span>
        <span class="calc-chip-value">${c.value}</span>
      </div>`).join('');
    const timeline = calcTimeline(s, goals);
    document.getElementById('calc-timeline').textContent = timeline ? '🎯 ' + timeline : '';
    preview.classList.remove('hidden');

    // Berechnete Werte in manuelle Felder schreiben, außer der Nutzer hat sie selbst bearbeitet
    if (!form.manualCalories.dataset.touched) form.manualCalories.value = goals.calories;
    if (!form.manualProtein.dataset.touched)  form.manualProtein.value  = goals.protein;
    if (!form.manualCarbs.dataset.touched)    form.manualCarbs.value    = goals.carbs;
    if (!form.manualFat.dataset.touched)      form.manualFat.value      = goals.fat;
    if (!form.manualWater.dataset.touched)    form.manualWater.value    = goals.water;
  } else {
    preview.classList.add('hidden');
  }
}

document.getElementById('settings-btn').addEventListener('click', openSettings);
document.getElementById('settings-close').addEventListener('click', closeSettings);
document.getElementById('settings-modal').addEventListener('click', e => {
  if (e.target === e.currentTarget) closeSettings();
});

['gender','age','height','weight','targetWeight','activity','goal'].forEach(name => {
  const el = document.querySelector(`[name="${name}"]`);
  if (el) el.addEventListener('input', updateCalcPreview);
});

['manualCalories','manualProtein','manualCarbs','manualFat','manualWater'].forEach(name => {
  const el = document.querySelector(`[name="${name}"]`);
  if (el) el.addEventListener('input', () => { el.dataset.touched = '1'; });
});

document.getElementById('settings-form').addEventListener('submit', e => {
  e.preventDefault();
  const form = e.target;
  saveSettings({
    gender:         form.gender.value,
    age:            parseFloat(form.age.value)           || null,
    height:         parseFloat(form.height.value)        || null,
    weight:         parseFloat(form.weight.value)        || null,
    targetWeight:   parseFloat(form.targetWeight.value)  || null,
    activity:       form.activity.value,
    goal:           form.goal.value,
    manualCalories: parseInt(form.manualCalories.value)  || null,
    manualProtein:  parseInt(form.manualProtein.value)   || null,
    manualCarbs:    parseInt(form.manualCarbs.value)     || null,
    manualFat:      parseInt(form.manualFat.value)       || null,
    manualWater:    parseInt(form.manualWater.value)     || null,
  });
  closeSettings();
  render();
});

// ── Init ───────────────────────────────────────────────────────────────────

render();

if (!loadSettings()) {
  setTimeout(openSettings, 300);
}
