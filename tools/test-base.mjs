// node --test tools/test-base.mjs (Node 22.18+)
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  active, applyBase, availableLoot, baseError, copyBase, emptyBase, isBase,
  migrateExpedition, migrateWorkshop, modules, power, refund, shiftAt, skillDuration, tickBase,
} from '../src/base.ts'

const build = (kind, col, row, turn = 0) => ({ type: 'build', kind, col, row, turn })
const toggle = kind => ({ type: 'toggle', kind })
const remove = kind => ({ type: 'remove', kind })

function run(base, ...steps) {
  for (const step of steps) {
    const action = typeof step === 'string' ? { type: step } : step
    base = applyBase(base, action)
    assert.ok(isBase(base), JSON.stringify(action))
  }
  return base
}

const deck = run(emptyBase(), 'accept', 'deck')
const powered = run(deck, build('solar', 0, 0), build('bench', 2, 0), toggle('bench'))
const first = run(powered, 'blueprint', 'supply', build('tower', 4, 3, 2), toggle('tower'))

test('B01 grants and costs balance exactly. Repeated rewards do not mutate the base.', () => {
  assert.deepEqual(deck.stock, [8, 4, 2])
  assert.deepEqual(powered.stock, [0, 0, 0])
  assert.equal(powered.b01, false)
  assert.throws(() => run(powered, build('tower', 4, 3, 2)), /도면/)
  assert.throws(() => run(powered, 'blueprint', build('tower', 4, 3, 2)), /부족/)
  assert.equal(first.b01, true)
  assert.deepEqual(power(first), { supply: 6, used: 5 })
  for (const step of ['accept', 'supply', 'deck', 'blueprint']) assert.throws(() => run(first, step))
  assert.deepEqual(first.stock, [0, 0, 0])
})

test('B02 allows early recovery and requires a powered workshop for submission', () => {
  const scanned = run(first, 'record')
  assert.deepEqual(scanned.stock, [3, 1, 3])
  assert.throws(() => run(scanned, 'submit'), /고정/)
  assert.throws(() => run(scanned, 'record'), /이미/)
  const pinned = run(scanned, 'pin', remove('tower'), toggle('bench'))
  assert.throws(() => run(pinned, 'submit'), /공작대/)
  const complete = run(pinned, toggle('bench'), 'submit')
  assert.equal(complete.b02, true)
  assert.throws(() => run(complete, 'submit'), /이미/)
  assert.equal(run(first, 'pin', 'record', 'submit').b02, true)
})

test('preview and commit enforce all grid boundaries, connections and the protected aisle', () => {
  const ready = run(first, remove('tower'), remove('bench'), remove('solar'))
  let count = 0
  for (const kind of ['solar', 'bench', 'tower']) {
    const size = kind === 'tower' ? 1 : 2
    for (let row = -1; row <= 5; row++) for (let col = -1; col <= 6; col++) for (let turn = 0; turn < 4; turn++) {
      const placement = build(kind, col, row, turn)
      const valid = col >= 0 && col <= 6 - size && ((row === 2 - size && turn === 0) || (row === 3 && turn === 2))
      assert.equal(!baseError(ready, placement), valid)
      if (valid) {
        run(ready, placement)
        count++
      } else assert.throws(() => applyBase(ready, placement))
    }
  }
  assert.equal(count, 32)
  assert.throws(() => run(first, build('solar', 0, 3, 2)), /이미/)
  assert.throws(() => run(first, { ...build('bench', 1, 0), type: 'move' }), /겹칩니다/)
  const moved = run(first, { ...build('bench', 3, 0), type: 'move' })
  assert.deepEqual(moved.stock, first.stock)
  assert.deepEqual(power(moved), power(first))
  assert.equal(first.buildings[1].col, 2)
})

test('generator shutdown is atomic, restoring supply does not silently restart loads', () => {
  const stopped = run(first, toggle('solar'))
  assert.deepEqual(power(stopped), { supply: 0, used: 0 })
  assert.throws(() => run(stopped, toggle('bench')), /3kW 부족/)
  assert.throws(() => run(stopped, 'pin'), /측량탑/)
  assert.deepEqual(power(run(stopped, toggle('solar'))), { supply: 6, used: 0 })
  let recovered = run(first, remove('solar'))
  assert.deepEqual(power(recovered), { supply: 0, used: 0 })
  for (let i = 0; i < 100; i++) recovered = run(recovered, build('solar', 0, 0), remove('solar'))
  recovered = run(recovered, remove('bench'), remove('tower'))
  assert.deepEqual(recovered.stock, [10, 6, 3])
  assert.equal(recovered.b01, true)
  assert.equal(recovered.blueprint, true)
})

test('invalid or duplicated state cannot be restored', () => {
  const [solar, bench, tower] = first.buildings
  for (const bad of [
    { stock: [-1, 0, 0] }, { stock: [60, 1, 0] }, { b02: true }, { supply: false },
    { accepted: false }, { deck: false }, { b01: false }, { blueprint: false },
    { buildings: [solar, bench, null] }, { buildings: [solar, bench, solar] },
    { buildings: [solar, bench, { ...tower, kind: 'unknown' }] },
    { buildings: [solar, { ...bench, col: 1 }, tower] },
    { buildings: [solar, { ...bench, row: 2 }, tower] },
    { buildings: [{ ...solar, on: false }, bench, tower] },
  ]) assert.equal(isBase({ ...first, ...bad }), false)
})

const loot = region => ({ type:'loot', region })
const invite = member => ({ type:'invite', member })
const task = (member, index) => ({ type:'task', member, index })
const swap = member => ({ type:'switch', member })
const tune = member => ({ type:'tune', member })
const expedition = run(first, 'pin', 'record', 'submit')
const survey = run(expedition, loot('R'), loot('O'))
const expanded = run(survey, 'decode', 'upgrade', build('garden', 0, 3, 2), build('launch', 4, 0))

test('P0 migration retains the early S record, does not pay twice and preserves the backup', () => {
  const old = { accepted:true, deck:true, supply:true, blueprint:true, b01:true, b02:true,
    pinned:true, record:true, buildings:expedition.buildings, stock:[3, 1, 3] }
  const migrated = migrateWorkshop(old)
  assert.deepEqual(migrated, expedition)
  assert.equal('caches' in old, false)
  assert.equal(migrateWorkshop({ ...old, stock:[6, 2, 6] }), undefined)
  assert.throws(() => run(migrated, loot('S')), /240초/)
  assert.equal(tickBase(migrated, 240), true)
  assert.deepEqual(run(migrated, loot('S')).stock, [6, 2, 6])
})

test('independent foreground timers restore one bundle and never accumulate offline loot', () => {
  const r = run(first, loot('R'))
  assert.equal(tickBase(r, -1), false)
  assert.equal(tickBase(r, Infinity), false)
  assert.equal(tickBase(r, 90), false)
  const o = run(r, loot('O'))
  assert.equal(tickBase(o, 150), true)
  assert.equal(r.caches.R.wait, 150)
  assert.equal(o.caches.O.wait, 90)
  assert.deepEqual(availableLoot(o, 'R'), [5, 2, 1])
  assert.deepEqual(availableLoot(o, 'O'), [0, 0, 0])
  assert.equal(tickBase(o, 2400), true)
  assert.equal(tickBase(o, 2400), false)
  assert.deepEqual(run(o, loot('O'), loot('R')).stock, [14, 10, 6])
})

test('installed materials count toward 60, a partial bundle stays in its crate', () => {
  let b = copyBase(first)
  for (let i=0; i<10; i++) {
    b = run(b, loot('R'))
    tickBase(b, 240)
  }
  assert.deepEqual(b.stock, [50, 20, 10])
  assert.deepEqual(availableLoot(b, 'S'), [0, 1, 3])
  b = run(b, loot('S'), 'pin', 'submit')
  assert.equal(b.record, true)
  assert.deepEqual(b.caches.S.remaining, [3, 0, 0])
  assert.equal(tickBase(b, 480), false)
  assert.throws(() => run(b, loot('S')), /한도/)
  assert.deepEqual(run(b, remove('bench'), remove('solar'), remove('tower')).stock, [60, 27, 16])
})

test('B03 accepts early records, refunds the full upgrade and retains its decoded plan', () => {
  assert.throws(() => run(first, build('garden', 0, 3, 2)), /B02/)
  assert.throws(() => run(expedition, 'decode'), /회수함/)
  const early = run(first, loot('O'), loot('R'), 'record', 'pin', 'submit')
  assert.deepEqual(early, survey)
  assert.deepEqual(early.stock, [10, 6, 6])
  assert.deepEqual(expanded.stock, [0, 0, 0])
  assert.equal(expanded.b03, true)
  assert.equal(expanded.b04, false)
  assert.throws(() => run(expanded, 'upgrade'), /이미/)
  assert.deepEqual(refund(expanded, 'solar'), [7, 4, 1])
  const removed = run(expanded, remove('solar'))
  assert.deepEqual(removed.stock, [7, 4, 1])
  assert.equal(removed.b03 && removed.decoded && !removed.upgraded, true)
  const rebuilt = run(removed, build('solar', 0, 0), 'upgrade')
  assert.deepEqual(rebuilt.stock, [0, 0, 0])
  assert.deepEqual(power(rebuilt), { supply:10, used:0 })
})

test('power switching is atomic and the aisle remains free even at full capacity', () => {
  const pad = run(survey, build('launch', 4, 0))
  assert.throws(() => run(pad, toggle('launch')), /3kW 부족/)
  assert.throws(() => run(pad, { ...toggle('launch'), off:['tower', 'tower'] }), /한 번/)
  const launch = run(pad, { ...toggle('launch'), off:['bench'] })
  assert.deepEqual(power(launch), { supply:6, used:6 })
  assert.equal(active(pad, 'bench') && !active(launch, 'bench'), true)
  const next = copyBase(expanded)
  tickBase(next, 240)
  const full = run(next, loot('S'), loot('O'), loot('R'), build('cabin', 2, 3, 2),
    build('lamp1', 5, 3, 1), build('lamp2', 4, 4, 3), build('lamp3', 5, 4, 2), toggle('garden'), toggle('cabin'))
  assert.equal(full.buildings.reduce((area, b) => area + modules[b.kind].size ** 2, 0), 24)
  assert.deepEqual(power(full), { supply:10, used:10 })
  assert.throws(() => run(full, { ...build('lamp1', 5, 2), type:'move' }), /중앙 통로/)
  assert.throws(() => run(full, toggle('launch')), /4kW 부족/)
  const fly = run(full, { ...toggle('launch'), off:['bench','cabin'] })
  assert.deepEqual(power(fly), { supply:10, used:8 })
  const dark = run(fly, remove('solar'))
  assert.deepEqual(power(dark), { supply:0, used:0 })
  assert.equal(active(dark, 'lamp3'), true)
})

test('crop progress freezes while offline or removed, with one meal at a time', () => {
  const garden = run(expanded, toggle('garden'))
  tickBase(garden, 120)
  const removed = run(garden, remove('garden'))
  tickBase(removed, 999)
  assert.equal(removed.growth, 120)
  const rebuilt = run(removed, build('garden', 0, 3, 2), toggle('garden'))
  for (let i=0; i<7200; i++) tickBase(rebuilt, 1/60)
  assert.equal(rebuilt.growth, 240)
  const fed = run(rebuilt, 'harvest')
  assert.equal(fed.growth, 0)
  tickBase(fed, 500)
  assert.throws(() => run(fed, 'harvest'), /한 개/)
  assert.throws(() => run(fed, { type:'eat', charge:100 }), /가득/)
  assert.equal(run(fed, { type:'eat', charge:60 }).meal, false)
  assert.equal(fed.meal, true)
})

test('B04 can finish before B03. Personal tasks, skill timers and tool tuning are independent.', () => {
  const cabin = run(survey, build('cabin', 2, 3, 2), { ...toggle('cabin'), off:['bench'] })
  const start = run(cabin, invite('danbi'), invite('daon'), task('danbi', 1))
  assert.throws(() => run(start, task('danbi', 1)), /이미/)
  assert.throws(() => run(start, task('danbi', 2)), /대상/)
  assert.throws(() => run(start, swap('danbi')), /영입/)
  const joined = run(start, task('danbi', 0), swap('danbi'), 'skill')
  assert.equal(joined.b04 && !joined.b03, true)
  assert.throws(() => run(joined, swap('astra')), /잠시/)
  assert.throws(() => run(joined, 'skill'), /재사용/)
  assert.throws(() => run(joined, 'combo'), /모두/)
  const team = run(joined, task('daon', 2), task('daon', 1), task('daon', 0), remove('cabin'))
  tickBase(team, .5)
  const combo = run(team, swap('daon'), 'skill', 'combo')
  assert.deepEqual(combo.cooldowns, { astra:0, danbi:9.5, daon:10 })
  assert.throws(() => run(combo, tune('daon')), /공작대/)
  assert.equal(skillDuration(combo, 'daon'), 4)
  const tuned = run(combo, toggle('bench'), tune('daon'), tune('danbi'))
  assert.equal(skillDuration(tuned, 'daon'), 6)
  assert.equal(skillDuration(tuned, 'danbi'), 8)
  assert.throws(() => run(tuned, tune('danbi')), /이미/)
  assert.equal(isBase({ ...tuned, combo:false }), false)
  assert.equal(isBase({ ...tuned, cooldowns:{...tuned.cooldowns, astra:NaN} }), false)
  assert.equal(isBase({ ...tuned, caches:{ ...tuned.caches, S:{ ...tuned.caches.S, count:99 } } }), false)
})

const repair = method => ({ type:'repair', method })
const freight = region => ({ type:'freight', region })
const incident = shift => ({ type:'incident', shift })

test('outpost shift changes at the exploration clock boundary and wraps after four shifts', () => {
  assert.deepEqual([0, 239.99, 240, 480, 720, 959.99, 960].map(shiftAt), [0, 0, 1, 2, 3, 3, 0])
})

test('P1 migration preserves all expedition data and leaves the previous snapshot untouched', () => {
  const activeGarden = run(expanded, toggle('garden'), 'skill')
  tickBase(activeGarden, 5.25)
  const { frontier, ...old } = activeGarden
  assert.equal(isBase(old), false)
  assert.deepEqual(migrateExpedition(old), activeGarden)
  assert.equal('frontier' in old, false)
  assert.equal(migrateExpedition({ ...old, stock:[-1,0,0] }), undefined)
  assert.equal(migrateExpedition({ ...old, frontier:null }), undefined)
  const migrated = migrateExpedition(old)
  const snapshot = copyBase(migrated)
  migrated.frontier.resolved = 'manual'
  assert.deepEqual(snapshot.frontier, frontier)
})

test('tool and manual shutdown each award a single part, even before the deck exists', () => {
  assert.throws(() => run(emptyBase(), repair('manual')), /수락/)
  assert.throws(() => run(powered, 'calibrate'), /부품/)
  assert.throws(() => run(first, repair('unknown')))
  for (const method of ['manual', 'tool']) {
    const stopped = run(emptyBase(), 'accept', repair(method))
    assert.equal(stopped.frontier.resolved, method)
    assert.deepEqual(stopped.stock, [8,4,2])
    assert.throws(() => run(stopped, repair('tool')), /이미/)
    const workshop = run(stopped, 'deck', build('solar', 0, 0), build('bench', 2, 0))
    assert.throws(() => run(workshop, 'calibrate'), /공작대/)
    const equipped = run(workshop, toggle('bench'), 'calibrate', remove('bench'))
    assert.equal(equipped.b01, false)
    assert.equal(equipped.frontier.upgraded, true)
    assert.equal(stopped.frontier.upgraded, false)
    assert.throws(() => run(equipped, 'calibrate'), /이미/)
  }
})

test('drone combo checks both hires independently of the ridge fan', () => {
  const cabin = run(survey, build('cabin', 2, 3, 2), { ...toggle('cabin'), off:['bench'] })
  const solo = run(cabin, invite('danbi'), task('danbi', 0), task('danbi', 1))
  assert.throws(() => run(solo, repair('combo')), /모두/)
  const team = run(solo, invite('daon'), task('daon', 0), task('daon', 1), task('daon', 2))
  const stopped = run(team, repair('combo'))
  assert.equal(stopped.combo, false)
  assert.equal(stopped.frontier.resolved, 'combo')
  assert.throws(() => run(stopped, repair('manual')), /이미/)
})

test('sealed freight follows R → O → S without touching inventory or cache timers', () => {
  assert.throws(() => run(first, freight('R')))
  assert.throws(() => run(powered, repair('tool'), freight('R')))
  let base = run(first, repair('manual'))
  for (const region of ['R','O','S']) {
    assert.throws(() => run(base, 'unload'))
    for (const other of ['R','O','S','H']) {
      if (other !== region) assert.throws(() => run(base, freight(other)))
    }
    const loaded = run(base, freight(region))
    assert.equal(loaded.frontier.cargo, region)
    assert.throws(() => run(loaded, freight(region)))
    base = run(loaded, 'unload')
    assert.equal(base.frontier.cargo, 'none')
    assert.equal(base.frontier.stage, loaded.frontier.stage + 1)
    if (region === 'R') assert.throws(() => run(base, incident(0)))
    if (region === 'O') base = run(base, incident(3))
  }
  assert.throws(() => run(base, freight('R')))
  assert.throws(() => run(base, 'unload'))
  for (const invalid of [-1, 1.25, 3, 4, 32, NaN]) assert.throws(() => run(base, incident(invalid)))
  const complete = run(base, incident(1), incident(0), incident(2))
  assert.equal(complete.frontier.events, 15)
  assert.deepEqual(complete.stock, first.stock)
  assert.deepEqual(complete.caches, first.caches)
  assert.equal(complete.b02, false)
})

test('corrupted frontier state cannot silently grant a record, cargo or shift event', () => {
  const stopped = run(first, repair('tool'))
  for (const bad of [
    { resolved:'unknown' }, { resolved:'combo' }, { resolved:'none', upgraded:true },
    { resolved:'none', stage:1 }, { resolved:'none', cargo:'R' }, { upgraded:1 },
    { stage:-1 }, { stage:0.5 }, { stage:4 }, { stage:1, cargo:'R' },
    { stage:3, cargo:'S' }, { stage:3, cargo:undefined }, { events:1 }, { stage:1, events:2 },
    { stage:2, events:-1 }, { stage:2, events:16 }, { stage:3, events:0.25 },
  ]) assert.equal(isBase({ ...stopped, frontier:{...stopped.frontier, ...bad} }), false)
  assert.equal(isBase({ ...emptyBase(), frontier:stopped.frontier }), false)
  assert.equal(isBase({ ...powered, frontier:{ ...stopped.frontier, cargo:'R' } }), false)
})
