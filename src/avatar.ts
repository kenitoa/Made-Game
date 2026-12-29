import * as THREE from 'three'

type Point = [x: number, y: number, z: number]
type Ring = [y: number, width: number, depth: number, z?: number, x?: number]
type Lock = [x: number, y: number, z: number, width: number, thickness: number]

const ink = 0x152137
const navy = 0x233557
const blue = 0x365378
const chalk = 0xf7f3e9
const silver = 0xbacfe0
const teal = 0x148f9d
const cyan = 0x77faff
const orange = 0xff6324
const gold = 0xffbc4c
const skin = 0xffe3d4
const hair = 0x243458
const ice = 0x19233e
const tau = Math.PI * 2

// Metalness, roughness, surface detail and emission. The same channels
// survive the Unreal mesh export. Cloth and its trim share one draw call.
const finishes = {
  enamel: [38, 91, 0, 0],
  pack: [82, 109, 64, 0],
  alloy: [193, 67, 0, 0],
  seal: [3, 169, 0, 0],
  lamp: [12, 43, 0, 206],
  fabric: [0, 196, 160, 0],
  coat: [0, 171, 205, 0],
  scarf: [0, 152, 255, 0],
} as const
type Finish = keyof typeof finishes

function coating(finish: Finish, color: number) {
  if (finish === 'coat') return finishes.coat
  if (color === cyan) return finishes.lamp
  if (color === silver || color === gold) return finishes.alloy
  if (color === ink && finish !== 'pack') return finishes.seal
  return finishes[finish]
}

export type Member = 'astra' | 'danbi' | 'daon'

// The three crew share joint positions and limb meshes. Palette entries only
// affect the fitted pieces that change with their occupation.
const crew = {
  astra: { skin, iris: 0x13a89f, glow: 0xa1fff6, brow: 0x382437, lip: 0x70313c, jacket: chalk, binding: teal, belt: blue, shell: navy },
  danbi: { skin: 0xffdcc8, iris: 0x9064d9, glow: 0xf7b5ff, brow: 0x39213e, lip: 0x713143, jacket: 0x17626b, binding: silver, belt: 0x317981, shell: 0x152f3f },
  daon: { skin: 0xeeb384, iris: 0xd47d15, glow: 0xffdd7b, brow: 0x43232b, lip: 0x6b2e38, jacket: 0xdf6025, binding: 0xffd994, belt: 0xa34523, shell: 0x383f4e },
}

// Build one indexed, vertex-coloured mesh per joint, including its trim and fasteners.
export class Part {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private tint = new THREE.Color()
  private fibres?: number[]
  private motion?: number[]
  private coatings?: (typeof finishes)[Finish][]

  finish?: Finish

  constructor(finish?: Finish) { this.finish = finish }

  get vertexCount() { return this.positions.length / 3 }

  vertex([x, y, z]: Point, color: number, light = 1, offset?: Point) {
    this.tint.setHex(color).multiplyScalar(light)
    if (this.finish) (this.coatings ??= []).push(coating(this.finish, color))
    this.colors.push(Math.min(65535, this.tint.r * 65535), Math.min(65535, this.tint.g * 65535),
      Math.min(65535, this.tint.b * 65535))
    if (offset) {
      const morph = this.motion ??= []
      const index = this.positions.length
      morph[index] = offset[0]
      morph[index + 1] = offset[1]
      morph[index + 2] = offset[2]
    }
    this.positions.push(x, y, z)
    return this.positions.length / 3 - 1
  }

  private stitch(start: number, columns: number, rows: number, closed: boolean) {
    for (let row = 0; row < rows - 1; row++) {
      const base = start + row * columns
      for (let col = 0; col < (closed ? columns : columns - 1); col++) {
        const left = base + col
        const right = base + (col + 1) % columns
        this.indices.push(left, right, left + columns, right, right + columns, left + columns)
      }
    }
  }

  patch(color: number, points: Point[]) {
    const start = this.positions.length / 3
    for (const point of points) this.vertex(point, color)
    for (let i = 2; i < points.length; i++) this.indices.push(start, start + i - 1, start + i)
  }

  // Horizontal elliptical sections, bottom to top. An offset shifts the centre line.
  shell(color: number, rings: Ring[], segments = 12) {
    const start = this.positions.length / 3
    for (const [y, width, depth, z = 0, x = 0] of rings) {
      for (let i = 0; i < segments; i++) {
        const angle = i * tau / segments
        this.vertex([x + width * Math.sin(angle), y, z + depth * Math.cos(angle)], color)
      }
    }
    this.stitch(start, segments, rings.length, true)
  }

  oval(color: number, [x, y, z]: Point, [width, height, depth]: Point, yaw = 0, segments = 10) {
    const start = this.positions.length / 3
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const rows = Math.ceil(segments * .6)
    for (let row = 0; row <= rows; row++) {
      const latitude = Math.PI * (row / rows - .5)
      const radius = Math.cos(latitude)
      for (let i = 0; i < segments; i++) {
        const a = i * tau / segments
        const u = width * radius * Math.sin(a)
        const v = depth * radius * Math.cos(a)
        this.vertex([x + c * u + s * v, y + height * Math.sin(latitude), z - s * u + c * v], color)
      }
    }
    this.stitch(start, segments, rows + 1, true)
  }

  // A tube between two points. Used for garment piping, armour seams and wing spars.
  rod(color: number, a: Point, b: Point, radius: number, endRadius = radius) {
    const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize()
    const u = new THREE.Vector3(0, 1, 0)
    if (Math.abs(axis.y) > .98) u.set(1, 0, 0)
    u.cross(axis).normalize()
    const v = new THREE.Vector3().crossVectors(axis, u)
    const start = this.positions.length / 3
    for (const point of [a, b]) {
      for (let i = 0; i < 6; i++) {
        const angle = i * tau / 6
        const r = point === a ? radius : endRadius
        const p = new THREE.Vector3(...point).addScaledVector(u, r * Math.cos(angle)).addScaledVector(v, r * Math.sin(angle))
        this.vertex([p.x, p.y, p.z], color)
      }
    }
    this.stitch(start, 6, 2, true)
  }

  // A grid with shared normals for soft fabric, eyelids and sculpted surfaces.
  surface(cols: number, rows: number, sample: (u: number, v: number) => [Point, number, number?, Point?], closed = false) {
    const start = this.positions.length / 3
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        this.vertex(...sample(x / (closed ? cols : cols - 1), y / (rows - 1)))
      }
    }
    this.stitch(start, cols, rows, closed)
  }

  // Smooth tapered ribbons of hair, with a darker root and longitudinal highlights.
  lock(color: number, path: Lock[], yaw = 0, segments = 8) {
    const start = this.positions.length / 3
    const last = (path.length - 1) * 2
    for (let j = last; j >= 0; j--) {
      const k = j >> 1
      const [x, y, z, width, depth] = j % 2 ? path[k].map((n, axis) =>
        (9 * (n + path[k + 1][axis]) - path[Math.max(0, k - 1)][axis]
          - path[Math.min(path.length - 1, k + 2)][axis]) / 16) : path[k]
      // Store one packed tangent and a cross-strand coordinate. This is
      // independent of character rotation and follows each swept lock.
      const fibres = this.fibres ??= []
      const prev = path[Math.max(0, k - 1)]
      const next = path[Math.min(path.length - 1, k + 1)]
      const dx = next[0] - prev[0], dy = next[1] - prev[1], dz = next[2] - prev[2]
      // Orient the thickness axis perpendicular to the stroke. At the
      // crown the tangent is almost horizontal, so a vertical offset keeps
      // the tuft rounded as it turns down towards the face.
      const cosine = Math.cos(yaw), sine = Math.sin(yaw)
      const across = dx * sine + dz * cosine
      const length = Math.max(.0001, Math.hypot(dy, across))
      const up = across / length, out = -dy / length
      const scale = 127 / Math.max(.0001, Math.hypot(dx, dy, dz))
      for (let i = 0; i < segments; i++) {
        const a = tau * i / segments
        const u = width * Math.sin(a)
        const v = depth * Math.cos(a)
        const index = this.positions.length / 3 * 4
        fibres[index] = dx * scale
        fibres[index + 1] = dy * scale
        fibres[index + 2] = dz * scale
        fibres[index + 3] = Math.sin(a) * 127
        const sheen = (.7 + .29 * Math.abs(Math.cos(a)) + (i === 1 ? .14 : 0)) * (.83 + .17 * j / last)
        this.vertex([x + u * cosine + v * out * sine, y + v * up, z + v * out * cosine - u * sine], color, sheen)
      }
    }
    this.stitch(start, segments, last + 1, true)
  }

  geometry(shape?: Member) {
    const geometry = new THREE.BufferGeometry()
    // The only part spanning more than one metre from a joint is a wing.
    // Signed normalized positions preserve 0.031 mm steps everywhere else.
    const compact = this.positions.every(n => Math.abs(n) <= 1)
    const positions = compact ? Int16Array.from(this.positions, n => Math.round(n * 32767)) : new Float32Array(this.positions)
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3, compact))
    geometry.setAttribute('color', new THREE.Uint16BufferAttribute(this.colors, 3, true))
    if (this.coatings) {
      const surface = new Uint8Array(this.coatings.length * 4)
      for (let i = 0; i < this.coatings.length; i++) surface.set(this.coatings[i], i * 4)
      geometry.setAttribute('finish', new THREE.BufferAttribute(surface, 4, true))
    }
    geometry.setIndex(this.indices)
    if (shape && shape !== 'astra') {
      const pos = geometry.getAttribute('position')
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
        const jaw = THREE.MathUtils.smoothstep(-y, .022, .102)
        const cheek = Math.exp(-(((y + .032) / .027) ** 2))
        const bridge = Math.exp(-((x / .016) ** 2 + ((y + .03) / .025) ** 2))
        const narrow = shape === 'danbi'
        pos.setXYZ(i, x * (1 + jaw * (narrow ? -.09 : .14) + cheek * (narrow ? .042 : .022)),
          y + jaw * (narrow ? .005 : -.004), z + (z < 0 ? bridge * (narrow ? .004 : -.003) : 0))
      }
    }
    if (this.fibres) {
      const fibres = new Int8Array(this.positions.length / 3 * 4)
      fibres.set(this.fibres)
      geometry.setAttribute('fibre', new THREE.BufferAttribute(fibres, 4, true))
    }
    if (this.motion) {
      // Morph offsets are relative. An absent component is a stationary vertex.
      const shifts = new Int16Array(this.positions.length)
      for (let i = 0; i < this.motion.length; i++) shifts[i] = Math.round((this.motion[i] || 0) * 32767)
      geometry.morphAttributes.position = [new THREE.BufferAttribute(shifts, 3, true)]
      geometry.morphTargetsRelative = true
    }
    geometry.computeVertexNormals()
    const normal = geometry.attributes.normal.array
    geometry.setAttribute('normal', new THREE.BufferAttribute(Int16Array.from(normal, x => x * 32767), 3, true))
    return geometry
  }

  mesh(parent: THREE.Object3D, material: THREE.Material, at: Point = [0, 0, 0]) {
    const mesh = new THREE.Mesh(this.geometry(), material)
    mesh.position.set(...at)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
}

function star(part: Part, [x, y, z]: Point, size: number, yaw: number) {
  const point = (i: number): Point => {
    const a = i * Math.PI / 4
    const radius = i % 2 ? size * .33 : size
    const u = radius * Math.sin(a)
    return [x + Math.cos(yaw) * u, y + radius * Math.cos(a), z - Math.sin(yaw) * u]
  }
  const center: Point = [x + .011 * Math.sin(yaw), y, z + .011 * Math.cos(yaw)]
  for (let i = 0; i < 8; i++) part.patch(i % 2 ? orange : gold, [center, point(i), point(i + 1)])
}

// The cheek tapers into a short chin. Keep the eye plane broad enough that
// the illustrated lids remain legible in a three-quarter view.
const skull: Ring[] = [
  [-.102, .001, .003, -.069], [-.099, .013, .025, -.049], [-.094, .024, .046, -.031],
  [-.085, .037, .061, -.018], [-.075, .049, .071, -.011], [-.068, .055, .075, -.009],
  [-.062, .061, .08, -.006], [-.054, .066, .083, -.004], [-.046, .070, .086, -.002],
  [-.041, .072, .087, -.002], [-.037, .074, .088, -.001], [-.033, .075, .089, -.001],
  [-.026, .077, .09], [-.018, .078, .091], [-.009, .078, .091], [0, .078, .092],
  [.011, .078, .093], [.021, .078, .094], [.041, .077, .093], [.066, .075, .086, .002],
  [.088, .062, .071, .005], [.108, .042, .046, .009], [.119, 0, 0, .009],
]

function relief(x: number, y: number) {
  // Give the nose a small wedge in profile without carving the eye sockets.
  const bridge = Math.exp(-((x / .008) ** 2))
  return bridge * (.006 * Math.exp(-(((y + .027) / .025) ** 2))
    + .008 * Math.exp(-(((y + .037) / .007) ** 2)))
}

function faceZ(x: number, y: number) {
  const i = skull.findIndex(row => row[0] > y)
  const [a, w, d, z = 0] = skull[i - 1]
  const [b, w2, d2, z2 = 0] = skull[i]
  const t = (y - a) / (b - a)
  const u = x / (w + (w2 - w) * t)
  return z + (z2 - z) * t - (d + (d2 - d) * t) * Math.sqrt(1 - u * u) - relief(x, y)
}

// Paint the eyes on curved geometry. All layers fold to the very same lash
// curve at full blink so there is no visible iris through the closed lid.
function drawEye(head: Part, eyes: Part, id: Member, side: number) {
  const profile = crew[id]
  const daon = id === 'daon'
  const danbi = id === 'danbi'
  const slant = danbi ? .0047 : daon ? .0036 : .0022
  const center = .032
  const width = daon ? .0203 : .0217
  const height = daon ? .72 : danbi ? .91 : 1
  const axis = (t: number) => -.009 + slant * t
  const spread = (t: number) => height * Math.max(0, 1 - t * t) ** .73
  const upper = (t: number) => axis(t) + (.013 - .0018 * t) * spread(t)
  const lower = (t: number) => axis(t) - (.0107 + .001 * t) * spread(t)
  const close = (t: number) => axis(t) - .005 * spread(t)
  const lash = daon ? 0x371d23 : 0x1b1224
  const at = (x: number, y: number, depth: number, color: number, light = 1): [Point, number, number, Point] => {
    const t = (side * x - center) / width
    return [[x, y, faceZ(x, y) - depth], color, light, [0, close(t) - y, 0]]
  }
  eyes.surface(19, 5, (u, v) => {
    const t = (1 - u * 2) * side
    const x = side * (center + width * t)
    const y = lower(t) * (1 - v) + upper(t) * v
    return at(x, y, .001, v === 1 ? 0xb6afc8 : 0xfff9f8)
  })
  const irisX = .0307 * side
  const irisY = -.0069
  const rings = [0, .35, .46, .52, .74, .87, .92, 1]
  eyes.surface(24, rings.length, (u, v) => {
    const row = Math.round(v * (rings.length - 1))
    const a = tau * u
    const r = rings[row]
    const x = irisX - .0111 * height ** .42 * r * Math.sin(a)
    const t = (x * side - center) / width
    const y = THREE.MathUtils.clamp(irisY + height * .0136 * r * Math.cos(a), lower(t), upper(t))
    const pupil = row <= 2 || row === 7
    const color = pupil ? 0x171429 : row === 5 && y < -.012 ? profile.glow : profile.iris
    const brightness = pupil ? 1 : (.09 + 1.37 * THREE.MathUtils.smoothstep(-y, .003, .018))
      * (row === 6 ? .52 : 1) * (.99 + .15 * Math.sin(7 * a))
    return at(x, y, .0019 + (1 - r) * .0008, color, brightness)
  }, true)
  for (const [x, y, radius] of [[-.005, .0048, .00282], [.004, -.006, .00144], [-.001, .0066, .00085]]) {
    eyes.surface(10, 2, (u, v) => at(irisX + x + v * radius * Math.sin(tau * u),
      irisY + height * (y + v * radius * Math.cos(tau * u)), .003, 0xffffff), true)
  }

  // Ink strokes are separate from the cornea. Preserve their thickness and
  // the flick at the temple when the eyelids move.
  for (const top of [true, false]) {
    eyes.surface(23, 3, (u, v) => {
      const t = -1 + (side > 0 ? 1 - u : u) * (top ? 2.25 : 2)
      const x = side * (center + width * t)
      const edge = top ? upper(t) : lower(t)
      const stroke = top ? .0034 * (1 + .36 * t) * Math.min(1, (t + 1) * 3, (1.25 - t) * 3.8)
        : .00115 * Math.min(1, (t + 1) * 3)
      const offset = stroke * (v - .42) + (top ? .0031 * Math.max(0, t) ** 5 : 0)
      const y = edge + offset
      const color = top ? lash : t < .3 ? (daon ? 0xa55741 : 0xe29691) : profile.brow
      return [[x, y, faceZ(x, y) - .0036], color, 1, [0, close(t) - edge, 0]]
    })
  }
  head.surface(18, 3, (u, v) => {
    const t = side > 0 ? 1 - u : u
    const x = side * (.014 + t * .043)
    const y = (daon ? .010 : .014) + (daon ? .006 : .004) * Math.sin(t * Math.PI)
      + (danbi ? .001 : daon ? .0014 : -.002) * t + (daon ? .0041 : .0027) * v * (1 - t ** 3)
    return [[x, y, faceZ(x, y) - .001], profile.brow]
  })
  head.surface(14, 2, (u, v) => {
    const t = (side > 0 ? 1 - u : u) * 1.49 - .82
    const x = side * (center + width * t)
    const y = upper(t) + .0056 + v * .00074
    return [[x, y, faceZ(x, y) - .001], daon ? 0xac664b : 0xc8827d]
  })
}

function makeHead(id: Member) {
  const profile = crew[id]
  const head = new Part()
  const eyes = new Part()
  const daon = id === 'daon'
  head.surface(54, skull.length, (u, t) => {
    const [y, w, d, z = 0] = skull[Math.round(t * (skull.length - 1))]
    const a = tau * u + .54 * Math.sin(tau * u)
    const x = Math.sin(a) * w
    const front = Math.cos(a) < 0
    const blush = Math.exp(-(((Math.abs(x) - .04) / .017) ** 2 + ((y + .029) / .009) ** 2))
    const tint = front ? profile.skin - Math.round((daon ? 10 : 21) * blush) * 256 : profile.skin
    const chin = (1 - THREE.MathUtils.smoothstep(y, -.078, -.058)) * Math.max(0, -Math.cos(a))
    const depth = z + d * Math.cos(a) - (front ? relief(x, y) : 0)
    return [[x, y, depth], tint, 1, chin > 0 ? [0, -.0075 * chin, .0015 * chin] : undefined]
  }, true)

  // Offset the small nose mark from its highlight to read against pale skin.
  head.oval(daon ? 0x964d38 : 0xc1756c, [.0015, -.04, faceZ(.0015, -.04) - .0008], [.00145, .00145, .0012], 0, 6)
  head.oval(0xfff4ef, [-.001, -.035, faceZ(-.001, -.035) - .0005], [.0011, .00155, .0012], 0, 6)

  for (const s of [-1, 1]) {
    drawEye(head, eyes, id, s)
    head.oval(profile.skin, [s * .074, -.024, .001], [.009, .03, .018])
    head.oval(ink, [s * .087, -.018, .005], [.016, .034, .03])
    head.oval(silver, [s * .097, -.018, .005], [.012, .027, .025])
    head.oval(profile.binding, [s * .106, -.018, .005], [.006, .018, .017])
    head.oval(cyan, [s * .11, -.018, .005], [.003, .008, .008])
  }

  // At rest the upper lip lies over the mouth shape, which opens with the jaw.
  head.surface(19, 6, (u, v) => {
    const t = 1 - u * 2
    const x = (daon ? .017 : .0145) * t
    const bulge = Math.sqrt(Math.max(0, 1 - t * t))
    const seam = -.059 + (id === 'danbi' ? .0027 : .0019) * t * t + .0006 * t
    const y = seam + bulge * .00162 * (v >= .8 ? .5 : v * 1.25 - .5)
    const opening = -.0085 + .0097 * v
    const tone = v >= .8 ? profile.lip : v < .4 ? 0xaf4856 : 0x4d1b2a
    return [[x, y, faceZ(x, y) - .0017 - (v === 1 ? .0004 : 0)], tone, 1, [-.0015 * t, opening * bulge, -.0007 * bulge]]
  })
  return { head: head.geometry(id), eyes: eyes.geometry(id) }
}

// A layered fringe grows from the crown rather than a regular row of
// pointed tips. Each character has a different parting and sweep.
function fringe(crown: Part, id: Member, tones: number[]) {
  const astra = id === 'astra', daon = id === 'daon'
  const ends = astra
    ? [[-.079, -.022], [-.06, .003], [-.048, .013], [-.021, .021], [.008, .004], [.036, .019], [.067, -.004], [.079, -.029]]
    : daon
      ? [[-.089, .011], [-.065, -.014], [-.058, .015], [-.044, .011], [-.022, .006], [-.014, .025], [.004, -.001], [.019, .025], [.056, .012], [.068, -.026], [.086, .004]]
      : [[-.082, -.019], [-.061, .005], [-.049, .016], [-.026, .015], [-.012, .008], [.013, .017], [.036, .013], [.051, .01], [.066, -.007], [.082, -.031]]
  const part = astra ? .024 : daon ? .018 : -.024
  for (const [i, [x, y]] of ends.entries()) {
    const side = x < part ? -1 : 1
    const curve = (daon ? .011 : .014) * side - part * .36
    const slide = .004 * Math.sin(i * 3.55)
    const arc = Math.abs(x) / .092
    const outer = arc > .63
    const offset = arc * arc
    const tipZ = -.103 + offset * .042
    const width = daon ? .015 : astra ? .019 : .017
    crown.lock(tones[i % tones.length], [
      [part * .55, .135, -.016, .011, .01],
      [x * .36 + part * .86 + curve * .4, .118 - offset * .008, -.067 + offset * .01, width * 1.25, .012],
      [x * .74 + part * .44 + curve * .56, .087 - offset * .021, -.097 + offset * .033, width * 1.20, .013],
      [x + curve * .28 + part * (outer ? .08 : .6), .048 + slide, tipZ - .009, width, .01],
      [x + part * (outer ? .05 : .28), (outer ? .009 : .029) + slide, tipZ - .007, width * .52, .006],
      [x, y, tipZ, 0, 0],
    ], -x * 10, 6)
  }
  // A few flyaways catch the key light above the bangs.
  if (astra) {
    crown.lock(0x284675, [
      [.018, .124, -.049, .009, .005], [.048, .158, -.026, .007, .004],
      [.075, .156, -.023, .005, .003], [.101, .127, -.044, 0, 0],
    ], 0, 5)
    crown.lock(0x2e60a4, [
      [.021, .12, -.056, .006, .003], [.016, .079, -.111, .007, .004],
      [-.017, .036, -.119, .006, .003], [-.049, .018, -.097, 0, 0],
    ], .15, 5)
    crown.lock(0x30477e, [
      [.028, .115, -.073, .004, .003], [.049, .073, -.105, .005, .004],
      [.055, .034, -.098, .004, .002], [.062, -.013, -.088, 0, 0],
    ], -.4, 5)
  }
  if (daon) {
    for (let i = -3; i <= 3; i++) {
      const x = i * .023
      const h = .127 + .018 * Math.cos(i * 2.1 + .6) - .030 * Math.abs(i / 3) ** 2
      crown.lock(tones[(i + 3) % 4], [
        [x, .098, -.07, .021, .012], [x + .007, h - .012, -.044, .022, .009],
        [x - .002, h + .004, -.009, .013, .007], [x - .026, h + .014, .018, 0, 0],
      ], 0, 6)
    }
  }
}

function makeHair(id: Member) {
  const crown = new Part()
  if (id !== 'astra') {
    const bob = id === 'danbi'
    const tones = bob ? [0x302039, 0x413052, 0x402946, 0x523760] : [0x76321e, 0xa84e29, 0x8c4027, 0x63291e]
    crown.oval(tones[0], [0, .061, .009], [.093, .081, .113], 0, 20)
    crown.oval(tones[0], [0, .005, .052], [.087, .099, .078], 0, 16)
    crown.oval(tones[0], [0, .011, .017], [.087, .096, .103], 0, 16)
    for (let i = -9; i <= 9; i++) {
      const a = i * .202
      const x = Math.sin(a), z = Math.cos(a)
      const temple = Math.abs(i) / 9
      const end = bob ? -.147 + .016 * Math.sin(i * 3) : -.089 + .026 * temple
      crown.lock(tones[(i + 9) % 4], [
        [x * .022, .133, z * .021 + .017, .018, .011],
        [x * .081, .093, z * .094 + .022, .028, .018],
        [x * .097, .025, z * .113 + .019, .026, .02],
        [x * (bob ? .111 : .085), end * .41, z * (bob ? .123 : .083) + .017, .023, .015],
        [x * (bob ? .107 : .069), end * .84, z * .092 + .015 - .035 * temple, .017, .009],
        [x * (bob ? .074 : .072), end, z * .069 + .019 - (bob ? .058 : .013) * temple, 0, 0],
      ], a, 6)
    }
    fringe(crown, id, tones)
    for (const s of [-1, 1]) {
      crown.lock(tones[2], [
        [s * .051, .109, -.008, .017, .013], [s * .087, .058, -.032, .025, .014],
        [s * .085, -.012, -.041, .021, .012], [s * .079, -.039, -.047, .011, .008],
        [s * .066, bob ? -.089 : -.051, -.055, 0, 0],
      ], -s * 1.11, 6)
    }
    if (bob) {
      for (const side of [-1, 1]) {
        crown.lock(tones[2], [
          [side * .054, .096, -.051, .022, .015], [side * .092, .043, -.056, .02, .015],
          [side * .097, -.012, -.054, .02, .014], [side * .084, -.087, -.041, .017, .011],
          [side * .051, -.129, -.083, 0, 0],
        ], -side * .63)
      }
      for (const y of [.033, .046]) {
        crown.rod(gold, [-.102, y, -.073], [-.081, y - .019, -.097], .0032)
        crown.oval(chalk, [-.08, y - .019, -.098], [.003, .003, .003], 0, 6)
      }
    }
    if (!bob) for (const s of [-1, 1]) {
      crown.lock(tones[1], [
        [s * .056, .121, -.046, .016, .009], [s * .084, .077, -.06, .027, .017],
        [s * .083, -.013, -.048, .019, .017], [s * .066, -.049, -.06, 0, 0],
      ], -s * .7)
      crown.rod(ink, [s * .102, .023, -.009], [s * .083, .067, -.104], .011)
      crown.oval(gold, [s * .042, .071, -.108], [.053, .032, .012], -s * .31)
      crown.oval(ink, [s * .042, .071, -.111], [.051, .03, .012], -s * .31)
      crown.oval(0x235768, [s * .042, .071, -.119], [.044, .023, .009], -s * .31)
      crown.rod(0x7db5c8, [s * .054, .079, -.127], [s * .014, .083, -.138], .002)
      crown.rod(0x80dfe8, [s * .049, .073, -.127], [s * .034, .075, -.132], .001)
    }
    return crown
  }
  crown.oval(0x192343, [0, .059, .006], [.095, .083, .111], 0, 20)
  crown.oval(ice, [0, .012, .045], [.087, .11, .076], 0, 16)
  for (let i = -5; i <= 5; i++) {
    const angle = i * .292
    const x = Math.sin(angle)
    const z = Math.cos(angle)
    crown.lock(i % 2 === 0 ? 0x212c48 : hair, [
      [x * .014, .128, z * .02 + .013, .013, .006],
      [x * .073, .093, z * .08 + .016, .024, .016],
      [x * .088, .037, z * .107 + .01, .021, .011],
      [x * .084, -.018, z * .103 + .012, .019, .009],
      [x * .067, -.067, z * .077 + .015, .014, .007],
      [x * .062, -.098 - .006 * Math.sin(i), z * .057 + .013, 0, 0],
    ], angle)
  }
  for (const s of [-1, 1]) {
    crown.oval(ice, [s * .065, .039, -.004], [.024, .061, .048], 0, 12)
    for (let i = 0; i < 4; i++) {
      const d = i * .006
      crown.lock(i % 2 === 0 ? hair : 0x253e68, [
        [.018, .121 - d * .8, -.022 - d, .018, .009],
        [s * (.044 - d), .089, -.056 - d, .032, .022],
        [s * (.075 - d), .052 - d * .5, -.051 - 1.75 * d, .024, .018],
        [s * (.083 - d * .65), -.009, -.028 - 2.4 * d, .012, .013],
        [s * (.079 - d), -.073 + d, -.037 - 2.5 * d, .009, .006],
        [s * (.069 - d * .85), -.105 - d * 2.3, -.069 - 2 * d, 0, 0],
      ], -s * .8, 6)
    }
  }
  fringe(crown, id, [0x22355b, 0x243d69, 0x243762, 0x202f51])
  star(crown, [-.081, .039, -.089], .031, -2.55)
  crown.rod(gold, [-.081, .039, -.089], [-.095, .018, -.079], .0017)
  star(crown, [-.095, .018, -.079], .012, -2.55)
  crown.rod(gold, [.077, .033, -.088], [.098, .052, -.064], .003)
  return crown
}

function makePonytail() {
  const pony = new Part()
  pony.oval(ink, [0, 0, 0], [.043, .041, .041])
  pony.oval(orange, [.005, .005, .023], [.044, .042, .041])
  for (let i = -6; i <= 6; i++) {
    const spread = i * .013
    const z = .177 - Math.abs(i) * .006 + .009 * Math.sin(i * 5)
    const length = .58 - Math.abs(i) * .023 + .039 * Math.sin(i * 4)
    const colors = [hair, 0x192849, 0x2b4374, 0x233252]
    pony.lock(colors[Math.abs(i) % colors.length], [
      [0, .008, .036, .018, .013],
      [.028 + spread * .37, .044, z * .65, .03, .028],
      [.075 + spread * .66, .01, z, .029, .023],
      [.124 + spread * .83, -.096, z + .065, .026, .024],
      [.164 + spread, -.223, z + .098, .024, .02],
      [.17 + spread * 1.15, -.337, z + .106, .021, .016],
      [.138 + spread * 1.18, -length + .052, z + .111, .013, .008],
      [.091 + spread * 1.51 + .042 * Math.sin(i), -length, z + .159, 0, 0],
    ], i * .16, 6)
  }
  for (let i = 0; i < 10; i++) {
    const x = (i - 4.5) * .016
    const w = i === 2 || i === 9 ? .006 : .0025 + .0016 * Math.sin(3 * i)
    pony.lock(i === 2 || i === 9 ? 0x3cdae4 : i % 2 ? 0x4876ba : ice, [
      [.021, .05, .101, w, w], [.084 + x * .7, 0, .192, w, w],
      [.131 + x * .85, -.109, .265 - x * x * 4, w, w], [.165 + x, -.237, .299 - x * x * 4, w, w],
      [.169 + x * 1.31, -.34, .304 - x * x * 4, w * .63, w * .63],
      [.117 + x * 1.5, -.47 - .06 * Math.sin(2.6 * i), .319, 0, 0],
    ], 0, 4)
  }
  pony.oval(navy, [.113, -.092, .26], [.034, .034, .013])
  star(pony, [.113, -.092, .274], .041, .03)
  pony.oval(cyan, [.113, -.092, .284], [.007, .007, .006], 0, 6)
  for (const s of [-1, 1]) {
    const x = s * .077
    pony.lock(orange, [
      [0, .009, .035, .018, .012], [x * .68, .028, .049, .03, .011],
      [x * 1.14, .045, .047, .024, .008], [x * 1.14, .008, .041, .021, .008],
      [x * .53, -.021, .035, .018, .005], [0, .002, .038, .008, .008],
    ], -.36 * s, 6)
  }
  return pony
}

function makeJacket(id: Member) {
  const profile = crew[id]
  const body = new Part('fabric')
  body.shell(profile.shell, [
    [-.055, .148, .097], [.038, .139, .093], [.126, .108, .071],
    [.21, .121, .082], [.326, .154, .115, -.013], [.411, .177, .092], [.456, .075, .064],
  ], 16)
  body.shell(profile.skin, [[.42, .062, .06], [.492, .046, .043], [.549, .042, .043], [.58, .05, .045]], 16)
  body.shell(profile.jacket, [
    [.164, .131, .089], [.185, .132, .091], [.199, .129, .088], [.21, .136, .095],
    [.226, .133, .097], [.274, .151, .117, -.013], [.311, .164, .131, -.013],
    [.365, .172, .114, -.01], [.402, .188, .096], [.433, .125, .08], [.453, .082, .073],
  ], 16)
  body.shell(profile.binding, [[.149, .126, .087], [.17, .135, .094]], 16)
  if (id === 'astra') {
    // Wind the collar in overlapping layers so the front gathers beneath the chin.
    body.shell(0xc13e1a, [[.378, .104, .111, -.013], [.413, .106, .102, -.014],
      [.455, .089, .086, -.012], [.48, .079, .078, -.01], [.484, .04, .04]], 20)
    for (let layer = 0; layer < 3; layer++) {
      body.surface(26, 6, (u, v) => {
        const a = tau * u
        const roll = Math.sin(v * Math.PI)
        const radius = .112 - .013 * layer + .012 * roll + .007 * Math.sin(2 * a + v)
        const y = .388 + .029 * layer + .048 * v + Math.sin(a + layer * 2) * .013
          + .021 * Math.cos(a) + .009 * Math.sin(2 * a - v)
        return [[radius * Math.sin(a), y, (radius - .004) * Math.cos(a) - .013],
          layer === 2 && v === 1 ? gold : orange, .53 + .46 * roll]
      }, true)
    }
    body.oval(0xe74318, [-.091, .445, .089], [.052, .045, .041])
    body.rod(orange, [-.119, .464, .112], [-.09, .421, .121], .013, .009)
  } else if (id === 'danbi') {
    // Piped work jacket, stand collar, voltage probes and pen pocket.
    body.shell(profile.jacket, [[.414, .113, .092], [.448, .099, .084], [.474, .076, .066], [.476, .044, .045]])
    body.shell(silver, [[.468, .083, .073], [.474, .078, .07]])
    for (const s of [-1, 1]) {
      body.patch(profile.shell, [[s * .062, .464, -.066], [s * .103, .4, -.091],
        [s * .019, .323, -.148], [0, .422, -.1]])
      body.rod(silver, [s * .103, .4, -.091], [s * .019, .323, -.148], .004)
      body.rod(silver, [s * .062, .464, -.066], [s * .103, .4, -.091], .004)
    }
    for (let i = 0; i < 3; i++) {
      const x = -.075 + i * .014
      body.rod([orange, silver, teal][i], [x, .289, -.151], [x, .351 - .007 * i, -.14], .005)
    }
    body.patch(profile.belt, [[-.088, .275, -.14], [-.088, .32, -.155],
      [-.034, .32, -.156], [-.034, .275, -.14]])
  } else {
    // Pressure seal and thick windproof hood folded across the shoulders.
    body.shell(ink, [[.405, .116, .098], [.454, .089, .085], [.475, .084, .076], [.477, .043, .043]], 16)
    body.shell(gold, [[.452, .092, .087], [.46, .091, .086]], 16)
    body.oval(profile.jacket, [0, .414, .101], [.173, .089, .094], 0, 14)
    for (const s of [-1, 1]) {
      body.rod(silver, [s * .052, .42, -.092], [s * .084, .359, -.129], .012)
      body.rod(profile.belt, [s * .13, .296, -.084], [s * .089, .199, -.083], .011)
    }
  }
  for (let i = 0; i < 6; i++) {
    const y = .188 + .016 * i
    const z = -.095 - (y - .177) * .425
    body.rod(silver, [-.007, y, z], [.007, y, z], .0022)
  }

  body.rod(ink, [0, .17, -.092], [0, .32, -.145], .007)
  body.rod(ink, [0, .32, -.145], [0, .417, -.098], .007)
  body.oval(teal, [0, .352, -.14], [.028, .028, .007])
  star(body, [0, .352, -.149], .019, Math.PI)

  // Segmented field pack, harness and inset navigation beacon.
  body.finish = 'pack'
  body.shell(ink, [
    [.13, .099, .033, .119], [.156, .134, .058, .12], [.346, .137, .064, .12],
    [.398, .104, .048, .12], [.403, 0, 0, .12],
  ], 8)
  body.shell(profile.belt, [
    [.15, .052, .023, .159], [.174, .098, .047, .16], [.304, .104, .053, .16],
    [.347, .089, .045, .16], [.365, .063, .03, .16], [.367, 0, 0, .16],
  ], 8)
  body.finish = 'enamel'
  for (let i = 0; i < 3; i++) {
    const y = .176 + .014 * i
    body.rod(ink, [-.043, y, .203], [.043, y, .203], .006)
    body.rod(silver, [-.041, y + .003, .208], [.041, y + .003, .208], .002)
  }
  if (id === 'danbi') {
    // Replace the locator with two capacitor cartridges and a wound cable.
    for (const s of [-1, 1]) {
      const x = s * .042
      body.rod(ink, [x, .213, .206], [x, .356, .206], .039)
      body.rod(teal, [x, .232, .211], [x, .338, .211], .036)
      for (let i = 0; i < 5; i++) {
        const y = .244 + i * .02
        body.rod(i % 2 ? silver : cyan, [x - .015, y, .247], [x + .015, y, .247], .004)
      }
    }
    for (let i = 0; i < 20; i++) {
      const a = i * tau / 20, b = (i + 1) * tau / 20
      body.rod(gold, [.081 * Math.cos(a), .271 + .084 * Math.sin(a), .253],
        [.081 * Math.cos(b), .271 + .084 * Math.sin(b), .253], .0068)
    }
    body.rod(ink, [-.121, .348, .145], [-.136, .562, .141], .007, .003)
    body.oval(cyan, [-.136, .562, .141], [.006, .007, .006], 0, 6)
  } else if (id === 'daon') {
    for (const s of [-1, 1]) {
      const x = s * .075
      body.shell(ink, [[.077, .051, .055, .196, x], [.15, .038, .043, .192, x],
        [.177, .055, .055, .172, x], [.356, .057, .056, .173, x], [.399, .023, .036, .147, x]], 12)
      body.shell(chalk, [[.16, .054, .06, .182, x], [.189, .062, .061, .182, x],
        [.33, .062, .063, .181, x], [.356, .049, .051, .169, x]], 12)
      body.shell(orange, [[.252, .063, .064, .181, x], [.328, .064, .065, .181, x]])
      body.shell(cyan, [[.084, .051, .055, .196, x], [.094, .051, .056, .196, x]])
      body.rod(ink, [x, .186, .24], [x, .243, .244], .014)
      body.rod(teal, [x, .193, .252], [x, .232, .256], .008)
      body.rod(blue, [x, .105, .231], [x, .146, .225], .011)
    }
  } else {
    body.oval(silver, [0, .278, .201], [.071, .063, .014], 0, 16)
    body.oval(ink, [0, .278, .207], [.063, .056, .012], 0, 16)
    body.oval(teal, [0, .278, .213], [.052, .046, .011], 0, 16)
    star(body, [0, .278, .225], .048, 0)
    body.oval(cyan, [0, .278, .235], [.013, .013, .008])
    for (let i = 0; i < 12; i++) {
      const a = i * tau / 12
      body.oval(i % 3 ? silver : gold, [.08 * Math.cos(a), .278 + .069 * Math.sin(a), .202], [.005, .005, .006], 0, 6)
    }
  }
  for (const s of [-1, 1]) {
    body.rod(profile.shell, [s * .078, .17, -.072], [s * .121, .309, -.105], .013)
    body.rod(profile.shell, [s * .121, .309, -.105], [s * .143, .411, -.074], .014)
    body.rod(silver, [s * .086, .22, -.096], [s * .117, .309, -.118], .002)
    body.rod(silver, [s * .117, .309, -.118], [s * .138, .409, -.088], .002)
    body.rod(ink, [s * .085, .19, -.084], [s * .093, .227, -.09], .017)
    for (const y of [.196, .22]) {
      const x = s * (.087 + .3 * (y - .196))
      body.rod(gold, [x - .015, y, -.102], [x + .015, y, -.102], .004)
    }
    body.rod(navy, [s * .098, .327, -.118], [s * .014, .32, -.147], .009)
    body.rod(ink, [s * .116, .16, .143], [s * .111, .382, .164], .028, .032)
    body.rod(chalk, [s * .119, .19, .15], [s * .113, .353, .168], .028, .03)
    body.rod(orange, [s * .118, .217, .151], [s * .117, .252, .155], .029)
    body.rod(teal, [s * .116, .272, .182], [s * .114, .338, .19], .01)
    body.rod(cyan, [s * .116, .281, .191], [s * .114, .333, .198], .004)
    body.rod(silver, [s * .094, .338, .183], [s * .054, .362, .192], .009)
    body.rod(ink, [s * .078, .034, .087], [s * .117, .194, .079], .014)
    body.rod(gold, [s * .093, .093, .094], [s * .098, .119, .093], .016)
    for (const y of [.194, .352]) {
      body.oval(gold, [s * .11, y, .191], [.008, .007, .004], 0, 6)
    }
    body.rod(cyan, [s * .068, .168, .171], [s * .021, .165, .178], .005)
  }
  return body
}

function makeSkirt(id: Member) {
  const profile = crew[id]
  const skirt = new Part('fabric')
  skirt.shell(ink, [[-.09, .157, .121], [-.032, .166, .12], [.055, .137, .103]])
  skirt.shell(profile.belt, [[.031, .15, .112], [.076, .14, .101]])
  skirt.shell(silver, [[.032, .151, .113], [.036, .15, .112]], 18)
  skirt.shell(ink, [[.068, .145, .106], [.08, .142, .104]], 18)
  // The fluted hem is a single uninterrupted loop. Alternate pleats fall
  // slightly lower, with a stitched binding that follows each ripple.
  const start = skirt.vertexCount
  if (id === 'daon') {
    skirt.shell(profile.shell, [[-.106, .181, .107], [-.039, .168, .122], [.039, .149, .111]], 16)
    for (const s of [-1, 1]) {
      skirt.rod(orange, [s * .086, -.085, .092], [s * .112, .051, .082], .014)
      skirt.rod(gold, [s * .089, -.068, .093], [s * .091, -.055, .094], .016)
    }
  } else skirt.surface(64, 9, (u, v) => {
    const a = tau * u
    const t = 1 - v
    const pleat = Math.sin((id === 'danbi' ? 8 : 16) * a + .6 * v)
    const fold = .008 * t * pleat + .004 * Math.cos(5 * a + v)
    const w = .147 + t * .087 + fold
    const d = .11 + t * .073 + fold
    const y = .038 - t * ((id === 'danbi' ? .26 : .212) + Math.cos(a) * .033 + fold)
    return [[w * Math.sin(a), y, d * Math.cos(a)], v === 0 ? profile.binding : id === 'danbi' ? profile.jacket : navy, .94 + .28 * pleat]
  }, true)
  const end = skirt.vertexCount
  skirt.oval(ink, [0, .054, -.111], [.041, .028, .014])
  skirt.oval(orange, [0, .054, -.12], [.031, .019, .009])
  for (const s of [-1, 1]) {
    const x = s * .156
    skirt.shell(ink, [[-.046, .022, .046, .014, x], [-.037, .035, .065, .014, x],
      [.046, .037, .068, .014, x], [.059, .025, .056, .014, x], [.062, 0, 0, .014, x]], 8)
    skirt.shell(blue, [[.007, .04, .071, .014, x], [.041, .041, .071, .014, x]], 8)
    skirt.rod(gold, [s * .196, .021, -.008], [s * .196, .021, .036], .007)
  }
  // Two independent cloth poses follow the advancing thighs. The belt
  // and pockets are fixed. Blending the centre pleats keeps the seam closed.
  const hem = skirt.geometry()
  const pos = hem.getAttribute('position')
  hem.morphTargetsRelative = true
  hem.morphAttributes.position = [-1, 1].map(side => {
    const movement = new Int16Array(pos.count * 3)
    for (let i = start; i < end; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
      const front = THREE.MathUtils.smoothstep(-z, .02, .095)
      const weight = THREE.MathUtils.smoothstep(x * side, -.063, .063)
      const flex = Math.max(0, (.038 - y) / .27) ** .76 * front * weight
      movement[i * 3 + 1] = .209 * 32767 * flex
      movement[i * 3 + 2] = -.168 * 32767 * flex
    }
    return new THREE.BufferAttribute(movement, 3, true)
  })
  return hem
}

function makeCoattail(side: number) {
  const coat = new Part('coat')
  const columns = 15, rows = 16
  coat.surface(columns, rows, (u, v) => {
    const t = 1 - v
    const s = side > 0 ? u : 1 - u
    const fold = Math.cos(10 * s + 1.7 * t)
    const x = side * (-.053 + s * .124 + t * (.089 * s + .029))
    const y = -t * (.37 + .137 * s + .011 * fold) + .078 * Math.max(0, s - .71) * t * 3.4
    const z = .039 - .057 * s * s + .177 * t + .039 * Math.sin(3 * t) + .014 * fold
    const edge = s < .09 || s > .92 ? navy : s > .76 ? teal : chalk
    const color = v === 0 ? orange : v < .085 ? gold : s > .54 && t > .46 + .76 * (s - .54) ? teal : edge
    return [[x, y, z], color, .84 + .15 * fold]
  })
  const geometry = coat.geometry()
  const uv = new THREE.BufferAttribute(new Uint8Array(columns * rows * 2), 2, true)
  for (let i = 0; i < uv.count; i++) {
    const u = (i % columns) / (columns - 1)
    uv.setXY(i, side > 0 ? u : 1 - u, 1 - Math.floor(i / columns) / (rows - 1))
  }
  return geometry.setAttribute('uv', uv)
}

function makeLimbs(hips: THREE.Object3D, body: THREE.Object3D, material: THREE.Material, side: number) {
  const upper = new Part('fabric')
  upper.shell(navy, [
    [-.297, .043, .048], [-.263, .047, .051], [-.247, .052, .057], [-.236, .048, .052],
    [-.217, .055, .056], [-.187, .052, .055], [-.086, .061, .069], [-.023, .054, .062],
  ])
  upper.finish = 'enamel'
  upper.oval(chalk, [0, -.039, 0], [.066, .086, .075])
  upper.shell(silver, [[-.115, .065, .07], [-.099, .067, .072]])
  upper.shell(teal, [[-.146, .061, .067], [-.114, .065, .07]])
  upper.oval(orange, [side * .059, -.053, 0], [.014, .036, .033])
  upper.rod(gold, [side * .072, -.046, -.016], [side * .072, -.046, .016], .004)
  upper.rod(blue, [side * .044, -.227, .031], [side * .053, -.136, .036], .004)
  const shoulder = upper.mesh(body, material, [side * .18, .442, 0])

  const glove = new Part('enamel')
  glove.oval(ink, [0, -.005, 0], [.049, .048, .05])
  glove.shell(chalk, [[-.201, .039, .039], [-.156, .041, .044], [-.107, .051, .053],
    [-.07, .055, .056], [-.043, .053, .051], [-.037, .056, .054], [-.02, .042, .042]])
  glove.rod(silver, [side * .024, -.056, .048], [side * .017, -.189, .037], .005)
  glove.shell(blue, [[-.235, .037, .043], [-.219, .045, .046], [-.186, .047, .048]])
  glove.shell(orange, [[-.208, .047, .048], [-.194, .049, .05]])
  glove.oval(ink, [0, -.265, 0], [.028, .055, .041])
  glove.oval(navy, [side * .019, -.263, .002], [.013, .04, .036])
  glove.rod(blue, [side * .029, -.274, -.024], [side * .029, -.274, .025], .005)
  // Articulate the finger silhouette at the knuckles. Each fingertip curls
  // inwards by a different amount for the relaxed, unloaded pose.
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * .018
    const y = -.343 + [.005, 0, .004, .016][i]
    const curl = -.009 - i * .003
    glove.shell(ink, [[y, .002, .003, z, side * curl * 1.75],
      [y + .007, .009, .008, z, side * curl * 1.52], [y + .025, .012, .009, z, side * curl * .46],
      [y + .033, .01, .009, z, .001], [-.292, .012, .009, z, side * .008]], 7)
    glove.oval(blue, [side * .017, -.297, z], [.006, .009, .008], 0, 6)
  }
  glove.rod(ink, [-side * .008, -.255, -.027], [-side * .032, -.3, -.039], .016, .011)
  glove.oval(ink, [-side * .032, -.3, -.039], [.011, .013, .011], 0, 7)
  glove.oval(navy, [side * .043, -.135, 0], [.011, .043, .026])
  glove.oval(teal, [side * .052, -.135, 0], [.006, .029, .018])
  glove.rod(cyan, [side * .058, -.139, 0], [side * .058, -.121, 0], .004)
  const elbow = glove.mesh(shoulder, material, [0, -.294, 0])

  const leg = new Part('fabric')
  leg.shell(navy, [[-.433, .055, .059], [-.386, .056, .062], [-.369, .061, .066], [-.355, .058, .064],
    [-.35, .062, .067], [-.21, .078, .087], [-.15, .08, .091], [-.067, .083, .094], [0, .067, .076]])
  leg.rod(blue, [side * .061, -.343, .018], [side * .079, -.156, .016], .004)
  leg.rod(blue, [side * .048, -.343, .048], [side * .057, -.165, .061], .003)
  leg.shell(ink, [[-.318, .071, .073], [-.283, .075, .078]])
  leg.shell(silver, [[-.294, .076, .078], [-.284, .077, .079]])
  leg.oval(blue, [side * .068, -.3, 0], [.022, .048, .045])
  leg.oval(orange, [side * .086, -.287, -.003], [.009, .018, .024])
  const thigh = leg.mesh(hips, material, [side * .084, -.028, 0])

  const boot = new Part('enamel')
  boot.oval(ink, [0, 0, 0], [.059, .067, .064])
  boot.oval(navy, [0, -.003, -.045], [.056, .072, .034])
  boot.oval(silver, [0, -.002, -.058], [.052, .064, .03])
  boot.rod(chalk, [side * .037, .015, -.071], [side * .017, -.045, -.076], .009, .004)
  boot.shell(ink, [[-.39, .046, .052], [-.304, .042, .05], [-.19, .056, .066, .014],
    [-.114, .061, .073, .014], [-.026, .053, .063]])
  boot.shell(chalk, [[-.301, .048, .056], [-.188, .065, .074, .011], [-.093, .069, .081, .012], [-.07, .055, .068, .006]])
  boot.shell(teal, [[-.12, .07, .083, .013], [-.102, .071, .084, .012]])
  boot.shell(blue, [[-.355, .053, .058], [-.288, .056, .063]])
  boot.shell(orange, [[-.335, .055, .061], [-.314, .056, .064]])
  boot.rod(blue, [0, -.115, .092], [0, -.302, .055], .017, .01)
  boot.rod(cyan, [0, -.135, .109], [0, -.217, .089], .006)
  boot.rod(silver, [side * .052, -.124, .064], [side * .032, -.298, .046], .007, .004)
  boot.rod(navy, [side * .051, -.11, -.045], [side * .028, -.292, -.047], .01, .007)
  boot.rod(silver, [side * .051, -.116, -.055], [side * .028, -.29, -.053], .004)
  boot.oval(ink, [side * .044, -.365, .002], [.012, .032, .032])
  boot.oval(silver, [side * .051, -.365, .002], [.009, .019, .019])
  const knee = boot.mesh(thigh, material, [0, -.43, 0])

  const shoe = new Part('seal')
  shoe.shell(ink, [[-.077, 0, 0, -.045], [-.077, .06, .123, -.049], [-.069, .063, .128, -.049],
    [-.052, .064, .129, -.049]], 16)
  shoe.shell(silver, [[-.055, .065, .13, -.049], [-.047, .065, .13, -.049]], 16)
  shoe.shell(navy, [[-.047, .065, .13, -.049], [-.021, .063, .125, -.048], [.008, .052, .089, -.025], [.043, .049, .054]])
  shoe.oval(blue, [0, -.024, -.112], [.055, .033, .068])
  shoe.rod(orange, [-.033, -.032, .07], [.033, -.032, .07], .009)
  shoe.rod(blue, [side * .036, -.025, .055], [side * .06, -.04, -.029], .007)
  for (let i = 0; i < 3; i++) {
    const z = -.09 + .018 * i
    const y = .007 + .008 * i
    shoe.rod(silver, [-.031, y - .003, z - .007], [.031, y + .003, z + .007], .004)
    shoe.rod(blue, [-.031, y + .003, z + .007], [.031, y - .003, z - .007], .005)
  }
  const ankle = shoe.mesh(knee, material, [0, -.39, 0])
  const coat = attach(hips, makeCoattail(side), material)
  coat.position.set(side * .063, .029, .078)
  thigh.rotation.order = 'YXZ'
  return { side, shoulder, elbow, thigh, knee, ankle, coat,
    depth: 0, height: 0, pitch: 0, roll: 0, forward: 0 }
}

// Each wing is a fan of enamel vanes attached to a folding spar on the pack.
function makeWing(side: number) {
  const wing = new Part('enamel')
  const hinge: Point = [0, 0, 0]
  const bend: Point = [side * .68, .39, .068]
  const tip: Point = [side * 1.91, .52, .35]
  const notch: Point = [side * 1.55, .36, .36]
  wing.patch(navy, [hinge, bend, tip, notch])
  wing.rod(silver, hinge, bend, .061, .046)
  wing.rod(chalk, bend, tip, .049, .003)
  wing.rod(orange, [side * 1.39, .465, .236], tip, .026, .003)
  wing.rod(teal, [side * .14, .049, .027], notch, .025, .01)
  wing.oval(ink, bend, [.087, .087, .074])
  wing.oval(cyan, [bend[0], bend[1], bend[2] + .045], [.049, .049, .036])
  const tips: Point[] = [
    [1.74, .29, .52], [1.53, .109, .674], [1.278, -.039, .754],
    [1.004, -.168, .785], [.766, -.261, .731], [.487, -.312, .65],
  ]
  for (let i = 0; i < tips.length; i++) {
    const [x, y, z] = tips[i]
    const u = .9 - i * .115
    const top: Point = [side * u, .31 - i * .052, .14 + i * .004]
    const bottom: Point = [side * (u - .26), .231 - i * .055, .122 + i * .013]
    const edge: Point = [side * x, y, z]
    const spine: Point = [side * (x * .73 + u * .27), y * .79 + top[1] * .21 - .074, z * .86]
    wing.patch(i % 2 ? 0xa3f9ff : 0x69edff, [top, edge, spine])
    wing.patch(i % 2 ? teal : 0x2295bf, [bottom, top, spine])
    wing.patch(0x296393, [bottom, spine, edge])
    wing.rod(navy, top, edge, .019, .004)
    wing.rod(i % 2 ? chalk : cyan, spine, edge, .016, .001)
  }
  return wing
}

// Bend a continuous tapered cloth strip. A fixed buffer keeps the wind motion allocation-free.
function makeRibbon(parent: THREE.Object3D, material: THREE.Material, side: number) {
  const rows = 18
  const columns = 4
  const geometry = new THREE.BufferGeometry()
  const positions = new THREE.BufferAttribute(new Float32Array(rows * columns * 3), 3)
  const normals = new THREE.BufferAttribute(new Float32Array(rows * columns * 3), 3)
  const uv = new THREE.BufferAttribute(new Uint8Array(rows * columns * 2), 2, true)
  const surface = new Uint8Array(rows * columns * 4)
  const across = [-1, -.79, .79, 1]
  positions.setUsage(THREE.DynamicDrawUsage)
  normals.setUsage(THREE.DynamicDrawUsage)
  const indices: number[] = []
  const colors: number[] = []
  const color = new THREE.Color()
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < columns; j++) {
      const trim = j === 0 || j === columns - 1
      const index = i * columns + j
      uv.setXY(index, .5 + .5 * across[j], i / (rows - 1))
      surface.set(finishes.scarf, index * 4)
      color.setHex(trim ? gold : i === rows - 3 ? chalk : i >= rows - 4 ? side === 1 ? teal : navy : orange)
      colors.push(color.r, color.g, color.b)
      if (i && j) {
        const n = i * columns + j
        indices.push(n - columns - 1, n - columns, n - 1, n, n - 1, n - columns)
      }
    }
  }
  geometry.setAttribute('position', positions)
  geometry.setAttribute('normal', normals)
  geometry.setAttribute('uv', uv)
  geometry.setAttribute('finish', new THREE.BufferAttribute(surface, 4, true))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.35)
  const ribbon = new THREE.Mesh(geometry, material)
  ribbon.name = 'Scarf'
  ribbon.position.set(-.096, .508, .115)
  ribbon.castShadow = true
  ribbon.receiveShadow = true
  parent.add(ribbon)
  const length = side > 0 ? .88 : .65
  const step = length / (rows - 1)
  const tangent = new THREE.Vector3()
  const normal = new THREE.Vector3()
  return (time: number, wind: number) => {
    let x = 0, y = 0, z = 0
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1)
      const wave = time * (3.6 + 1.6 * side) - 8 * t
      const angle = .43 + wind * .82 + .6 * Math.exp(-5 * t) + .24 * Math.sin(wave)
      const yaw = -.54 + side * .25 + .32 * Math.sin(time * 2.1 - t * 5)
      const width = (.047 + side * .009) * (1 - .34 * t)
      const twist = .64 * Math.cos(wave) - .3
      const cos = Math.cos(twist)
      const sin = Math.sin(twist)
      tangent.set(Math.sin(yaw), -Math.cos(yaw) * Math.cos(angle), Math.cos(yaw) * Math.sin(angle))
      normal.set(cos, sin, 0).cross(tangent).normalize()
      for (let j = 0; j < columns; j++) {
        const u = width * across[j]
        const hem = i === rows - 1 ? .026 * (1 - Math.abs(across[j])) * 5 : 0
        positions.setXYZ(i * columns + j, x + u * cos, y + u * sin + hem, z - hem)
        normals.setXYZ(i * columns + j, normal.x, normal.y, normal.z)
      }
      x += step * tangent.x
      y += step * tangent.y
      z += step * tangent.z
    }
    positions.needsUpdate = true
    normals.needsUpdate = true
  }
}

// Filter narrow lines in screen space. The stitch and weave patterns stay
// attached to the original cloth when the scarf bends or the skirt morphs.
const surfaceDetail = `
  float filament(float phase) {
    float weight = 1. - smoothstep(1.1, 3.1, fwidth(phase));
    return cos(phase) * weight;
  }
  float piping(float d, float radius) {
    float w = max(.0001, .55 * fwidth(d));
    return 1. - smoothstep(radius - w, radius + w, abs(d));
  }
`

function equipmentMaterial() {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, envMapIntensity: .78,
  })
  material.customProgramCacheKey = () => 'explorer-equipment'
  material.onBeforeCompile = shader => {
    const varyings = 'varying vec4 trim; varying vec3 clothPoint;\n'
    shader.vertexShader = varyings + 'attribute vec4 finish;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `
        #include <begin_vertex>
        trim = finish;
        clothPoint = finish.z > .74 ? vec3(uv, 0.) : position;
      `)
    shader.fragmentShader = varyings + surfaceDetail + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        float textile = smoothstep(.45, .59, trim.z);
        float scarf = step(.93, trim.z);
        vec2 loom = trim.z > .74 ? clothPoint.xy * mix(vec2(.19,.45), vec2(.094,.73), scarf)
          : vec2(clothPoint.x + .65 * clothPoint.z, clothPoint.y);
        // A broad diagonal twill at medium distance, finer threads nearby.
        float fibre = filament(dot(loom, vec2(532.,274.)));
        float grain = filament(dot(loom, vec2(-1327.,2380.)));
        float weave = .10 * fibre + .165 * grain;
        float brush = filament(1256. * clothPoint.y + 11. * clothPoint.x);
        metalnessFactor = trim.x;
        roughnessFactor = clamp(trim.y + .06 * brush + .46 * weave * textile, .2, .96);
        diffuseColor.rgb *= 1. + weave * textile + .045 * brush * trim.x;
        if (trim.z > .74) {
          // Paired chevrons and a contrasting stitched selvedge. UVs run
          // from the waist to the hem and from the knot to the scarf tip.
          vec2 st = clothPoint.xy;
          float edge = min(st.x, 1. - st.x);
          float seam = piping(edge - .102, .021);
          float dash = .65 + .35 * filament(6.283 * st.y * mix(29., 44., scarf));
          float band = st.y - .797 + .21 * abs(st.x - .5);
          float goldLine = piping(band, .017) + .84 * piping(band + .057, .008);
          float backing = piping(band + .019, .065);
          float inside = smoothstep(.08, .19, edge);
          diffuseColor.rgb *= 1. - .33 * seam - .24 * backing * inside;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.99,.52,.093),
            clamp(.86 * goldLine * inside + .72 * seam * dash, 0., 1.));
          roughnessFactor *= 1. - .25 * seam;
        } else if (trim.z > .20 && trim.z < .31) {
          // Recessed gasket and raised bevel around the navigation unit.
          vec2 p = vec2(abs(clothPoint.x), clothPoint.y - .32);
          float rim = length(p) - .08;
          float bevel = piping(rim, .005);
          diffuseColor.rgb *= 1. - .64 * piping(rim + .008, .004);
          diffuseColor.rgb += vec3(.18, .23, .29) * bevel;
          roughnessFactor -= .14 * bevel;
        }
        totalEmissiveRadiance += diffuseColor.rgb * trim.w * 1.72;
      `)
      .replace('#include <opaque_fragment>', `
        float grazing = 1. - saturate(dot(normal, geometryViewDir));
        vec3 fuzz = .028 + .18 * diffuseColor.rgb;
        outgoingLight += fuzz * textile * grazing * grazing;
        #include <opaque_fragment>`)
  }
  return material
}

// Kajiya–Kay highlights follow each swept lock, with a narrower reflection
// from the cuticle and a second, colour-tinted lobe deeper in the fibres.
const hairLight = `
  float edge = smoothstep(.54, .99, abs(lockDir.w));
  float strand = 7.4 * lockDir.w + .36 * sin(36. * localPoint.y);
  float ridge = filament(strand);
  float thread = filament(strand * 3.07 + .92);
  float fibres = .14 * ridge + .23 * thread;
  float crown = smoothstep(-.18,.115,localPoint.y);
  vec3 base = diffuseColor.rgb;
  float direct = smoothstep(.012,.23,reflectedLight.directDiffuse.b / max(base.b,.004));
  outgoingLight = .59 * outgoingLight + base * mix(vec3(.23,.26,.34),vec3(.53,.59,.68),crown);
  if (dot(lockDir.xyz,lockDir.xyz) > .08) {
    vec3 tangent = normalize(lockDir.xyz);
    float d = dot(tangent, halfDir);
    float shift = .19 * dot(normal, halfDir) + .095 * fibres;
    float primary = max(0., 1. - 29. * pow2(d - shift));
    float secondary = max(0., 1. - 7. * pow2(d + .22 + shift * .6));
    vec3 cuticle = vec3(.17,.21,.29) * pow2(primary);
    vec3 dye = (.027 + .83 * base) * pow2(secondary);
    outgoingLight *= (1. + fibres) * (1. - .43 * edge);
    outgoingLight += (cuticle + dye) * (.21 + .79 * direct)
        * (.88 + .9 * fibres) * (1. - .66 * edge);
    float fresnel = pow2(1. - facing);
    outgoingLight += vec3(.076,.145,.218) * fresnel * (.24 + .76 * smoothstep(-.4,.46,key));
  } else {
    // Metal pins and the inset star clasp use a compact specular highlight.
    outgoingLight += vec3(.68,.72,.79) * pow(saturate(dot(normal, halfDir)), 26.) * direct;
  }
`

const skinLight = `
  float brow = smoothstep(.002, .033, localPoint.y);
  float jaw = 1. - smoothstep(-.103, -.066, localPoint.y);
  float side = smoothstep(.036, .079, abs(localPoint.x));
  float wrap = smoothstep(-.58, .82, key);
  float shade = max(brow, max(jaw, side * (1. - wrap)));
  vec3 warmth = mix(vec3(.92,.79,.81), vec3(1.08,1.06,1.02), wrap);
  vec3 paint = diffuseColor.rgb * warmth * mix(vec3(1.), vec3(.87,.64,.62), shade);
  outgoingLight = mix(paint, outgoingLight, .19);
  float gloss = pow(saturate(dot(normal, halfDir)), 22.);
  outgoingLight += vec3(.096,.072,.064) * gloss * smoothstep(.21,.62,diffuseColor.r);
  outgoingLight += vec3(.087,.046,.034) * pow2(1. - facing) * wrap;
`

const eyeLight = `
  vec2 iris = (vec2(abs(localPoint.x), localPoint.y) - vec2(.0307,-.0069)) / vec2(.0111,.0136);
  float r = length(iris);
  float ring = smoothstep(.34,.64,r) * (1. - smoothstep(.84,1.,r));
  float stria = filament(atan(iris.y, iris.x) * 21. + 2. * r);
  float glint = smoothstep(.945, .999, min(diffuseColor.r, diffuseColor.g));
  outgoingLight = diffuseColor.rgb * (1. + .29 * stria * ring + 1.4 * glint);
  outgoingLight += vec3(.06,.09,.13) * ring * smoothstep(-.05,.54, iris.y);
`

function portraitMaterial(finish: 'hair' | 'skin' | 'eyes') {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
  material.customProgramCacheKey = () => 'explorer-' + finish
  material.onBeforeCompile = shader => {
    const hair = finish === 'hair'
    const varyings = 'varying vec3 localPoint;\n' + (hair ? 'varying vec4 lockDir;\n' : '')
    const tangent = hair ? 'lockDir = vec4(mat3(modelViewMatrix) * fibre.xyz, fibre.w);' : ''
    shader.vertexShader = varyings + (hair ? 'attribute vec4 fibre;\n' : '') +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlocalPoint = position;\n' + tangent)
    shader.fragmentShader = varyings + surfaceDetail + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 view = normalize(vViewPosition);
      float facing = saturate(dot(normal, view));
      #if NUM_DIR_LIGHTS > 0
        vec3 sun = directionalLights[0].direction;
        vec3 tint = mix(vec3(.57, .65, .81), vec3(1.), smoothstep(.27, 2.16, directionalLights[0].color.r));
      #else
        vec3 sun = view;
        vec3 tint = vec3(1.);
      #endif
      float key = dot(normal, sun);
      vec3 halfDir = normalize(view + sun);
      ${hair ? hairLight : finish === 'skin' ? skinLight : eyeLight}
      outgoingLight *= tint;
      #include <opaque_fragment>`)
  }
  return material
}

// Store only fitted geometry for each member. Switching swaps five references
// on the existing hierarchy, leaving world transforms and stance phase intact.
function uniform(id: Member) {
  const body = makeJacket(id).geometry().scale(1, 1.15, 1)
  return { body, hips: makeSkirt(id), crown: makeHair(id).geometry(), ...makeHead(id) }
}

function attach(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = true
  mesh.receiveShadow = !geometry.morphAttributes.position || !!geometry.attributes.finish
  parent.add(mesh)
  return mesh
}

/** Local forward is -Z. The caller owns world facing, translation and jump altitude. */
export function createAvatar(floor?: (x: number, z: number) => number) {
  const root = new THREE.Group()
  root.name = 'Astranoid explorer'
  const material = equipmentMaterial()
  const kit = { astra: uniform('astra'), danbi: uniform('danbi'), daon: uniform('daon') }
  const hips = attach(root, kit.astra.hips, material)
  const body = attach(hips, kit.astra.body, material)
  const head = attach(body, kit.astra.head, portraitMaterial('skin'))
  hips.name = 'Hips'
  body.name = 'Body'
  head.name = 'Head'
  head.position.set(0, .696, -.018)
  head.scale.set(1.25, 1.14, 1.10)
  const eyes = attach(head, kit.astra.eyes, portraitMaterial('eyes'))
  const satin = portraitMaterial('hair')
  const crown = attach(head, kit.astra.crown, satin)

  crown.name = 'Crown'
  eyes.name = 'Eyes'
  const pony = makePonytail().mesh(head, satin, [.018, .068, .098])
  pony.name = 'Ponytail'
  const limbs = [-1, 1].map(side => {
    const wing = makeWing(side).mesh(body, material, [side * .073, .37, .163])
    wing.name = 'Wing'
    return { ...makeLimbs(hips, body, material, side), wing }
  })
  const ribbons = [-1, 1].map(side => makeRibbon(body, material, side))
  let clock = 0, phase = 0, run = 0, sprint = 0, air = 0, glide = 0
  let landing = 0, lastClearance = 0, wasInAir = false
  let member: Member = 'astra'
  let speaking = false, speechTime = 0, voice = 0, jaw = 0
  const scarves = body.children.filter(child => child.name === 'Scarf')

  function setMember(id: Member) {
    if (id === member) return
    const next = kit[id]
    member = id
    hips.geometry = next.hips
    body.geometry = next.body
    head.geometry = next.head
    eyes.geometry = next.eyes
    crown.geometry = next.crown
    pony.visible = id === 'astra'
    for (const scarf of scarves) scarf.visible = pony.visible
    for (const limb of limbs) limb.coat.visible = pony.visible
  }

  function speak(active: boolean) {
    if (active && !speaking) speechTime = 0
    speaking = active
  }

  // The scene owns the attached meshes. Free all detached outfit buffers,
  // including the corresponding morph textures created by Three.js.
  function dispose() {
    for (const outfit of Object.values(kit)) {
      if (outfit === kit[member]) continue
      for (const geometry of Object.values(outfit)) geometry.dispose()
    }
  }

  function animate(dt: number, speed: number, airborne: boolean, gliding: boolean) {
    dt = Math.min(dt, .08)
    const ease = 1 - Math.exp(-14 * dt)
    const advance = Math.min(1, Math.abs(speed) / 3.6)
    run += (advance - run) * ease
    sprint += (THREE.MathUtils.clamp((Math.abs(speed) - 5.2) / 4.4, 0, 1) - sprint) * ease
    air += ((airborne || gliding ? 1 : 0) - air) * ease
    glide += ((gliding ? 1 : 0) - glide) * (1 - Math.exp(-10 * dt))
    // Extend the boots during descent, before the caller clamps altitude.
    if (floor) {
      const clearance = airborne ? root.position.y - floor(root.position.x, root.position.z) : 0
      if (clearance < lastClearance || !airborne) {
        air = Math.min(air, THREE.MathUtils.smoothstep(clearance, 0, gliding ? .34 : 1.12))
      }
      lastClearance = clearance
    }
    clock += dt
    const blink = (clock + 1.12 + .21 * Math.sin(clock * .7)) % 4.37
    eyes.morphTargetInfluences![0] = 1 - THREE.MathUtils.smoothstep(Math.abs(blink - .095), 0, .095)
    voice += ((speaking ? 1 : 0) - voice) * ease
    if (speaking) speechTime += dt
    const cadence = speechTime * (member === 'danbi' ? 27 : member === 'daon' ? 21 : 24)
    const pause = THREE.MathUtils.smoothstep(Math.sin(cadence * .121), -.95, -.55)
    const syllable = .52 + .35 * Math.sin(cadence) + .19 * Math.sin(cadence * 1.64)
    jaw += (voice * pause * THREE.MathUtils.clamp(syllable, 0, 1) - jaw) * (1 - Math.exp(-33 * dt))
    head.morphTargetInfluences![0] = jaw
    // The stance interval scales with stride length. During support the foot
    // moves backwards in local coordinates at exactly the travel speed.
    const strideLength = Math.min(1, speed / .95) * (1.03 + speed * .397)
    const duty = Math.min(.57, (.62 + .085 * sprint) / Math.max(.1, strideLength))
    const span = strideLength * duty * .5
    phase = (phase + dt * tau * speed / Math.max(.1, strideLength) * (1 - air)) % tau
    if (wasInAir && !airborne) landing = 1
    wasInAir = airborne
    landing = Math.max(0, landing - dt * 3.4)
    const compress = .095 * Math.sin(Math.PI * landing) ** 2
    const stride = run * (1 - air)
    const sway = -Math.sin(phase) * stride
    const breath = .5 + .5 * Math.sin(clock * 2.35)
    const jumping = air * (1 - glide)
    const wind = Math.max(run * .76 + sprint * .24, glide)
    const yaw = root.rotation.y
    const sin = Math.sin(yaw), cos = Math.cos(yaw)
    let hipHeight = .921 - stride * (.044 + .042 * Math.cos(phase * 2)) - compress
    hips.rotation.y = .103 * sway
    body.position.y = breath * .005
    body.rotation.set(-run * .146 - sprint * .095 - glide * .33 - compress, -.22 * sway, .026 * sway)
    const nod = voice * (.037 * Math.sin(cadence * .23) - .028 * jaw)
    head.rotation.set(run * .125 + glide * .24 + .016 * breath + nod,
      .108 * sway + Math.sin(clock * .89) * (.052 - .038 * voice), -.019 * sway + voice * .043 * Math.cos(cadence * .095))
    crown.rotation.x = member === 'danbi' ? -.061 * wind + .018 * stride * Math.sin(phase * 2) : 0
    pony.rotation.set(-.54 * wind - .087 * Math.sin(phase * 2 - .5) * stride + .052 * Math.sin(clock * 2.7),
      .124 * Math.cos(clock * 2.5) - .14 * sway, .052 * Math.sin(clock * 3) - compress)

    // First determine both ankle targets and the maximum pelvis height that
    // still allows the downhill boot to make contact without stretching.
    for (const limb of limbs) {
      const side = limb.side
      const cycle = (phase / tau + (side > 0 ? 0 : .5) + duty / 2) % 1
      const swing = Math.max(0, (cycle - duty) / (1 - duty))
      const arc = Math.sin(Math.PI * swing)
      // Blend landing targets in foot space before solving the knee. Blending
      // the joint angles directly can swing a boot through the ground.
      const flyingHip = (1 - glide) * (side > 0 ? .98 : -.32) - glide * (.42 + side * .091)
      const flyingShin = flyingHip - (1 - glide) * (side > 0 ? 1.2 : .78) - glide * .23
      const flightDepth = -.43 * Math.sin(flyingHip) - .39 * Math.sin(flyingShin)
      const flightHeight = .893 - .43 * Math.cos(flyingHip) - .39 * Math.cos(flyingShin)
      const z = air * flightDepth + (1 - air) * (cycle < duty ? span * (2 * cycle / duty - 1)
        : span * Math.cos(Math.PI * swing) + (.102 * run + .067 * sprint) * Math.sin(tau * swing))
      let ground = 0, incline = 0, bank = 0
      if (floor && lastClearance < .4 && dt > 0) {
        const x = side * .084
        const wx = root.position.x + cos * x + sin * z
        const wz = root.position.z - sin * x + cos * z
        const h = floor(wx, wz)
        ground = THREE.MathUtils.clamp(h - root.position.y + lastClearance, -.23, .23) * (1 - air)
        incline = Math.atan2(floor(wx - .15 * sin, wz - .15 * cos) - h, .15)
        bank = Math.atan2(floor(wx + .09 * cos, wz - .09 * sin) - h, .09)
      }
      limb.forward = -side * Math.sin(phase + .28)
      limb.depth = z + side * .084 * Math.sin(hips.rotation.y)
      limb.pitch = incline * (1 - arc * stride) * (1 - air) + air * (flyingShin - .22)
        - stride * .69 * arc * Math.cos(Math.PI * swing - .62)
      limb.roll = bank * (1 - arc * stride)
      const support = .077 / Math.max(.8, Math.cos(incline) * Math.cos(bank))
      const sole = limb.pitch - incline
      const reach = support * Math.cos(sole) + (sole < 0 ? -.177 : .078) * Math.sin(sole) / Math.cos(incline)
      const raise = stride * arc * (.245 + .092 * sprint + .103 * Math.cos(Math.PI * swing))
      limb.height = ground + Math.max(airborne ? 0 : reach, support * (1 - air) + air * flightHeight + raise)
      hipHeight = Math.min(hipHeight, .028 + limb.height + Math.sqrt(.82 ** 2 - limb.depth ** 2))
    }
    hips.position.y = hipHeight

    // Two-link inverse kinematics in each leg's sagittal plane. Preserve a
    // forward knee bend and counter-rotate the boot to follow the terrain.
    for (const limb of limbs) {
      const { side, shoulder, elbow, thigh, knee, ankle, coat, wing, forward, depth } = limb
      const rise = hipHeight - .028 - limb.height
      const bend = Math.acos(THREE.MathUtils.clamp(
        (rise * rise + depth * depth - .43 ** 2 - .39 ** 2) / (2 * .43 * .39), -1, 1))
      const hip = Math.atan2(-depth, rise) + Math.atan2(.39 * Math.sin(bend), .43 + .39 * Math.cos(bend))
      thigh.rotation.y = -hips.rotation.y
      thigh.rotation.x = hip
      hips.morphTargetInfluences![side > 0 ? 1 : 0] = THREE.MathUtils.smoothstep(hip, .12, 1.32)
      knee.rotation.x = -bend
      ankle.rotation.x = limb.pitch - hip + bend
      ankle.rotation.z = limb.roll
      shoulder.rotation.x = -.1 - forward * stride * .84 - stride * .22 - jumping * side * .32
      shoulder.rotation.z = side * (.126 + .025 * breath + .11 * stride + .62 * jumping + glide * 1.22 + compress)
      const gesture = side > 0 ? voice * (1 - run) * (.57 + .18 * Math.sin(.15 * cadence)) : 0
      shoulder.rotation.x += .37 * gesture
      elbow.rotation.x = .2 + stride * (.97 - forward * .26) + jumping * .31 + gesture
      coat.rotation.x = -.42 * wind + .064 * Math.sin(clock * 4 + side) + .126 * forward * stride
      coat.rotation.z = side * (.05 + .16 * wind)
      wing.visible = glide > .01
      wing.scale.set(glide, .5 + glide * .5, glide)
      wing.rotation.set(.09 * Math.sin(clock * 3.6), -side * (1 - glide) * 1.2, side * (.052 * Math.sin(clock * 3.6) - .62 * (1 - glide)))
    }
    if (pony.visible) for (const wave of ribbons) wave(clock, wind)
  }
  animate(0, 0, false, false)
  return { root, animate, setMember, speak, dispose }
}
