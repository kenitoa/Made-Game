import * as T from 'three'

// Keep the light-space grid stationary while the camera moves. Only its
// coverage changes, in whole texels, so seams and foliage stay shadowed.
export function followSun(key:T.DirectionalLight) {
  const shadow=key.shadow
  const offset=key.position.clone().sub(key.target.position)
  const direction=offset.clone().normalize()
  const right=new T.Vector3().crossVectors(key.up,direction).normalize()
  const up=new T.Vector3().crossVectors(direction,right)
  const grid=(shadow.camera.right-shadow.camera.left)/shadow.mapSize.x
  const centre=new T.Vector3()
  function snap(axis:T.Vector3) {
    const d=axis.dot(centre)
    centre.addScaledVector(axis,Math.round(d/grid)*grid-d)
  }
  return (x:number,y:number,z:number)=>{
    centre.set(x,y+1,z)
    snap(right)
    snap(up)
    key.target.position.copy(centre)
    key.position.copy(centre).add(offset)
    shadow.needsUpdate=true
  }
}

// Depth differences in metres. Each opposing pair cancels the slope of a
// flat surface, while deep discontinuities are excluded from contact shading.
const finish=`
uniform sampler2D lit, depthMap;
uniform vec2 pixel, clipPlanes;
uniform float focalPixels, focusDistance;
varying vec2 screen;
float distanceAt(vec2 uv){
  float depth=texture2D(depthMap,uv).x;
  return clipPlanes.x/(1.-depth*clipPlanes.y);
}
float pairShade(vec2 delta,float z,float reach){
  vec2 rise=z-vec2(distanceAt(screen+delta),distanceAt(screen-delta));
  vec2 bounded=rise*(1.-smoothstep(reach,reach*2.,abs(rise)));
  return clamp((bounded.x+bounded.y)/reach-.045,0.,1.);
}
float contact(float z) {
  if(z>54.)return 1.;
  float px=clamp(.135*focalPixels/z,2.,18.);
  float reach=px*z/focalPixels*2.4;
  vec2 stepUv=pixel*px;
  float a=pairShade(stepUv*vec2(.45,.10),z,reach*.65)
         +pairShade(stepUv*vec2(-.10,.45),z,reach*.65)
         +pairShade(stepUv*vec2(.78,.62),z,reach)
         +pairShade(stepUv*vec2(-.62,.78),z,reach);
  return 1.-.155*a*(1.-smoothstep(24.,54.,z));
}
float luma(vec3 rgb){return dot(rgb,vec3(.2126,.7152,.0722));}
void main(){
  vec3 colour=texture2D(lit,screen).rgb;
  vec3 x0=texture2D(lit,screen-vec2(pixel.x,0.)).rgb;
  vec3 x1=texture2D(lit,screen+vec2(pixel.x,0.)).rgb;
  vec3 y0=texture2D(lit,screen-vec2(0.,pixel.y)).rgb;
  vec3 y1=texture2D(lit,screen+vec2(0.,pixel.y)).rgb;
  vec3 local=(x0+x1+y0+y1)*.25;
  vec2 edge=vec2(luma(x1-x0),luma(y1-y0));
  float contrast=length(edge)/(.14+luma(local));
  // Preserve texture microcontrast and only filter across silhouettes.
  float blend=smoothstep(.33,1.26,contrast);
  colour+=clamp(colour-local,vec3(-.08),vec3(.08))*.32*(1.-blend);
  #ifdef SMOOTH_EDGES
    vec2 tangent=vec2(-edge.y,edge.x)/max(length(edge),.0001)*pixel*.86;
    vec3 pair=(texture2D(lit,screen+tangent).rgb+texture2D(lit,screen-tangent).rgb)*.5;
    colour=mix(colour,mix(pair,local,.25),.63*blend);
  #else
    colour=mix(colour,local,.42*blend);
  #endif
  float z=distanceAt(screen);
  colour*=contact(z);
  // The comms close-up uses the existing mip chain. The face and the scarf
  // stay in focus, with the backdrop softening gradually past the shoulders.
  if(focusDistance>0. && z>focusDistance+.39){
    float blur=smoothstep(.39,3.6,z-focusDistance);
    vec2 tap=pixel*blur*2.25;
    vec3 farField=textureLod(lit,screen+tap,2.).rgb
                 +textureLod(lit,screen-tap,2.).rgb
                 +textureLod(lit,screen+vec2(tap.x,-tap.y),2.).rgb
                 +textureLod(lit,screen+vec2(-tap.x,tap.y),2.).rgb;
    colour=mix(colour,farField*.25,.98*blur);
  }
  // Film halation from the same HDR buffer. No separate blur target chain.
  vec3 glow=textureLod(lit,screen,3.4).rgb*.56+textureLod(lit,screen,5.3).rgb*.44;
  colour+=max(glow-.53,0.)*.14;
  vec2 p=screen-.5;
  colour*=1.-.42*dot(p,p);
  gl_FragColor=vec4(max(colour,0.),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

function finishPass(renderer:T.WebGLRenderer,camera:T.PerspectiveCamera,smooth:boolean) {
  // 4 bytes of packed HDR per pixel and one depth texture. The viewport is
  // capped in world.resize. No persistent normals or additional AO targets.
  const target=new T.WebGLRenderTarget(1,1,{
    format:T.RGBFormat,type:T.UnsignedInt101111Type,
    minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true,
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
  })
  const uniforms={
    lit:{value:target.texture},depthMap:{value:target.depthTexture},
    pixel:{value:new T.Vector2()},clipPlanes:{value:new T.Vector2(camera.near,1-camera.near/camera.far)},
    focalPixels:{value:0},focusDistance:{value:0}
  }
  const shader=new T.ShaderMaterial({
    uniforms,depthWrite:false,depthTest:false,blending:T.NoBlending,
    defines:smooth?{SMOOTH_EDGES:1}:{},
    vertexShader:`varying vec2 screen;
      void main(){screen=position.xy*.5+.5;gl_Position=vec4(position,1.);}`,
    fragmentShader:finish
  })
  const triangle=new T.BufferGeometry()
  triangle.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  const mesh=new T.Mesh(triangle,shader)
  mesh.frustumCulled=false
  const screenCamera=new T.OrthographicCamera()
  return {
    draw(scene:T.Scene,focusDistance:number){
      const {width,height}=renderer.domElement
      target.setSize(width,height)
      uniforms.pixel.value.set(1/width,1/height)
      uniforms.focalPixels.value=height*camera.projectionMatrix.elements[5]*.5
      uniforms.focusDistance.value=focusDistance
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
      renderer.setRenderTarget(null)
      renderer.render(mesh,screenCamera)
    },
    dispose(){
      target.dispose()
      triangle.dispose()
      shader.dispose()
    }
  }
}

export function outdoor(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,sky:T.Mesh,antialias:boolean) {
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.05
  const hdr=renderer.extensions.has('EXT_color_buffer_float')
  const mobile=matchMedia('(pointer: coarse)').matches
  const pass=hdr && !mobile ? finishPass(renderer,camera,antialias) : undefined
  let probe:T.WebGLCubeRenderTarget|undefined
  function captureSky(){
    if(!hdr)return
    // Only the distant backdrop is stable enough to reuse across all districts.
    const backdrop=new T.Scene()
    const dome=sky.clone()
    dome.position.set(0,0,0)
    backdrop.add(dome)
    const generator=new T.PMREMGenerator(renderer)
    try{
      probe?.dispose()
      probe=generator.fromScene(backdrop,0,.1,650)
      scene.environment=probe.texture
    }finally{
      generator.dispose()
    }
  }
  captureSky()
  renderer.domElement.addEventListener('webglcontextrestored',captureSky)
  return {
    draw(focusDistance=0){
      if(pass)pass.draw(scene,focusDistance)
      else renderer.render(scene,camera)
    },
    dispose(){
      renderer.domElement.removeEventListener('webglcontextrestored',captureSky)
      pass?.dispose()
      scene.environment=null
      probe?.dispose()
    },
  }
}
