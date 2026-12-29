import { availableLoot, baseError, type Base, type BaseAction, type Companion, type Materials, type Region } from './base'
import sites from './baseSites.json'
import { button, close, entry, get, notify, paragraph, show } from './ui'

type Commit = (action:BaseAction, done:()=>void) => void

const records = { S:'고도 기록', R:'이송 기록', O:'수신 기록' }
const materials = (n:Materials) => `합금재 ${n[0]} · 회로 ${n[1]} · 섬유 ${n[2]}`
const feedback = '<p class="small" id="jobFeedback" role="status"></p>'
const back = button('돌아가기', close)

function finish(commit:Commit, action:BaseAction, message:string) {
  commit(action, () => {
    close()
    notify(message)
  })
}

// These are instrument readouts. The same values are announced in text and
// the controls keep keyboard focus while the player adjusts the instrument.
function gauge(drawing:string) {
  return `<svg width="100%" viewBox="0 0 320 64" aria-hidden="true" fill="none" stroke="var(--line)" stroke-width="2">${drawing}</svg>`
}

function railPuzzle(title:string, unlocked:()=>void) {
  let position = 1
  function move(step:number) {
    const next = position + step
    if (next === 4) return unlocked()
    const blocked = next < 1 || next > 5
    if (!blocked) position = next
    get('instrument').innerHTML = gauge(`
      <path d="M20 20H300 M20 44H300 M32 10V54 M96 10V54 M160 10V54 M224 10V54 M288 10V54"/>
      <rect x="201" y="6" width="46" height="52" stroke="var(--light)" stroke-dasharray="5 3"/>
      <rect x="${position*64-51}" y="15" width="38" height="34" rx="4" fill="var(--aqua)"/>`)
    get('jobFeedback').textContent = (blocked ? '레일 끝입니다. ' : '') + '운반대 ' + position + '번 · 회수구 4번'
  }
  show(title, paragraph('수송 레일이 멈췄습니다. 수동 손잡이를 돌려 폐프레임을 4번 회수구에 맞추세요.')
    + '<div id="instrument"></div>' + feedback, [
    button('앞으로 2칸', () => move(2)),
    button('뒤로 1칸', () => move(-1)), back,
  ])
  move(0)
}

function wavePuzzle(title:string, unlocked:()=>void) {
  let delay = 0, gain = 1
  function wave(offset:number, strength:number) {
    let path = 'M'
    for (let i = 0; i <= 64; i++) {
      const y = 32 - 9*strength*Math.sin((i/8-offset)*Math.PI/2)
      path += (i*5) + ' ' + y.toFixed(1) + ' '
    }
    return path
  }
  const target = wave(2, 2)
  function draw() {
    if (delay === 2 && gain === 2) return unlocked()
    get('instrument').innerHTML = gauge(`
      <path d="M0 32H320"/>
      <path d="${target}" stroke="var(--light)" stroke-dasharray="6 4"/>
      <path d="${wave(delay,gain)}" stroke="var(--aqua)"/>`)
    get('jobFeedback').textContent = '수신 파형 · 지연 ' + delay + '칸 · 감도 ' + gain + '단'
  }
  show(title, paragraph('수신 파형을 점선에 포개 예비 수신기의 위치를 찾으세요. 기준은 지연 2칸, 감도 2단입니다.')
    + '<div id="instrument"></div>' + feedback, [
    button('지연 1칸 늘리기', () => { delay = (delay+1)%4; draw() }),
    button('감도 1단 높이기', () => { gain = gain%3+1; draw() }), back,
  ])
  draw()
}

function visitCache(title:string, region:Region, base:Base, commit:Commit) {
  const c = base.caches[region]
  const first = !c.found
  const action:BaseAction = first && region === 'S' ? { type:'record' } : { type:'loot', region }
  const error = baseError(base, action)
  if (error) {
    const extra = c.wait > 0 ? paragraph('탐사를 계속하면 보급 시간이 흐릅니다.')
      : base.b01 ? entry('잔량', materials(c.remaining)) + paragraph('보관 중인 자재와 설치에 쓴 자재를 합해 종류별로 60개까지 보유할 수 있습니다.') : ''
    show(title, paragraph(error) + extra, [back])
    return
  }
  const review = () => {
    const loot = availableLoot(base, region)
    const leftover:Materials = [c.remaining[0]-loot[0], c.remaining[1]-loot[1], c.remaining[2]-loot[2]]
    const partial = leftover.some(Boolean)
    const record = records[region]
    const intro = first ? {
      S:'차광막 아래에서 고도 기록을 찾았습니다. 정비로와 활공 경로가 같은 신호로 이어집니다.',
      R:'폐프레임이 회수구에 걸렸습니다. 이송 기록에서 집광기 보강재의 규격을 확인했습니다.',
      O:'두 파형이 일치합니다. 예비 수신기에 집광기 증설 신호가 남아 있습니다.',
    }[region] : '보급품을 확인했습니다.'
    const message = first ? record + ' 확보' : '보급품 회수 완료'
    const after = partial ? ' · 남은 자재는 회수함에 보관합니다.'
      : first && region === 'S' ? ' · 기지로 돌아가세요.' : ' · 240초 뒤 다시 보급됩니다.'
    show(title, paragraph(intro) + entry('회수', materials(loot))
      + (partial ? entry('잔량', materials(leftover))
        + paragraph('설치분을 포함해 종류별 60개까지 보관합니다. 남은 자재를 모두 회수하면 다음 보급이 시작됩니다.') : ''), [
      button(first ? record+'과 자재 회수' : '자재 회수', () => finish(commit, action, message + after), true), back,
    ])
  }
  if (first && region === 'R') return railPuzzle(title, review)
  if (first && region === 'O') return wavePuzzle(title, review)
  review()
}

function isolateCircuit(title:string, index:number, complete:()=>void) {
  const circuit = index === 0 ? '동력' : '통신'
  let backup = false
  show(title, paragraph('단비 · “비상등이 꺼지면 안 돼요. 먼저 예비 전지로 넘기고 시험 회로만 분리해 주세요.”')
    + entry('비상등', '<span id="lampFeed">시험 회로에서 공급 중</span>') + feedback, [
    button('비상등을 예비 전지로 전환', () => {
      backup = true
      get('lampFeed').textContent = '예비 전지에서 공급 중'
      get('jobFeedback').textContent = '비상등 점등 확인 · 시험 회로를 분리하세요.'
    }),
    button(circuit + ' 시험 회로 분리', () => {
      if (backup) complete()
      else get('jobFeedback').textContent = '보호 잠금 · 비상등을 예비 전지로 먼저 전환하세요.'
    }), back,
  ])
}

const repairs = [
  { fault:'모래가 회전축에 끼어 날개가 움직이지 않습니다.', action:'회전축 청소' },
  { fault:'날개가 돌아도 신호가 오지 않습니다. 연결 단자가 빠져 있습니다.', action:'신호선 다시 연결' },
  { fault:'전압이 낮아 표지등이 꺼졌습니다. 축전지 수명이 다했습니다.', action:'축전지 교체' },
]

function visitTask(title:string, member:Companion, index:number, base:Base, commit:Commit) {
  const action:BaseAction = { type:'task', member, index }
  const error = baseError(base, action)
  if (error) return show(title, paragraph(error), [back])
  const danbi = member === 'danbi'
  const total = danbi ? 2 : 3
  let done = 1
  for (let i=0; i<total; i++) if (base.crew[member].tasks & (1<<i)) done++
  const message = done === total
    ? (base.b04 ? '' : 'B04 완료 · ') + (danbi ? '단비' : '다온') + ' 원정 합류'
    : (danbi ? '시험 회로 분리' : '풍향 표지 수리') + ' · ' + done + ' / ' + total
  const complete = () => finish(commit, action, message)
  if (danbi) return isolateCircuit(title, index, complete)
  const fixes = repairs.map((repair, i) => button(repair.action, () => {
    if (i === index) complete()
    else get('jobFeedback').textContent = '증상이 그대로입니다. 점검 결과에 맞는 작업을 선택하세요.'
  }))
  show(title, paragraph('다온 · “바람길을 따라 표지를 하나씩 살려 봐요.”')
    + entry('점검', repairs[index].fault) + feedback, [...fixes, back])
}

export function visitJob(id:string, base:Base, commit:Commit):boolean {
  const site = sites.find(s => s.id === id)
  if (!site) return false
  const title = site.zone + ' · ' + site.label
  switch (id) {
    case 'B-cache': visitCache(title, 'S', base, commit); break
    case 'B-rail': visitCache(title, 'R', base, commit); break
    case 'B-wave': visitCache(title, 'O', base, commit); break
    case 'D-1': case 'D-2': visitTask(title, 'danbi', Number(id[2])-1, base, commit); break
    case 'W-1': case 'W-2': case 'W-3': visitTask(title, 'daon', Number(id[2])-1, base, commit); break
    default: return false
  }
  return true
}
