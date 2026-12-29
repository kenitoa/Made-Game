import { icon, type Icon } from './icons'
import { sound } from './sound'

export function get<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T
}
export let panel: HTMLDialogElement
export const button = (label: string, action: () => void, primary = false) => ({ label, action, primary })
export const close = () => panel.close()
export const paragraph = (text: string) => '<p>' + text + '</p>'
let noticeTimer: number

export function notify(text: string) {
  get('notice').textContent = text
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => get('notice').textContent = '', 2700)
}

export function show(title: string, html: string, actions: ReturnType<typeof button>[] = [], portrait?: string, layout = '') {
  panel.onkeydown=null
  panel.className = portrait ? 'speech' : layout
  const art = portrait === 'bot' ? '<div class="portrait"><div class="radio"></div></div>'
    : portrait ? `<div class="portrait" style="background-image:url('/art/${portrait}.webp')"></div>` : ''
  panel.innerHTML = `${art}<h2 id="heading">${title}</h2>${html}`
  for (const choice of actions) {
    const node = document.createElement('button')
    node.textContent = choice.label
    node.classList.toggle('action', choice.primary)
    node.insertAdjacentHTML('beforeend', icon('ChevronRight'))
    node.onclick = choice.action
    panel.append(node)
  }
  const dismiss = document.createElement('button')
  dismiss.className = 'close'
  dismiss.setAttribute('aria-label', '닫기')
  dismiss.innerHTML = icon('Close')
  dismiss.onclick = close
  panel.append(dismiss)
  if (!panel.open) panel.showModal()
  panel.scrollTop = 0
  const initial = layout ? panel : panel.querySelector<HTMLElement>('button:enabled, input, select')
  initial?.focus({ preventScroll: true })
}

export function entry(label: string, text: string) {
  return `<div class="entry"><b>${label}</b>${text}</div>`
}

export function initUI() {
  panel = get<HTMLDialogElement>('panel')
  panel.addEventListener('close', () => {
    if (!panel.open) {panel.onkeydown=null;panel.replaceChildren()}
  })
  for (const item of document.querySelectorAll<HTMLElement>('[data-icon]')) {
    item.insertAdjacentHTML('afterbegin', icon(item.dataset.icon as Icon))
  }
  document.addEventListener('click', e => {
    const button = (e.target as Element).closest('button')
    if (button && button.id !== 'sound') sound('press')
  })
  panel.addEventListener('click', e => {
    if (e.target !== panel) return
    const box = panel.getBoundingClientRect()
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) close()
  })
}
