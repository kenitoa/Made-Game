import * as T from 'three'

export const finishes = {
  ivory: 0xfff8e9, pearl: 0xd5e3ec, steel: 0x8199ad, slate: 0x435674,
  petrol: 0x203750, graphite: 0x122537, glass: 0x185575, copper: 0xdb7441,
  brass: 0xf7ba61, coral: 0xf55639, aqua: 0x65faff, amber: 0xffc15c,
  frost: 0xdbffff, display: 0x0a8099, ribbon: 0x174565, sky: 0x256289,
  warm: 0xe7a856, vault: 0x217f99, spruce: 0x196950, fern: 0x66ac64, lime: 0xb6d76d,
}

// Normalized bytes. The Unreal scene exporter reads the same metalness,
// roughness and emission channels. Blue selects the local surface treatment.
type Coating = readonly [number, number, number, number]
const enamel: Coating = [24, 92, 0, 0]
const alloy: Coating = [186, 81, 32, 0]
const frame: Coating = [118, 115, 32, 0]
const solar: Coating = [134, 48, 64, 0]
const foliage: Coating = [0, 192, 96, 0]
const windowGlass: Coating = [118, 32, 128, 0]
const occupied: Coating = [103, 38, 160, 0]
const canopy: Coating = [106, 38, 192, 0]
const lamp: Coating = [0, 65, 224, 213]

export function coating(color: number): Coating {
  switch (color) {
    case finishes.ivory: case finishes.pearl: return enamel
    case finishes.steel: case finishes.copper: case finishes.brass: return alloy
    case 0x1e3870: case 0x27518a: case 0x3769a3: return solar
    case finishes.spruce: case finishes.fern: case finishes.lime: return foliage
    case finishes.glass: case finishes.ribbon: case finishes.sky: return windowGlass
    case finishes.warm: return occupied
    case finishes.vault: return canopy
    case finishes.aqua: case finishes.frost: case finishes.amber: case finishes.display: return lamp
    default: return frame
  }
}

// Signed 16-bit coordinates span ±64 metres at sub-2 mm precision.
export const uvScale = 512

// Keep only one copy of the brushed metal in flight or resident, even when
// the workshop and the colony are both on screen. Recompiles are idempotent.
const sheet = {value: null as T.Texture | null}
const available = {value: 0}
export const brushedMetal = {sheet, available}
const owners = new Set<T.Material>()
function releaseSheet(event: {target: T.Material}) {
  owners.delete(event.target)
  event.target.removeEventListener('dispose', releaseSheet)
  if (owners.size) return
  sheet.value?.dispose()
  sheet.value = null
  available.value = 0
}

export function metalSheet(material: T.Material) {
  if (typeof document !== 'undefined' && !owners.has(material)) {
    owners.add(material)
    material.addEventListener('dispose', releaseSheet)
    if (!sheet.value) {
      const texture = new T.TextureLoader().load('/art/metal.webp', loaded => {
        if (sheet.value === loaded) available.value = 1
      })
      texture.wrapS = texture.wrapT = T.RepeatWrapping
      texture.anisotropy = 2
      sheet.value = texture
    }
  }
  return brushedMetal
}

const dusk = {value: 0}
const varyings = `
  varying vec4 shellPanel;
  varying vec4 shellFinish;
`

const fragment = `
  vec2 panelUv = shellPanel.xy;
  vec2 dx = dFdx(panelUv), dy = dFdy(panelUv);
  vec2 pixel = max(abs(dx) + abs(dy), vec2(.0001));
  float footprint = max(pixel.x, pixel.y);
  float closeUp = 1. - smoothstep(.06, .21, footprint);
  float grain = (texture2D(sheet, panelUv*.57).g - .625) * available;
  // Stretch the same brushed finish vertically for rain marks that survive
  // the loss of high-frequency detail on the opposite side of the street.
  vec2 runoffUv = panelUv.yx * vec2(.084,.31) + fract(shellPanel.w)*.53;
  float runoff = (texture2D(sheet, runoffUv).g - .625) * available;
  vec2 scuffs = vec2(dFdx(grain), dFdy(grain));

  // Reconstruct the panel frame without storing or transforming tangents.
  vec3 px = -dFdx(vViewPosition), py = -dFdy(vViewPosition);
  float handedness = sign(dx.x*dy.y - dx.y*dy.x);
  vec3 along = normalize((px*dy.y - py*dx.y)*handedness + vec3(1.e-12));
  vec3 upPanel = normalize((py*dx.x - px*dy.x)*handedness + vec3(1.e-12));
  metalnessFactor = shellFinish.r;
  roughnessFactor = shellFinish.g;
  float kind = shellFinish.b * 255.;
  float height = shellPanel.z;
  float seed = shellPanel.w;

  if (kind < 48.) {
    // Clipped aluminium panels, a recessed gasket, bevel and captive screws.
    bool painted = kind < 16.;
    vec2 pitch = painted ? vec2(2.14, 1.08) : vec2(1.46, .74);
    vec2 grid = (panelUv + vec2(.5*pitch.x, -.24)) / pitch;
    vec2 cell = (fract(grid) - .5) * pitch;
    vec2 edge = .5*pitch - abs(cell);
    float cut = min(min(edge.x, edge.y), (edge.x+edge.y-.078)*.707);
    float panel = fract(dot(floor(grid), vec2(.427, .732)) + seed);
    float seal = shellLine(max(cut, 0.), .018, footprint);
    float lip = shellLine(cut-.044, .019, footprint);
    float screw = shellLine(length(edge - vec2(.116, .094)), .023, footprint);
    float joint = closeUp * (seal*.71 + screw*.68);
    float weather = clamp(grain * (painted ? 2.3 : 3.2) + 2.8*runoff,-.32,.24);
    float sill = 1. - smoothstep(-.15, 1.43 + grain, height);
    float recess = (1.-smoothstep(.015,.15,cut+runoff)) * closeUp;
    float stain = smoothstep(.004,.055,-runoff) * (1.-smoothstep(.0,.59,edge.y));
    diffuseColor.rgb *= (.74 + .23*panel + weather) * (1. - joint);
    diffuseColor.rgb *= 1. - .28*recess - .22*stain;
    diffuseColor.rgb *= mix(vec3(1.), vec3(.68,.62,.54), sill);
    diffuseColor.rgb += vec3(.09,.105,.12)*lip*closeUp;
    roughnessFactor = clamp(roughnessFactor + .11*sill + .24*joint + .2*stain - weather*.68, .19, .83);
    metalnessFactor = mix(metalnessFactor, .79, lip*.53*closeUp);

    vec3 slope = edge.x < edge.y ? sign(cell.x)*along : sign(cell.y)*upPanel;
    normal = normalize(normal + closeUp * (slope*lip*.49 - vec3(scuffs*1.35, 0.)));
    if (painted && panel > .72) {
      // A few narrow ventilation slots at the shoulder of service panels.
      vec2 inset = abs(cell - vec2(.51,.274));
      float vent = shellLine(inset.x,.239,pixel.x) * shellLine(inset.y,.09,pixel.y);
      float slot = shellLine(mod(cell.y-.242,.064)-.032,.015,pixel.y);
      diffuseColor.rgb *= 1. - vent*(.19+.68*slot)*closeUp;
    }
  } else if (kind < 80.) {
    vec2 wire = abs(fract(panelUv / vec2(.128,.14)) - .5) * vec2(.128,.14);
    float bus = max(shellLine(wire.x,.003,pixel.x),shellLine(wire.y,.003,pixel.y));
    diffuseColor.rgb = mix(diffuseColor.rgb*.51, vec3(.58,.72,.83), .55*bus*closeUp);
  } else if (kind < 112.) {
    diffuseColor.rgb *= .82 + grain;
  } else if (kind < 208.) {
    vec3 view = normalize(vViewPosition);
    float facing = saturate(dot(normal, view));
    vec2 ray = vec2(dot(view,along), dot(view,upPanel)) / max(.21, facing);
    vec3 roomLight;
    float mullion;
    if (kind > 176.) {
      // Curved greenhouse. Recess the cultivation racks behind the glazing.
      vec2 inner = panelUv - ray*.39;
      vec2 seam = abs(fract((panelUv - vec2(0.,3.68))/vec2(1.06,1.24)+.5)-.5);
      mullion = max(shellLine(seam.x,.013,pixel.x), shellLine(seam.y,.013,pixel.y));
      float foliage = height - ray.y*.34 + .14*sin(inner.x*9.) + .091*sin(inner.x*23.+inner.y*5.);
      float plants = 1.-smoothstep(4.3,4.72,foliage);
      float racks = shellLine(mod(inner.x,.53)-.265,.032,pixel.x);
      float strip = shellLine(height-ray.y*.33-4.82,.048,pixel.y);
      roomLight = mix(vec3(.011,.061,.066),vec3(.064,.241,.299),smoothstep(3.85,7.42,height));
      roomLight = mix(roomLight,vec3(.045,.21,.063)*(.8+grain),plants);
      roomLight *= (1.-.57*racks*closeUp) * (1.-.65*dusk);
      roomLight += vec3(.31,.92,.76)*(.35+dusk)*strip;
      diffuseColor.rgb = vec3(.059,.236,.29);
    } else {
      // Intersect the view ray with a shallow room. The reveals, ceiling,
      // blind and light stay behind the window as the player walks past.
      vec2 aperture = fract(panelUv) - .5;
      vec2 border = .5 - abs(aperture);
      mullion = max(shellLine(border.x,.024,pixel.x), shellLine(border.y,.026,pixel.y));
      float unit = fract(dot(floor(panelUv),vec2(.643,.372)) + seed);
      vec2 hit = (.5 + sign(ray)*aperture) / max(abs(ray), vec2(.0001));
      float depth = min(.59,min(hit.x,hit.y));
      vec2 wall = aperture - ray*depth;
      float ceiling = smoothstep(.39,.5,wall.y);
      float rail = shellLine(wall.y-.32,.033,pixel.y);
      float bulb = shellLine(depth-.27,.066,footprint)*ceiling;
      float blind = shellLine(mod(wall.y,.082)-.041,.014,pixel.y) * step(.68,unit);
      bool occupied = kind > 144.;
      vec3 lamp = occupied || unit > .8 ? vec3(1.,.53,.21) : vec3(.19,.62,.89);
      float power = occupied ? .92 + .73*dusk : (.23+.73*dusk)*step(.52,unit);
      roomLight = vec3(.018,.052,.079)*(.61+.59*depth)*(1.-.65*dusk);
      roomLight += lamp*power*(.19 + .34*ceiling + .62*rail + .79*bulb);
      roomLight *= 1.-.6*blind*closeUp;
      diffuseColor.rgb = mix(vec3(.016,.06,.109),vec3(.079,.257,.288),unit*unit);
    }
    // The environment contains the sky but no nearby buildings. Project a
    // local skyline onto the reflected ray so adjacent panes share parallax.
    vec3 reflected = transformDirectionByInverseViewMatrix(reflect(-view,normal),viewMatrix);
    vec3 worldPoint = cameraPosition - vViewPosition * mat3(viewMatrix);
    float reach = 12. + 10.*fract(seed);
    vec2 opposite = worldPoint.xz + reflected.xz*reach;
    float skyline = dot(opposite,vec2(.173,-.127));
    float altitude = height + reflected.y*reach;
    float column = abs(fract(skyline)-.5);
    float neighbor = fract(floor(skyline)*.643 + seed);
    float roof = 3.8 + 19.*neighbor - smoothstep(.28,.37,column)*2.4;
    float fade = .12 + .86*min(footprint,.6);
    float sky = smoothstep(roof-fade,roof+fade,altitude);
    sky = max(sky, smoothstep(.39,.415+fade*.09,column));
    float ribbon = shellLine(mod(altitude,2.81)-1.4,.21,fade);
    float cornice = shellLine(altitude-roof,.22,fade);
    vec3 city = mix(vec3(.003,.008,.019),vec3(.037,.119,.157),neighbor);
    city *= (1.-.77*ribbon) * (.46+.54*step(.22,column));
    city += vec3(.42,.71,.77)*cornice;
    vec3 heaven = mix(vec3(.33,.66,.88),vec3(.013,.064,.17),smoothstep(-.03,.57,reflected.y));
    vec3 mirror = mix(city,heaven,sky) * smoothstep(-.45,.02,reflected.y);
    mirror *= (.64-.53*dusk) * (.72+.28*fract(seed*3.71));
    // Retain the PBR sun glint. Grazing angles hide the room behind the glass.
    mullion *= 1.-smoothstep(.066,.27,footprint);
    roomLight *= (1.-pow4(1.-facing)) * (.48+.52*dusk);
    float film = clamp(1.+runoff*2.4+grain,.75,1.12);
    totalEmissiveRadiance += (roomLight + mirror*film) * (1.-mullion);
    diffuseColor.rgb *= .36*(1.-.84*mullion);
    metalnessFactor = .69;
    roughnessFactor += .31*mullion + .12*abs(grain);
  } else {
    totalEmissiveRadiance += diffuseColor.rgb * shellFinish.a * (.97+.91*dusk);
    diffuseColor.rgb *= .12;
  }
`

export function hullMaterial() {
  const material = new T.MeshStandardMaterial({vertexColors: true})
  const finish = metalSheet(material)
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, finish, {dusk})
    shader.vertexShader = varyings + 'attribute vec4 finish;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 site = modelMatrix[3].xz;
        #ifdef USE_INSTANCING
          site += instanceMatrix[3].xz;
        #endif
        shellPanel = vec4(uv / ${uvScale}.0, position.y, dot(site, vec2(.293,.719)));
        shellFinish = finish;
      `)
    shader.fragmentShader = varyings + `
      uniform sampler2D sheet;
      uniform float available;
      uniform float dusk;
      float shellLine(float offset, float radius, float pixel) {
        float aa = max(pixel*.5,.0001);
        return (1.-smoothstep(max(radius-aa,0.),radius+aa,abs(offset))) * min(1.,radius/aa);
      }
    ` + shader.fragmentShader.replace('#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\n' + fragment)
  }
  return {material, dusk}
}
