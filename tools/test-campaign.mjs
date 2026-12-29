import test from 'node:test'
import assert from 'node:assert/strict'
import { applyBase, emptyBase, grants, isBase } from '../src/base.ts'
import { routes, relay, samples } from '../src/fieldSites.ts'
import {
  bestTime, chapters, claimed, contractCount, contractGoal, contracts,
  finishCourse, focus, tracked,
} from '../src/campaign.ts'

const build = (kind, col, row = 0, turn = 0) => ({ type:'build', kind, col, row, turn })
const toggle = kind => ({ type:'toggle', kind })
const loot = region => ({ type:'loot', region })
const fresh = () => ({ base:emptyBase(), flags:[] })

test('walking, standing still and auto navigation never award gates', () => {
  const run = relay(routes.H)
  assert.equal(run.step(0,83,0,false,5), undefined)
  assert.equal(run.seconds, 0)
  assert.equal(run.step(3,76,.16,false,.016), 'walk')
  for(let i=0;i<30;i++)run.step(3,76,0,true,1/60)
  assert.equal(run.index,1)
  assert.equal(run.step(0,-79,.16,true,.016),'lost')
  assert.equal(run.index,1)
})

test('all four courses can be sprinted and do not require precise timing', () => {
  for(const [zone,path] of Object.entries(routes)){
    assert.equal(samples[zone].length,3)
    const run=relay(path)
    let [x,z]=path[0]
    for(let i=1;i<path.length;i++){
      const [tx,tz]=path[i]
      const dx=tx-x,dz=tz-z
      const length=Math.hypot(dx,dz)
      let event
      for(let k=0;k<Math.ceil(length/.16);k++){
        x+=dx*.16/length
        z+=dz*.16/length
        event=run.step(x,z,.16,true,1/60)
        if(event)break
      }
      if(i===path.length-1)assert.equal(event,'finish',zone)
      else{
        assert.equal(event,'gate',zone)
        run.step(x,z,0,false,120)
      }
    }
    assert.ok(run.seconds>120)
  }
})

function commit(state, ...actions) {
  for (const action of actions) {
    state.base = applyBase(state.base, typeof action === 'string' ? { type:action } : action)
    assert.ok(isBase(state.base), JSON.stringify(action))
  }
}

function workshop(state) {
  commit(state, 'accept', 'deck', build('solar', 0), build('bench', 2), toggle('bench'),
    'blueprint', 'supply', build('tower', 4, 3, 2), toggle('tower'))
}

function firstCrew(state) {
  commit(state, 'decode', 'upgrade', build('cabin', 0, 3, 2), toggle('cabin'),
    { type:'invite', member:'danbi' }, { type:'task', member:'danbi', index:0 },
    { type:'task', member:'danbi', index:1 })
}

// The workshop supplies its own next objective. Use a distinct marker to
// verify each hand-off without coupling these tests to the editor or DOM.
function expectGoal(state, chapter, marker, hint) {
  const list = chapters(state, ['workshop-step', '다음 설비'])
  assert.equal(list.length, 7)
  assert.equal(list.findIndex(c => c.goal) + 1, chapter)
  const goal = list[chapter - 1].goal
  assert.equal(goal[0], marker)
  if (hint) assert.match(goal[1], hint)
}

test('seven chapters lead from Serin to a powered beacon with no optional grants', () => {
  const state = fresh()
  const goal = (chapter, marker, hint) => expectGoal(state, chapter, marker, hint)
  goal(1, 'H01')
  state.flags.push('H01')
  goal(1, 'dash-H')
  finishCourse(state, 'dash-H', 9.5)
  goal(1, 'H02')
  state.flags.push('H02')
  goal(2, 'H-garam')
  workshop(state)
  goal(3, 'workshop-step')
  commit(state, 'pin')
  for (const id of ['q-S0', 'q-S1', 'S02']) {
    goal(3, id)
    state.flags.push(id)
  }
  goal(3, 'workshop-step')
  commit(state, 'record', 'submit')
  for (const id of ['q-R0', 'R03', 'R05']) {
    goal(4, id)
    state.flags.push(id)
  }
  goal(4, 'B-rail')
  commit(state, loot('R'))
  goal(5, 'q-O0')
  state.flags.push('q-O0')
  goal(5, 'dash-O')
  finishCourse(state, 'dash-O', 18)
  goal(5, 'O03')
  state.flags.push('O03')
  goal(5, 'B-wave')
  commit(state, loot('O'))
  goal(5, 'H03')
  state.flags.push('H03')
  goal(5, 'O06')
  state.flags.push('O06', 'private')
  goal(6, 'workshop-step')
  firstCrew(state)
  goal(7, 'q-H0')
  state.flags.push('q-H0')
  for (const [kind, label] of [['bench', /공작대/], ['tower', /측량탑/], ['cabin', /승무원실/]]) {
    commit(state, toggle(kind))
    goal(7, 'B-terminal', label)
    commit(state, toggle(kind))
  }
  goal(7, 'B-terminal', /등대/)
  state.flags.push('commissioned')
  commit(state, toggle('solar'))
  assert.ok(chapters(state, ['workshop-step', '']).every(c => !c.goal))
  assert.equal(contractCount(state), 0)
})

test('a pre-campaign save keeps its alternate backup, crew and transmission while filling missing field objectives', () => {
  const state = fresh()
  workshop(state)
  commit(state, 'pin', 'record', 'submit', loot('R'), loot('O'))
  firstCrew(state)
  delete state.base.grants
  state.flags.push('H01', 'H02', 'S02', 'R03', 'O02', 'O03', 'H03', 'O06', 'full')
  assert.ok(isBase(state.base))
  assert.equal(contractCount(state), 0)
  for (const [chapter, marker] of [[1, 'dash-H'], [3, 'q-S0'], [3, 'q-S1'],
    [4, 'q-R0'], [5, 'q-O0'], [5, 'dash-O'], [7, 'q-H0']]) {
    expectGoal(state, chapter, marker)
    state.flags.push(marker)
  }
  commit(state, { type:'remove', kind:'solar' })
  expectGoal(state, 7, 'B-terminal', /집광기/)
  commit(state, build('solar', 0))
  expectGoal(state, 7, 'B-terminal', /증설/)
  commit(state, 'upgrade', toggle('bench'), toggle('tower'), toggle('cabin'))
  expectGoal(state, 7, 'B-terminal', /등대/)
  assert.ok(state.flags.includes('full'))
  assert.ok(!state.flags.includes('R05'))
})

test('all six contracts track each field objective, return to the right contact and grant materials once', () => {
  const state = fresh()
  state.flags.push('H01', 'dash-H', 'H02', 'night/H-base35', 'standby/R-base41')
  focus(state, '0')
  assert.equal(tracked(state), undefined)
  commit(state, 'accept')
  expectGoal(state, 2, 'workshop-step')
  // Each pair contains the marker to visit and the flag earned there.
  const routes = [
    ['H05', 'q-H1', 'H-base35'],
    ['S05', 'q-S2', 'dash-S'],
    ['q-R1', 'dash-R', 'R04'],
    ['q-O1', 'q-O2', 'O04'],
    ['H04', 'R02', ['H04', 'SQ-H2'], 'q-H2', 'H06'],
    ['R-base41', 'q-R2', ['S04', 'SQ-S1'], 'S06'],
  ]
  const contacts = ['H-garam', 'S01', 'R01', 'O01', 'H01', 'R01']
  assert.equal(contracts.length, routes.length)
  for (const [index, route] of routes.entries()) {
    focus(state, String(index))
    assert.equal(claimed(state, index), false)
    for (const step of route) {
      const [marker, flag] = typeof step === 'string' ? [step, step] : step
      assert.equal(tracked(state)?.[0], marker)
      if (flag.startsWith('dash-')) finishCourse(state, flag, 8)
      else state.flags.push(flag)
    }
    assert.equal(tracked(state)?.[0], contacts[index])
    const before = state.base.stock
    const reward = { type:'grant', index }
    commit(state, reward)
    assert.deepEqual(state.base.stock, before.map((n, i) => n + grants[index][i]))
    assert.equal(claimed(state, index), true)
    assert.equal(contractCount(state), index + 1)
    assert.equal(contractGoal(state, index), undefined)
    assert.equal(tracked(state), undefined)
    assert.throws(() => applyBase(state.base, reward), /이미/)
  }
})

test('course retries preserve personal bests in centiseconds and release only the matching pin', () => {
  const state = fresh()
  commit(state, 'accept')
  focus(state, 'dash-H')
  assert.equal(tracked(state), undefined)
  assert.equal(bestTime(state, 'dash-H'), 0)
  assert.equal(finishCourse(state, 'dash-H', 5.268), true)
  focus(state, 'dash-H')
  assert.equal(tracked(state)?.[0], 'dash-H')
  assert.equal(finishCourse(state, 'dash-O', 14), true)
  assert.equal(tracked(state)?.[0], 'dash-H')
  assert.equal(finishCourse(state, 'dash-H', 6), false)
  assert.equal(tracked(state), undefined)
  assert.equal(bestTime(state, 'dash-H'), 527)
  assert.equal(finishCourse(state, 'dash-H', 5.27), false)
  assert.equal(finishCourse(state, 'dash-H', 4.01), true)
  focus(state, '1')
  focus(state, '2')
  const restored = structuredClone(state)
  assert.equal(bestTime(restored, 'dash-H'), 401)
  assert.equal(bestTime(restored, 'dash-O'), 1400)
  assert.equal(restored.flags.filter(f => f === 'dash-H').length, 1)
  assert.equal(restored.flags.filter(f => f.startsWith('best:dash-H:')).length, 1)
  assert.equal(restored.flags.filter(f => f.startsWith('track:')).length, 1)
  assert.equal(tracked(restored)?.[0], 'q-R1')
  focus(restored)
  assert.equal(tracked(restored), undefined)
})
