let context: AudioContext | undefined
let musicOutput: GainNode | undefined
let effectsOutput: GainNode | undefined
let musicLevel = 1, effectsLevel = 1
let loop: number | undefined
let note = 0
let enabled = true
const chord = [130.81, 196, 246.94, 293.66, 110, 164.81, 220, 261.63]

export function setMix(music: number, effects: number) {
  if (context) {
    if (musicLevel !== music / 100) musicOutput?.gain.setTargetAtTime(music / 100, context.currentTime, .012)
    if (effectsLevel !== effects / 100) effectsOutput?.gain.setTargetAtTime(effects / 100, context.currentTime, .012)
  }
  musicLevel = music / 100
  effectsLevel = effects / 100
}

function tone(frequency: number, duration: number, amplitude: number, delay = 0, output = effectsOutput) {
  if (!context || !output || !enabled || document.hidden) return
  const at = context.currentTime + delay
  const source = context.createOscillator()
  const gain = context.createGain()
  source.frequency.value = frequency
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(amplitude, at + Math.min(duration / 4, 1.2))
  gain.gain.exponentialRampToValueAtTime(.0001, at + duration)
  source.connect(gain).connect(output)
  source.start(at)
  source.stop(at + duration + .01)
}

export function setSound(active: boolean) {
  enabled = active
  if (!active) {
    clearInterval(loop)
    loop = undefined
    if (context) void context.close()
    context = undefined
    musicOutput = effectsOutput = undefined
    return
  }
  if (!window.AudioContext) return
  if (!context) {
    context = new AudioContext()
    const output = context.createGain()
    output.gain.value = .38
    output.connect(context.destination)
    musicOutput = context.createGain()
    effectsOutput = context.createGain()
    musicOutput.gain.value = musicLevel
    effectsOutput.gain.value = effectsLevel
    musicOutput.connect(output)
    effectsOutput.connect(output)
    loop = window.setInterval(() => {
      if (musicLevel) tone(chord[note], 5, .07, 0, musicOutput)
      note = (note + 1) % chord.length
    }, 1900)
  }
  if (context.state === 'suspended') void context.resume()
}

document.addEventListener('visibilitychange', () => {
  if (!context) return
  if (document.hidden) void context.suspend()
  else void context.resume()
})

export function sound(effect: 'press' | 'record' | 'travel' | 'relay' | 'metal' | 'soil' | 'warning') {
  if (!enabled) return
  if (!context) setSound(true)
  if (!effectsLevel) return
  if (effect === 'press') tone(760, .105, .09)
  if (effect === 'warning') {
    tone(483,.18,.12)
    tone(645,.16,.1,.15)
  }
  if (effect === 'relay') {
    tone(160, .08, .24)
    tone(1190, .045, .08, .06)
    tone(96, .9, .15, .09)
  }
  if (effect === 'metal' || effect === 'soil') {
    tone(effect === 'metal' ? 118 : 79, .134, .085)
    if (effect === 'metal') tone(460, .18, .025, .02)
  }
  if (effect === 'record') {
    tone(554, .38, .14)
    tone(830, .55, .10, .115)
  }
  if (effect === 'travel') {
    tone(82, 1.2, .22)
    tone(164, 1.4, .11, .13)
  }
}
