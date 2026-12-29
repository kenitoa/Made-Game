import { icon } from './icons'
import { button, panel, show } from './ui'

type Choice = ReturnType<typeof button>
export type Shortcut = Choice & {key?:string}
type Leaf = { title:string, note?:string, done?:boolean, later?:boolean, current?:boolean }
export type RecordPage = { title:string, html:string, actions:Choice[] }

const sections=['메인','현장 의뢰','릴레이','기록']
const captions=[
  '무전기를 든 기록관이 언덕길 너머 거주 링을 바라본다.',
  '집광기 아래에서 작업복을 입은 두 사람이 공작대를 손본다.',
  '집전판 옆 바위 능선 위에 그림자가 둘 드리워 있다.',
  '빈 로버 옆으로 격납구를 가로지르는 바퀴 자국이 남아 있다.',
  '분화구 가장자리에 선 안테나가 별이 쏟아지는 하늘을 향한다.',
  '승무원실 창가에 김이 오르는 컵 두 개가 놓여 있다.',
  '등대의 노란 빛줄기를 따라 교대선이 내려온다.',
  '탁자 위에 지도와 나침반, 푸른 별빛 조각이 놓여 있다.',
]

export function sketch(index:number){
  return '<div class="journalArt" role="img" aria-label="'+captions[index]+'" style="background-position:'+
    index%2*100+'% '+Math.floor(index/2)*100/3+'%"></div>'
}

export function spread(
  tab:number, index:number, pages:Leaf[], title:string, content:string, actions:Choice[],
  shortcuts:Shortcut[], open:(tab:number,index?:number)=>void,
){
  const tabs=sections.map((name,i)=>`<button role="tab" id="journalTab${i}" aria-selected="${tab===i}"
    aria-controls="journalPages" tabindex="${tab===i?0:-1}">${name}</button>`).join('')
  const indexRows=pages.map((p,i)=>`<button aria-pressed="${i===index}" ${p.current?'aria-current="step"':''}>
    <i>${String(i+1).padStart(2,'0')}</i><span>${p.title}</span>
    ${p.note?'<small>'+p.note+'</small>':''}
    ${p.done||p.later||p.current?'<span class="mark" role="img" aria-label="'+(p.done?'완료':p.current?'진행 중':'미개방')+'">'+icon(p.done?'Check':p.current?'Compass':'Lock')+'</span>':''}
    </button>`).join('')
  show('퀘스트 일지',`
    <nav role="tablist" class="questTabs" aria-label="일지 분류">${tabs}</nav>
    <div role="tabpanel" aria-labelledby="journalTab${tab}" id="journalPages">
      <button class="openIndex" aria-expanded="false" aria-controls="leafIndex">
        ${icon('BookOpen')}<span>${title}</span><b>목차</b>${icon('ChevronRight')}
      </button>
      <aside id="leafIndex">
        <div class="indexHeading">${title}</div>
        <div class="leafList">${indexRows}</div>
        <div class="pageLinks"></div>
      </aside>
      <article class="journalLeaf" tabindex="0" aria-label="${pages[index].title}">
        ${content}
        <footer class="leafActions"></footer>
      </article>
    </div>`)
  panel.classList.add('questBook')
  const find=(selector:string)=>panel.querySelector<HTMLElement>(selector)!
  const pageTabs=panel.querySelectorAll<HTMLButtonElement>('.questTabs button')
  pageTabs.forEach((el,i)=>{
    el.onclick=()=>open(i)
    el.onkeydown=e=>{
      if(e.altKey||e.metaKey||e.ctrlKey)return
      let next=i
      if(e.key==='ArrowLeft')next=(i+sections.length-1)%sections.length
      else if(e.key==='ArrowRight')next=(i+1)%sections.length
      else if(e.key==='Home')next=0
      else if(e.key==='End')next=sections.length-1
      else return
      e.preventDefault()
      open(next)
    }
  })
  const toggle=find('.openIndex')
  toggle.onclick=()=>{
    const expanded=find('#journalPages').classList.toggle('showIndex')
    toggle.setAttribute('aria-expanded',String(expanded))
    toggle.querySelector('b')!.textContent=expanded?'접기':'목차'
    if(expanded)find('.leafList [aria-pressed=true]').focus()
  }
  panel.querySelectorAll<HTMLButtonElement>('.leafList button').forEach((el,i)=>{
    el.onclick=()=>{
      open(tab,i)
      const compact=find('.openIndex').offsetWidth!==0
      find(compact?'.journalLeaf':'.leafList [aria-pressed=true]').focus({preventScroll:true})
    }
  })
  function addChoices(selector:string,items:Shortcut[]){
    const root=find(selector)
    for(const item of items){
      const node=document.createElement('button')
      node.textContent=item.label
      if(item.key){
        node.setAttribute('aria-keyshortcuts',item.key)
        node.insertAdjacentHTML('afterbegin','<kbd>'+item.key+'</kbd>')
      }
      if(item.primary){
        node.classList.add('inkAction')
        node.insertAdjacentHTML('beforeend',icon('ArrowRight'))
      }
      node.onclick=item.action
      root.append(node)
    }
  }
  addChoices('.leafActions',actions)
  addChoices('.pageLinks',shortcuts)
  if(tab===0&&panel.querySelector('.nextGoal'))find('.leafActions').prepend(find('.nextGoal'))
  pageTabs[tab].focus({preventScroll:true})
  const list=find('.leafList')
  const selected=find('.leafList [aria-pressed=true]')
  list.scrollTop=selected.offsetTop+selected.offsetHeight-list.clientHeight
  panel.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return
    const shortcut=shortcuts.find(item=>item.key&&e.code==='Key'+item.key)
    if(!shortcut&&e.code!=='KeyJ')return
    e.preventDefault()
    e.stopPropagation()
    if(e.repeat)return
    if(shortcut)shortcut.action()
    else panel.close()
  }
}
