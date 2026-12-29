import assert from 'node:assert/strict'
import test from 'node:test'
import { applyBase, emptyBase, isBase } from '../src/base.ts'
import { buildBudget, catalogue, conflict, earned, isPlot, plotPrice, removalError, spent } from '../src/estate.ts'

const piece = (kind, x = 4, z = 4, turn = 0) => ({ kind, x, z, turn })
const plot = (pieces, theme = 'grove') => ({ theme, pieces })
const floor = piece('floor')
const start = emptyBase()
const workshop = [
  'accept', 'deck',
  { type:'build', kind:'solar', col:0, row:0, turn:0 },
  { type:'build', kind:'bench', col:2, row:0, turn:0 },
  { type:'toggle', kind:'bench' }, 'blueprint', 'supply',
  { type:'build', kind:'tower', col:4, row:3, turn:2 },
  { type:'toggle', kind:'tower' },
].reduce((base, action) => applyBase(base, typeof action === 'string' ? {type:action} : action), start)

test('B01 unlocks ownership even without grants, and extra credits cannot bypass the story', () => {
  assert.equal(earned(start), 0)
  assert.ok(isBase(workshop))
  assert.equal(earned(workshop), plotPrice)
  assert.ok(isPlot(plot([]), workshop))
  assert.ok(isPlot(plot([], 'orbit'), workshop))
  let early = applyBase(start, {type:'accept'})
  for (let i = 0; i < 6; i++) early = applyBase(early, {type:'grant', index:i})
  assert.ok(earned(early) > plotPrice)
  assert.equal(isPlot(plot([]), early), false)
  assert.equal(earned({ ...workshop, grants:0b100101, b02:true, b03:true, b04:true }), 1400)
  assert.equal(earned({ ...workshop, grants:undefined }), plotPrice)
})

test('each shared edge belongs to only one wall, window or door from either side', () => {
  for (const [turn, dx, dz] of [[0,0,-1], [1,1,0], [2,0,1], [3,-1,0]]) {
    const first = piece('wall', 4, 4, turn)
    const layout = [floor, piece('floor', 4 + dx, 4 + dz), first]
    for (const kind of ['wall','door','window']) {
      const opposite = piece(kind, 4 + dx, 4 + dz, (turn + 2) % 4)
      assert.ok(conflict(layout, opposite))
      assert.equal(isPlot(plot([...layout, opposite]), workshop), false)
      assert.equal(conflict(layout, piece(kind, 4 + dx, 4 + dz, turn)), '')
    }
    assert.equal(conflict(layout, piece('wall', 4 + dx, 4 + dz, (turn + 2) % 4), 2), '')
  }
  const corners = [piece('floor',0,0), piece('floor',9,9)]
  for (const { x,z } of corners.slice()) {
    for (let t = 0; t < 4; t++) corners.push(piece('window', x, z, t))
  }
  assert.ok(isPlot(plot(corners), workshop))
})

test('moving or removing a floor cannot strand its occupants, even in unordered saves', () => {
  for (const kind of Object.keys(catalogue)) {
    if (kind === 'floor') continue
    const item = piece(kind)
    assert.ok(conflict([], item))
    assert.equal(isPlot(plot([item]), workshop), false)
    const pieces = [item, floor]
    assert.ok(isPlot(plot(pieces), workshop))
    assert.equal(conflict([floor], item), '')
    assert.ok(removalError(pieces, 1))
    assert.ok(conflict(pieces, piece('floor', 2), 1))
    assert.equal(conflict(pieces, piece('floor', 4, 4, 1), 1), '')
    assert.equal(removalError(pieces, 0), '')
    assert.equal(conflict([floor], piece('floor', 2), 0), '')
    assert.ok(conflict(pieces, piece(kind, 3), 0))
  }
  const layout = [floor, piece('bed'), piece('roof')]
  assert.ok(isPlot(plot(layout), workshop))
  assert.ok(conflict(layout, piece('sofa')))
  assert.ok(conflict(layout, piece('roof')))
  assert.ok(conflict(layout, floor))
  assert.ok(conflict(layout, piece('desk'), 1))
  assert.ok(removalError(layout, -1))
})

test('an exact budget can be moved freely and demolition returns every point', () => {
  const all = Array.from({length:100}, (_, i) => piece('floor', i % 10, Math.floor(i / 10)))
  const pieces = [...all, ...all.map(p => ({...p, kind:'roof'}))]
  assert.equal(spent(pieces), buildBudget)
  assert.ok(isPlot(plot(pieces), workshop))
  assert.equal(conflict(pieces, { ...pieces[125], turn:1 }, 125), '')
  const extra = piece('lamp')
  assert.ok(conflict(pieces, extra))
  assert.equal(isPlot(plot([...pieces, extra]), workshop), false)
  pieces.pop()
  assert.equal(conflict(pieces, extra), '')
  pieces.push(extra)
  assert.equal(spent(pieces), buildBudget)
  assert.ok(isPlot(plot(pieces), workshop))
  pieces.pop()
  pieces.pop()
  pieces.push(piece('sofa'))
  assert.equal(isPlot(plot(pieces), workshop), false)
})

test('invalid coordinates, unknown kinds, sparse arrays and malformed plots cannot load', () => {
  for (const item of [null, {}, [], {kind:'floor'}, {...floor, kind:'toString'}, {...floor, kind:'constructor'},
    piece('floor', -1), piece('floor', 10), piece('floor', 0, 10), piece('floor', '3'),
    piece('floor', 0, 3.5), piece('floor', 2, NaN), piece('floor', Infinity),
    piece('floor', 2, 3, -1), piece('floor', 2, 3, 4), piece('floor', 2, 3, .5)]) {
    assert.equal(isPlot(plot([item]), workshop), false)
    assert.ok(conflict([], item))
  }
  for (const value of [null, false, [], {}, plot([], 'H'), plot(''), plot(new Array(1)), plot(new Array(201))]) {
    assert.equal(isPlot(value, workshop), false)
  }
})
