import test from 'node:test'
import assert from 'node:assert/strict'
import { DroneRun } from '../src/drone.ts'

function exposed(){
  const run=new DroneRun()
  run.start()
  for(let i=0;i<114;i++)assert.equal(run.step(i<26?1:0,0),false)
  assert.equal(run.phase,'vent')
  return run
}
test('alarm locks the target for 1.5 seconds, collision returns to the entrance',()=>{
  const run=new DroneRun()
  run.start()
  for(let i=0;i<89;i++)run.step(0,0)
  assert.equal(run.phase,'aim')
  assert.equal(run.shoot(20),'closed')
  run.step(0,0)
  assert.equal(run.phase,'dash')
  let crashed=false
  for(let i=0;i<24;i++)crashed ||= run.step(0,0)
  assert.ok(crashed)
  assert.deepEqual([run.phase,run.playerX,run.playerZ,run.hits],['idle',0,7,0])
})
test('cooling fins require three deliberate ranged hits and reject repeat input',()=>{
  const run=exposed()
  assert.equal(run.shoot(1),'far')
  for(const result of ['hit','hit','tool']){
    assert.equal(run.shoot(8),result)
    assert.notEqual(run.shoot(8),'hit')
    for(let i=0;i<29;i++)run.step(0,0)
  }
  assert.equal(run.phase,'offline')
  assert.equal(run.hits,3)
})
test('a pulse must still be live when the fan cools exposed fins',()=>{
  const run=exposed()
  assert.equal(run.skill('daon',4),false)
  run.skill('danbi',1)
  for(let i=0;i<60;i++)run.step(0,0)
  assert.equal(run.skill('daon',4),false)
  run.skill('danbi',6)
  assert.ok(run.skill('daon',4))
  assert.equal(run.phase,'offline')
  assert.ok(!run.skill('daon',4))
})
