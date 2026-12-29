// One tick is one 60 Hz simulation step, independent of the display rate.
// The aim ends before movement begins, leaving exactly 90 ticks of warning.
const aimTicks=90, dashTicks=24, ventTicks=192
export const switchX=-6, switchZ=6
type Phase='idle'|'aim'|'dash'|'vent'|'offline'
const clamp=(v:number,max:number)=>Math.min(max,Math.max(-max,v))

export class DroneRun {
  phase:Phase='idle'
  x=0
  z=-5
  yaw=Math.PI
  targetX=0
  targetZ=7
  playerX=0
  playerZ=7
  facing=0
  speed=0
  hits=0
  progress=0
  beam=0
  private lock=0
  private tick=0
  private fromX=0
  private fromZ=0
  private pulse=0
  private evade=0
  private recovery=0

  get live(){return this.phase!=='idle'&&this.phase!=='offline'}
  get charged(){return this.pulse>0}
  get seconds(){return ((this.phase==='aim'?aimTicks:this.phase==='dash'?dashTicks:ventTicks)-this.tick)/60}
  get distance(){return Math.hypot(this.playerX-this.x,this.playerZ-this.z)}
  get atSwitch(){return Math.hypot(this.playerX-switchX,this.playerZ-switchZ)<=2}
  get ready(){return this.lock===0}
  get dodgeReady(){return this.recovery===0}
  reset(){
    this.phase='idle'
    this.x=this.playerX=0
    this.z=-5
    this.playerZ=7
    this.yaw=Math.PI
    this.hits=this.pulse=this.progress=this.beam=this.speed=this.facing=0
    this.evade=this.recovery=this.lock=this.tick=0
  }
  start(){
    this.reset()
    this.aim()
  }
  private aim(){
    this.phase='aim'
    this.tick=this.progress=0
    this.fromX=this.x
    this.fromZ=this.z
    const dx=this.playerX-this.x,dz=this.playerZ-this.z
    const d=Math.hypot(dx,dz)
    // At the wall a drone must retreat into the room before charging again.
    const ux=d>.001?dx/d:0,uz=d>.001?dz/d:1
    this.targetX=clamp(this.playerX+ux*2.2,7.55)
    this.targetZ=clamp(this.playerZ+uz*2.2,8.45)
    if(Math.hypot(this.targetX-this.x,this.targetZ-this.z)<.6){
      this.targetX=-this.x
      this.targetZ=-this.z
    }
    this.yaw=Math.atan2(this.x-this.targetX,this.z-this.targetZ)
  }
  dodge(){
    if(!this.live||this.recovery)return
    this.evade=13
    this.recovery=48
  }
  shoot(reach:number){
    if(this.phase!=='vent')return 'closed'
    if(this.lock)return 'cooling'
    if(this.distance>reach)return 'far'
    this.facing=Math.atan2(this.x-this.playerX,this.playerZ-this.z)
    this.lock=29
    this.beam=1
    this.hits++
    if(this.hits<3)return 'hit'
    this.phase='offline'
    return 'tool'
  }
  skill(member:'danbi'|'daon'|'astra',duration:number){
    if(!this.live||member==='astra')return false
    if(member==='danbi'){
      this.pulse=Math.round(duration*60)
      return false
    }
    if(!this.charged||this.phase!=='vent')return false
    this.pulse=0
    this.phase='offline'
    return true
  }
  step(dx:number,dz:number){
    if(this.phase==='offline')return false
    if(this.lock)this.lock--
    if(this.pulse)this.pulse--
    if(this.recovery)this.recovery--
    this.beam=Math.max(0,this.beam-.09)
    const speed=this.evade?15:6.6
    if(this.evade)this.evade--
    const length=Math.hypot(dx,dz)
    this.speed=speed*Math.min(1,length)
    if(length>.08){
      this.facing=Math.atan2(dx,-dz)
      const factor=speed/(60*Math.max(1,length))
      this.playerX=clamp(this.playerX+dx*factor,8.35)
      this.playerZ=clamp(this.playerZ+dz*factor,9.3)
    }
    if(this.phase==='idle')return false
    this.tick++
    if(this.phase==='aim'){
      this.progress=this.tick/aimTicks
      if(this.tick===aimTicks){
        this.phase='dash'
        this.tick=this.progress=0
      }
    }else if(this.phase==='dash'){
      const lastX=this.x,lastZ=this.z
      this.progress=this.tick/dashTicks
      this.x=this.fromX+(this.targetX-this.fromX)*this.progress
      this.z=this.fromZ+(this.targetZ-this.fromZ)*this.progress
      const sx=this.x-lastX,sz=this.z-lastZ
      const px=this.playerX-lastX,pz=this.playerZ-lastZ
      const u=Math.max(0,Math.min(1,(sx*px+sz*pz)/(sx*sx+sz*sz||1)))
      if((px-sx*u)**2+(pz-sz*u)**2<1.3**2){
        this.reset()
        return true
      }
      if(this.tick===dashTicks){
        this.phase='vent'
        this.tick=this.progress=0
      }
    }else{
      this.progress=this.tick/ventTicks
      if(this.tick===ventTicks)this.aim()
    }
    return false
  }
}
