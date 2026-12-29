import './style.css'
import shell from './play.html?raw'
import { icon } from './icons'
import { get, initUI, panel, button, close, show, notify, paragraph } from './ui'
import { guidebook } from './guidebook'
import { residence } from './residence'
import { load, save, recovered, type Progress, type Zone } from './save'
import { construction } from './construction'
import { shiftAt, shiftNames } from './base'
import sites from './baseSites.json'
import { baseSpawn, mission, zones } from './mission'
import { sound, setSound, setMix } from './sound'
import { openSettings } from './settings'
import type { startWorld, Point } from './world'

document.body.insertAdjacentHTML('beforeend', shell)
initUI()
const launch = get<HTMLButtonElement>('launch')
const title = get('title')
const play = get('play')
const transition = get('travel')
const status = get('status')
const meter = get('meter')
let scene: Awaited<ReturnType<typeof startWorld>> | undefined
let scenario: ReturnType<typeof mission>
let yard: ReturnType<typeof construction> | undefined
let current: Progress | null = null
let active = false
let loading = false
let hasStorage = true
let nextSave = 0
let saved = ''
let contextLost = false
let failedSave = false
let previousShift = -1
const prefs = {
  enabled: true,
  music: 100,
  effects: 100,
  motion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  meter: false,
  adaptive: true,
  antialias: false,
  toggleSprint: false,
  limit: matchMedia('(pointer: coarse)').matches ? 60 : 0,
}
try {
  const config = JSON.parse(localStorage.getItem('astranoid-controls') || '{}')
  if ([0, 30, 60].includes(config.limit)) prefs.limit = config.limit
  for (const key of ['music','effects'] as const) {
    const level = config[key]
    if (Number.isInteger(level) && level >= 0 && level <= 100) prefs[key] = level
  }
  for (const key of ['motion', 'enabled', 'meter', 'adaptive', 'antialias','toggleSprint'] as const) {
    if (typeof config[key] === 'boolean') prefs[key] = config[key]
  }
} catch { /* Temporary sessions use the defaults. */ }

function storePrefs() {
  try {
    localStorage.setItem('astranoid-controls', JSON.stringify(prefs))
    return true
  } catch { return false }
}

function applyPrefs() {
  document.body.classList.toggle('reduced', prefs.motion)
  document.body.classList.toggle('toggle-sprint', prefs.toggleSprint)
  get('sound').innerHTML = icon(prefs.enabled ? 'VolumeHigh' : 'VolumeMute')
  get('sound').setAttribute('aria-label', prefs.enabled ? '소리 끄기' : '소리 켜기')
  meter.hidden = !prefs.meter
  scene?.setLimit(prefs.limit,prefs.adaptive)
  return storePrefs()
}
setMix(prefs.music, prefs.effects)
applyPrefs()
if (!prefs.enabled) setSound(false)
for (let i = 0; i < 32; i++) {
  const dot = document.createElement('b')
  const size = Math.random() * 1.8 + .6
  dot.style.cssText = `left:${Math.random()*54}%;top:${Math.random()*81}%;width:${size}px;height:${size}px;animation-delay:-${5*Math.random()}s`
  document.querySelector('.dust')!.append(dot)
}

function home(){
  if(!current||!scene||scene.indoors)return
  residence(current,scene,hasStorage)
}
function guide(){
  guidebook(0,active&&!scene?.indoors?home:undefined)
}

function settings() {
  openSettings(prefs, applyPrefs, storePrefs)
}

function updateStatus() {
  if (!current) return
  const shift = shiftAt(current.seconds)
  const phase = shiftNames[shift]
  status.textContent = phase + ' 교대' + (saved ? ' · ' + saved : '')
  previousShift = shift
}

async function checkpoint() {
  if (!current || !hasStorage) {
    saved = '임시 플레이'
    updateStatus()
    return
  }
  const state = current
  try {
    await save(state)
    if (state !== current) return
    failedSave = false
    saved = '저장됨'
  } catch {
    failedSave = true
    saved = '저장 실패'
    notify('저장 실패 · 다른 탭의 진행 상태와 저장 공간을 확인하세요.')
  }
  updateStatus()
}

function refresh(persist = true) {
  if (!current || !scene) return
  const [id, goal] = scenario.target()
  get('questLink').textContent=scenario.caption()+'　 J  ›'
  get('baseJob').hidden = !current.flags.includes('H02') || !!current.base?.accepted
  const lot=get('myPlot')
  lot.hidden=!current.base?.b01
  lot.querySelector('span')!.textContent=current.plot?'내 부지 · 건축':'서린의 분양 편지'
  const dispatch=get('dispatch')
  const cargo=current.base?.frontier.cargo
  dispatch.hidden=!current.base?.accepted
  dispatch.querySelector('span')!.textContent=cargo&&cargo!=='none'?cargo+' 특송 운송 중':'남쪽 기지 원정'
  get('tips').hidden = current.flags.includes('H01')
  get('region').textContent = zones[current.zone]
  const objective = get('objective')
  objective.innerHTML = icon(id ? 'Compass' : 'Check') + '<span>' + goal + '</span><small id="distance"></small>'
  objective.title = id ? '목표까지 자동 이동' : '기록 일지 열기'
  objective.setAttribute('aria-label', goal + ' · ' + objective.title)
  scene.mark(id)
  updateStatus()
  if (persist) void checkpoint()
}

function nearby(point?: Point) {
  const interact = get('operate')
  interact.hidden = !point
  if (point) interact.innerHTML = '<kbd>E</kbd>' + point.label + (point.kind === 'npc' ? ' 대화' : point.theme ? ' 입장' : '')
}

function resetControls() {
  scene?.stopMoving()
  get('operate').blur()
}

function blocked() {
  return !active || panel.open || !!scene?.atHome || !!yard?.editing || !!yard?.saving || loading || contextLost || document.hidden
}

async function travel(zone: Zone) {
  if (!scene || !current || loading) return
  close()
  resetControls()
  sound('travel')
  loading = true
  transition.textContent = zones[zone] + ' 이동 중'
  transition.hidden = false
  try {
    await scene.travel(zone, ...baseSpawn[zone])
    if (!current.flags.includes('visit-' + zone)) current.flags.push('visit-' + zone)
    refresh()
  } catch {
    notify('구역을 불러오지 못했습니다. 연결을 확인하고 다시 시도하세요.')
  } finally {
    transition.hidden = true
    loading = false
  }
}

function interact(id: string, module?: Point['module']) {
  if (blocked()) return
  resetControls()
  if (module) return yard?.openEditor(module)
  if (id==='B-terminal'&&scenario.commission())return
  if (sites.some(p=>p.id===id)) return yard?.interact(id)
  scenario.interact(id)
}

function tick() {
  if (!current) return
  if (shiftAt(current.seconds) !== previousShift) updateStatus()
  if (current.seconds >= nextSave) {
    nextSave = current.seconds + 30
    void checkpoint()
  }
}

async function launchGame(reset = false) {
  if (loading || active) return
  close()
  loading = true
  launch.disabled = true
  launch.querySelector('span')!.textContent = '탐사 준비 중…'
  const state: Progress = !reset && current ? current : { zone: 'H', x: 200, y: 292, flags: ['visit-H'], seconds: 0 }
  try {
    const { startWorld } = await import('./world')
    scene = await startWorld(state, { blocked, tick, interact, nearby, change: refresh }, prefs.limit,prefs.adaptive,prefs.antialias)
    current = state
    yard = construction(current, scene, hasStorage, (persist=false) => refresh(persist), home)
    scenario = mission(current, refresh, travel, scene, yard)
    nextSave = state.seconds + 30
    scene.canvas.setAttribute('aria-label', '아스트라노이드 달 기지 탐사')
    scene.canvas.addEventListener('webglcontextlost', () => {
      contextLost = true
      scene?.leaveEstate()
      yard?.interrupt()
      resetControls()
      void checkpoint()
      show('그래픽 복구 중', paragraph('기지를 다시 불러오고 있습니다. 복구가 지연되면 저장 위치에서 다시 시작하세요.'),
        [button('페이지 새로고침', () => location.reload())])
    })
    scene.canvas.addEventListener('webglcontextrestored', () => {
      contextLost = false
      close()
      notify('그래픽 복구 완료')
    })
    title.hidden = true
    play.hidden = false
    active = true
    refresh()

  } catch (error) {
    console.error(error)
    title.hidden = false
    notify('기지를 불러오지 못했습니다. WebGL 2 지원과 연결을 확인하세요.')
  } finally {
    loading = false
    updateLaunch()
  }
}

function updateLaunch() {
  launch.disabled = false
  launch.querySelector('span')!.textContent = current ? '이어하기' : '게임 시작'
}

async function toTitle() {
  if (loading) return
  loading = true
  await checkpoint()
  loading = false
  active = false
  close()
  scene?.release()
  yard = undefined
  scene = undefined
  play.hidden = true
  title.hidden = false
  updateLaunch()
}

function pause() {
  resetControls()
  show('일시정지', failedSave || !hasStorage ? paragraph('이 브라우저에 최근 진행 상황을 저장하지 못했습니다.') : '', [
    button('탐사 계속하기', close, true),
    button('서린의 탐사 수첩 · H', guide),
    ...(!scene?.indoors?[button(current?.plot?'내 부지에서 건축 · B':'개인 부지 분양 · B',home)]:[]),
    button('환경 설정', settings),
    button('처음부터 시작', () => show('처음부터 시작', paragraph('현재 진행 기록을 새 기록으로 교체할까요?'), [
      button('취소', pause), button('새 게임 시작', async () => {
        await toTitle()
        await launchGame(true)
      }, true),
    ])),
    button('타이틀로 돌아가기', toTitle),
  ])
}

function openOverlay(action: () => void) {
  if (blocked()) return
  resetControls()
  action()
}

get('operate').onclick = () => scene?.useNearby()
get('map').onclick = () => openOverlay(scenario.map)
get('journal').onclick = () => openOverlay(scenario.journal)
get('questLink').onclick = () => openOverlay(scenario.journal)
get('myPlot').onclick = () => openOverlay(home)
get('baseJob').onclick = () => { if (yard) openOverlay(yard.offer) }
get('dispatch').onclick = () => { if(yard)openOverlay(yard.dispatch) }
get('objective').onclick = () => {
  if (blocked()) return
  if (!scene?.followGoal()) openOverlay(scenario.journal)
}
get('pause').onclick = () => openOverlay(pause)
get('preferences').onclick = () => openOverlay(settings)
get('guide').onclick = guide
get('options').onclick = settings
launch.onclick = () => launchGame()
get('sound').onclick = () => {
  prefs.enabled = !prefs.enabled
  setSound(prefs.enabled)
  applyPrefs()
  if (prefs.enabled) sound('press')
}
get('expand').hidden = !document.fullscreenEnabled
if (document.fullscreenElement) get('expand').setAttribute('aria-label', '전체 화면 종료')
get('expand').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { notify('이 브라우저에서 전체 화면을 사용할 수 없습니다.') }
}
document.addEventListener('fullscreenchange', () => {
  get('expand').setAttribute('aria-label', document.fullscreenElement ? '전체 화면 종료' : '전체 화면')
})
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || loading) return
  if (yard?.saving) { e.preventDefault(); return }
  if (yard?.editing||scene?.atHome) return
  if (panel.open) {
    if (contextLost && e.key === 'Escape') e.preventDefault()
    return
  }
  if (active) {
    if (e.key === 'Escape') {
      e.preventDefault()
      openOverlay(pause)
    }
    if (!scene?.indoors&&e.code === 'KeyM') openOverlay(scenario.map)
    if (!scene?.indoors&&e.code === 'KeyJ') openOverlay(scenario.journal)
    if (!scene?.indoors&&e.code === 'KeyB') openOverlay(home)
    if (e.code === 'KeyH') openOverlay(guide)
    return
  }
  if (['ArrowUp','ArrowDown'].includes(e.key)) {
    e.preventDefault()
    const menu = Array.from(document.querySelectorAll<HTMLButtonElement>('nav button'))
    const position = menu.indexOf(document.activeElement as HTMLButtonElement)
    const direction = e.key === 'ArrowUp' ? -1 : 1
    menu[((position < 0 ? 0 : position) + direction + menu.length) % menu.length].focus()
  }
  if (e.key === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) launch.click()
})
document.addEventListener('visibilitychange', () => {
  if (active && document.hidden) {
    resetControls()
    void checkpoint()
  }
})
window.addEventListener('pagehide', () => {
  if (active) void checkpoint()
})
export const started = load().then(data => {
  current = data
  if (recovered) notify('저장 오류를 감지해 직전 정상 기록으로 복구했습니다.')
}).catch((error: unknown) => {
  hasStorage = false
  saved = '임시 플레이'
  notify((error instanceof Error && !(error instanceof DOMException) ? error.message : '저장소를 사용할 수 없습니다.') + ' 임시 플레이로 시작합니다.')
}).finally(() => launchGame())
