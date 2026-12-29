import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { sessionSlot, profile } from './web-session.mjs'
import { canStream, inspectHost } from '../src/launch.ts'

test('The play button can start locally without an Unreal process or a host API',async()=>{
  for(const request of [
    ()=>Response.json({state:'missing',canImport:true}),
    ()=>Response.json({state:'busy'}),
    ()=>new Response('<html></html>',{headers:{'content-type':'text/html'}}),
    ()=>Response.json({state:'online'},{status:503}),
    ()=>Response.json({state:'unknown'}),
    ()=>{throw new TypeError('offline')}
  ]){
    assert.equal(canStream(await inspectHost(request)),false)
  }
})

test('The web player still prioritizes Unreal when the host can start or resume it',async()=>{
  for(const state of ['idle','starting','bake','compile','online','failed']){
    const result=await inspectHost((path,options)=>{
      assert.equal(path,'/__astranoid')
      assert.equal(options.method,undefined)
      assert.equal(options.cache,'no-store')
      return Response.json({state,canImport:'false'})
    })
    assert.deepEqual(result,{state,canImport:false})
    assert.equal(canStream(result),true)
  }
})

function host(secure=false) {
  let live=false, stops=0
  const jobs=[]
  const slot=sessionSlot({
    available:()=>true,
    start(id) {
      const worker=new EventEmitter()
      jobs.push({id,worker})
      return {worker,release:()=>{stops++}}
    }
  },secure,()=>live)
  const open=(cookie='')=>{
    const req={headers:{cookie}}
    const status=slot.start(req,{setHeader(_,value){req.headers.cookie=value}})
    return {req,status}
  }
  return {slot,jobs,open,online:value=>{live=value},stops:()=>stops}
}

test('Web sessions rejoin only the matching browser and isolate subsequent saves',()=>{
  const h=host(true)
  const first=h.open()
  assert.equal(first.status,'starting')
  assert.match(first.req.headers.cookie,/^__Host-astranoid=[a-f0-9]{48};.*HttpOnly; SameSite=Strict; Secure$/)
  assert.equal(profile(first.req,true),h.jobs[0].id)
  assert.ok(!first.req.headers.cookie.includes(h.jobs[0].id))
  assert.equal(h.slot.canJoin(first.req),false)
  h.online(true)
  assert.equal(h.slot.canJoin(first.req),true)
  assert.equal(h.open(first.req.headers.cookie).status,'online')
  assert.equal(h.open().status,'busy')
  assert.equal(h.slot.canJoin({headers:{cookie:'__Host-astranoid=invalid'}}),false)
  assert.equal(h.jobs.length,1)
  h.slot.onLeave()
  h.slot.onJoin()
  h.slot.stop()
  h.slot.stop()
  assert.equal(h.stops(),1)
  assert.equal(h.slot.canJoin(first.req),false)
  h.jobs[0].worker.emit('close',0)
  assert.equal(h.open().status,'busy')
  h.online(false)
  const second=h.open()
  assert.equal(second.status,'starting')
  assert.notEqual(h.jobs[0].id,h.jobs[1].id)
  h.online(true)
  assert.equal(h.slot.canJoin(first.req),false)
  assert.equal(h.slot.canJoin(second.req),true)
  h.slot.stop()
  h.jobs[1].worker.emit('close',0)
})

test('A failed launch can retry with the same profile. A missing host starts no process',()=>{
  const h=host()
  const {req}=h.open()
  h.jobs[0].worker.emit('close',1)
  assert.equal(h.slot.state(profile(req,false)),'failed')
  assert.equal(h.open(req.headers.cookie).status,'starting')
  assert.equal(h.jobs[0].id,h.jobs[1].id)
  h.slot.stop()
  h.jobs[1].worker.emit('close',0)
  const missing=sessionSlot({available:()=>false},false,()=>false)
  assert.equal(missing.start({headers:{}},{}),'missing')
  assert.equal(missing.canJoin(req),false)
})
