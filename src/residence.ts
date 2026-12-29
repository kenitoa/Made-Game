import { earned, plotPrice, type Theme } from './estate'
import type { Progress } from './save'
import type { startWorld } from './world'
import { button, close, entry, paragraph, show } from './ui'
import { guidebook } from './guidebook'

export const addresses:Record<Theme,string>={grove:'벚꽃 호숫가',orbit:'외곽 정박지'}

export function residence(state:Progress,world:Awaited<ReturnType<typeof startWorld>>,persistent:boolean){
  const b=state.base!
  if(!b.b01){
    const step=!state.flags.includes('H02')?'서린에게 말을 걸고 에어록 훈련을 마치세요.':
      !b.accepted?'가람에게 중앙 작업장 복구 의뢰를 받으세요.':
      '서쪽 보급품을 찾고 집광기·공작대·측량탑을 함께 가동하세요.'
    show('서린<small>분양 대기 명단</small>',paragraph('벌써 집터를 보러 왔어? 외곽 부지는 우리 측량탑이 켜져야 경계선을 그을 수 있어. 네 이름은 여기 적어 둘게.')
      +entry('B01',step)+paragraph('작업장을 복구하면 정착금 '+plotPrice+'크레딧과 함께 분양 편지가 도착합니다.'),[
      button('수첩에서 작업장 그림 보기',()=>guidebook(3)),button('돌아가기',close,true)],'serin')
    return
  }
  function visit(theme:Theme){void world.enterEstate(theme,persistent,sites)}
  function sites(){
    if(state.plot)return visit(state.plot.theme)
    show('두 곳 중 한 곳',paragraph('먼저 현장을 둘러보세요. 계약서에 서명할 때까지 비용은 들지 않습니다.')
      +entry('벚꽃 호숫가','작은 섬마다 벚나무가 피었다. 호수 쪽으로 창을 내기 좋다.')
      +entry('외곽 정박지','계류장 위로 커다란 행성이 떠 있다. 밤하늘을 오래 보고 싶은 사람에게 어울린다.')
      +entry('보유',earned(b)+'크레딧 · 분양가 각 '+plotPrice+'크레딧'),[
      button('벚꽃 호숫가 답사',()=>visit('grove')),button('외곽 정박지 답사',()=>visit('orbit')),button('나중에 고르기',close)])
  }
  if(state.plot)return visit(state.plot.theme)
  show('서린<small>받는 이　기록관</small>',
    paragraph('어젯밤에 탑이 켜지는 걸 봤어. 덕분에 외곽 두 곳의 측량이 끝났어. 아침에 분양소에서 네 몫의 열쇠를 받아 왔지.')+
    paragraph('하나는 호숫가고 다른 하나는 궤도 정박지야. 난 꽃 피는 쪽이 좋지만, 단비는 창문에 행성이 꽉 차는 방에서 자 보고 싶대. 넌 어느 쪽이 좋아?')+
    entry('정착금','작업장 복구 수당 '+plotPrice+'크레딧이 지급됐습니다.'),[
      button('열쇠를 받으러 간다',sites,true),button('편지 접어 두기',close)],'serin')
}
