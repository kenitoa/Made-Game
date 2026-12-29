import * as T from 'three'
import { Part, type createAvatar } from './avatar'

type CrewId = 'serin' | 'garam' | 'danbi'
type Avatar = ReturnType<typeof createAvatar>

const ink = 0x192337
const pearl = 0xfff5e7
const silver = 0xa8b6cb
const amber = 0xff8c2d
const teal = 0x57ffe8
const plum = 0x352335

function joint(root: T.Object3D, name: string) {
  return root.getObjectByName(name) as T.Mesh<T.BufferGeometry, T.Material>
}

// Serin shares the swept locks and tangent buffers with Astra. Only the
// colour stream is local, so switching the playable crew cannot tint her.
function lilac(mesh: T.Mesh) {
  const original = mesh.geometry
  const tint = new T.BufferGeometry()
  tint.setIndex(original.index)
  for (const [name, attr] of Object.entries(original.attributes)) {
    if (name !== 'color') tint.setAttribute(name, attr)
  }
  const colors = original.getAttribute('color')
  const output = new T.BufferAttribute(new Uint8Array(colors.count * 3), 3, true)
  const shadow = new T.Color(0x726490), light = new T.Color(0xefeaff), tone = new T.Color()
  for (let i = 0; i < colors.count; i++) {
    const r = colors.getX(i), g = colors.getY(i), b = colors.getZ(i)
    if (b > r) {
      const blend = T.MathUtils.clamp((r + g + b) * 2.9, 0, 1)
      tone.lerpColors(shadow, light, blend)
      output.setXYZ(i, tone.r, tone.g, tone.b)
    } else output.setXYZ(i, r, g, b)
  }
  mesh.geometry = tint.setAttribute('color', output)
}

function controller(avatar: Avatar, head: T.Mesh, pony: T.Mesh, fabric: T.Material) {
  // Use the violet eyes together with their own eyelid and cheek profile.
  avatar.setMember('danbi')
  head.geometry = joint(avatar.root, 'Head').geometry
  joint(head, 'Eyes').geometry = joint(avatar.root, 'Eyes').geometry
  lilac(joint(head, 'Crown'))
  lilac(pony)
  pony.position.set(-.008, .103, .082)
  pony.scale.set(.94, .64, .78)

  const radio = new Part('enamel')
  for (const s of [-1, 1]) {
    radio.oval(ink, [s * .112, -.007, .008], [.022, .042, .037])
    radio.finish = 'alloy'
    radio.oval(amber, [s * .126, -.007, .008], [.011, .034, .031])
    radio.finish = 'seal'
    radio.oval(ink, [s * .13, -.007, .008], [.011, .026, .024])
    radio.finish = 'lamp'
    radio.oval(teal, [s * .14, -.007, .008], [.002, .007, .007], 0, 6)
    radio.finish = 'enamel'
    radio.rod(ink, [s * .111, .006, .016], [s * .105, .072, .031], .008)
    radio.rod(amber, [s * .105, .072, .031], [s * .066, .126, .036], .006)
  }
  radio.rod(ink, [.121, -.027, -.004], [.094, -.066, -.061], .004)
  radio.rod(ink, [.094, -.066, -.061], [.051, -.068, -.108], .003)
  radio.oval(ink, [.047, -.068, -.109], [.015, .007, .007], -.45, 8)
  radio.finish = 'lamp'
  radio.oval(teal, [.043, -.067, -.116], [.004, .003, .002], 0, 6)
  radio.mesh(head, fabric)
}

function mechanic(head: T.Mesh, body: T.Mesh<T.BufferGeometry, T.Material>) {
  const cut = new Part()
  const tones = [0x321e29, 0x432a2f, 0x542e2e, 0x37202a]
  cut.oval(tones[1], [0, .068, .011], [.094, .077, .106], 0, 16)
  cut.oval(tones[0], [0, .014, .059], [.088, .099, .073], 0, 12)
  // Layer short, broken tufts over the nape and temples.
  for (let i = -8; i <= 8; i++) {
    const a = .215 * i, x = Math.sin(a), z = Math.cos(a)
    const tip = i % 2 ? .126 : .108
    const y = -.074 + Math.abs(i) * .008
    cut.lock(tones[(8 + i) % 4], [
      [.038 * x, .137, .029 * z + .004, .028, .011],
      [.084 * x, .087, .092 * z + .018, .03, .021],
      [.097 * x, .028, .11 * z + .011, .022, .02],
      [tip * x, y + .019, z * tip + .019, .013, .009],
      [tip * x - .021 * z, y, z * tip + .033, 0, 0],
    ], a, 5)
  }
  // Side part with asymmetric silhouettes at the brow and crown.
  for (let i = -4; i <= 4; i++) {
    const side = i >= 0 ? 1 : -1
    const x = i / 4
    const y = .017 + .019 * Math.abs(x) + .011 * Math.cos(i * 2.65)
    cut.lock(tones[(i + 4) % 4], [
      [-.031, .133, -.023, .021, .012],
      [.048 * x - .015, .108, -.071, .029, .022],
      [.077 * x, .077, -.102 + .046 * x * x, .022, .014],
      [.082 * x + .013 * side, .052, -.113 + .052 * x * x, .014, .009],
      [.083 * x + side * .005, y, -.105 + .048 * x * x, 0, 0],
    ], -x * .86, 6)
    const lift = i % 2 ? .012 : -.008
    const sweep = .02 * Math.cos(i * .8)
    cut.lock(tones[(i + 5) % 4], [
      [-.018, .098, -.02, .029, .013],
      [.079 * x, .124 - .034 * x * x, -.028 * Math.cos(i), .031, .024],
      [.092 * x + sweep, .138 - .059 * x * x, .013 * Math.sin(i), .022, .017],
      [.105 * x + sweep + .007, .153 - .06 * x * x + lift, .052 - .028 * Math.cos(i), 0, 0],
    ], .46 * side, 5)
  }
  for (const side of [-1, 1]) {
    cut.lock(tones[1], [
      [side * .064, .102, -.054, .024, .017],
      [side * .087, .058, -.061, .026, .015],
      [side * .092, .021, -.054, .015, .011],
      [side * .084, -.022, -.047, 0, 0],
    ], side * -.91, 6)
  }
  joint(head, 'Crown').geometry = cut.geometry()
  const headset = new Part('seal')
  headset.shell(ink, [[.497, .136, .112], [.52, .135, .114], [.525, .123, .106]], 14)
  for (const s of [-1, 1]) {
    const x = s * .103
    headset.finish = 'seal'
    headset.oval(ink, [x, .477, -.098], [.052, .059, .04])
    headset.finish = 'alloy'
    headset.oval(silver, [x, .477, -.122], [.043, .052, .023])
    headset.finish = 'enamel'
    headset.oval(ink, [x, .477, -.13], [.037, .046, .02])
    headset.finish = 'lamp'
    headset.rod(amber, [x - .021, .471, -.148], [x + .021, .483, -.148], .004)
  }
  headset.mesh(body, body.material)
}

// Beyond conversation distance, keep the insignia, jacket cut, coiffure and
// boots in one draw instead of submitting every moving joint and eyelid.
function silhouette(id: CrewId, root: T.Group, fabric: T.Material) {
  const p = new Part('fabric')
  const serin = id === 'serin', garam = id === 'garam'
  const hair = serin ? 0xc9b8e9 : garam ? 0x432a2f : plum
  const jacket = serin ? pearl : garam ? 0xdf6025 : 0x17626b
  const skin = garam ? 0xeeb384 : 0xffdcc8
  const collar = serin ? 0xff6324 : ink
  p.shell(ink, [[.86, .15, .11], [.98, .15, .11], [1.14, .12, .092]], 10)
  p.shell(jacket, [[1.09, .14, .092], [1.29, .168, .139], [1.39, .19, .11], [1.44, .072, .075]], 10)
  p.shell(silver, [[.951, .157, .12], [.983, .151, .12]], 10)
  p.oval(ink, [0, 1.24, .135], [.134, .156, .083], 0, 8)
  p.rod(skin, [0, 1.43, 0], [0, 1.56, 0], .054)
  p.rod(ink, [0, 1.13, -.103], [0, 1.31, -.146], .012)
  p.oval(collar, [0, 1.425, -.012], [.12, .053, .12], 0, 8)
  p.oval(ink, [0, 1.319, -.136], [.031, .035, .015], 0, 6)
  p.oval(amber, [0, 1.319, -.153], [.016, .021, .005], 0, 6)
  p.oval(amber, [0, .968, -.124], [.036, .022, .01], 0, 6)
  if (!garam) {
    p.shell(serin ? 0x233557 : jacket, [[serin ? .75 : .695, .232, .178], [.939, .151, .117]], 12)
    if (serin) p.shell(pearl, [[.546, .222, .071, .133], [.94, .142, .037, .109]], 8)
  }
  for (const s of [-1, 1]) {
    const x = s * .084
    p.rod(ink, [x, .091, 0], [x, .873, 0], .051, .083)
    p.rod(pearl, [x, .18, 0], [x, .414, 0], .054, .076)
    p.oval(ink, [x, .061, -.043], [.068, .061, .13], 0, 6)
    p.rod(ink, [s * .221, 1.08, .024], [s * .18, 1.384, 0], .057, .067)
    p.oval(pearl, [s * .18, 1.336, 0], [.072, .092, .082], 0, 8)
    p.rod(0x167a88, [s * .196, 1.224, 0], [s * .191, 1.257, 0], .067)
    p.rod(ink, [s * .081, 1.11, -.085], [s * .107, 1.293, -.111], .009)
    p.rod(ink, [s * .107, 1.293, -.111], [s * .148, 1.419, -.067], .009)
    p.rod(0x167a88, [x, .344, 0], [x, .362, 0], .075)
    p.rod(pearl, [s * .242, .853, 0], [s * .221, 1.08, .02], .037, .052)
    p.oval(ink, [s * .247, .792, -.014], [.034, .072, .042], 0, 6)
    if (garam) p.oval(ink, [s * .106, 1.394, -.11], [.054, .056, .037], 0, 6)
  }
  p.oval(skin, [0, 1.606, -.034], [.106, .117, .101], 0, 12)
  p.oval(hair, [0, 1.693, -.002], [.134, .088, .132], 0, 10)
  p.oval(hair, [0, 1.61, .052], [.122, serin || garam ? .116 : .162, .088], 0, 8)
  for (const s of [-1, 1]) {
    p.oval(ink, [s * .043, 1.613, -.129], [.019, .012, .006], 0, 6)
    p.rod(ink, [s * .021, 1.628, -.136], [s * .057, 1.632, -.124], .004)
    p.rod(hair, [s * .103, 1.69, -.049], [s * .115, garam ? 1.598 : 1.486, -.073], .039, .008)
    if (serin) p.oval(ink, [s * .131, 1.61, -.006], [.031, .047, .045], 0, 6)
  }
  for (let i = -2; i <= 2; i++) {
    const x = i * .035
    p.rod(hair, [x * .85, 1.722, -.079], [x, 1.632 + .02 * Math.abs(i % 2), -.136 + x * x * 6], .033, .002)
  }
  p.rod(0x743742, [-.016, 1.555, -.124], [.016, 1.555, -.124], .003)
  if (serin) {
    p.rod(ink, [.138, 1.61, -.015], [.053, 1.544, -.138], .006)
    p.shell(hair, [[1.343, .012, .012, .37, .113], [1.561, .091, .051, .268, .159],
      [1.739, .073, .112, .178, .039], [1.778, .019, .021, .121]], 8)
  }
  const model = p.mesh(root, fabric)
  model.rotation.y = Math.PI
  return model
}

export function createCrew(avatar: Avatar, id: CrewId) {
  const root = new T.Group()
  root.name = id
  avatar.setMember(id === 'serin' ? 'astra' : id === 'garam' ? 'daon' : 'danbi')
  const rig = avatar.root.clone()
  rig.rotation.y = Math.PI
  root.add(rig)
  const body = joint(rig, 'Body'), head = joint(rig, 'Head')
  const eyes = joint(head, 'Eyes'), pony = joint(head, 'Ponytail')
  for (const node of body.children) if (node.name === 'Scarf') node.visible = false
  if (id === 'serin') {
    controller(avatar, head, pony, body.material)
    root.scale.set(.97, .99, .97)
  } else if (id === 'garam') {
    mechanic(head, body)
    root.scale.set(1.115, 1.055, 1.07)
    head.scale.x *= .94
  } else root.scale.setScalar(.968)
  const far = silhouette(id, root, body.material)
  const offset = id === 'serin' ? .82 : id === 'garam' ? 2.04 : 3.14
  rig.visible = false
  function step(time: number, distanceSq: number) {
    // Hysteresis avoids switches when standing at the boundary.
    rig.visible = distanceSq < (rig.visible ? 14 * 14 : 12 * 12)
    far.visible = !rig.visible
    if (far.visible) return
    const t = time + offset
    const breath = Math.sin(t * 2.17)
    body.position.y = .003 + .003 * breath
    body.rotation.z = .009 * Math.sin(t * .85)
    head.rotation.set(.015 * breath - .017, .037 * Math.cos(t * .94), .021 * Math.sin(t * .77))
    const blink = (t + .23 * Math.sin(t * .65)) % 4.4
    eyes.morphTargetInfluences![0] = 1 - T.MathUtils.smoothstep(Math.abs(blink - .1), 0, .1)
    if (pony.visible) pony.rotation.set(.044 * breath, .094 * Math.cos(t * 2.15), .036 * Math.sin(t * 2.7))
  }
  return { root, step }
}
