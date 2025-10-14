// --- Config ---
const API_BASE = window.API_BASE || "http://localhost:5000";

// --- DOM ---
const videoElement = document.getElementById('video');
const canvasElement = document.getElementById('canvas');
const canvasCtx = canvasElement.getContext('2d');
const loadingMessage = document.getElementById('loading-message');
const videoContainer = document.getElementById('video-container');

// Contadores en UI
const blinkCounterEl = document.getElementById('blink-counter');
const eyebrowCounterEl = document.getElementById('eyebrow-counter');
const mouthCounterEl = document.getElementById('mouth-counter');

// Sliders
const blinkSlider = document.getElementById('blink-slider');
const blinkValueEl = document.getElementById('blink-value');
const eyebrowSlider = document.getElementById('eyebrow-slider');
const eyebrowValueEl = document.getElementById('eyebrow-value');
const mouthSlider = document.getElementById('mouth-slider');
const mouthValueEl = document.getElementById('mouth-value');

// Tablas / filtros
const selUltimoTipo = document.getElementById('selUltimoTipo');
const btnUltimo = document.getElementById('btnUltimo');
const tbodyUltimo = document.getElementById('tbodyUltimo');

const selUltimos5Tipo = document.getElementById('selUltimos5Tipo');
const btnUltimos5 = document.getElementById('btnUltimos5');
const tbodyUltimos5 = document.getElementById('tbodyUltimos5');

const selRangoTipo = document.getElementById('selRangoTipo');
const desdeRango = document.getElementById('desdeRango');
const hastaRango = document.getElementById('hastaRango');
const btnRango = document.getElementById('btnRango');
const tbodyPorRango = document.getElementById('tbodyPorRango');

const selDiaTipo = document.getElementById('selDiaTipo');
const desdeDia = document.getElementById('desdeDia');
const hastaDia = document.getElementById('hastaDia');
const btnDia = document.getElementById('btnDia');
const tbodyPorDia = document.getElementById('tbodyPorDia');

// --- Estado de conteo y umbrales ---
let blinkCount = 0, eyebrowCount = 0, mouthCount = 0;
let eyeBlinked = false, eyebrowRaised = false, mouthOpened = false;

let EYE_AR_THRESH = 0.23;
let MOUTH_AR_THRESH = 0.65;
let EYEBROW_THRESH = 0.175;

// --- Utils ---
const fmtDate = (d) => d.toISOString().slice(0,10);
const today = new Date();
const aWeekAgo = new Date(Date.now() - 6*24*3600*1000); // 7 días incluyendo hoy
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Formatea fecha/hora con segundos (locale del navegador)
function formatDateTime(dtString) {
  if (!dtString) return '';
  const sane = dtString.replace('T', ' ');
  const d = new Date(sane.includes('T') ? sane : sane.replace(' ', 'T'));
  if (isNaN(d)) return sane; // fallback textual si no parsea
  return d.toLocaleString(undefined, {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  });
}

async function fetchJSON(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${res.statusText}: ${txt}`);
  }
  return res.json();
}

function typeToPath(type) {
  // "eyes" | "eyebrows" | "mouth"
  return type;
}

// --- API calls (POST) ---
async function postEyesBlink() {
  try {
    await fetchJSON(`${API_BASE}/eyes/save`, {
      method: 'POST',
      body: JSON.stringify({ status: 'blink' })
    });
  } catch (e) { console.warn('postEyesBlink failed:', e.message); }
}

async function postEyebrowsRaised() {
  try {
    await fetchJSON(`${API_BASE}/eyebrows/save`, {
      method: 'POST',
      body: JSON.stringify({ status: 'raised' })
    });
  } catch (e) { console.warn('postEyebrowsRaised failed:', e.message); }
}

async function postMouthOpen() {
  try {
    await fetchJSON(`${API_BASE}/mouth/save`, {
      method: 'POST',
      body: JSON.stringify({ status: 'open' })
    });
  } catch (e) { console.warn('postMouthOpen failed:', e.message); }
}

// --- API calls (GET) ---
async function loadLast(type) {
  const path = typeToPath(type);
  const data = await fetchJSON(`${API_BASE}/${path}/last`);
  const row = data?.[0];
  if (!row) {
    tbodyUltimo.innerHTML = `<tr><td colspan="2" class="text-muted">Sin datos</td></tr>`;
    return;
  }
  tbodyUltimo.innerHTML = `
    <tr>
      <td>${row.status}</td>
      <td>${formatDateTime(row.event_time)}</td>
    </tr>`;
}

async function loadLast5(type) {
  const path = typeToPath(type);
  const list = await fetchJSON(`${API_BASE}/${path}/last5`);
  if (!list?.length) {
    tbodyUltimos5.innerHTML = `<tr><td colspan="3" class="text-muted">Sin datos</td></tr>`;
    return;
  }
  tbodyUltimos5.innerHTML = list.map((r, i) => `
    <tr>
      <td>${i+1}</td>
      <td>${r.status}</td>
      <td>${formatDateTime(r.event_time)}</td>
    </tr>
  `).join('');
}

async function loadCountRange(type, start, end) {
  const path = typeToPath(type);
  const rows = await fetchJSON(`${API_BASE}/${path}/count?start=${start}&end=${end}`);
  if (!rows?.length) {
    tbodyPorRango.innerHTML = `<tr><td colspan="2" class="text-muted">Sin datos</td></tr>`;
    return;
  }
  // Agrupa por status y suma totales
  const totals = {};
  rows.forEach(r => {
    totals[r.status] = (totals[r.status] || 0) + (r.total || 0);
  });
  tbodyPorRango.innerHTML = Object.entries(totals)
    .map(([status, total]) => `<tr><td>${status}</td><td>${total}</td></tr>`)
    .join('');
}

async function loadCountPerDay(type, start, end) {
  const path = typeToPath(type);
  const dStart = new Date(start);
  const dEnd = new Date(end);
  const rows = [];

  // Recorremos como antes (start -> end)
  for (let d = new Date(dStart); d <= dEnd; d.setDate(d.getDate()+1)) {
    const dateStr = fmtDate(d);
    try {
      const dayRows = await fetchJSON(`${API_BASE}/${path}/count-day?date=${dateStr}`);
      // Devuelve detalle por status y una fila TOTAL; almacenamos todas
      dayRows.forEach(r => rows.push({ date: dateStr, status: r.status, total: r.total }));
      // Evita saturar el backend si el rango es grande
      await sleep(30);
    } catch (e) {
      console.warn('loadCountPerDay error for', dateStr, e.message);
    }
  }

  if (!rows.length) {
    tbodyPorDia.innerHTML = `<tr><td colspan="3" class="text-muted">Sin datos</td></tr>`;
    return;
  }

  // Ordenar por fecha descendente (día actual primero)
  rows.sort((a, b) => b.date.localeCompare(a.date));
  // Dentro del mismo día, mostrar primero los estados y al final el TOTAL
  const orderScore = (status) => (status === 'TOTAL' ? 1 : 0);
  rows.sort((a, b) => {
    const byDate = b.date.localeCompare(a.date);
    return byDate !== 0 ? byDate : (orderScore(a.status) - orderScore(b.status));
  });

  tbodyPorDia.innerHTML = rows.map(r => `
    <tr>
      <td>${r.date}</td>
      <td>${r.status}</td>
      <td>${r.total}</td>
    </tr>
  `).join('');
}

// --- Listeners UI (filtros/tablas) ---
btnUltimo?.addEventListener('click', () => loadLast(selUltimoTipo.value));
btnUltimos5?.addEventListener('click', () => loadLast5(selUltimos5Tipo.value));
btnRango?.addEventListener('click', () => {
  if (!desdeRango.value || !hastaRango.value) return;
  loadCountRange(selRangoTipo.value, desdeRango.value, hastaRango.value);
});
btnDia?.addEventListener('click', () => {
  if (!desdeDia.value || !hastaDia.value) return;
  loadCountPerDay(selDiaTipo.value, desdeDia.value, hastaDia.value);
});

// --- Sliders (sensibilidad) ---
blinkSlider.addEventListener('input', (ev) => {
  EYE_AR_THRESH = ev.target.value / 100;
  blinkValueEl.textContent = EYE_AR_THRESH.toFixed(2);
});
eyebrowSlider.addEventListener('input', (ev) => {
  EYEBROW_THRESH = ev.target.value / 1000;
  eyebrowValueEl.textContent = EYEBROW_THRESH.toFixed(3);
});
mouthSlider.addEventListener('input', (ev) => {
  MOUTH_AR_THRESH = ev.target.value / 100;
  mouthValueEl.textContent = MOUTH_AR_THRESH.toFixed(2);
});

// --- Detección (MediaPipe FaceMesh) ---
function onResults(results) {
  if (loadingMessage.style.display !== 'none') {
    loadingMessage.style.display = 'none';
    videoContainer.style.visibility = 'visible';
  }
  canvasCtx.save();
  canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
  canvasCtx.drawImage(results.image, 0, 0, canvasElement.width, canvasElement.height);
  if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
    const landmarks = results.multiFaceLandmarks[0];
    drawConnectors(canvasCtx, landmarks, FACEMESH_TESSELATION, { color: '#C0C0C070', lineWidth: 1 });
    handleFacialMovements(landmarks);
  }
  canvasCtx.restore();
}

const faceMesh = new FaceMesh({
  locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
});
faceMesh.setOptions({
  maxNumFaces: 1,
  refineLandmarks: true,
  minDetectionConfidence: 0.5,
  minTrackingConfidence: 0.5
});
faceMesh.onResults(onResults);

const camera = new Camera(videoElement, {
  onFrame: async () => {
    await faceMesh.send({ image: videoElement });
  },
  width: 720,
  height: 560
});
camera.start();

// --- Geometría ---
function getDistance(p1, p2) {
  return Math.hypot(p1.x - p2.x, p1.y - p2.y);
}

function getEyeAspectRatio(landmarks, indices) {
  const p1 = landmarks[indices[0]], p2 = landmarks[indices[1]], p3 = landmarks[indices[2]],
        p4 = landmarks[indices[3]], p5 = landmarks[indices[4]], p6 = landmarks[indices[5]];
  const verticalDist1 = getDistance(p2, p6);
  const verticalDist2 = getDistance(p3, p5);
  const horizontalDist = getDistance(p1, p4);
  return (verticalDist1 + verticalDist2) / (2.0 * horizontalDist);
}

function getMouthAspectRatio(landmarks) {
  const p1 = landmarks[13], p2 = landmarks[14], p3 = landmarks[61], p4 = landmarks[291];
  const verticalDist = getDistance(p1, p2);
  const horizontalDist = getDistance(p3, p4);
  return verticalDist / horizontalDist;
}

function getEyebrowDistance(landmarks) {
  const topOfHead = landmarks[10];
  const chin = landmarks[152];
  const faceHeight = getDistance(topOfHead, chin);

  const leftEyebrowTop = landmarks[105];
  const leftEyeTop = landmarks[159];
  const leftDist = getDistance(leftEyebrowTop, leftEyeTop);
  const normalizedLeft = leftDist / faceHeight;

  const rightEyebrowTop = landmarks[334];
  const rightEyeTop = landmarks[386];
  const rightDist = getDistance(rightEyebrowTop, rightEyeTop);
  const normalizedRight = rightDist / faceHeight;

  return (normalizedLeft + normalizedRight) / 2.0;
}

// --- Lógica de movimientos + POST al backend ---
let lastBlinkAt = 0;
let lastRaiseAt = 0;
let lastMouthAt = 0;
const DEBOUNCE_MS = 400; // evita doble POST por microfluctuaciones

function handleFacialMovements(landmarks) {
  // Blink
  const leftEAR = getEyeAspectRatio(landmarks, [362, 385, 387, 263, 373, 380]);
  const rightEAR = getEyeAspectRatio(landmarks, [33, 160, 158, 133, 153, 144]);
  const avgEAR = (leftEAR + rightEAR) / 2.0;

  if (avgEAR < EYE_AR_THRESH) {
    if (!eyeBlinked) {
      eyeBlinked = true;
      blinkCount++;
      blinkCounterEl.innerText = blinkCount;

      const now = Date.now();
      if (now - lastBlinkAt > DEBOUNCE_MS) {
        lastBlinkAt = now;
        postEyesBlink();
      }
    }
  } else {
    eyeBlinked = false;
  }

  // Mouth
  const mar = getMouthAspectRatio(landmarks);
  if (mar > MOUTH_AR_THRESH) {
    if (!mouthOpened) {
      mouthOpened = true;
      mouthCount++;
      mouthCounterEl.innerText = mouthCount;

      const now = Date.now();
      if (now - lastMouthAt > DEBOUNCE_MS) {
        lastMouthAt = now;
        postMouthOpen();
      }
    }
  } else {
    mouthOpened = false;
  }

  // Eyebrows
  const eyebrowDist = getEyebrowDistance(landmarks);
  if (eyebrowDist > EYEBROW_THRESH) {
    if (!eyebrowRaised) {
      eyebrowRaised = true;
      eyebrowCount++;
      eyebrowCounterEl.innerText = eyebrowCount;

      const now = Date.now();
      if (now - lastRaiseAt > DEBOUNCE_MS) {
        lastRaiseAt = now;
        postEyebrowsRaised();
      }
    }
  } else {
    eyebrowRaised = false;
  }
}

// --- Inicialización ---
(function init() {
  // defaults para filtros
  desdeRango.value = fmtDate(aWeekAgo);
  hastaRango.value = fmtDate(today);

  desdeDia.value = fmtDate(aWeekAgo);
  hastaDia.value = fmtDate(today);

  // cargas iniciales
  loadLast('eyes').catch(console.warn);
  loadLast5('eyes').catch(console.warn);
  loadCountRange('eyes', desdeRango.value, hastaRango.value).catch(console.warn);
  loadCountPerDay('eyes', desdeDia.value, hastaDia.value).catch(console.warn);

  // muestra valores iniciales de sliders
  blinkValueEl.textContent = EYE_AR_THRESH.toFixed(2);
  eyebrowValueEl.textContent = EYEBROW_THRESH.toFixed(3);
  mouthValueEl.textContent = MOUTH_AR_THRESH.toFixed(2);
})();
