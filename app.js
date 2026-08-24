// DOM Elements - Load Once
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

// App State
let endTime = null;
let startTime = null;
let elapsed = 0;
let interval = null;
let running = false;
let lastSpokenMinute = -1;
let wakeLock = null;
let liveClockInterval = null;
let speedMode = 'gps';
let currentSpeed = 0;
const maxSpeed = 180;
let watchId = null;

// ---------- UTILITY FUNCTIONS ----------
function format(secs) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return [h,m,s].map(n => n.toString().padStart(2,'0')).join(':');
}
function formatTime(date) {
  const h = date.getHours();
  const m = date.getMinutes();
  const s = date.getSeconds();
  return [h,m,s].map(n => n.toString().padStart(2,'0')).join(':');
}
function formatTimeHM(date) {
  const h = date.getHours();
  const m = date.getMinutes();
  return `${h.toString().padStart(2,'0')}:${m.toString().padStart(2,'0')}`;
}
// 🔊 MAX VOLUME SPEECH
function speak(text) {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.volume = 1.0; utter.rate = 1.05; utter.pitch = 1.1;
    window.speechSynthesis.speak(utter);
  }
}
// SCREEN WAKE LOCK
async function requestWakeLock() {
  if ('wakeLock' in navigator) {
    try { wakeLock = await navigator.wakeLock.request('screen'); }
    catch (e) { status.textContent += ' • Wake lock limited'; }
  }
}
function releaseWakeLock() { if (wakeLock) { wakeLock.release(); wakeLock = null; } }

// ---------- SPEEDOMETER (OFFLINE SAFE) ----------
function updateSpeedometer(speedKmh) {
  currentSpeed = Math.max(0, Math.round(speedKmh || 0));
  if (speedValueEl) speedValueEl.textContent = currentSpeed;
  
  const arcLen = 251.2;
  const offset = arcLen * (1 - Math.min(currentSpeed/maxSpeed,1));
  if (speedFillEl) speedFillEl.style.strokeDashoffset = offset;
  
  // Color coding
  if (currentSpeed >=120) speedFillEl.style.stroke='#e74c3c';
  else if (currentSpeed >=60) speedFillEl.style.stroke='#f39c12';
  else speedFillEl.style.stroke='#2ecc71';
}

// GPS SPEED — WORKS OFFLINE (uses device sensor)
function startGpsSpeed() {
  if (!navigator.geolocation) {
    status.textContent = '❌ GPS not available';
    return;
  }
  speedMode = 'gps';
  gpsBtn.disabled = true; manualBtn.disabled = false;
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);

  // High accuracy for offline GPS
  watchId = navigator.geolocation.watchPosition(
    pos => {
      if (pos.coords.speed !== null) {
        const kmh = pos.coords.speed * 3.6; // m/s → km/h
        updateSpeedometer(kmh);
        if (!running) status.textContent = `✅ GPS Offline OK • ${Math.round(kmh)} km/h`;
      } else {
        if (!running) status.textContent = '📍 GPS ready • Drive to see speed';
      }
    },
    err => {
      // Silent fail — keep working if possible
      if (!running) status.textContent = '⚠️ GPS waiting for signal';
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 5000 } // No cache, fresh sensor
  );
}
function stopGpsSpeed() { if (watchId) navigator.geolocation.clearWatch(watchId); watchId=null; }

// TEST MODE
function startManualSpeed() {
  speedMode = 'manual';
  gpsBtn.disabled = false; manualBtn.disabled = true;
  stopGpsSpeed();
  let testSpeed=0;
  const intvl = setInterval(()=>{
    if (speedMode!=='manual') { clearInterval(intvl); return; }
    testSpeed=(testSpeed+7)%(maxSpeed+20);
    updateSpeedometer(testSpeed);
  },400);
}

// ---------- TIMER LOGIC ----------
function updateLiveClock() {
  const now = new Date();
  if (currentTimeEl) currentTimeEl.textContent = formatTime(now);
  if (!running && display) display.textContent = '00:00:00';
}
function updateCounter() {
  const now = new Date();
  elapsed = Math.round((now - startTime)/1000);
  if (now >= endTime) { display.textContent=format(elapsed); if(running) done(); return; }
  if (display) display.textContent = format(elapsed);

  // Speak every minute
  const currMin = Math.floor(elapsed/60);
  if (running && currMin!==lastSpokenMinute) {
    lastSpokenMinute=currMin;
    const h=Math.floor(elapsed/3600), m=currMin%60;
    let msg=''; if(h>0) msg+=`${h}h `; msg+=`${m}m elapsed`;
    speak(msg);
  }
}

// ---------- CONTROLS ----------
startBtn.addEventListener('click', async ()=>{
  if(running) return;
  const h=parseInt(endHoursInput.value), m=parseInt(endMinutesInput.value);
  if(isNaN(h)||isNaN(m)||h<0||h>23||m<0||m>59) return status.textContent='Set valid target';
  
  const now=new Date(); startTime=now;
  endTime=new Date(); endTime.setHours(h,m,0,0);
  if(endTime<=now) endTime.setDate(endTime.getDate()+1);
  
  if(targetInfoEl) targetInfoEl.textContent='Target: '+formatTimeHM(endTime);
  running=true; lastSpokenMinute=-1; startBtn.disabled=true; pauseBtn.disabled=false;
  status.textContent='🏃 Counting up • Screen locked';
  await requestWakeLock();
  //clearInterval(liveClockInterval);
  interval=setInterval(updateCounter,1000);
});

pauseBtn.addEventListener('click', ()=>{
  clearInterval(interval); running=false;
  startBtn.disabled=false; pauseBtn.disabled=true;
  status.textContent='⏸️ Paused'; releaseWakeLock(); speak('Timer paused');
  liveClockInterval=setInterval(updateLiveClock,1000);
});

resetBtn.addEventListener('click', ()=>{
  clearInterval(interval); clearInterval(liveClockInterval);
  running=false; endTime=null; startTime=null; elapsed=0; lastSpokenMinute=-1;
  startBtn.disabled=false; pauseBtn.disabled=true;
  status.textContent='🔄 Ready • Set target';
  if(targetInfoEl) targetInfoEl.textContent='Target: '+endHoursInput.value+':'+endMinutesInput.value.padStart(2,'0');
  releaseWakeLock(); speak('Timer reset');
  updateLiveClock(); updateSpeedometer(0);
  liveClockInterval=setInterval(updateLiveClock,1000);
});

function done() {
  clearInterval(interval); running=false;
  startBtn.disabled=false; pauseBtn.disabled=true;
  status.textContent='⏰ TARGET REACHED!'; releaseWakeLock();
  speak('Target time reached! Check your motorcycle!');
  setTimeout(()=>speak('Time is up!'), 800);
  if(Notification.permission==='granted') new Notification('🏍️ Timer Done!');
  liveClockInterval=setInterval(updateLiveClock,1000);
}

gpsBtn.addEventListener('click', startGpsSpeed);
manualBtn.addEventListener('click', startManualSpeed);

// ---------- INITIALIZE (OFFLINE SAFE) ----------
window.addEventListener('load', ()=>{
  Notification.requestPermission();
  updateLiveClock();
  updateSpeedometer(0);
  liveClockInterval=setInterval(updateLiveClock,1000);
   updateClock();

        // Call the updateClock function continuously every 1000ms (1 second)
        setInterval(updateClock, 1000);

  // Auto-start GPS (works offline)
  setTimeout(startGpsSpeed, 100);
});

document.addEventListener('visibilitychange', async ()=>{
  if(running && document.visibilityState==='visible' && !wakeLock) await requestWakeLock();
});

function updateClock() {
    // Get the current local system date and time
    const now = new Date();
    
    // Format the time string automatically (e.g., "10:30:15 AM")
    //const timeString = now.toLocaleTimeString();
    const timeString = now.toLocaleTimeString('en-US', { hour12: false });
    
    // Update the DOM container element with the new time
    document.getElementById('clock').textContent = timeString;
}
