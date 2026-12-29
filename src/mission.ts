import { button, close, entry, get, notify, paragraph, show } from './ui'
import type { Progress, Zone } from './save'
import placements from './placements.json'
import { sound } from './sound'
import type { startWorld } from './world'
import type { construction } from './construction'
import { courses } from './campaign'
import { questBook } from './questBook'

export const zones: Record<Zone, string> = { H: '중앙 거주 링', S: '태양광 능선', R: '정비 격납구', O: '분화구 관측구' }
export const baseSpawn: Record<Zone, [number, number]> = { H: [0, 92], S: [-77, 8], R: [76, 11], O: [0, -78] }
const cargoTitle = '급수기 부품 왔나요?'
const surveyTitle = '로버가 지나간 길'
const logs = ['S02', 'R03', 'O03']
const vistas: Record<string, [string, string]> = {
  H06: ['생태 돔의 잎 너머로 능선이 길게 뻗어 있다.', '주황색 유도등이 차례로 켜진다. 기지의 둥근 윤곽이 어둠 속에서 이어진다.'],
  S06: ['빛을 등진 집전판이 바닥에 길고 날카로운 그림자를 드리운다.', '패널들이 햇빛을 향해 고개를 돌린다. 가장자리에서 가느다란 빛이 번진다.'],
  R06: ['로버의 바퀴에 회색 먼지가 반쯤 굳어 있다. 출고 기록은 14초 전에서 멈췄다.', '로버가 깨어나자 유리 너머로 정비 램프가 반짝인다. 다음 교대조의 출발 준비가 끝났다.'],
  O04: ['분화구 안쪽은 한낮에도 검다. 달의 이쪽에서는 지구를 직접 볼 수 없다.', '안테나가 포착한 궤적이 분화구 너머로 이어진다. 이 길을 따라 우리의 목소리가 지구로 간다.'],
}
const vistaPower: Record<string, string> = { H06: 'H05', S06: 'S05', R06: 'R03', O04: 'O03' }
const labels = new Map(placements.map(p => [p.id, p.label]))
const fragments = placements.filter(p=>p.kind==='collectible')

type Navigation = Pick<Awaited<ReturnType<typeof startWorld>>, 'relocate' | 'openMap'>

export function mission(state: Progress, refresh: () => void, travel: (zone: Zone) => void, {relocate,openMap}: Navigation, base: ReturnType<typeof construction>) {
  const book=questBook(state,base,refresh,archive)
  const {journal,target}=book
  const has = (id: string) => state.flags.includes(id)
  const records = () => logs.filter(has).length
  const backup = () => has('R05') || has('O02')
  const surveyed = () => has('S03') || has('S04')
  const stamp = (id: string) => {
    if (has(id)) return
    state.flags.push(id)
    sound('record')
    refresh()
  }
  const complete = (id: string, result: string) => {
    stamp(id)
    close()
    notify(result)
  }

  function map() {
    const notes = (has('SQ-S1') ? entry('측량 메모', '표면 차량은 격납구 동쪽 분기기를 거쳐 거주 링으로 돌아갔다. 이곳에서 화물로를 전환할 수 있다.') : '')
      + entry('직결 통로', has('R04') ? '거주 링 ↔ 격납구 개통' : '격납구에서 화물 분기기를 복구하세요.')
      + base.mapEntry()
    openMap(travel, notes, base.mapButtons())
  }

  function archive() {
    const current = target()
    const tasks = logs.map(id => entry(has(id) ? '확보' : '미확보', zones[id[0] as Zone] + ' · ' + labels.get(id))).join('')
    const views = Object.keys(vistas).filter(has)
    const found = fragments.filter(p=>has(p.id)).length
    const history = views.map(id => entry(labels.get(id)!, vistas[id][has(id + '-lit') ? 1 : 0])).join('')
    const cargoJob = has('SQ-H2') ? '완료 · 온실 급수기 가동 중'
      : !has('H04') ? '거주 링 보급 상자에서 미도의 요청을 확인하세요.'
      : has('R02') ? '거주 링 보급 상자에서 급수기를 연결하세요.' : '격납구의 보급품 라벨과 모듈 번호를 대조하세요.'
    const surveyJob = has('SQ-S1') ? '완료 · 기지 지도에 측량 메모 추가'
      : surveyed() ? '능선의 측량 스캐너를 통해 모래에게 자료를 보내세요.' : '능선의 로버 주행 흔적이나 측량 스캐너를 조사하세요.'
    const atlas = button('기지 지도 열기', map)
    return [
      {title:'사고 기록',html:entry('지금 할 일', current[1])+tasks
        + entry('백업', backup() ? '시각 대조 자료 확보' : '로버 또는 광학 자료실에서 시각을 확인한다.'),actions:[atlas]},
      {title:'기지와 원정',html:base.journalEntry(),actions:base.jobButtons()},
      {title:'승무원 수첩',html:entry(cargoTitle, cargoJob)+entry(surveyTitle, surveyJob),actions:[atlas]},
      {title:'관찰한 풍경',html:entry('관찰',views.length+' / 4곳')+
        (history||paragraph('첫 풍경을 남길 자리. 거주 링의 관측창에서 기지를 내려다볼 수 있다.')),actions:[atlas]},
      {title:'별빛 조각',html:entry('수집',found+' / '+fragments.length)
        + paragraph(found===fragments.length?'이제 활공할 때 추진력이 줄지 않는다.':'주변에 조각이 보일 때 Q를 누르면 추진력이 차오른다. 모두 모으면 추진력을 쓰지 않고 날 수 있다.'),actions:[atlas]},
    ]
  }

  function talk(name: string, role: string, portrait: string, line: string, extra: string, accept: () => void) {
    const heading = name + '<small>' + role + '</small>'
    show(heading, paragraph(line), [
      ...book.offers(portrait),
      button('더 물어보기', () => show(heading, paragraph(extra), [button('확인', accept, true)], portrait)),
      button('확인', accept, true),
    ], portrait)
  }

  function pressure(id: string, phase = 0) {
    const training = id === 'H02'
    const steps = training ? ['안쪽 문 잠금', '압력 맞추기', '바깥쪽 문 열기'] : ['외부 격벽 잠금', '기압 일치 확인', '기록함 열기']
    const descriptions = training
      ? ['생태 돔의 모의 훈련을 시작합니다. 외부와 연결하기 전에 안쪽을 밀폐하세요.', '두 문이 잠겼습니다. 전환실 압력을 조정하세요.', '압력 전환 완료. 월면 쪽으로 출구를 여세요.']
      : ['집전기 기록함에서 외부와 연결된 격벽을 찾으세요.', '계기판의 두 압력 표시를 대조하세요.', '점검실 기압이 정상입니다. 정지 이력을 읽을 수 있습니다.']
    const choose = (i: number) => {
      if (i !== phase) {
        get('feedback').textContent = '잠금 장치가 작동했습니다. 위의 상태 안내를 확인하세요.'
        return
      }
      if (phase < 2) return pressure(id, phase + 1)
      if (training) {
        stamp(id)
          show('에어록 훈련 완료', paragraph('가람의 무전이 들어옵니다. “중앙 데크를 펼치면 조난 신호를 받을 수 있어요. 첫 작업장을 함께 지어 봐요.”'),
          [...base.jobButtons(), button('걸어서 탐사하기', close), button('태양광 능선으로 전송', () => travel('S'))])
      } else complete(id, '집전기 기록 확보 · 정지 14초 전 첫 경보')
    }
    show(training ? '에어록 훈련' : '집전기 점검실',
      entry('0' + (phase + 1) + ' / 03', descriptions[phase]) + '<p class="small" id="feedback" role="status"></p>',
      [1, 0, 2].map(i => button((i < phase ? '✓  ' : '') + steps[i], () => choose(i))))
  }

  function power(id: string) {
    const cargo = id === 'R03'
    const names = cargo ? ['로버 충전', '작업 센서', '화물 서버'] : ['복도 유도등', '온실 조명', '외벽 안내등']
    const costs = [cargo ? 5 : 2, cargo ? 2 : 5, 4]
    const essential = cargo ? '작업 센서와 화물 서버' : '복도 유도등과 외벽 안내등'
    const row = names.map((name, index) =>
      `<label class="setting">${name} · ${costs[index]} kW<input type="checkbox" name="supply" value="${costs[index]}"></label>`).join('')
    const total = () => Array.from(document.querySelectorAll<HTMLInputElement>('[name=supply]:checked')).reduce((sum, input) => sum + Number(input.value), 0)
    show(labels.get(id)!, paragraph(essential + '에 전원을 공급하세요.') + row + '<p id="feedback" role="status">0 / 6 kW</p>', [
      button('전력 연결', () => {
        if (total() !== 6) {
          get('feedback').textContent = total() > 6 ? '용량 초과 · 연결한 회로를 줄이세요.' : '우선 설비 두 곳을 선택하세요.'
          return
        }
        complete(id, cargo ? '화물 서버 복구 · 로버 정지 기록 확보' : '거주 링 외벽 안내등 점등')
      }, true),
    ])
    document.querySelectorAll('[name=supply]').forEach(box => box.addEventListener('change', () => {
      get('feedback').textContent = total() + ' / 6 kW'
    }))
  }

  function align(id: string) {
    const relay = id === 'O03'
    const goals = relay ? [3, 1] : [1, 2]
    const current = [0, 0]
    const names = relay ? ['방위', '수신 대역'] : ['집전판 각도', '센서 기준점']
    function draw() {
      const options = names.map((name, i) => button(name + '   ' + current[i] + ' / 3', () => {
        current[i] = (current[i] + 1) % 4
        draw()
        get('panel').querySelectorAll('button')[i].focus()
      }))
      show(labels.get(id)!, paragraph(`기준값 <strong>${goals.join(' · ')}</strong>에 맞춰 두 항목을 조정하세요. 누를 때마다 0부터 3까지 순환합니다.`) +
        '<p class="small" id="feedback" role="status"></p>', [...options, button('정렬 적용', () => {
          const mismatch = current.findIndex((n, i) => n !== goals[i])
          if (mismatch !== -1) {
            get('feedback').textContent = names[mismatch] + ' 값이 기준과 다릅니다.'
            return
          }
          complete(id, relay ? '중계 안테나 연결 · 수신 기록 확보' : '패널 추적 재개 · 능선 관측 기록 갱신')
        }, true)])
    }
    draw()
  }

  function ending() {
    if (!has('H03')) return notify('거주 링 통합 기록실에서 사건을 먼저 확인하세요.')
    function confirm(full: boolean) {
      const choice = full ? '원자료 포함 전송' : '개인 기록 제외 전송'
      show(choice, paragraph((full ? '승무원 음성까지 포함한 전체 자료' : '개인 음성을 제외한 장비 기록과 사고 보고서') +
        '를 지구로 보냅니다. 이 선택은 한 번만 확정할 수 있습니다.'), [
        button('전송 확정', () => {
          stamp(full ? 'full' : 'private')
          stamp('O06')
          show('중계 완료', paragraph('집전기 이상을 알리는 첫 신호가 지구에 도착했습니다. 단비의 조작이 원인이 아니었다는 사실도 함께요.') +
            paragraph(full ? '지상 관제팀은 승무원의 목소리로 당시 상황을 재구성합니다.' : '가족에게 남긴 승무원들의 말은 기지에 보관됩니다.'),
            [button('기지 완공 준비 확인', journal, true),button('탐사 계속하기',close)])
        }, true), button('다시 선택', ending),
      ])
    }
    show('지구로 보내는 기록', paragraph('정지 직전 14초의 기록을 복원했습니다. 어떤 자료를 전송할까요?'),
      [button('원자료까지 모두 보내기', () => confirm(true)), button('개인 기록 제외하기', () => confirm(false))])
  }

  function interact(id: string) {
    if(book.report(id))return
    if (id === 'H01') return talk('서린', '기지 관제관', 'serin',
      has('commissioned')?'저 불빛 보이죠? 교대선에서 우리 집이 보인대요.':has('O06') ? '지구에서 수신 확인이 왔어요. 이제 교대선이 돌아올 수 있게 데크에 궤도 등대를 세워 주세요.' : has('dash-H')?'세 장치의 시각을 맞춰 사고 원인을 찾고, 기지에 궤도 등대를 세워야 해요.':'기록관님, 귀환 유도선이 끊겼어요. 길 위 발신기에서 Q를 누르고 Shift로 금빛 문을 지나세요. 가람과 기지를 지어야 교대선이 돌아올 수 있어요.',
      '왼쪽 위 목표를 누르면 발신기까지 안내해요. 출발 후에는 직접 달려야 해요. 첫 코스는 정면으로 쭉 가세요. 시간제한은 없어요.',
      () => complete('H01', targetAfterTalk()))
    if (id === 'H-garam' && has('H02') && !state.base?.accepted) return base.offer()
    if (id === 'H-garam' && state.base?.accepted) return talk('가람','기밀 설비 기술자','garam',
      state.base.b02?'이제 능선에서 길을 잃을 일은 없겠어요. 고도 기록이 선명하게 남았어요.':
        state.base.b01?'탑이 보이네요! 신호를 고정하고 능선의 기록을 가져와 주세요.':'작업장에 전력을 연결하려면 먼저 집광기를 펼쳐야 해요.',
      '측량탑 도면은 전원이 켜진 공작대에서 복원할 수 있어요. 재료는 진입대 서쪽에 두었어요.',close)
    if (id === 'H-garam') return talk('가람', '기밀 설비 기술자', 'garam',
      has('SQ-H2') ? '온실 급수기 돌아가는 소리 들려요? 다음 교대 때는 신선한 채소를 먹겠네요.' : '안쪽 문이 잠기면 압력을 맞추고 그다음에 바깥 문을 여세요.',
      has('H05') ? '창가에 유도등이 다시 들어왔어요. 여기선 빛 하나가 이정표거든요.' : '예비 배전반에서 복도와 외벽의 불도 켤 수 있어요.', close)
    if (id === 'S01') return talk('다온', '표면 활동 책임자 · 무전', 'bot',
      '여긴 다온. 무전 잘 들려요? 집전기 점검실의 기록함은 외부 격벽부터 잠가야 열려요.',
      '패널 추적기를 정렬하면 멈춘 패널들이 태양 쪽으로 움직일 거예요.', close)
    if (id === 'R01') return talk('단비', '전력 기술자', 'danbi',
      '제가 차단기를 내리기 전에 이미 센서에서 경보가 울렸어요. 배전반을 복구하면 증거가 있을 거예요.',
      '작업 센서와 화물 서버를 우선 연결하세요. 로버 백업에도 시간이 찍혀 있을 거예요.', close)
    if (id === 'O01') return talk('소명', '통신 책임자', 'somyeong',
      '중계 안테나를 정렬하면 끊기기 전의 신호를 되살릴 수 있어요.',
      '달 뒷면에서 지구와 통신하려면 궤도 중계기를 거쳐야 해요. 광학 자료실에서 수신 백업도 확인해 봐요.', close)
    if (id === 'H02' || placements.some(p=>p.id===id && p.kind==='exit')) {
      if (!has('H01')) return notify('먼저 서린에게 임무를 받으세요.')
      if (id === 'H02' && !has(id)) return pressure(id)
      if (!has('H02')) return notify('에어록 훈련을 먼저 완료하세요.')
      if (['R-H','H-R'].includes(id) && !has('R04')) return notify('정비 격납구에서 화물 분기기를 복구하세요.')
      return travel(id === 'H02' ? 'S' : id.at(-1) as Zone)
    }
    if (vistas[id]) {
      const lit = has(vistaPower[id])
      const camera = `<img class="observation" alt="${zones[state.zone]} 관측 카메라" src="/art/${id[0]}.webp">`
      const reward=id==='S06'&&state.base?.b02&&!has('S-weather')
      return show(labels.get(id)!, camera + paragraph(vistas[id][Number(lit)])+
        (reward?entry('전망대 보상함','표면 활동반의 첫 교대 일지가 밀봉되어 있다.') : ''), [
        ...(reward?[button('보상함 열기 · 교대 일지',()=>{
          stamp('S-weather')
          if(lit)stamp(id+'-lit')
          complete(id,'교대 일지 확보 · J에서 읽을 수 있습니다.')
        },true)]:[]),
        button('관찰 기록 남기기', () => {
          if (lit) stamp(id + '-lit')
          complete(id, '일지에 관찰 기록을 남겼습니다.')
        }, true),
      ])
    }
    if (id === 'H04') {
      if (has('SQ-H2')) return notify('미도 · 물방울이 맺혔어요. 제일 먼저 자란 잎은 기록관님 몫이에요.')
      const ready = has('H04') && has('R02')
      return show(cargoTitle, entry('미도 · 온실', ready
        ? '모듈 번호 H-04가 일치해요. 급수기에 부품을 끼우고 시험 운전해 볼까요?'
        : '급수기 부품을 기다리고 있어요. 보급대장에 H-04라고 적혀 있는데, 격납구 상자의 라벨을 확인해 주실래요?'), [
        ready ? button('온실 급수기 연결', () => complete('SQ-H2', '의뢰 완료 · 온실 급수기가 가동됩니다.'), true)
          : button('보급대장 확인', () => complete('H04', has('R02') ? '라벨 일치 · 보급 상자를 다시 확인하세요.' : '의뢰 등록 · 격납구에서 보급품 라벨 찾기'), true),
      ])
    }
    if (id === 'S04') {
      if(state.base?.b02&&!has('S-service')){
        return show('모래의 정비 수첩',paragraph('스캐너 덮개 안에 수첩이 끼어 있다. “팬이 멈추면 여기서 남서쪽으로 걸어가. 집전판 그늘 끝에서 능선 전망대가 보여.”'),
          [button('수첩 기록하기',()=>complete('S-service','외곽 정비로 기록 · 같은 전망대 보상함으로 이어집니다.'),true),
            button('측량 스캐너 사용',()=>{close();survey()})])
      }
      return survey()
    }
    function survey(){
      if (has('SQ-S1')) return notify('모래 · 로버 주행 경로를 기지 지도에 정리해 뒀어요.')
      return show(surveyTitle, entry('모래 · 측량반', surveyed()
        ? '이 궤적이라면 마지막 운행 경로를 복원할 수 있겠어요. 제 단말로 보내 주세요.'
        : '로버가 마지막으로 어디를 지나갔는지 알아야 해요. 월면의 바퀴 자국을 조사하거나 여기서 지형을 스캔해 주세요.'), [
        surveyed() ? button('측량 자료 전송', () => complete('SQ-S1', '의뢰 완료 · 기지 지도에 측량 메모를 추가했습니다.'), true)
          : button('지형 스캔', () => { stamp('S04'); survey() }, true),
      ])
    }
    if (id === 'O05') {
      return show('화물 승강기', paragraph('화물 레일이 광학 자료실 앞으로 이어져 있습니다.'), [
        button(has(id) ? '광학 자료실로 이동' : '승강기 복구 후 이동', () => {
          relocate(-14, -95)
          sound('travel')
          if (has(id)) refresh()
          complete(id, '광학 자료실 앞에 도착했습니다.')
        }, true),
      ])
    }
    if (has(id)) return notify(labels.get(id) + ' · ' + (logs.includes(id) ? '기록 확보 완료' : '확인 완료'))
    if (id === 'S02') return pressure(id)
    if (id === 'R03' || id === 'H05') return power(id)
    if (id === 'O03' || id === 'S05') return align(id)
    if (id === 'H03') {
      if (records() < 3 || !backup()) return book.records()
      return show('정지 직전의 14초', entry('−14초', '집전기 센서의 첫 이상 신호') + entry('−03초', '단비가 화물 전력 차단') + entry('00초', '통신 보호 정지'),
        [button('사고 경위 확정', () => complete(id, '분화구 관측구의 최종 전송실이 열렸습니다.'))])
    }
    if (id === 'O06') return ending()
    const details: Record<string, [string, string]> = {
      R02: ['모듈 번호 H-04. 사라진 온실 보급품이다.', '보급품 라벨 등록'],
      S03: ['바퀴 자국이 능선을 따라 길게 휘어져 있다. 로버는 점검실 앞에서 멈췄다.', '월면 흔적 등록'],
      R04: ['화물로를 우회선으로 돌리면 거주 링으로 통하는 정비문이 열립니다.', '화물로 전환'],
      R05: ['로버 비상 전원에 장비 경보와 단비의 조작 시각이 보존되어 있다.', '로버 백업 확보'],
      O02: ['중계기에서 받은 마지막 영상에 집전기 경보 시각이 보인다.', '수신 백업 확보'],
    }
    const [copy, action] = details[id]
    show(labels.get(id)!, paragraph(copy), [button(action, () => complete(id, action + ' 완료'), true)])
  }

  function targetAfterTalk() {
    return has('dash-H') ? '관제 기록 확인' : courses.H+' · 발신기 앞에서 Q를 누르세요.'
  }

  return { interact, target, journal, map, caption:book.caption, commission:book.commission }
}
