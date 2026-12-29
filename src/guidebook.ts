import { courses } from './campaign'
import { close, panel, show } from './ui'
import { icon } from './icons'
import './guidebook.css'

const leaves=[
  {
    topic:'첫 출근',title:'언덕 아래서 기다릴게',
    alt:'긴 머리를 묶은 탐사대원이 지도를 들고 언덕에서 거주 링을 내려다본다.',
    caption:'남쪽 언덕에서 본 거주 링',
    text:[
      '관제실까지 올라오지 마. 내가 마중 나갈게.',
      '유도등이 다 나가서 약도에 노란 펜으로 길을 그어 놨어. 흰 지붕이 보이는 데까지만 내려와.',
      '서린',
    ],
    note:'자동 이동　왼쪽 위 <b>서린에게 임무 받기</b><br>걷기　<kbd>WASD</kbd> 또는 방향키　　시점　화면 끌기<br>말 걸기　<kbd>E</kbd> 또는 <kbd>F</kbd>',
  },
  {
    topic:'릴레이',title:courses.H,
    alt:'탐사대원이 푸른 고리가 달린 발신기 옆을 지나 금빛 아치 아래로 달린다.',
    caption:'발신기에서 에어록까지, 금빛 문 네 개',
    text:[
      '발신기 3m 안에서 <kbd>Q</kbd>를 누르면 첫 문이 보여. <kbd>Shift</kbd>를 누른 채 그쪽으로 달려.',
      '문을 지났는데도 다음 문이 안 켜지면 두세 걸음 물러나서 다시 뛰어. 걸어서 지나간 건 안 쳐 주더라.',
      '길을 놓치면 <kbd>Q</kbd>를 한 번 더. 시간제한은 없어.',
    ],
    note:'최고 기록　<kbd>J</kbd> → 릴레이<br>Shift를 계속 누르기 힘들면 환경 설정에서 ‘달리기 한 번 눌러 켜기 / 끄기’를 켜 둬.',
  },
  {
    topic:'실내 탐사',title:'밤새 빛나던 잎',
    alt:'둥근 출입구 너머 온실에 수경 재배조와 행성 홀로그램, 물 호스가 있다.',
    caption:'밤에도 빛나는 건 맨 아래 잎 두 장.',
    text:[
      '가람이 말한 관측 돔은 통합 기록실 남서쪽에 있어. 문 앞에서 <kbd>E</kbd>를 누르거나 <b>입구</b>를 눌러 들어가. 돔 번호는 <b>H-BASE35</b>.',
      '아래쪽 <b>수경 재배조</b>를 누르고 잠깐 기다려. 버튼이 <b>생체 신호 분석</b>으로 바뀌면 한 번 더. 이동 중에 누르면 가다 말고 멈춰.',
    ],
    note:'분석을 마치고 <b>실외로</b> 나가야 일지에 기록돼. 그때부터 45초 동안 별빛 조각과 탐사 지점이 잘 보여.',
  },
  {
    topic:'공동 작업장',title:'작업장 배치도',
    alt:'가운데 통로를 둔 중앙 데크에 집광기와 공작대, 측량탑이 서 있다.',
    caption:'가운데 노란 줄이 3행. 여긴 비워 둘 것.',
    text:[
      '에어록 훈련 끝나고 <b>가람의 건설 의뢰</b>부터 받을 것. 서쪽 단말에서 데크 펼치기.',
      '<b>집광기</b>　제일 먼저 설치. 전원은 자동.<br><b>공작대</b>　통로에 붙여 놓고 전원 켜기.<br><b>측량탑</b>　공작대에서 도면 복원. 자재는 서쪽 보급품 상자에 있음.',
      '측량탑도 전원은 따로 켜야 함.',
    ],
    note:'칸 선택은 터치나 방향키로. <kbd>Enter</kbd>로 확정.<br><kbd>R</kbd> 회전　통로 위쪽은 ↓, 아래쪽은 ↑',
  },
  {
    topic:'개인 부지',title:'호숫가와 정박지',
    alt:'분홍 꽃가지와 도면 옆에서 장갑 낀 두 손이 열쇠를 주고받는다.',
    caption:'분양소 열쇠. 빨간 꼬리표는 내가 달았다.',
    text:[
      '단비한테 물어봤더니 외곽 정박지가 좋대. 침대에 누워서도 행성이 보인다고. 난 벚꽃 호숫가로 골랐어.',
      '작업장 복구(<b>B01</b>)가 끝나면 밖에서 <kbd>B</kbd>를 눌러 봐. 내가 보낸 편지가 있을 거야. 답사는 공짜니까 둘 다 보고 골라.',
    ],
    note:'집터 값은 정착금이랑 똑같이 <b>500크레딧</b>이야.<br>집은 견본이야. 계약하면 빈 땅을 받고, 부지는 바꿀 수 없어.',
  },
  {
    topic:'내 집 짓기',title:'침대 옆 창문',
    alt:'창 너머 벚나무가 보이는 작은 집에 침대와 책상, 주황 소파가 놓여 있다.',
    caption:'침대에서 벚나무가 보이게 창을 세 번 옮겼다.',
    text:[
      '내 방은 가로 세 칸, 세로 두 칸이야. 문에서 침대까지 한 줄은 비워 뒀어.',
      '밖에서 <kbd>B</kbd>를 누르면 네 집터로 가. <b>골조</b>에서 바닥을 고른 다음, 원하는 칸을 짚고 <b>설치</b>를 눌러. 문이랑 창벽은 <kbd>R</kbd>로 돌리면 돼.',
      '침대는 <b>가구</b>에 있어. 창을 어디에 낼지 애매하면 <b>둘러보기</b>를 눌러서 침대 옆에 서 봐.',
    ],
    note:'옮길 땐 <b>편집</b>에서 물건이 있는 칸을 눌러. 철거해도 자재는 전부 돌아와.',
  },
]

export function guidebook(page=0,estate?:()=>void){
  function leaf(i:number){
    const p=leaves[i]
    show('서린의 탐사 수첩','')
    panel.classList.add('notebook')
    const heading=panel.querySelector('h2')!
    heading.insertAdjacentHTML('afterend',`
      <section class="paper">
        <figure>
          <div class="plate" role="img" aria-label="${p.alt}" style="background-position:${i%2*100}% ${Math.floor(i/2)*50}%"></div>
          <figcaption>${p.caption}</figcaption>
        </figure>
        <article>
          <div class="folio">0${i+1}　 /　 ${p.topic}</div>
          <h3>${p.title}</h3>
          ${p.text.map(t=>'<p>'+t+'</p>').join('')}
          <aside>${p.note}</aside>
        </article>
      </section>
      <footer>
        <button id="prevLeaf" ${i===0?'disabled':''}>${icon('ChevronRight')} 이전</button>
        <button id="listLeaves">목차　${i+1} / ${leaves.length}</button>
        <button id="nextLeaf">${i<leaves.length-1?'다음':estate?'내 부지':'덮기'} ${icon('ChevronRight')}</button>
      </footer>`)
    panel.querySelector<HTMLButtonElement>('#prevLeaf')!.onclick=()=>leaf(i-1)
    panel.querySelector<HTMLButtonElement>('#listLeaves')!.onclick=contents
    const next=panel.querySelector<HTMLButtonElement>('#nextLeaf')!
    next.onclick=i<leaves.length-1?()=>leaf(i+1):estate??close
    next.focus({preventScroll:true})
    panel.onkeydown=e=>{
      if(e.key==='ArrowLeft'&&i>0){e.preventDefault();leaf(i-1)}
      if(e.key==='ArrowRight'&&i<leaves.length-1){e.preventDefault();leaf(i+1)}
    }
  }
  function contents(){
    panel.onkeydown=null
    show('수첩 목차','<div class="indexLeaves">'+leaves.map((p,i)=>'<button>0'+(i+1)+'　'+p.topic+'<b>'+p.title+'</b></button>').join('')+'</div>'+
      '<h3>조작표</h3>'+
      '<p><b>M</b> 지도　 <b>J</b> 일지　 <b>B</b> 부지　 <b>Esc</b> 일시정지<br>'+
      '<b>Space</b> 점프. 공중에서 한 번 더 누르면 활공.<br>'+
      '<b>Q</b> 발신기 탐색, 별빛 조각 수집<br>'+
      '<b>G</b> 지상에서 휴대식 먹기. 추진력 40 회복.<br>'+
      '<b>C</b> 기류 판독(B02 이후) 또는 동료 기술　 <b>1·2·3</b> 교대</p>'+
      '<p>터치 조작은 왼쪽 패드로 이동, 오른쪽 버튼으로 점프와 탐색.</p>'+
      '<h3>출발 전 메모</h3>'+
      '<p>추진력은 땅에 내려오면 다시 찬다. 멀리 뛸 땐 휴식 캡슐, 오래 날 땐 정비대. 밖에 나가서 45초 동안 추진력이 절반만 든다.</p>'+
      '<p><b>현장 의뢰</b>　보상을 받은 건수 기준<br>3건　달리기 소모량 초당 13 → 10<br>6건　조사 반경 10m, Q 충전 0.8초</p>'+
      '<p><b>남쪽 기지 원정</b>　J → 기록 → 기지와 원정<br>화물은 격납구, 관측구, 능선 순으로. 폐정비장 드론은 차단기를 내려도 멈춘다.</p>'+
      '<p>진행 기록은 이 브라우저에 저장된다.</p>')
    panel.classList.add('bookIndex')
    panel.querySelectorAll<HTMLButtonElement>('.indexLeaves button').forEach((button,i)=>button.onclick=()=>leaf(i))
  }
  leaf(page)
}
