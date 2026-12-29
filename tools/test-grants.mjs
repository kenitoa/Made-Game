import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyBase, availableLoot, copyBase, emptyBase, grantReserve, grants, isBase,
  migrateExpedition, migrateWorkshop, tickBase,
} from '../src/base.ts'

const grant = index => ({ type:'grant', index })
const build = (kind, col, row = 0, turn = 0) => ({ type:'build', kind, col, row, turn })
const toggle = kind => ({ type:'toggle', kind })
const loot = region => ({ type:'loot', region })

function run(base, ...steps) {
  for (const step of steps) {
    base = applyBase(base, typeof step === 'string' ? { type:step } : step)
    assert.ok(isBase(base), JSON.stringify(step))
  }
  return base
}

const accepted = run(emptyBase(), 'accept')

test('six grants are independent, transactional and paid once, even across saves', () => {
  assert.throws(() => run(emptyBase(), grant(0)), /수락/)
  for (const index of [-1, .5, 6, 32, NaN, '0']) assert.throws(() => run(accepted, grant(index)))
  assert.equal(grants.length, 6)
  let base = accepted
  for (const index of [4, 1, 5, 2, 0, 3]) {
    const before = base
    base = run(base, grant(index))
    assert.deepEqual(base.stock, before.stock.map((n, i) => n + grants[index][i]))
    assert.equal(base.grants, before.grants | 1 << index)
    assert.throws(() => run(copyBase(base), grant(index)), /이미/)
  }
  assert.equal(base.grants, 63)
  assert.deepEqual(base.stock, [19, 12, 11])
  assert.deepEqual(accepted.stock, [8, 4, 2])
  assert.deepEqual(grantReserve(base), [0, 0, 0])
})

test('pre-grant saves retain all stock and normalize the absent mask to zero', () => {
  const { grants:mask, ...old } = accepted
  const { frontier, ...previous } = old
  assert.ok(isBase(old))
  assert.deepEqual(copyBase(old), accepted)
  assert.deepEqual(migrateExpedition(previous), accepted)
  assert.deepEqual(migrateWorkshop(previous), accepted)
  assert.deepEqual(run(old, grant(0)), run(accepted, grant(0)))
  assert.equal('grants' in old, false)
  for (const grants of [null, -1, 1.25, 64, '1', 1]) assert.equal(isBase({ ...accepted, grants }), false)
  assert.equal(isBase({ ...emptyBase(), grants:1, stock:[...grants[0]] }), false)
  assert.equal(isBase({ ...old, stock:[10, 5, 3] }), false)
})

const earlyTower = run(accepted, grant(0), grant(1), 'deck', build('solar', 0),
  build('bench', 2), toggle('bench'), 'blueprint', build('tower', 4, 3, 2), toggle('tower'))

test('grants may fund early tower construction without skipping the B01 supply objective', () => {
  assert.equal(earlyTower.b01, false)
  assert.throws(() => run(earlyTower, 'pin'))
  const ready = run(earlyTower, 'supply', 'pin')
  assert.equal(ready.b01, true)
  assert.deepEqual(ready.stock, [4, 2, 3])
})

test('a full material slot preserves its grant reserve, partial crates and refund limits', () => {
  let base = run(earlyTower, 'supply')
  for (let i = 0; i < 9; i++) {
    base = run(base, loot('R'))
    tickBase(base, 240)
  }
  assert.deepEqual(base.stock, [49, 20, 12])
  const claimed = run(base, grant(2))
  assert.deepEqual(claimed.stock, [50, 22, 12])
  assert.deepEqual(grantReserve(claimed), [2, 0, 0])
  assert.deepEqual(availableLoot(claimed, 'S'), [0, 1, 3])
  const partial = run(claimed, loot('S'))
  assert.deepEqual(partial.caches.S.remaining, [3, 0, 0])
  const removed = run(partial, ...['tower', 'bench', 'solar'].map(kind => ({ type:'remove', kind })))
  assert.deepEqual(removed.stock, [60, 29, 18])
  assert.deepEqual(grantReserve(removed), [2, 0, 0])
  const corrupt = copyBase(removed)
  corrupt.caches.R.count += 2
  corrupt.stock[1] += 4
  corrupt.stock[2] += 2
  assert.equal(isBase(corrupt), false)
})
