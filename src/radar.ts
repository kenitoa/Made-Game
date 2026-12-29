import { landmarks, lots } from './colony'
import type { Progress } from './save'
import { modules } from './base'
import { windPath } from './baseWorld'
import { extent as worldExtent } from './landscape'

type TerrainSampler = (x: number, z: number) => number
type Target = { x: number, z: number }

const displaySize = 280
const center = displaySize / 2
const viewRadius = 58
const pixelsPerMeter = center / viewRadius
const terrainSize = 288
const samplePitch = 2 * worldExtent / terrainSize
const contourSpacing = 1.45
const drawInterval = 1000 / 15
const markers = landmarks.filter(({ kind }) => kind === 'facility' || kind === 'npc')

function paintTerrain(terrain: HTMLCanvasElement, height: TerrainSampler, trail: TerrainSampler) {
  terrain.width = terrainSize
  terrain.height = terrainSize
  const context = terrain.getContext('2d', { alpha: false })
  if (!context) return

  const image = context.createImageData(terrainSize, terrainSize)
  const rowSize = terrainSize + 1
  let near = new Float32Array(rowSize)
  let far = new Float32Array(rowSize)
  const sampleRow = (row: Float32Array, z: number) => {
    for (let column = 0; column < rowSize; column++) {
      row[column] = height((column + .5) * samplePitch - worldExtent, z)
    }
  }

  sampleRow(near, .5 * samplePitch - worldExtent)
  for (let row = 0, pixel = 0; row < terrainSize; row++) {
    const z = (row + .5) * samplePitch - worldExtent
    sampleRow(far, z + samplePitch)
    for (let column = 0; column < terrainSize; column++, pixel += 4) {
      const x = (column + .5) * samplePitch - worldExtent
      const elevation = near[column]
      const slope = Math.max(Math.abs(near[column + 1] - elevation), Math.abs(far[column] - elevation))
      const noise = ((Math.imul(column, 374761393) ^ Math.imul(row, 668265263)) >>> 27) * .18
      const brightness = Math.min(Math.max(elevation, 0), 22)
      let red = 7 + brightness * .55 + noise
      let green = 29 + brightness * 1.4 + noise
      let blue = 42 + brightness * 1.56 + noise

      if (elevation < 0) {
        const shore = Math.max(0, 1 + elevation / Math.max(.2, slope))
        red = 14 + shore * 31 + noise
        green = 44 + shore * 60 + noise
        blue = 69 + shore * 69 + noise
      } else if (slope > .018) {
        const level = Math.round(elevation / contourSpacing)
        const distance = Math.abs(elevation - level * contourSpacing)
        const width = .13 + Math.min(slope * .66, .54)
        const line = Math.max(0, 1 - distance / width) * (level % 4 === 0 ? .81 : .59)
        red += (95 - red) * line
        green += (172 - green) * line
        blue += (185 - blue) * line
      }

      const pathDistance = trail(x, z)
      if (pathDistance < 2.22) {
        const opacity = Math.min(1, (2.22 - pathDistance) / .84)
        red += (225 - red) * opacity
        green += (222 - green) * opacity
        blue += (189 - blue) * opacity
      }
      image.data[pixel] = red
      image.data[pixel + 1] = green
      image.data[pixel + 2] = blue
      image.data[pixel + 3] = 255
    }
    const next = near
    near = far
    far = next
  }
  context.putImageData(image, 0, 0)
  // Fixed housing footprints are painted only once. Navigation targets
  // and original facility symbols stay above them when the map scrolls.
  context.fillStyle='#35596b'
  context.strokeStyle='#799eaa'
  for(const {x,z,radius} of lots){
    const r=.76*radius/samplePitch
    const px=(x+worldExtent)/samplePitch-r,pz=(z+worldExtent)/samplePitch-r
    context.fillRect(px,pz,r*2,r*2)
    context.strokeRect(px,pz,r*2,r*2)
  }
}

export function createRadar(canvas: HTMLCanvasElement, height: TerrainSampler, trail: TerrainSampler, state: Progress) {
  canvas.width = displaySize
  canvas.height = displaySize
  const context = canvas.getContext('2d', { alpha: false })
  let lastDraw = -Infinity
  let lastX = NaN
  let lastZ = NaN
  let lastYaw = NaN
  let lastGoalX: number | undefined
  let lastGoalZ: number | undefined
  let lastBase: Progress['base']
  const terrain = canvas.ownerDocument.createElement('canvas')

  if (context) paintTerrain(terrain, height, trail)

  return (x: number, z: number, yaw: number, goal?: Target) => {
    if (!context) return
    const now = performance.now()
    const goalChanged = goal?.x !== lastGoalX || goal?.z !== lastGoalZ || lastBase !== state.base
    const still = Math.abs(x - lastX) < .06 && Math.abs(z - lastZ) < .06 && Math.abs(yaw - lastYaw) < .006
    if (!goalChanged && (still || now - lastDraw < drawInterval)) return

    lastDraw = now
    lastX = x
    lastZ = z
    lastYaw = yaw
    lastGoalX = goal?.x
    lastGoalZ = goal?.z
    lastBase = state.base

    context.fillStyle = '#091820'
    context.fillRect(0, 0, displaySize, displaySize)
    const sourceSize = 2 * viewRadius / samplePitch
    const sourceX = (x - viewRadius + worldExtent) / samplePitch
    const sourceZ = (z - viewRadius + worldExtent) / samplePitch
    context.drawImage(terrain, sourceX, sourceZ, sourceSize, sourceSize, 0, 0, displaySize, displaySize)

    context.beginPath()
    context.arc(center, center, center * .5, 0, Math.PI * 2)
    context.strokeStyle = '#9be7ea38'
    context.lineWidth = 1.25
    context.stroke()

    context.lineWidth = 2.4
    context.strokeStyle = '#061821'
    for (const marker of markers) {
      const dx = marker.x - x
      const dz = marker.z - z
      if (dx * dx + dz * dz > (viewRadius - 2) ** 2) continue

      const isNpc = marker.kind === 'npc'
      context.beginPath()
      context.arc(center + dx * pixelsPerMeter, center + dz * pixelsPerMeter, isNpc ? 4.4 : 5.2, 0, Math.PI * 2)
      context.fillStyle = isNpc ? '#9df8dd' : '#80c6e3'
      context.fill()
      context.stroke()
    }

    if (lastBase?.deck) {
      const dx=center+(6-x)*pixelsPerMeter, dz=center+(5-z)*pixelsPerMeter
      context.fillStyle='#142a44'
      context.fillRect(dx,dz,12*pixelsPerMeter,10*pixelsPerMeter)
      context.strokeStyle='#d0edf5'
      context.strokeRect(dx,dz,12*pixelsPerMeter,10*pixelsPerMeter)
      for(const b of lastBase.buildings){
        const size=modules[b.kind].size*2*pixelsPerMeter
        context.fillStyle=b.on?'#73f7f2':'#919ba8'
        context.fillRect(dx+b.col*2*pixelsPerMeter,dz+b.row*2*pixelsPerMeter,size-1,size-1)
      }
    }
    if (lastBase?.pinned) {
      context.strokeStyle='#90fff9'
      context.lineWidth=2
      for(const p of windPath) {
        context.beginPath()
        context.arc(center+(p.x-x)*pixelsPerMeter,center+(p.z-z)*pixelsPerMeter,7,0,2*Math.PI)
        context.stroke()
      }
    }
    if (goal) {
      const dx = (goal.x - x) * pixelsPerMeter
      const dz = (goal.z - z) * pixelsPerMeter
      const edgeScale = Math.min(1, (center - 11) / Math.hypot(dx, dz))
      const goalX = center + dx * edgeScale
      const goalY = center + dz * edgeScale
      context.beginPath()
      context.moveTo(goalX, goalY - 8)
      context.lineTo(goalX + 8, goalY)
      context.lineTo(goalX, goalY + 8)
      context.lineTo(goalX - 8, goalY)
      context.closePath()
      context.fillStyle = '#ffd982'
      context.fill()
      context.stroke()
    }

    context.save()
    context.translate(center, center)
    context.rotate(yaw)
    context.beginPath()
    context.moveTo(0, -13)
    context.lineTo(9, 8)
    context.lineTo(0, 4)
    context.lineTo(-9, 8)
    context.closePath()
    context.fillStyle = '#ffffff'
    context.strokeStyle = '#06121f'
    context.lineWidth = 3
    context.lineJoin = 'round'
    context.fill()
    context.stroke()
    context.restore()
  }
}
