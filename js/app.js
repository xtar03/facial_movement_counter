// --- Elementos del DOM ---
const videoElement = document.getElementById('video');
const canvasElement = document.getElementById('canvas');
const canvasCtx = canvasElement.getContext('2d');
const loadingMessage = document.getElementById('loading-message');
const videoContainer = document.getElementById('video-container');

// Contadores
const blinkCounterEl = document.getElementById('blink-counter');
const eyebrowCounterEl = document.getElementById('eyebrow-counter');
const mouthCounterEl = document.getElementById('mouth-counter');

// Sliders y sus valores de texto
const blinkSlider = document.getElementById('blink-slider');
const blinkValueEl = document.getElementById('blink-value');
const eyebrowSlider = document.getElementById('eyebrow-slider');
const eyebrowValueEl = document.getElementById('eyebrow-value');
const mouthSlider = document.getElementById('mouth-slider');
const mouthValueEl = document.getElementById('mouth-value');


// --- Variables de Conteo, Estado y Umbrales ---
let blinkCount = 0, eyebrowCount = 0, mouthCount = 0;
let eyeBlinked = false, eyebrowRaised = false, mouthOpened = false;

// Umbrales iniciales que se sincronizan con el HTML
let EYE_AR_THRESH = 0.23;
let MOUTH_AR_THRESH = 0.65;
let EYEBROW_THRESH = 0.175;

// --- Event Listeners para los Sliders ---
blinkSlider.addEventListener('input', (event) => {
    EYE_AR_THRESH = event.target.value / 100;
    blinkValueEl.textContent = EYE_AR_THRESH.toFixed(2);
});

eyebrowSlider.addEventListener('input', (event) => {
    EYEBROW_THRESH = event.target.value / 1000;
    eyebrowValueEl.textContent = EYEBROW_THRESH.toFixed(3);
});

mouthSlider.addEventListener('input', (event) => {
    MOUTH_AR_THRESH = event.target.value / 100;
    mouthValueEl.textContent = MOUTH_AR_THRESH.toFixed(2);
});


// --- Lógica de MediaPipe ---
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


// --- Funciones de Cálculo y Lógica ---
function handleFacialMovements(landmarks) {
    // Parpadeo
    const leftEAR = getEyeAspectRatio(landmarks, [362, 385, 387, 263, 373, 380]);
    const rightEAR = getEyeAspectRatio(landmarks, [33, 160, 158, 133, 153, 144]);
    const avgEAR = (leftEAR + rightEAR) / 2.0;
    if (avgEAR < EYE_AR_THRESH) {
        if (!eyeBlinked) {
            blinkCount++;
            blinkCounterEl.innerText = blinkCount;
            eyeBlinked = true;
        }
    } else {
        eyeBlinked = false;
    }

    // Boca
    const mar = getMouthAspectRatio(landmarks);
    if (mar > MOUTH_AR_THRESH) {
        if (!mouthOpened) {
            mouthCount++;
            mouthCounterEl.innerText = mouthCount;
            mouthOpened = true;
        }
    } else {
        mouthOpened = false;
    }

    // Cejas
    const eyebrowDist = getEyebrowDistance(landmarks);
    if (eyebrowDist > EYEBROW_THRESH) {
        if (!eyebrowRaised) {
            eyebrowCount++;
            eyebrowCounterEl.innerText = eyebrowCount;
            eyebrowRaised = true;
        }
    } else {
        eyebrowRaised = false;
    }
}

function getDistance(p1, p2) {
    return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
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
    // Puntos de referencia para la altura total de la cara (para normalizar)
    const topOfHead = landmarks[10];
    const chin = landmarks[152];
    const faceHeight = getDistance(topOfHead, chin);

    // Puntos de la ceja y ojo izquierdo
    const leftEyebrowTop = landmarks[105];
    const leftEyeTop = landmarks[159];
    const leftDist = getDistance(leftEyebrowTop, leftEyeTop);
    const normalizedLeft = leftDist / faceHeight;

    // Puntos de la ceja y ojo derecho
    const rightEyebrowTop = landmarks[334];
    const rightEyeTop = landmarks[386];
    const rightDist = getDistance(rightEyebrowTop, rightEyeTop);
    const normalizedRight = rightDist / faceHeight;

    // Usamos el promedio de ambas para un resultado más estable
    return (normalizedLeft + normalizedRight) / 2.0;
}