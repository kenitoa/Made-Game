import { createChart } from './chart.mjs';
import { createEngine } from './engine.mjs';
import { createHighway } from './highway.mjs';
import { track } from './track.mjs';

const $ = (id) => document.getElementById(id);
const audio = $('track-audio');
const highway = createHighway($('highway'));
const modeLabels = { 4: '4K · NORMAL', 6: '6K · HARD' };
const laneKeys = { 4: ['D', 'F', 'J', 'K'], 6: ['S', 'D', 'F', 'J', 'K', 'L'] };
const charts = Object.fromEntries([4, 6].map((lanes) => [lanes, createChart({ ...track, lanes })]));
const selectButton = $('start-button');
const dialog = $('settings-dialog');
const previewButton = $('preview-button');
const modeButtons = document.querySelectorAll('.mode-button');
const tabs = document.querySelectorAll('.tab');
const viewNames = ['select', 'play', 'result', 'records', 'help'];
const publicViews = new Set(['select', 'records', 'help']);
const previewLength = 12;
const statNames = ['score', 'accuracy', 'combo', 'perfect', 'great', 'good', 'miss'];
const resultValue = Object.fromEntries(statNames.map((name) => [name, $('result-' + name)]));
const liveScore = $('live-score');
const liveCombo = $('live-max-combo');
const liveAccuracy = $('live-accuracy');
const liveTime = $('live-time');
const progressFill = $('progress-fill');
const progressTrack = $('progress-track');
const overlay = $('play-overlay');
const overlayTitle = $('overlay-title');
const overlayLabel = $('overlay-label');
const touchKeys = $('touch-keys');
const heldSources = new Map();
const pressedLanes = Array.from({ length: 6 }, () => new Set());
const storagePrefix = 'muworld:v1:';

function readStorage(name, fallback) {
  try {
    return JSON.parse(localStorage.getItem(storagePrefix + name)) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(name, value) {
  try {
    localStorage.setItem(storagePrefix + name, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const saved = readStorage('settings', {});
function bounded(value, fallback, low, high) {
  return Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;
}
const settings = {
  lanes: saved.lanes === 6 ? 6 : 4,
  speed: bounded(saved.speed, 1, 0.7, 2.2),
  volume: bounded(saved.volume, 80, 0, 100),
  offset: bounded(saved.offset, 0, -200, 200)
};
const records = Object.fromEntries([4, 6].map((lanes) => [lanes, readStorage('best-' + lanes, null)]));
let currentView = 'select';
let previewing = false;
let previewRequest = 0;
let session = null;
let requestId = 0;

function clockText(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}

function scoreText(score) {
  return String(score).padStart(7, '0');
}

function notice(id, message) {
  const element = $(id);
  element.textContent = message;
  element.hidden = !message;
}

function focusView(view) {
  const heading = document.querySelector('#' + view + '-view h1');
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}

function showView(view, updateHistory = 'replaceState') {
  currentView = view;
  for (const name of viewNames) $(name + '-view').hidden = name !== view;
  const activeTab = publicViews.has(view) ? view : 'select';
  for (const tab of tabs) {
    const active = tab.dataset.view === activeTab;
    tab.classList.toggle('active', active);
    if (active) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  if (updateHistory && location.hash !== '#' + view) {
    history[updateHistory](null, '', '#' + view);
  }
  if (view === 'records') renderRecords();
  window.scrollTo(0, 0);
}

function syncSetup() {
  for (const button of modeButtons) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.lanes) === settings.lanes));
  }
  $('note-count').textContent = charts[settings.lanes].length + ' NOTES';
  $('speed-value').textContent = settings.speed.toFixed(1) + '×';
  $('speed-down').disabled = settings.speed <= 0.7;
  $('speed-up').disabled = settings.speed >= 2.2;
  $('key-preview').replaceChildren(...laneKeys[settings.lanes].map((key) => {
    const label = document.createElement('kbd');
    label.textContent = key;
    return label;
  }));
}

function syncAudioSettings() {
  $('volume').value = settings.volume;
  $('volume-value').textContent = settings.volume + '%';
  $('offset').value = settings.offset;
  $('offset-value').textContent = (settings.offset > 0 ? '+' : '') + settings.offset + ' ms';
  audio.volume = settings.volume / 100;
}

function stopPreview() {
  if (!previewing) return;
  previewRequest++;
  previewing = false;
  audio.pause();
  previewButton.textContent = '▶ 미리 듣기';
  previewButton.setAttribute('aria-pressed', 'false');
}

function resetMedia() {
  audio.pause();
  if (audio.readyState > 0) audio.currentTime = 0;
}

function changeRoute(view, updateHistory) {
  stopPreview();
  exitRun();
  showView(view, updateHistory);
  focusView(view);
}

function renderRecords() {
  $('record-list').replaceChildren(...[4, 6].map((lanes) => {
    const row = document.createElement('div');
    row.className = 'record-row';
    const mode = document.createElement('h2');
    mode.textContent = modeLabels[lanes];
    const score = document.createElement('strong');
    const details = document.createElement('span');
    const best = records[lanes];
    score.textContent = best ? scoreText(best.score) : '기록 없음';
    if (best) details.textContent = best.grade + ' · ' + best.accuracy.toFixed(2) + '% · ' + best.combo + ' COMBO';
    row.append(mode, score, details);
    return row;
  }));
}

function setOverlay(kind, title, label = '') {
  overlay.hidden = !kind;
  overlay.dataset.state = kind;
  overlayTitle.textContent = title;
  overlayLabel.textContent = label;
  $('pause-actions').hidden = kind !== 'paused';
}

function showLiveStats() {
  if (!session) return;
  const { score, maxCombo, accuracy } = session.engine.stats;
  liveScore.textContent = scoreText(score);
  liveCombo.textContent = maxCombo;
  liveAccuracy.textContent = accuracy.toFixed(2) + '%';
}

function beatTime() {
  return audio.currentTime - session.offset;
}

function isLaneHeld(lane) {
  return pressedLanes[lane].size > 0;
}

function drawFrame() {
  if (!session) return;
  const board = session.board;
  board.time = beatTime();
  board.combo = session.engine.stats.combo;
  highway.draw(board);
}

function frame() {
  requestId = 0;
  if (session?.state !== 'playing') return;
  const time = audio.currentTime;
  session.engine.advance(beatTime());
  const progress = Math.min(1, time / track.duration);
  progressFill.style.transform = 'scaleX(' + progress + ')';
  const percent = Math.floor(progress * 100);
  if (percent !== session.progress) {
    session.progress = percent;
    progressTrack.setAttribute('aria-valuenow', String(percent));
  }
  const second = Math.floor(time);
  if (second !== session.second) {
    session.second = second;
    liveTime.textContent = clockText(time);
  }
  drawFrame();
  requestId = requestAnimationFrame(frame);
}

function clearInputs() {
  heldSources.clear();
  for (const lanes of pressedLanes) lanes.clear();
  for (const button of touchKeys.children) button.classList.remove('is-pressed');
}

function exitRun() {
  if (!session) return;
  session = null;
  cancelAnimationFrame(requestId);
  requestId = 0;
  clearInputs();
  resetMedia();
}

function buildTouchKeys(lanes) {
  touchKeys.replaceChildren(...laneKeys[lanes].map((key, lane) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'touch-key';
    button.dataset.lane = lane;
    button.textContent = key;
    button.setAttribute('aria-label', (lane + 1) + '번 레인 ' + key);
    return button;
  }));
}

async function startRun() {
  stopPreview();
  exitRun();
  resetMedia();
  notice('select-notice', '');
  const lanes = settings.lanes;
  const engine = createEngine(charts[lanes], lanes, (judgment) => {
    session.board.judgment = { ...judgment, time: beatTime() };
    showLiveStats();
  });
  const board = { notes: engine.notes, lanes, speed: settings.speed, held: isLaneHeld, beats: track.beats };
  const run = { engine, board, lanes, offset: settings.offset / 1000, state: 'loading' };
  session = run;
  $('live-mode').textContent = modeLabels[lanes];
  liveTime.textContent = '0:00';
  progressFill.style.transform = 'scaleX(0)';
  progressTrack.setAttribute('aria-valuenow', '0');
  buildTouchKeys(lanes);
  showView('play');
  showLiveStats();
  highway.reset();
  highway.resize();
  drawFrame();
  setOverlay('loading', '곡을 불러오는 중');
  $('pause-button').disabled = true;
  $('back-button').focus({ preventScroll: true });

  try {
    await audio.play();
  } catch {
    if (session !== run) return;
    changeRoute('select');
    notice('select-notice', '곡을 재생할 수 없습니다. 잠시 후 다시 시작해 주세요.');
    return;
  }
  if (session !== run || session.state === 'paused') return;
  if (document.hidden || dialog.open) {
    pauseRun();
    return;
  }
  beginFrames();
}

function beginFrames() {
  session.state = 'playing';
  setOverlay('', '');
  $('pause-button').disabled = false;
  $('pause-button').textContent = '일시정지';
  if (!requestId) requestId = requestAnimationFrame(frame);
}

function pauseRun() {
  if (!session || session.state === 'paused') return;
  audio.pause();
  session.state = 'paused';
  cancelAnimationFrame(requestId);
  requestId = 0;
  setOverlay('paused', '일시정지', 'PAUSED');
  $('pause-button').disabled = false;
  $('pause-button').textContent = '계속하기';
  drawFrame();
}

async function resumeRun() {
  if (session?.state !== 'paused') return;
  const run = session;
  run.state = 'loading';
  $('pause-button').disabled = true;
  setOverlay('loading', '곡을 불러오는 중');
  try {
    await audio.play();
  } catch {
    if (session === run) {
      pauseRun();
      setOverlay('paused', '재생에 실패했습니다', 'PAUSED');
    }
    return;
  }
  if (session !== run || session.state === 'paused') return;
  if (document.hidden || dialog.open) {
    pauseRun();
    return;
  }
  beginFrames();
  $('pause-button').focus({ preventScroll: true });
}

function togglePause() {
  if (session?.state === 'playing') pauseRun();
  else if (session?.state === 'paused') resumeRun();
}

function gradeFor(accuracy) {
  if (accuracy >= 98) return 'S';
  if (accuracy >= 90) return 'A';
  if (accuracy >= 80) return 'B';
  if (accuracy >= 65) return 'C';
  return 'D';
}

function finishRun() {
  if (!session) return;
  const { engine, lanes } = session;
  engine.finish(beatTime());
  const stats = engine.stats;
  const grade = gradeFor(stats.accuracy);
  const best = records[lanes];
  notice('result-notice', '');
  if (!best || stats.score > best.score || (stats.score === best.score && stats.maxCombo > best.combo)) {
    const record = { score: stats.score, accuracy: stats.accuracy, combo: stats.maxCombo, grade };
    records[lanes] = record;
    const savedRecord = writeStorage('best-' + lanes, record);
    notice('result-notice', savedRecord ? '새 최고 기록' : '브라우저가 기록 저장을 허용하지 않습니다.');
  }
  $('result-mode').textContent = modeLabels[lanes];
  $('result-grade').textContent = grade;
  $('result-grade').setAttribute('aria-label', grade + ' 등급');
  for (const name of statNames) resultValue[name].textContent = stats[name];
  resultValue.score.textContent = scoreText(stats.score);
  resultValue.accuracy.textContent = stats.accuracy.toFixed(2) + '%';
  resultValue.combo.textContent = stats.maxCombo;
  exitRun();
  showView('result');
  focusView('result');
}

function pressLane(source, lane) {
  if (session?.state !== 'playing' || heldSources.has(source)) return;
  const sources = pressedLanes[lane];
  if (sources.size === 0) {
    session.engine.press(lane, beatTime());
    touchKeys.children[lane].classList.add('is-pressed');
  }
  sources.add(source);
  heldSources.set(source, lane);
}

function releaseLane(source) {
  const lane = heldSources.get(source);
  if (lane === undefined || !session) return;
  heldSources.delete(source);
  const sources = pressedLanes[lane];
  sources.delete(source);
  if (sources.size === 0) {
    session.engine.release(lane, beatTime());
    touchKeys.children[lane].classList.remove('is-pressed');
  }
}

function focusLost() {
  if (session?.state === 'playing') pauseRun();
  for (const source of heldSources.keys()) releaseLane(source);
  stopPreview();
}

audio.src = track.url;
progressFill.style.transformOrigin = 'left';
syncAudioSettings();
syncSetup();
for (const badge of document.querySelectorAll('[data-track-tempo]')) badge.textContent = track.bpm + ' BPM';
for (const badge of document.querySelectorAll('[data-track-length]')) badge.textContent = clockText(track.duration);
const routeFromHash = () => publicViews.has(location.hash.slice(1)) ? location.hash.slice(1) : 'select';
showView(routeFromHash());

for (const link of document.querySelectorAll('.tab, .brand')) {
  link.addEventListener('click', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    changeRoute(link.dataset.view || 'select', 'pushState');
  });
}
window.addEventListener('hashchange', () => {
  if (location.hash !== '#' + currentView) changeRoute(routeFromHash());
});

for (const button of modeButtons) {
  button.addEventListener('click', () => {
    settings.lanes = Number(button.dataset.lanes);
    writeStorage('settings', settings);
    syncSetup();
  });
}
for (const [id, step] of [['speed-down', -1], ['speed-up', 1]]) {
  $(id).addEventListener('click', () => {
    settings.speed = bounded((Math.round(settings.speed * 10) + step) / 10, 1, 0.7, 2.2);
    writeStorage('settings', settings);
    syncSetup();
  });
}

previewButton.addEventListener('click', async () => {
  if (previewing) {
    stopPreview();
    return;
  }
  resetMedia();
  notice('select-notice', '');
  const request = ++previewRequest;
  previewing = true;
  previewButton.textContent = '■ 미리 듣기 중지';
  previewButton.setAttribute('aria-pressed', 'true');
  try {
    await audio.play();
  } catch {
    if (request !== previewRequest) return;
    stopPreview();
    notice('select-notice', '미리 듣기를 시작할 수 없습니다.');
  }
});
audio.addEventListener('timeupdate', () => {
  if (previewing && audio.currentTime >= previewLength) stopPreview();
});
audio.addEventListener('ended', () => {
  if (previewing) stopPreview();
  else finishRun();
});
audio.addEventListener('error', () => {
  if (!session || session.state === 'loading') return;
  changeRoute('select');
  notice('select-notice', '재생 중 연결이 끊겼습니다. 곡을 다시 시작해 주세요.');
});

for (const button of [selectButton, $('retry-button'), $('restart-button')]) button.addEventListener('click', startRun);
for (const button of [$('back-button'), $('result-back')]) {
  button.addEventListener('click', () => changeRoute('select'));
}
$('pause-button').addEventListener('click', togglePause);
$('resume-button').addEventListener('click', resumeRun);

const layoutObserver = new ResizeObserver(() => {
  if (session && highway.resize()) drawFrame();
});
layoutObserver.observe($('highway'));
window.addEventListener('blur', focusLost);
document.addEventListener('visibilitychange', () => { if (document.hidden) focusLost(); });

window.addEventListener('keydown', (event) => {
  if (!session || dialog.open || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.code === 'Escape' && !event.repeat) {
    event.preventDefault();
    togglePause();
  }
  if (!event.code.startsWith('Key')) return;
  const lane = laneKeys[session.lanes].indexOf(event.code.slice(3));
  if (lane < 0) return;
  event.preventDefault();
  if (!event.repeat) pressLane(event.code, lane);
});
window.addEventListener('keyup', (event) => releaseLane(event.code));

touchKeys.addEventListener('pointerdown', (event) => {
  const button = event.target.closest('[data-lane]');
  if (!button || event.button !== 0 || session?.state !== 'playing') return;
  event.preventDefault();
  button.setPointerCapture(event.pointerId);
  pressLane(event.pointerId, Number(button.dataset.lane));
});
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  touchKeys.addEventListener(event, (pointer) => releaseLane(pointer.pointerId));
}

document.querySelector('.audio-settings').addEventListener('click', () => {
  if (session?.state === 'playing') pauseRun();
  dialog.showModal();
});
for (const name of ['volume', 'offset']) {
  $(name).addEventListener('input', (event) => {
    settings[name] = Number(event.target.value);
    syncAudioSettings();
    writeStorage('settings', settings);
  });
}
