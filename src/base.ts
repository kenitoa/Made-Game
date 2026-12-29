export type ModuleKind = 'solar' | 'bench' | 'tower' | 'garden' | 'cabin' | 'launch' | 'lamp1' | 'lamp2' | 'lamp3'
export type Materials = [number, number, number] // 합금재, 회로, 섬유
export type Companion = 'danbi' | 'daon'
export type Member = 'astra' | Companion
export type Region = 'S' | 'R' | 'O'
export type RepairMethod = 'tool' | 'combo' | 'manual'

export const constructionJobs = {
  B01:'작업장 전기 공사', B02:'서쪽 능선 측량', B03:'집광기 증설', B04:'첫 동료 모집',
} as const

// A completed repair owns exactly one tool part until calibration. Sealed
// freight is tracked separately from the construction material ledger.
export interface Frontier {
  resolved: 'none' | RepairMethod
  upgraded: boolean
  cargo: 'none' | Region
  stage: number
  events: number
}

export const freightRoute: readonly Region[] = ['R', 'O', 'S']
const repairMethods: RepairMethod[] = ['tool', 'combo', 'manual']
export const shiftNames = ['준비', '점검', '회수', '휴식'] as const
export const shiftSeconds = 240
export function shiftAt(seconds: number) {
  return Math.floor(seconds / shiftSeconds) % shiftNames.length
}

const regions: Region[] = ['S', 'R', 'O']
const companions: Companion[] = ['danbi', 'daon']
const members: Member[] = ['astra', ...companions]
const cooldown: Record<Member, number> = { astra:12, danbi:10, daon:10 }
const allTasks: Record<Companion, number> = { danbi:0b11, daon:0b111 }
const period = 240
const capacity = 60
export const upgradeCost: Materials = [3, 2, 1]
export const payload: Record<Region, Materials> = { S:[3, 1, 3], R:[5, 2, 1], O:[2, 3, 2] }
// Indices are saved as bits. Keep job order stable across releases.
export const grants: Materials[] = [[2, 1, 1], [2, 1, 2], [3, 2, 0], [1, 2, 2], [2, 0, 3], [1, 2, 1]]

// One of each kind per deck. The kind is also its persistent instance ID.
export const modules: Record<ModuleKind, { label: string, size: number, cost: Materials, kw: number }> = {
  solar: { label: '집광기', size: 2, cost: [4, 2, 0], kw: 6 },
  bench: { label: '공작대', size: 2, cost: [4, 2, 2], kw: -3 },
  tower: { label: '측량탑', size: 1, cost: [2, 2, 1], kw: -2 },
  garden: { label: '재배실', size: 2, cost: [3, 1, 3], kw: -2 },
  cabin: { label: '승무원실', size: 2, cost: [4, 2, 3], kw: -3 },
  launch: { label: '활공 사출대', size: 2, cost: [4, 3, 2], kw: -4 },
  lamp1: { label: '표지등 1', size: 1, cost: [1, 0, 1], kw: 0 },
  lamp2: { label: '표지등 2', size: 1, cost: [1, 0, 1], kw: 0 },
  lamp3: { label: '표지등 3', size: 1, cost: [1, 0, 1], kw: 0 },
}

export interface Placement {
  kind: ModuleKind
  col: number
  row: number
  turn: number
}

export interface Building extends Placement {
  on: boolean
}

interface Cache {
  found: boolean
  count: number // Completely collected bundles. A partial bundle remains in place.
  remaining: Materials
  wait: number
}

interface Crew {
  invited: boolean
  tasks: number
  joined: boolean
  tuned: boolean
}

interface Workshop {
  accepted: boolean
  deck: boolean
  supply: boolean
  blueprint: boolean
  b01: boolean
  pinned: boolean
  record: boolean
  b02: boolean
  buildings: Building[]
  stock: Materials
}

export interface Base extends Workshop {
  frontier: Frontier
  grants: number
  decoded: boolean
  upgraded: boolean
  b03: boolean
  b04: boolean
  growth: number
  meal: boolean
  combo: boolean
  caches: Record<Region, Cache>
  crew: Record<Companion, Crew>
  member: Member
  cooldowns: Record<Member, number>
  swapWait: number
}

export type BaseAction =
  | { type: 'accept' | 'deck' | 'supply' | 'blueprint' | 'pin' | 'record' | 'submit' }
  | ({ type: 'build' | 'move' } & Placement)
  | { type: 'remove', kind: ModuleKind }
  | { type: 'toggle', kind: ModuleKind, off?: ModuleKind[] }
  | { type: 'loot', region: Region }
  | { type: 'grant', index: number }
  | { type: 'decode' | 'upgrade' | 'harvest' | 'combo' | 'skill' }
  | { type: 'eat', charge: number }
  | { type: 'invite' | 'tune', member: Companion }
  | { type: 'task', member: Companion, index: number }
  | { type: 'switch', member: Member }
  | { type: 'repair', method: RepairMethod }
  | { type: 'calibrate' | 'unload' }
  | { type: 'freight', region: Region }
  | { type: 'incident', shift: number }

function emptyFrontier(): Frontier {
  return { resolved:'none', upgraded:false, cargo:'none', stage:0, events:0 }
}

function cache(region: Region): Cache {
  return { found:false, count:0, remaining:[...payload[region]], wait:0 }
}

export function emptyBase(): Base {
  return {
    frontier: emptyFrontier(), grants: 0,
    accepted: false, deck: false, supply: false, blueprint: false,
    b01: false, pinned: false, record: false, b02: false,
    buildings: [], stock: [0, 0, 0],
    decoded: false, upgraded: false, b03: false, b04: false,
    growth: 0, meal: false, combo: false,
    caches: { S:cache('S'), R:cache('R'), O:cache('O') },
    crew: {
      danbi: { invited:false, tasks:0, joined:false, tuned:false },
      daon: { invited:false, tasks:0, joined:false, tuned:false },
    },
    member: 'astra', cooldowns: { astra:0, danbi:0, daon:0 }, swapWait: 0,
  }
}

// Timers update in place. Copy their containers when taking a transaction snapshot.
function copyCache(c: Cache): Cache {
  return { ...c, remaining:[...c.remaining] }
}

export function copyBase(base: Base): Base {
  const { caches, crew } = base
  return {
    ...base, buildings:base.buildings.map(b => ({ ...b })), stock:[...base.stock],
    frontier:{...base.frontier}, grants:base.grants ?? 0,
    caches:{ S:copyCache(caches.S), R:copyCache(caches.R), O:copyCache(caches.O) },
    crew:{ danbi:{...crew.danbi}, daon:{...crew.daon} },
    cooldowns:{...base.cooldowns},
  }
}

// Validate normal supplies before adding awards so an overfilled crate ledger
// cannot be hidden by the warehouse cap.
function supplied(base: Base): Materials {
  const total: Materials = base.accepted ? [8, 4, 2] : [0, 0, 0]
  if (base.supply) {
    total[0] += 2
    total[1] += 2
    total[2] += 1
  }
  for (const region of regions) {
    const c = base.caches[region]
    const bundles = c.count + (c.wait === 0 ? 1 : 0)
    for (let i = 0; i < 3; i++) total[i] += bundles * payload[region][i] - c.remaining[i]
  }
  return total
}

// Installed material still occupies capacity. Keep excess awards in reserve,
// derived from the same bits so a full warehouse never invalidates a quest.
function owned(base: Base, total = supplied(base), reserve = false): Materials {
  for (let index = 0; index < grants.length; index++) {
    if (!(base.grants & (1 << index))) continue
    for (let i = 0; i < 3; i++) total[i] += grants[index][i]
  }
  for (let i = 0; i < 3; i++) total[i] = reserve ? Math.max(0, total[i] - capacity) : Math.min(capacity, total[i])
  return total
}

export function grantReserve(base: Base): Materials {
  return owned(base, supplied(base), true)
}

function deductInstalled(base: Base, stock: Materials) {
  for (const b of base.buildings) {
    const cost = modules[b.kind].cost
    for (let i = 0; i < 3; i++) stock[i] -= cost[i]
  }
  if (base.upgraded) for (let i = 0; i < 3; i++) stock[i] -= upgradeCost[i]
  return stock
}

export function refund(base: Base, kind: ModuleKind): Materials {
  const cost: Materials = [...modules[kind].cost]
  if (kind === 'solar' && base.upgraded) for (let i = 0; i < 3; i++) cost[i] += upgradeCost[i]
  return cost
}

export function availableLoot(base: Base, region: Region): Materials {
  if (!base.b01 || base.caches[region].wait > 0) return [0, 0, 0]
  const total = owned(base)
  const remaining = base.caches[region].remaining
  for (let i = 0; i < 3; i++) total[i] = Math.min(capacity - total[i], remaining[i])
  return total
}

export function power(base: Base) {
  let supply = 0, used = 0
  for (const building of base.buildings) {
    if (!building.on) continue
    const kw = modules[building.kind].kw
    if (kw > 0) supply += kw + (base.upgraded ? 4 : 0)
    else used -= kw
  }
  return { supply, used }
}

export function active(base: Base, kind: ModuleKind): boolean {
  for (const b of base.buildings) if (b.kind === kind) return b.on
  return false
}

function workshopReady(base: Base): boolean {
  return base.supply && active(base, 'solar') && active(base, 'bench') && active(base, 'tower')
}

export function skillDuration(base: Base, member: Member) {
  if (member === 'astra') return 8
  return (member === 'danbi' ? 6 : 4) + (base.crew[member].tuned ? 2 : 0)
}

function remainingTime(seconds: number, dt: number) {
  return seconds - dt < 1e-8 ? 0 : seconds - dt
}

// Only foreground simulation time advances crops and supply. No per-frame
// snapshots, wall-clock catch-up or accumulation of multiple bundles.
export function tickBase(base: Base, dt: number): boolean {
  if (!base.b01 || !Number.isFinite(dt) || dt <= 0) return false
  let ready = false
  for (const region of regions) {
    const c = base.caches[region]
    if (c.wait <= 0) continue
    c.wait = remainingTime(c.wait, dt)
    if (c.wait === 0) {
      for (let i = 0; i < 3; i++) c.remaining[i] = payload[region][i]
      ready = true
    }
  }
  if (!base.b02) return ready
  if (base.growth < period && active(base, 'garden')) {
    base.growth = period - remainingTime(period - base.growth, dt)
    if (base.growth === period) ready = true
  }
  base.swapWait = remainingTime(base.swapWait, dt)
  for (const m of members) base.cooldowns[m] = remainingTime(base.cooldowns[m], dt)
  return ready
}

// Coordinates refer to the north-west cell. The third row is always clear.
function placementError(base: Base, { kind, row, col, turn }: Placement): string {
  const size = modules[kind].size
  if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0 || col + size > 6 || row + size > 5)
    return '설비 전체가 데크 안에 들어오도록 옮기세요.'
  if (row <= 2 && row + size > 2) return '3행은 중앙 통로입니다. 위나 아래로 옮기세요.'
  for (const other of base.buildings) {
    if (other.kind === kind) continue // Free the original footprint while moving.
    const def = modules[other.kind]
    if (col < other.col + def.size && other.col < col + size &&
        row < other.row + def.size && other.row < row + size)
      return def.label + ' 위치와 겹칩니다. 빈 칸으로 옮기세요.'
  }
  if (!Number.isInteger(turn) || turn < 0 || turn > 3) return '설비의 회전 방향을 확인하세요.'
  if (modules[kind].kw === 0) return ''
  if (row + size !== 2 && row !== 3) return '중앙 통로와 맞닿도록 2행이나 4행으로 옮기세요.'
  if (turn !== (row < 2 ? 0 : 2))
    return '접속면이 ' + (row < 2 ? '남쪽 ↓' : '북쪽 ↑') + ' 중앙 통로를 향하도록 회전하세요.'
  return ''
}

function missingStock(base: Base, cost: Materials): string {
  for (let i = 0; i < 3; i++) {
    const missing = cost[i] - base.stock[i]
    if (missing > 0) {
      const source = base.supply ? ['R 격납구', 'O 관측구', 'S 능선'][i] : '서쪽 보급 지점'
      return ['합금재', '회로', '섬유'][i] + ' ' + missing + '개 부족 · ' + source + '에서 회수하세요.'
    }
  }
  return ''
}

function toggleError(base: Base, target: Building, off: ModuleKind[] = []): string {
  const kw = modules[target.kind].kw
  if (target.on || kw >= 0) return off.length ? '소비 설비를 켤 때만 부하를 전환할 수 있습니다.' : ''
  const { supply, used } = power(base)
  let missing = used - kw - supply
  for (let i = 0; i < off.length; i++) {
    const kind = off[i]
    if (off.indexOf(kind) !== i || !active(base, kind) || modules[kind].kw >= 0)
      return '가동 중인 소비 설비만 한 번씩 선택하세요.'
    missing += modules[kind].kw
  }
  if (missing <= 0) return ''
  return missing + 'kW 부족 · ' + (supply ? '끄려는 설비를 선택하세요.' : '집광기를 가동하세요.')
}

function needsB02(kind: ModuleKind) {
  return kind !== 'solar' && kind !== 'bench' && kind !== 'tower'
}

export function baseError(base: Base, action: BaseAction): string {
  if (action.type === 'accept') return base.accepted ? '이미 수락한 의뢰입니다.' : ''
  if (!base.accepted) return '가람의 건설 의뢰를 먼저 수락하세요.'
  if (action.type === 'grant') {
    if (!Number.isInteger(action.index) || action.index < 0 || action.index >= grants.length)
      return '현장 의뢰 번호를 확인하세요.'
    return base.grants & (1 << action.index) ? '이미 받은 현장 의뢰 보상입니다.' : ''
  }
  const f = base.frontier
  if (action.type === 'repair') {
    if (f.resolved !== 'none') return '이미 정비 기록을 확보했습니다.'
    if (!repairMethods.includes(action.method)) return '드론 정지 방식을 확인하세요.'
    if (action.method === 'combo' && !(base.crew.danbi.joined && base.crew.daon.joined))
      return '단비와 다온을 모두 영입하세요.'
    return ''
  }
  if (action.type === 'supply') return base.supply ? '서쪽 보급품은 이미 회수했습니다.' : ''
  if (action.type === 'deck') return base.deck ? '이미 전개한 데크입니다.' : ''
  if (!base.deck) return '서쪽 단말에서 데크를 먼저 펼치세요.'
  switch (action.type) {
    case 'calibrate':
      if (f.upgraded) return '도구 조정을 이미 완료했습니다.'
      if (f.resolved === 'none') return '폐정비장에서 드론을 정지해 도구 부품을 확보하세요.'
      return active(base, 'bench') ? '' : '공작대를 가동해 도구를 조정하세요.'
    case 'freight': {
      if (!base.b01) return '중앙 정비 데크의 전력을 먼저 복구하세요.'
      if (f.resolved === 'none') return '폐정비장에서 정비 기록을 먼저 확보하세요.'
      if (f.cargo !== 'none') return '운송 중인 화물을 남쪽 언덕에 먼저 전달하세요.'
      const region = freightRoute[f.stage]
      if (!region) return '남쪽 언덕에 필요한 화물을 모두 전달했습니다.'
      return action.region === region ? '' : region + ' 권역에서 다음 화물을 인수하세요.'
    }
    case 'unload':
      return f.cargo === 'none' ? '전달할 화물이 없습니다.' : ''
    case 'incident':
      if (f.stage < 2) return '남쪽 언덕에 물류 창고를 먼저 설치하세요.'
      if (!Number.isInteger(action.shift) || action.shift < 0 || action.shift >= shiftNames.length)
        return '교대 번호를 확인하세요.'
      return f.events & (1 << action.shift) ? '이미 해결한 교대 사건입니다.' : ''
    case 'blueprint':
      if (base.blueprint) return '이미 복원한 도면입니다.'
      return active(base, 'bench') ? '' : '공작대를 가동해 도면을 복원하세요.'
    case 'pin':
      if (base.pinned) return '이미 고정한 신호입니다.'
      if (!base.b01) return '세 설비를 동시에 가동하세요.'
      return active(base, 'tower') ? '' : '측량탑을 가동해 신호를 고정하세요.'
    case 'record':
      if (base.record) return '이미 고도 기록과 자재를 회수했습니다.'
      return base.b01 ? '' : '세 설비를 동시에 가동하세요.'
    case 'loot': {
      if (!base.b01) return '세 설비를 동시에 가동하세요.'
      if (!regions.includes(action.region)) return '회수 지점을 확인하세요.'
      const c = base.caches[action.region]
      if (c.wait > 0) return '다음 보급까지 ' + Math.ceil(c.wait) + '초 남았습니다.'
      if (c.found && !availableLoot(base, action.region).some(Boolean)) return '회수할 자재의 창고 한도에 도달했습니다.'
      return ''
    }
    case 'submit':
      if (base.b02) return '이미 제출한 기록입니다.'
      if (!base.pinned) return '측량탑에서 능선 신호를 고정하세요.'
      if (!base.record) return '태양광 능선에서 고도 기록을 회수하세요.'
      return active(base, 'bench') ? '' : '공작대를 가동해 기록을 제출하세요.'
  }
  if (action.type === 'switch' && !members.includes(action.member)) return '등록된 인물을 선택하세요.'
  if ((action.type === 'invite' || action.type === 'task' || action.type === 'tune') && !companions.includes(action.member))
    return '등록된 동료를 선택하세요.'
  if (!('kind' in action) && !base.b02) return '먼저 B02 「'+constructionJobs.B02+'」을 마치세요.'
  switch (action.type) {
    case 'decode':
      if (base.decoded) return '증설 도면을 이미 해독했습니다.'
      if (!base.caches.R.found || !base.caches.O.found) return 'R·O 회수함의 기록을 모두 확보하세요.'
      return active(base, 'bench') ? '' : '공작대를 가동해 증설 도면을 해독하세요.'
    case 'upgrade':
      if (!base.decoded) return '공작대에서 집광기 증설 도면을 먼저 해독하세요.'
      if (base.upgraded) return '집광기가 이미 증설되었습니다.'
      if (!base.buildings.some(b => b.kind === 'solar')) return '집광기를 설치하세요.'
      return missingStock(base, upgradeCost)
    case 'harvest':
      if (base.meal) return '휴대식은 한 개만 소지할 수 있습니다.'
      if (!active(base, 'garden')) return '재배실을 가동하세요.'
      return base.growth < period ? '수확까지 ' + Math.ceil(period - base.growth) + '초 남았습니다.' : ''
    case 'eat':
      if (!base.meal) return '재배실에서 휴대식을 수령하세요.'
      return Number.isFinite(action.charge) && action.charge >= 0 && action.charge < 100 ? '' : '추진력이 가득 찼습니다.'
    case 'invite':
      if (base.crew[action.member].invited) return '이미 수락한 개인 의뢰입니다.'
      if (!active(base, 'cabin')) return '승무원실을 가동하세요.'
      return action.member === 'danbi' && !base.caches.R.found ? '정비 격납구에서 회수 기록을 확보하세요.' : ''
    case 'task': {
      const person = base.crew[action.member]
      if (!person.invited) return '승무원실에서 개인 의뢰를 먼저 수락하세요.'
      if (!Number.isInteger(action.index) || action.index < 0 || action.index >= (action.member === 'danbi' ? 2 : 3))
        return '의뢰 대상이 아닙니다.'
      return person.tasks & (1 << action.index) ? '이미 조치한 지점입니다.' : ''
    }
    case 'switch':
      if (action.member === base.member) return '이미 조작 중인 인물입니다.'
      if (action.member !== 'astra' && !base.crew[action.member].joined) return '개인 의뢰를 완료해 동료를 영입하세요.'
      return base.swapWait > 0 ? '잠시 후 교체할 수 있습니다.' : ''
    case 'skill':
      return base.cooldowns[base.member] > 0 ? '기술 재사용까지 ' + Math.ceil(base.cooldowns[base.member]) + '초 남았습니다.' : ''
    case 'combo':
      if (base.combo) return '첫 연계가 이미 기록되었습니다.'
      return base.crew.danbi.joined && base.crew.daon.joined ? '' : '단비와 다온을 모두 영입하세요.'
    case 'tune':
      if (!base.combo) return '단비와 다온의 첫 연계를 성공시키세요.'
      if (base.crew[action.member].tuned) return '이미 조정한 도구입니다.'
      return active(base, 'bench') ? '' : '공작대를 가동해 도구를 조정하세요.'
  }
  if (!('kind' in action) || !Object.hasOwn(modules, action.kind)) return '지원하지 않는 설비입니다.'
  const existing = base.buildings.find(b => b.kind === action.kind)
  if (action.type === 'build') {
    if (action.kind === 'tower' && !base.blueprint) return '공작대에서 측량탑 도면을 복원하세요.'
    if (needsB02(action.kind) && !base.b02) return '먼저 B02 「'+constructionJobs.B02+'」을 마치세요.'
    if (existing) return '이미 설치한 설비입니다. 이전을 선택하세요.'
    return placementError(base, action) || missingStock(base, modules[action.kind].cost)
  }
  if (!existing) return '설비를 먼저 설치하세요.'
  switch (action.type) {
    case 'move': return placementError(base, action)
    case 'toggle': return toggleError(base, existing, action.off)
    case 'remove': return ''
    default: return '지원하지 않는 작업입니다.'
  }
}

function collect(base: Base, region: Region) {
  const loot = availableLoot(base, region)
  const c = base.caches[region]
  c.found = true
  if (region === 'S') base.record = true
  for (let i = 0; i < 3; i++) c.remaining[i] -= loot[i]
  if (!c.remaining.some(Boolean)) {
    c.count++
    c.wait = period
  }
}

// Every action produces a separate snapshot. Only commit after the database
// transaction succeeds, or immediately for a temporary session.
export function applyBase(base: Base, action: BaseAction): Base {
  const error = baseError(base, action)
  if (error) throw new Error(error)
  const next = copyBase(base)
  switch (action.type) {
    case 'accept': next.accepted = true; break
    case 'grant': next.grants |= 1 << action.index; break
    case 'repair': next.frontier.resolved = action.method; break
    case 'calibrate': next.frontier.upgraded = true; break
    case 'freight': next.frontier.cargo = action.region; break
    case 'unload': next.frontier.cargo = 'none'; next.frontier.stage++; break
    case 'incident': next.frontier.events |= 1 << action.shift; break
    case 'deck': next.deck = true; break
    case 'supply': next.supply = true; break
    case 'blueprint': next.blueprint = true; break
    case 'pin': next.pinned = true; break
    case 'record': collect(next, 'S'); break
    case 'loot': collect(next, action.region); break
    case 'submit': next.b02 = true; break
    case 'decode': next.decoded = true; break
    case 'upgrade': next.upgraded = next.b03 = true; break
    case 'harvest': next.growth = 0; next.meal = true; break
    case 'eat': next.meal = false; break
    case 'invite': next.crew[action.member].invited = true; break
    case 'task': {
      const person = next.crew[action.member]
      person.tasks |= 1 << action.index
      if (person.tasks === allTasks[action.member]) person.joined = next.b04 = true
      break
    }
    case 'switch': next.member = action.member; next.swapWait = .5; break
    case 'skill': next.cooldowns[base.member] = cooldown[base.member]; break
    case 'combo': next.combo = true; break
    case 'tune': next.crew[action.member].tuned = true; break
    case 'build': {
      const { kind, col, row, turn } = action
      next.buildings.push({ kind, col, row, turn, on: modules[kind].kw >= 0 })
      break
    }
    case 'move': {
      const { kind, col, row, turn } = action
      Object.assign(next.buildings.find(b => b.kind === kind)!, { col, row, turn })
      break
    }
    case 'remove':
    case 'toggle':
      if (action.type === 'remove') {
        next.buildings.splice(next.buildings.findIndex(b => b.kind === action.kind), 1)
        if (action.kind === 'solar') next.upgraded = false
      } else {
        for (const b of next.buildings) {
          if (b.kind === action.kind) b.on = !b.on
          else if (action.off?.includes(b.kind)) b.on = false
        }
      }
      if (!active(next, 'solar')) for (const b of next.buildings) if (modules[b.kind].kw < 0) b.on = false
      break
  }
  next.stock = deductInstalled(next, owned(next))
  if (workshopReady(next)) next.b01 = true
  return next
}

function validTime(value: number, max: number) {
  return Number.isFinite(value) && value >= 0 && value <= max
}

function validCrew(base: Base): boolean {
  if (!base.crew || !base.cooldowns || !members.includes(base.member) || !validTime(base.swapWait, .5)) return false
  for (const m of members) {
    if (!validTime(base.cooldowns[m], cooldown[m]) || (!base.b02 && base.cooldowns[m])) return false
  }
  for (const m of companions) {
    const c = base.crew[m]
    if (!c || typeof c.invited !== 'boolean' || typeof c.joined !== 'boolean' || typeof c.tuned !== 'boolean') return false
    if (c.invited && (!base.b02 || (m === 'danbi' && !base.caches.R.found))) return false
    if (!Number.isInteger(c.tasks) || c.tasks < 0 || c.tasks > allTasks[m] || (c.tasks && !c.invited)) return false
    if (c.joined !== (c.tasks === allTasks[m])) return false
    if (!c.joined && (base.member === m || base.cooldowns[m] || base.combo)) return false
    if (c.tuned && !base.combo) return false
  }
  if (!base.b04 && base.swapWait) return false
  return base.b04 === (base.crew.danbi.joined || base.crew.daon.joined)
}

function validCache(c: Cache, region: Region, unlocked: boolean): boolean {
  if (!c || typeof c.found !== 'boolean' || (c.found && !unlocked)) return false
  if (!Number.isInteger(c.count) || c.count < 0 || c.count > capacity || !validTime(c.wait, period)) return false
  if (!Array.isArray(c.remaining) || c.remaining.length !== 3) return false
  if (c.wait > 0 && !c.count) return false
  if (!c.found && c.count !== 0) return false
  for (let i = 0; i < 3; i++) {
    const n = c.remaining[i]
    if (!Number.isInteger(n) || n < 0 || n > payload[region][i]) return false
    if (!c.found && n !== payload[region][i]) return false
  }
  return c.remaining.some(Boolean) === (c.wait === 0)
}

function validBuildings(base: Base): boolean {
  const { buildings } = base
  if (!Array.isArray(buildings) || buildings.length > (base.deck ? 9 : 0)) return false
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i]
    if (!b || typeof b.kind !== 'string' || !Object.hasOwn(modules, b.kind) || typeof b.on !== 'boolean') return false
    if (b.kind === 'tower' && !base.blueprint) return false
    if (needsB02(b.kind) && !base.b02) return false
    for (let j = 0; j < i; j++) if (buildings[j].kind === b.kind) return false
  }
  for (const building of buildings) if (placementError(base, building)) return false
  if (base.upgraded && (!base.b03 || !buildings.some(b => b.kind === 'solar'))) return false
  if (!base.b01 && workshopReady(base)) return false
  const { supply, used } = power(base)
  return used <= supply
}

function validFrontier(base: Base): boolean {
  const f = base.frontier
  if (!f || typeof f.upgraded !== 'boolean') return false
  if (f.resolved !== 'none' && (!base.accepted || !repairMethods.includes(f.resolved))) return false
  if (f.resolved === 'combo' && !(base.crew.danbi.joined && base.crew.daon.joined)) return false
  if (f.upgraded && (!base.deck || f.resolved === 'none')) return false
  if (!Number.isInteger(f.stage) || f.stage < 0 || f.stage > freightRoute.length) return false
  if ((f.stage || f.cargo !== 'none') && (!base.b01 || f.resolved === 'none')) return false
  if (f.cargo !== 'none' && (f.stage === freightRoute.length || f.cargo !== freightRoute[f.stage])) return false
  if (!Number.isInteger(f.events) || f.events < 0 || f.events >= (1 << shiftNames.length)) return false
  return f.events === 0 || f.stage >= 2
}

const flags = ['accepted', 'deck', 'supply', 'blueprint', 'b01', 'pinned', 'record', 'b02',
  'decoded', 'upgraded', 'b03', 'b04', 'meal', 'combo'] as const

export function isBase(value: unknown): value is Base {
  if (!value || typeof value !== 'object') return false
  const base = value as Base
  for (const field of flags) if (typeof base[field] !== 'boolean') return false
  // Existing schema 4 snapshots have no grants field. Preserve the old slot.
  if ('grants' in base && (!Number.isInteger(base.grants) || base.grants < 0 || base.grants >= (1 << grants.length))) return false
  if ((base.deck || base.supply || base.grants) && !base.accepted) return false
  if (base.blueprint && !base.deck) return false
  if (base.b01 && !(base.blueprint && base.supply)) return false
  if (base.pinned && !base.b01) return false
  if (base.b02 && !(base.record && base.pinned)) return false
  if (!base.caches) return false
  for (const region of regions) if (!validCache(base.caches[region], region, base.b01)) return false
  if (base.record !== base.caches.S.found) return false
  if (base.decoded && !(base.b02 && base.caches.R.found && base.caches.O.found)) return false
  if (base.b03 && !base.decoded) return false
  if (!validTime(base.growth, period) || (!base.b02 && (base.meal || base.growth))) return false
  if (!validCrew(base) || !validBuildings(base) || !validFrontier(base)) return false
  if (!Array.isArray(base.stock) || base.stock.length !== 3) return false
  const total = supplied(base)
  if (total.some(n => n > capacity)) return false
  const expected = deductInstalled(base, owned(base, total))
  for (let i = 0; i < 3; i++) if (base.stock[i] !== expected[i] || base.stock[i] < 0) return false
  return true
}

// A completed P0 cache contributes its original payout and starts its first
// replenishment timer. Preserve the old record for the previous-slot backup.
export function migrateWorkshop(value: unknown): Base | undefined {
  if (!value || typeof value !== 'object') return
  const { accepted, deck, supply, blueprint, b01, pinned, record, b02, buildings, stock } = value as Workshop
  const base = { ...emptyBase(), accepted, deck, supply, blueprint, b01, pinned, record, b02, buildings, stock }
  if (record) base.caches.S = { found:true, count:1, remaining:[0, 0, 0], wait:period }
  if (!isBase(base) || buildings.some(b => needsB02(b.kind))) return
  return base
}

// Only schema 3 may omit frontier. A broken schema 4 record must fall back
// to its backup instead of silently resetting rewards and deliveries.
export function migrateExpedition(value: unknown): Base | undefined {
  if (!value || typeof value !== 'object' || 'frontier' in value) return
  const base = { grants:0, ...value, frontier:emptyFrontier() }
  if (isBase(base)) return base
}
