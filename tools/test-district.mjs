// Exercise the same dry-run boundary as the editor, without writing fixtures.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import * as T from 'three'
import { clearFloor, entrances, stationAt } from '../src/habitatPlan.ts'
import { blocksFieldWork } from '../src/fieldSites.ts'
import { createWater } from '../src/water.ts'

const cli = fileURLToPath(new URL('./place.mjs', import.meta.url))
const read = name => JSON.parse(readFileSync(new URL('../src/' + name, import.meta.url), 'utf8'))
const world = read('placements.json')
const sites = read('baseSites.json')
function dryRun(data, ...args) {
  return spawnSync(process.execPath, [cli, ...args, '--dry-run'], {
    encoding: 'utf8', input: JSON.stringify(data), timeout: 10000, windowsHide: true,
  })
}

test('all four housing districts coexist with the two construction sites and travel anchors', () => {
  for (const [data, args] of [[world, []], [sites, ['--base']]]) {
    const result = dryRun(data, ...args)
    assert.equal(result.status, 0, result.stderr)
    assert.deepEqual(JSON.parse(result.stdout), data)
  }
  const lots = world.filter(p => p.id.includes('-block'))
  assert.deepEqual(new Set(lots.map(p => p.zone)), new Set(['H', 'R', 'O', 'S']))
  for (const p of lots) {
    for (const [x,z] of [[0,92],[-77,8],[76,11],[0,-78],[-14,-95],[-10,19],[-31,23],[-53,15]]) {
      assert.ok(Math.hypot(x-p.x,z-p.z) >= p.radius + 1, p.id)
    }
  }
})

test('each district triples its original facility count without blocking field work', () => {
  const facilities=world.filter(p=>p.kind==='facility')
  for(const [zone,original] of Object.entries({H:28,S:15,R:16,O:16})){
    const district=facilities.filter(p=>p.zone===zone)
    assert.ok(district.length>=original*3,zone)
    for(const p of district)assert.equal(blocksFieldWork(p.x,p.z,p.radius+3),false,p.id)
  }
  // Multiple airlocks on the same building count as one interior.
  assert.ok(new Set(entrances(facilities,()=>0).map(d=>d.id)).size>=220)
})

test('placement server rejects a district building covering a crew member or workshop', () => {
  const building = world.find(p => p.id.includes('-block'))
  for (const {x,z} of [world.find(p => p.id === 'H01'), {x:12,z:10}]) {
    const result = dryRun(world.map(p => p === building ? {...p,x,z} : p))
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Occupied building lot|Protected work area/)
  }
})

test('only enclosed facilities have entrances, aligned with their rotated facades', () => {
  const buildings = world.filter(p => p.kind === 'facility' && !['array', 'dish'].includes(p.model))
  const doors = entrances(world, () => Math.PI/2)
  assert.deepEqual(new Set(doors.map(d => d.id)), new Set(buildings.map(p => p.id)))
  for (const building of buildings) {
    const group = doors.filter(d => d.id === building.id)
    assert.equal(group.length, ['habitat','spire'].includes(building.model) ? 4 : building.model === 'foundry' ? 2 : 1)
    assert.ok(group[0].x > building.x + building.radius)
    assert.ok(Math.abs(group[0].z-building.z) < .001)
    for (const door of group) {
      assert.equal(door.kind, 'entrance')
      assert.ok(Math.hypot(door.x-building.x, door.z-building.z) > building.radius + .35)
    }
  }
})

test('the indoor aisle connects each control and the exit without crossing furniture', () => {
  assert.equal(stationAt(0,1.35), undefined)
  for (const [x,z,station] of [[-2.52,-.5,'equipment'],[0,-2.38,'console'],[2.52,.65,'lights'],[0,3.7,'exit']]) {
    assert.equal(stationAt(x,z), station)
    for (let i=0;i<=100;i++) assert.ok(clearFloor(x*i/100,z*i/100))
  }
  for (const [x,z] of [[0,4.7],[4.6,1],[0,-3.7],[-4,-.5],[4,.65],[3.85,-3.8],[-3.85,-3.8]]) {
    assert.equal(clearFloor(x,z),false)
  }
})

test('water shares the terrain buffer and sky, caps wake history and releases only its own texture', () => {
  const scene=new T.Scene(), sky=new T.Texture(), clock={value:0}
  const bed=new T.PlaneGeometry(12,12,12,12).rotateX(-Math.PI/2)
  const position=bed.getAttribute('position')
  for(let i=0;i<position.count;i++)position.setY(i,i===84?-1:2)
  const light={key:new T.DirectionalLight(),water:new T.Color(),dome:new T.Color(),haze:new T.Color()}
  const {wake}=createWater(scene,position,12,6,clock,light,sky)
  const [{geometry,material}]=scene.children
  assert.equal(geometry.getAttribute('position'),position)
  assert.equal(geometry.index.count,24)
  const {steps,waves,orbit}=material.uniforms
  assert.equal(orbit.value,sky)
  wake(1,2)
  assert.ok(steps.value.every(s=>s.w===0))
  for(let i=1;i<=40;i++){clock.value=i;wake(i,1,i===40)}
  assert.equal(steps.value.length,4)
  assert.ok(steps.value.every(s=>s.x>=37))
  assert.ok(steps.value.some(s=>s.w>1))
  let released=0
  sky.addEventListener('dispose',()=>assert.fail('sky is still in use'))
  waves.value.addEventListener('dispose',()=>released++)
  material.dispose()
  assert.equal(released,1)
  geometry.dispose()
  bed.dispose()
})
