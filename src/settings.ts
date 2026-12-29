import './settings.css'
import { icon, type Icon } from './icons'
import { close, get, panel, show } from './ui'
import { setMix, setSound, sound } from './sound'

type Switch = 'enabled' | 'adaptive' | 'meter' | 'antialias' | 'motion' | 'toggleSprint'
type Channel = 'music' | 'effects'
type Preferences = Record<Switch, boolean> & Record<Channel | 'limit', number>
const categories: [string, Icon][] = [['그래픽', 'Eye'], ['소리', 'VolumeHigh'], ['조작', 'Compass']]
const rates = [[0, '주사율 동기화'], [60, '60 FPS'], [30, '30 FPS']] as const

export function openSettings(prefs: Preferences, apply: () => boolean, store: () => boolean) {
  const touch = matchMedia('(pointer: coarse)').matches
  function toggle(key: Switch, name: string, detail: string) {
    return `<label class="prefRow">
      <span><b id="${key}Name">${name}</b><small id="${key}Note">${detail}</small></span>
      <input id="${key}Setting" data-switch="${key}" type="checkbox" role="switch"
        aria-labelledby="${key}Name" aria-describedby="${key}Note" ${prefs[key] ? 'checked' : ''}>
      <span class="prefTrack" aria-hidden="true"><i>${icon('Check')}</i></span>
    </label>`
  }

  function level(key: Channel, name: string) {
    return `<label class="prefVolume"><b id="${key}Name">${name}</b>
      <output for="${key}Level">${prefs[key]}%</output>
      <input id="${key}Level" type="range" min="0" max="100" value="${prefs[key]}"
        aria-labelledby="${key}Name" aria-valuetext="${prefs[key]}%" style="--level:${prefs[key]}%">
    </label>`
  }

  const tabs = categories.map(([name, glyph], i) =>
    `<button type="button" role="tab" id="prefTab${i}" aria-controls="prefPage${i}"
      aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">
      <span>${icon(glyph)}</span>${name}</button>`).join('')
  const options = rates.map(([value, label]) =>
    `<label><input type="radio" name="maxFps" value="${value}" ${value === prefs.limit ? 'checked' : ''}>
      <span>${label}</span></label>`).join('')

  show('<span aria-hidden="true">ASTRANOID</span>환경 설정', `
    <div class="prefOrbit" role="tablist" aria-label="설정 분류">${tabs}</div>
    <div class="prefPages">
      <section role="tabpanel" id="prefPage0" aria-labelledby="prefTab0">
        <fieldset id="limit" aria-describedby="rateHelp">
          <legend>프레임 제한</legend>
          <div>${options}</div>
          <small id="rateHelp">144Hz 화면에서는 주사율 동기화를 선택하세요.</small>
        </fieldset>
        ${toggle('adaptive', '해상도 자동 조절', '화면이 끊기면 해상도를 낮춥니다.')}
        ${toggle('antialias', '윤곽선 부드럽게', '다음 실행부터 적용됩니다.')}
        ${toggle('meter', 'FPS 표시', '오른쪽 위에 프레임 수를 띄웁니다.')}
      </section>
      <section role="tabpanel" id="prefPage1" aria-labelledby="prefTab1" hidden>
        ${toggle('enabled', '게임 소리', '음악과 효과음을 함께 켜거나 끕니다.')}
        <fieldset id="prefMix" aria-label="음량" ${prefs.enabled ? '' : 'disabled'}>
          ${level('music', '배경 음악')}${level('effects', '효과음')}
        </fieldset>
      </section>
      <section role="tabpanel" id="prefPage2" aria-labelledby="prefTab2" hidden>
        ${toggle('toggleSprint', '한 번 눌러 달리기', (touch ? '달리기 버튼을' : 'Shift를') + ' 다시 누르면 걷습니다.')}
        ${toggle('motion', '모션 줄이기', '화면 전환과 카메라 움직임을 줄입니다.')}
        <div class="prefKeys">
          <b>탐사 조작</b>
          <dl>
            ${touch ? `
            <div><dt>이동</dt><dd>왼쪽 패드</dd></div>
            <div><dt>시점</dt><dd>화면 끌기</dd></div>
            <div><dt>탐색</dt><dd>${icon('Sparkles')}</dd></div>
            <div><dt>점프 · 활공</dt><dd>${icon('ArrowUp')}</dd></div>` : `
            <div><dt>이동</dt><dd><kbd>WASD</kbd></dd></div>
            <div><dt>점프 · 활공</dt><dd><kbd>Space</kbd></dd></div>
            <div><dt>탐색</dt><dd><kbd>Q</kbd></dd></div>
            <div><dt>상호작용</dt><dd><kbd>E</kbd> / <kbd>F</kbd></dd></div>`}
          </dl>
        </div>
      </section>
    </div>
    <footer class="prefFoot">
      <button id="prefDone">${icon('Check')}완료</button>
      <span role="status" id="prefStatus"></span>
    </footer>`, [], undefined, 'preferences')
  get('prefDone').onclick = close

  const orbit = panel.querySelector<HTMLElement>('.prefOrbit')!
  const buttons = orbit.querySelectorAll<HTMLButtonElement>('button')
  const pages = panel.querySelector<HTMLElement>('.prefPages')!
  let currentTab = 0
  function orientation() {
    const layout = getComputedStyle(orbit)
    orbit.setAttribute('aria-orientation', layout.display === 'flex' && layout.flexDirection === 'row' ? 'horizontal' : 'vertical')
  }
  orientation()
  orbit.addEventListener('focusin', orientation)
  function select(index: number) {
    currentTab = index
    buttons.forEach((btn, i) => {
      btn.setAttribute('aria-selected', String(index === i))
      btn.tabIndex = index === i ? 0 : -1
      get('prefPage' + i).hidden = index !== i
    })
    pages.scrollTop = 0
    buttons[index].focus({preventScroll: true})
  }
  buttons.forEach((btn, index) => { btn.onclick = () => select(index) })
  panel.onkeydown = e => {
    if (e.target !== panel && !orbit.contains(e.target as Node)) return
    const count = buttons.length
    let next: number
    switch (e.key) {
      case 'ArrowUp': case 'ArrowLeft': next = (currentTab + count - 1) % count; break
      case 'ArrowDown': case 'ArrowRight': next = (currentTab + 1) % count; break
      case 'Home': next = 0; break
      case 'End': next = count - 1; break
      default: return
    }
    e.preventDefault()
    select(next)
  }

  const mix = get<HTMLFieldSetElement>('prefMix')
  function saved(ok: boolean) {
    get('prefStatus').textContent = ok ? '저장됨' : '이번 실행에만 적용됩니다.'
  }
  for (const input of panel.querySelectorAll<HTMLInputElement>('[data-switch]')) {
    const key = input.dataset.switch as Switch
    input.onchange = () => {
      prefs[key] = input.checked
      if (key === 'enabled') {
        mix.disabled = !prefs.enabled
        setSound(prefs.enabled)
        if (prefs.enabled) sound('press')
      }
      saved(apply())
    }
  }
  get('limit').onchange = e => {
    prefs.limit = Number((e.target as HTMLInputElement).value)
    saved(apply())
  }
  for (const key of ['music', 'effects'] as const) {
    const input = get<HTMLInputElement>(key + 'Level')
    const readout = input.previousElementSibling!
    input.oninput = () => {
      prefs[key] = input.valueAsNumber
      const value = input.value + '%'
      readout.textContent = value
      input.style.setProperty('--level', value)
      input.setAttribute('aria-valuetext', value)
      setMix(prefs.music, prefs.effects)
    }
    input.onchange = () => {
      saved(store())
      if (key === 'effects') sound('press')
    }
  }
}
