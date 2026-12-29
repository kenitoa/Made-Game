import { Logger as protocol, LogLevel } from '@epicgames-ps/lib-pixelstreamingcommon-ue5.7'
import { Logger, SignallingServer } from '@epicgames-ps/lib-pixelstreamingsignalling-ue5.7'

// Don't print SDP, ICE credentials or per-message stacks in production.
export function signalling({streamerPort=8888,...players}) {
  Logger.level='warn'
  protocol.InitLogging(LogLevel.Warning,false)
  const host='127.0.0.1'
  const signal=new SignallingServer({
    streamerPort,maxSubscribers:1,playerKeepaliveTimeout:90000,
    peerOptions:{iceServers:[]},
    streamerWsOptions:{host,verifyClient:({origin})=>
      (!origin || origin==='http://'+host+':'+streamerPort) && !signal.streamerRegistry.streamers.length},
    ...players
  })
  return signal
}
