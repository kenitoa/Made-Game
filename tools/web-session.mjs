import { createHash, randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, unlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { streamArgs } from './unreal.mjs'

const randomId = () => randomBytes(24).toString('hex')
const profileId = token => createHash('sha256').update(token).digest('hex')
const cookieName = secure => secure ? '__Host-astranoid' : 'astranoid'

export function profile(request, secure) {
  const name = cookieName(secure) + '='
  const entry = request.headers.cookie?.split(';').map(pair => pair.trim()).find(pair => pair.startsWith(name))
  const token = entry?.slice(name.length)
  return token && /^[0-9a-f]{48}$/.test(token) ? profileId(token) : undefined
}

// Only the server supplies the executable, argument list, profile root and
// signalling port. The browser never sends a save file or a process command.
export function packagedGame(port) {
  const executable = resolve(process.env.ASTRANOID_GAME || 'Unreal/Saved/WebBuild/Windows/Astranoid.exe')
  const profiles = resolve(process.env.ASTRANOID_DATA || 'Unreal/Saved/WebSessions')
  return {
    available: () => existsSync(executable),
    start(id) {
      const directory = join(profiles,id).replaceAll('\\','/')
      mkdirSync(directory,{recursive:true})
      const run = randomId()
      const lease = join(directory,run+'.active')
      writeFileSync(lease,'',{flag:'wx'})
      const worker = spawn(executable,['-UserDir='+directory,'-AstroWeb',...streamArgs(port)],{
        windowsHide:true, stdio:'inherit',
        env:{...process.env,ASTRANOID_PROFILE_DIR:directory,ASTRANOID_RUN:run}
      })
      // EndPlay commits the last save on a normal exit. A stale lease also
      // lets a packaged game release the GPU if its web host crashes.
      const heartbeat = setInterval(()=>{
        try {
          const now = new Date()
          utimesSync(lease,now,now)
        } catch { clearInterval(heartbeat) }
      },15000)
      let released = false
      const release = () => {
        if (released) return
        released = true
        clearInterval(heartbeat)
        try { unlinkSync(lease) } catch (error) { if (error.code!=='ENOENT') console.error(error.message) }
      }
      worker.once('close',release)
      process.once('exit',release)
      worker.once('close',()=>process.off('exit',release))
      return {worker,release}
    }
  }
}

// One GPU process per host. A disconnected tab has a grace period, but a
// different browser is never attached to the previous player's world.
export function sessionSlot(runtime, secure, online) {
  let current, timer, lastFailure
  function stop() {
    clearTimeout(timer)
    if (!current || current.stopping) return
    current.stopping = true
    current.release()
  }
  function arm(delay) {
    clearTimeout(timer)
    timer = setTimeout(stop,delay)
    timer.unref()
  }
  function state(id) {
    if (current) {
      if (current.id!==id || current.stopping) return 'busy'
      return online() ? 'online' : 'starting'
    }
    if (!runtime.available()) return 'missing'
    if (online()) return 'busy'
    return id && lastFailure===id ? 'failed' : 'idle'
  }
  function start(request,response) {
    let id = profile(request,secure)
    if (!['idle','failed'].includes(state(id))) return state(id)
    if (!id) {
      const token = randomId()
      id = profileId(token)
      response.setHeader('Set-Cookie',cookieName(secure)+'='+token+
        '; Max-Age=31536000; Path=/; HttpOnly; SameSite=Strict'+(secure?'; Secure':''))
    }
    lastFailure = undefined
    try {
      const job = runtime.start(id)
      current = {id,...job,stopping:false}
      arm(180000)
      job.worker.once('error',error => console.error('Unreal 실행 실패',error.message))
      job.worker.once('close',code => {
        clearTimeout(timer)
        if (code!==0) lastFailure=id
        current=undefined
      })
    } catch (error) {
      lastFailure=id
      console.error('게임 서버 준비 실패',error.message)
    }
    return state(id)
  }
  return {
    start, stop, state,
    canJoin:request => state(profile(request,secure))==='online',
    onJoin:()=>clearTimeout(timer),
    onLeave:()=>{ if (current && !current.stopping) arm(30000) },
  }
}
