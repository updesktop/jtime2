const endHoursInput = document.getElementById('endHours');
const endMinutesInput = document.getElementById('endMinutes');
const currentTimeEl = document.getElementById('currentTime');
const targetInfoEl = document.getElementById('targetInfo');
const display = document.getElementById('display');
const startBtn = document.getElementById('startBtn');
const pauseBtn = document.getElementById('pauseBtn');
const resetBtn = document.getElementById('resetBtn');
const status = document.getElementById('status');
const speedValueEl = document.querySelector('.speed-value');
const speedFillEl = document.getElementById('speedFill');
const gpsBtn = document.getElementById('gpsBtn');
const manualBtn = document.getElementById('manualBtn');

let endTime = null;
let startTime = null;
let elapsed = 0;
let interval = null;
let running = false;
let lastSpokenMinute = -1;
let wakeLock = null;
let liveClockInterval = null;

let speedMode = 'gps'; // 'gps' or 'manual'
let currentSpeed = 0;
let maxSpeed = 180;
let watchId = null;

// Format HH:MM:SS
function format(secs) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return [h,m,s].map(n => n.toString().padStart(2,'0')).join(':');
}

// Format Date → HH:MM:SS
function formatTime(date) {
  const h = date.getHours();
  const m = date.getMinutes();
  const s = date.getSeconds();
  return [h,m,s].map(n => n.toString().padStart(2,'0')).join(':');
}

// Format Date → HH:MM
function formatTimeHM(date) {
  const h = date.getHours();
  const m = date.getMinutes();
  return `${h.toString().padStart(2,'0')}:${m.toString().padStart(2,'0')}`;
}

// 🔊 MAXIMUM VOLUME SPEECH
function speak(text) {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.volume = 1.0;
    utter.rate = 1.05;
    utter.pitch = 1.1;
    utter.volume = Math.min(Math.max(utter.volume, 0), 1);
    window.speechSynthesis.speak(utter);
  }
}

// Keep screen on
async function requestWakeLock() {
  if ('wakeLock' in navigator) {
    try { wakeLock = await navigator.wakeLock.request('screen'); }
    catch (e) { status.textContent += ' • Wake lock failed'; }
  }
}

function releaseWakeLock() {
  if (wakeLock) {
    wakeLock.release();
    wakeLock = null;
  }
}

// Update speedometer display
function updateSpeedometer(speedKmh) {
  currentSpeed = Math.max(0, Math.round(speedKmh));
  speedValueEl.textContent = currentSpeed;

  const arcLength = 251.2;
  const ratio = Math.min(currentSpeed / maxSpeed, 1);
  const offset = arcLength * (1 - ratio);
  speedFillEl.style.strokeDashoffset = offset;

  if (currentSpeed >= 120) {
    speedFillEl.style.stroke = '#e74c3c';
  } else if (currentSpeed >= 60) {
    speedFillEl.style.stroke = '#f39c12';
  } else {
    speedFillEl.style.stroke = '#2ecc71';
  }
}

// GPS speed
function startGpsSpeed() {
  if (!navigator.geolocation) {
    status.textContent = 'Geolocation not supported';
    return;
  }

  speedMode = 'gps';
  gpsBtn.disabled = true;
  manualBtn.disabled = false;

  watchId = navigator.geolocation.watchPosition(
    pos => {
      if (pos.coords.speed !== null) {
        const ms = pos.coords.speed;
        const kmh = ms * 3.6;
        updateSpeedometer(kmh);
      }
    },
    err => {
      status.textContent = 'GPS error: ' + err.message;
    },
    {
      enableHighAccuracy: true,
      maximumAge: 1000,
      timeout: 1000
    }
  );
}

function stopGpsSpeed() {
  if (watchId !== null) {
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  }
}

// Manual speed test mode
function startManualSpeed() {
  speedMode = 'manual';
  gpsBtn.disabled = false;
  manualBtn.disabled = true;
  stopGpsSpeed();

  let testSpeed = 0;
  const manualInterval = setInterval(() => {
    if (speedMode !== 'manual') {
      clearInterval(manualInterval);
      return;
    }
    testSpeed = (testSpeed + 5) % (maxSpeed + 20);
    updateSpeedometer(testSpeed);
  }, 500);
}

// Update live current time (idle state)
function updateLiveClock() {
  const now = new Date();
  currentTimeEl.textContent = 'Current: ' + formatTime(now);
  if (!running) display.textContent = formatTime(now);
}

// Count-up logic
function updateCounter() {
  const now = new Date();
  elapsed = Math.round((now - startTime) / 1000);

  if (now >= endTime) {
    display.textContent = format(elapsed);
    if (running) done();
    return;
  }

  display.textContent = format(elapsed);

  // Speak every minute
  const currentMin = Math.floor(elapsed / 60);
  if (running && currentMin !== lastSpokenMinute) {
    lastSpokenMinute = currentMin;
    const h = Math.floor(elapsed / 3600);
    const m = currentMin % 60;
    let msg = '';
    if (h > 0) msg += `${h} hour${h!==1?'s':''} `;
    msg += `${m} minute${m!==1?'s':''} elapsed`;
    speak(msg);
  }
}

// Start button
startBtn.addEventListener('click', async () => {
  if (!running) {
    const h = parseInt(endHoursInput.value);
    const m = parseInt(endMinutesInput.value);
    if (isNaN(h) || isNaN(m) || h<0 || h>23 || m<0 || m>59) {
      return status.textContent = 'Set valid target time (HH:MM)';
    }

    const now = new Date();
    startTime = now;
    endTime = new Date();
    endTime.setHours(h, m, 0, 0);
    if (endTime <= now) endTime.setDate(endTime.getDate() + 1);

    targetInfoEl.textContent = 'Target: ' + formatTimeHM(endTime);
    running = true;
    lastSpokenMinute = -1;
    startBtn.disabled = true;
    pauseBtn.disabled = false;
    status.textContent = 'Counting up • Screen active';
    await requestWakeLock();

    clearInterval(liveClockInterval);
    interval = setInterval(updateCounter, 1000);
  }
});

// Pause
pauseBtn.addEventListener('click', () => {
  clearInterval(interval);
  running = false;
  startBtn.disabled = false;
  pauseBtn.disabled = true;
  status.textContent = 'Paused • Screen may dim';
  releaseWakeLock();
  speak('Timer paused');
  liveClockInterval = setInterval(updateLiveClock, 1000);
});

// Reset
resetBtn.addEventListener('click', () => {
  clearInterval(interval);
  clearInterval(liveClockInterval);
  running = false;
  endTime = null;
  startTime = null;
  elapsed = 0;
  lastSpokenMinute = -1;
  startBtn.disabled = false;
  pauseBtn.disabled = true;
  status.textContent = 'Ready • Set target time';
  targetInfoEl.textContent = 'Target: ' + endHoursInput.value + ':' + endMinutesInput.value.padStart(2,'0');
  releaseWakeLock();
  speak('Timer reset');
  updateLiveClock();
  updateSpeedometer(0);
  liveClockInterval = setInterval(updateLiveClock, 1000);
});

// Target reached — LOUD ALERT
function done() {
  clearInterval(interval);
  running = false;
  startBtn.disabled = false;
  pauseBtn.disabled = true;
  status.textContent = '⏰ TARGET TIME REACHED!';
  releaseWakeLock();

  speak('Target time reached! Check your motorcycle!');
  setTimeout(() => speak('Time is up! Check your motorcycle!'), 800);

  if (Notification.permission === 'granted') {
    new Notification('🏍️ Count-Up Complete!', {
      tag: 'timer-done',
      renotify: true
    });
  }
  liveClockInterval = setInterval(updateLiveClock, 1000);
}

// Speed mode buttons
gpsBtn.addEventListener('click', () => {
  startGpsSpeed();
  status.textContent = 'GPS speed mode active';
});

manualBtn.addEventListener('click', () => {
  startManualSpeed();
  status.textContent = 'Manual test speed mode active';
});

// Initialize
window.addEventListener('load', () => {
  Notification.requestPermission();
  updateLiveClock();
  updateSpeedometer(0);
  liveClockInterval = setInterval(updateLiveClock, 1000);

  // Start GPS automatically on load
  startGpsSpeed();
});

document.addEventListener('visibilitychange', async () => {
  if (running && document.visibilityState === 'visible' && !wakeLock) {
    await requestWakeLock();
  }
});
