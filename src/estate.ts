import type { Base } from './base'

export type Theme = 'grove' | 'orbit'
export type Piece = {
  kind: 'floor' | 'wall' | 'window' | 'door' | 'roof' | 'bed' | 'desk' | 'planter' | 'lamp' | 'sofa'
  x: number
  z: number
  turn: number
}
export type Plot = { theme: Theme, pieces: Piece[] }

export const plotPrice = 500
export const buildBudget = 1000
export const catalogue: Record<Piece['kind'], { name: string, cost: number }> = {
  floor: { name:'바닥', cost:5 },
  wall: { name:'벽', cost:8 },
  window: { name:'창벽', cost:12 },
  door: { name:'출입문', cost:12 },
  roof: { name:'지붕', cost:5 },
  bed: { name:'침대', cost:20 },
  desk: { name:'책상', cost:15 },
  planter: { name:'화분', cost:8 },
  lamp: { name:'조명', cost:5 },
  sofa: { name:'소파', cost:18 },
}

// Derive both ledgers from permanent milestones and existing structures.
// Demolition automatically restores the entire cost, even after reloading.
export function earned(base: Base): number {
  let credits = (base.b01 ? 500 : 0) + 200 * (Number(base.b02) + Number(base.b03) + Number(base.b04))
  for (let jobs = base.grants; jobs; jobs &= jobs - 1) credits += 100
  return credits
}

export function spent(pieces: readonly Piece[]): number {
  let total = 0
  for (const p of pieces) total += catalogue[p.kind].cost
  return total
}

const side = 10
const cells = side * side
const edges = side * (side + 1)
const slotCount = 3 * cells + 2 * edges
const maxPieces = Math.floor(buildBudget / Math.min(...Object.values(catalogue).map(item => item.cost)))

function cell(p: Piece) {
  return p.z * side + p.x
}

// Each floor, roof and furnishing has its own slot. Name a shared edge
// by its northern or western endpoint, regardless of which tile owns it.
function slot(p: Piece) {
  switch (p.kind) {
    case 'floor': return cell(p)
    case 'roof': return cells + cell(p)
    case 'wall': case 'window': case 'door':
      if (p.turn === 0 || p.turn === 2) return 3 * cells + cell(p) + (p.turn === 2 ? side : 0)
      return 3 * cells + edges + p.x * side + p.z + (p.turn === 1 ? side : 0)
    default: return 2 * cells + cell(p)
  }
}

function validPiece(p: Piece): boolean {
  return !!p && typeof p === 'object' && !Array.isArray(p)
    && typeof p.kind === 'string' && Object.hasOwn(catalogue, p.kind)
    && Number.isInteger(p.x) && p.x >= 0 && p.x < side
    && Number.isInteger(p.z) && p.z >= 0 && p.z < side
    && Number.isInteger(p.turn) && p.turn >= 0 && p.turn < 4
}

export function removalError(pieces: readonly Piece[], index: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= pieces.length) return '철거할 부품을 선택하세요.'
  const target = pieces[index]
  if (target.kind === 'floor') {
    for (const p of pieces) {
      if (p !== target && cell(p) === cell(target)) return '이 바닥에 설치한 ' + catalogue[p.kind].name + '부터 옮기거나 철거하세요.'
    }
  }
  return ''
}

// Placement and move previews run on pointer movement. Check the existing
// pieces in place so a preview never needs to allocate or copy a plot.
export function conflict(pieces: readonly Piece[], p: Piece, ignoreIndex = -1): string {
  if (!validPiece(p)) return '부지 안에서 위치와 방향을 선택하세요.'
  if (ignoreIndex !== -1) {
    const old = pieces[ignoreIndex]
    if (!Number.isInteger(ignoreIndex) || !old || old.kind !== p.kind) return '옮길 부품을 다시 선택하세요.'
    if (old.kind === 'floor' && cell(old) !== cell(p)) {
      const error = removalError(pieces, ignoreIndex)
      if (error) return error
    }
  }
  const destination = slot(p)
  let hasFloor = p.kind === 'floor'
  let cost = catalogue[p.kind].cost
  for (let i = 0; i < pieces.length; i++) {
    if (i === ignoreIndex) continue
    const other = pieces[i]
    if (slot(other) === destination) {
      if (destination >= 3 * cells) return '이 모서리에는 이미 벽이나 문이 있습니다.'
      if (destination >= 2 * cells) return '한 칸에 가구 하나만 놓을 수 있습니다.'
      return '이 칸에는 이미 ' + catalogue[p.kind].name + '이 있습니다.'
    }
    if (other.kind === 'floor' && cell(other) === cell(p)) hasFloor = true
    cost += catalogue[other.kind].cost
  }
  if (!hasFloor) return '먼저 이 칸에 바닥을 놓으세요.'
  if (cost > buildBudget) return '건축 자재가 ' + (cost - buildBudget) + '점 부족합니다.'
  return ''
}

export function isPlot(value: unknown, base: Base): value is Plot {
  if (base.b01 !== true || !value || typeof value !== 'object' || Array.isArray(value)) return false
  const { theme, pieces } = value as Plot
  if (theme !== 'grove' && theme !== 'orbit') return false
  if (!Array.isArray(pieces) || pieces.length > maxPieces) return false
  if (!pieces.length) return true
  // One bounded 520-byte index handles every layout, including saves where
  // a piece comes before its floor. Reject over-budget data before loading 3D.
  const occupied = new Uint8Array(slotCount)
  let cost = 0
  for (const p of pieces) {
    if (!validPiece(p)) return false
    const target = slot(p)
    if (occupied[target]) return false
    occupied[target] = 1
    cost += catalogue[p.kind].cost
    if (cost > buildBudget) return false
  }
  for (const p of pieces) if (!occupied[cell(p)]) return false
  return true
}
