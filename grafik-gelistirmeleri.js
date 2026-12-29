/* Sehir Surusu - Graphics Upgrade v1.0.0
   Additive Three.js module. Does not alter driving, traffic, police or save logic. */
(function () {
'use strict';
if (window.SEHIR_GFX && window.SEHIR_GFX.version === '1.0.0') return;
const G = window.SEHIR_GFX = {
 version:'1.0.0', active:false, error:null,
 systems:{modeling:false, modular:true, planarReflections:false, specular:false, foliage:false, uvAnimation:false, atmosphericScattering:false, vertexAnimation:false, particles:false, fov:false, colorGrading:false},
 quality:'high', dispose:function(){}
};
try {
 if (typeof THREE==='undefined' || typeof scene==='undefined' || typeof camera==='undefined' || typeof renderer==='undefined') throw new Error('Three.js scene unavailable.');
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const wet=()=>typeof islakS==='number'?clamp(islakS,0,1):0;
 const speedNow=()=>typeof speed==='number'?Math.abs(speed):0;
 const nitroNow=()=>typeof nitroAktif!=='undefined'&&!!nitroAktif;
 const quality=()=>typeof isSoftwareGl!=='undefined'&&isSoftwareGl?'low':(typeof kalite!=='undefined'&&kalite==='dusuk'?'low':(typeof kalite!=='undefined'&&kalite==='orta'?'medium':'high'));
 const clock=new THREE.Clock();
 let elapsed=0, frame=0, internal=false, disposed=false, lastScan=0;
 const wind={time:{value:0}};

 // Atmospheric scattering: procedural Rayleigh/Mie-style sky dome follows the existing day/night sun.
 const skyU={sun:{value:new THREE.Vector3(.35,.82,.42).normalize()},day:{value:1},time:{value:0}};
 const skyMat=new THREE.ShaderMaterial({
  uniforms:{uSunDir:skyU.sun,uDay:skyU.day,uTime:skyU.time},side:THREE.BackSide,depthWrite:false,depthTest:false,fog:false,
  vertexShader:[
   'varying vec3 vDir;',
   'void main(){vDir=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}'
  ].join('\n'),
  fragmentShader:[
   'uniform vec3 uSunDir;uniform float uDay;uniform float uTime;varying vec3 vDir;',
   'void main(){',
   'vec3 d=normalize(vDir);float h=clamp(d.y*.5+.5,0.0,1.0);',
   'vec3 dayZ=vec3(.13,.36,.68),dayH=vec3(.72,.82,.91);',
   'vec3 duskZ=vec3(.13,.12,.28),duskH=vec3(.98,.39,.20);',
   'vec3 nightZ=vec3(.012,.022,.065),nightH=vec3(.035,.055,.10);',
   'float day=smoothstep(.02,.22,uDay);',
   'vec3 zenith=mix(nightZ,mix(duskZ,dayZ,smoothstep(.12,.82,uDay)),day);',
   'vec3 horizon=mix(nightH,mix(duskH,dayH,smoothstep(.18,.82,uDay)),day);',
   'vec3 sky=mix(horizon,zenith,pow(h,.48));',
   'float sunDot=max(dot(d,normalize(uSunDir)),0.0);',
   'float mie=pow(sunDot,10.0)*.16+pow(sunDot,90.0)*.62;',
   'float ray=pow(max(0.0,1.0-abs(dot(d,normalize(uSunDir)))),2.0);',
   'sky+=vec3(1.0,.48,.20)*mie*(.25+.75*(1.0-smoothstep(.15,.75,uDay)));',
   'sky+=vec3(.10,.28,.55)*ray*uDay*.10;',
   'sky+=vec3(.95,.55,.30)*exp(-abs(d.y)*10.0)*(.12+.18*(1.0-uDay))*(1.0-uDay*.55);',
   'float cloud=sin(d.x*8.0+uTime*.002)*sin(d.z*10.0-uTime*.0013);',
   'sky=mix(sky,sky*1.045,smoothstep(.18,.80,cloud)*uDay*.035);',
   'gl_FragColor=vec4(max(sky,vec3(0.0)),1.0);}'
  ].join('\n')
 });
 const sky=new THREE.Mesh(new THREE.SphereGeometry(620,40,20),skyMat);
 sky.name='SehirGFX_AtmosphericScattering';sky.frustumCulled=false;sky.renderOrder=-1000;scene.add(sky);
 G.systems.atmosphericScattering=true;

 // PBR specular highlights: raise usable environment response without replacing existing materials.
 function specular(m){
  if(!m||!m.isMeshStandardMaterial)return;
  if(Number(m.metalness||0)>.35){m.envMapIntensity=Math.max(Number(m.envMapIntensity||0),.82);m.roughness=clamp(Number(m.roughness||.25),.09,.42);}
 }
 if(typeof arabaMalzemeleri!=='undefined')Object.keys(arabaMalzemeleri).forEach(k=>specular(arabaMalzemeleri[k]));
 if(typeof yolMat!=='undefined')yolMat.envMapIntensity=Math.max(Number(yolMat.envMapIntensity||0),.52);
 G.systems.specular=true;

 // Vertex animation + foliage: vertex-colour green regions sway in the wind.
 function patchWind(m){
  if(!m||!m.vertexColors||m.isShaderMaterial||!(m.isMeshLambertMaterial||m.isMeshStandardMaterial||m.isMeshPhongMaterial))return;
  m.userData=m.userData||{};if(m.userData.sehirGfxWind)return;
  const previous=m.onBeforeCompile;
  m.onBeforeCompile=function(shader,gl){
   if(typeof previous==='function')previous.call(this,shader,gl);
   if(!shader.vertexShader.includes('#include <common>')||!shader.vertexShader.includes('#include <begin_vertex>'))return;
   shader.uniforms.uSehirWindTime=wind.time;
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float uSehirWindTime;');
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n#ifdef USE_COLOR\nfloat leafMask=smoothstep(.18,.52,vColor.g-vColor.r*.72)*smoothstep(.10,.34,vColor.g-vColor.b*.66);\nfloat windWave=sin(uSehirWindTime*1.65+position.x*.72+position.z*.53);\ntransformed.x+=windWave*.075*leafMask;\ntransformed.z+=cos(uSehirWindTime*1.12+position.z*.8)*.035*leafMask;\n#endif');
  };
  m.userData.sehirGfxWind=true;m.needsUpdate=true;G.systems.vertexAnimation=true;G.systems.foliage=true;
 }
 function scanFoliage(){scene.traverse(o=>{if(o&&o.isMesh&&o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(patchWind);});}
 scanFoliage();

 // Planar reflections: mirrored-camera render onto procedural puddles. Rippling projected UVs animate the water.
 const puddles=[];let reflectTarget=null,mirrorCamera=null,reflectFrame=0,lastGX=1e9,lastGZ=1e9,reflectQuality='';
 const R={rp:new THREE.Vector3(),cp:new THREE.Vector3(),rot:new THREE.Matrix4(),normal:new THREE.Vector3(),view:new THREE.Vector3(),look:new THREE.Vector3(),target:new THREE.Vector3(),plane:new THREE.Plane(),clip:new THREE.Vector4(),q:new THREE.Vector4()};
 const bias=new THREE.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
 function newTarget(size){
  const t=new THREE.WebGLRenderTarget(size,size,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,depthBuffer:true,stencilBuffer:false});
  if(t.texture&&THREE.LinearEncoding!==undefined)t.texture.encoding=THREE.LinearEncoding;
  return t;
 }
 function setReflectQuality(){
  const q=quality();if(q===reflectQuality&&reflectTarget)return;
  reflectQuality=q;if(reflectTarget)reflectTarget.dispose();
  reflectTarget=newTarget(q==='high'?384:(q==='medium'?256:128));G.quality=q;
 }
 function makePuddle(i){
  const m=new THREE.ShaderMaterial({
   uniforms:{tReflection:{value:reflectTarget.texture},textureMatrix:{value:new THREE.Matrix4()},uTime:{value:0},uOpacity:{value:0},uTint:{value:new THREE.Color(.72,.84,.94)}},
   transparent:true,depthWrite:false,depthTest:true,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,
   vertexShader:[
    'uniform mat4 textureMatrix;varying vec4 vReflectUv;varying vec2 vWaterUv;',
    'void main(){vWaterUv=uv;vReflectUv=textureMatrix*vec4(position,1.0);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}'
   ].join('\n'),
   fragmentShader:[
    'uniform sampler2D tReflection;uniform float uTime;uniform float uOpacity;uniform vec3 uTint;',
    'varying vec4 vReflectUv;varying vec2 vWaterUv;',
    'void main(){vec2 uv=vReflectUv.xy/max(vReflectUv.w,.0001);',
    'float rippleA=sin(vWaterUv.x*28.0+uTime*1.7)*cos(vWaterUv.y*24.0-uTime*1.15);',
    'float rippleB=sin((vWaterUv.x+vWaterUv.y)*42.0-uTime*1.3);uv+=vec2(rippleA,rippleB)*.0022;',
    'vec3 reflected=texture2D(tReflection,uv).rgb;',
    'float edge=smoothstep(.01,.16,min(min(vWaterUv.x,1.0-vWaterUv.x),min(vWaterUv.y,1.0-vWaterUv.y)));',
    'float fresnel=.78+.22*(1.0-smoothstep(.04,.5,abs(vWaterUv.y-.5)));',
    'vec3 water=mix(reflected,reflected*uTint,.28);gl_FragColor=vec4(water*fresnel,uOpacity*edge);}'
   ].join('\n')
  });
  const p=new THREE.Mesh(new THREE.CircleGeometry(1,28),m);
  p.name='SehirGFX_PlanarPuddle_'+i;p.rotation.x=-Math.PI/2;p.position.y=.046;
  p.scale.set(2.6+(i%3)*.55,1.0+(i%2)*.35,1);p.frustumCulled=false;p.renderOrder=3;p.visible=false;scene.add(p);puddles.push(p);
 }
 try{
  if(THREE.WebGLRenderTarget&&THREE.PerspectiveCamera&&renderer.setRenderTarget){
   setReflectQuality();mirrorCamera=new THREE.PerspectiveCamera(camera.fov,camera.aspect,camera.near,camera.far);
   for(let i=0;i<6;i++)makePuddle(i);
   G.systems.planarReflections=true;G.systems.uvAnimation=true;G.systems.modeling=true;
  }
 }catch(e){G.systems.planarReflections=false;}
 function movePuddles(){
  if(!puddles.length||typeof carGroup==='undefined')return;
  const spacing=typeof ARALIK==='number'?ARALIK:100,edge=typeof HAT==='number'?HAT:7;
  const gx=clamp(Math.round(carGroup.position.x/spacing),-edge,edge)*spacing;
  const gz=clamp(Math.round(carGroup.position.z/spacing),-edge,edge)*spacing;
  if(Math.abs(gx-lastGX)<28&&Math.abs(gz-lastGZ)<28)return;
  lastGX=gx;lastGZ=gz;
  const pos=[[gx-3.2,gz+22],[gx+3.1,gz-23],[gx+22,gz-3],[gx-23,gz+3.2],[gx+3,gz+46],[gx-3,gz-47]];
  puddles.forEach((p,i)=>p.position.set(pos[i][0],.046+(i%2)*.001,pos[i][1]));
 }
 function updateMirrorCamera(){
  const first=puddles[0];scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);first.updateMatrixWorld(true);
  R.rp.setFromMatrixPosition(first.matrixWorld);R.cp.setFromMatrixPosition(camera.matrixWorld);
  R.rot.extractRotation(first.matrixWorld);R.normal.set(0,0,1).applyMatrix4(R.rot);
  R.view.subVectors(R.rp,R.cp);if(R.view.dot(R.normal)>0)return false;
  R.view.reflect(R.normal).negate().add(R.rp);R.rot.extractRotation(camera.matrixWorld);
  R.look.set(0,0,-1).applyMatrix4(R.rot).add(R.cp);
  R.target.subVectors(R.rp,R.look).reflect(R.normal).negate().add(R.rp);
  mirrorCamera.position.copy(R.view);mirrorCamera.up.set(0,1,0).applyMatrix4(R.rot).reflect(R.normal);
  mirrorCamera.lookAt(R.target);mirrorCamera.near=camera.near;mirrorCamera.far=camera.far;mirrorCamera.aspect=camera.aspect;
  mirrorCamera.updateProjectionMatrix();mirrorCamera.updateMatrixWorld(true);mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);
  R.plane.setFromNormalAndCoplanarPoint(R.normal,R.rp);R.plane.applyMatrix4(mirrorCamera.matrixWorldInverse);
  R.clip.set(R.plane.normal.x,R.plane.normal.y,R.plane.normal.z,R.plane.constant);
  const e=mirrorCamera.projectionMatrix.elements;
  R.q.x=(Math.sign(R.clip.x)+e[8])/e[0];R.q.y=(Math.sign(R.clip.y)+e[9])/e[5];R.q.z=-1;R.q.w=(1+e[10])/e[14];
  const d=R.clip.dot(R.q);if(Math.abs(d)<.00001)return false;
  R.clip.multiplyScalar(2/d);e[2]=R.clip.x;e[6]=R.clip.y;e[10]=R.clip.z+1-.003;e[14]=R.clip.w;
  const tex=new THREE.Matrix4().copy(bias).multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);
  puddles.forEach(p=>{p.updateMatrixWorld(true);p.material.uniforms.textureMatrix.value.copy(tex).multiply(p.matrixWorld);p.material.uniforms.tReflection.value=reflectTarget.texture;});
  return true;
 }
 const nativeRender=renderer.render.bind(renderer);
 function renderReflection(){
  if(!G.systems.planarReflections||!puddles.length||wet()<.12){puddles.forEach(p=>p.visible=false);return;}
  const every=quality()==='high'?2:(quality()==='medium'?4:8);
  if(frame-reflectFrame<every||!updateMirrorCamera())return;
  reflectFrame=frame;const old=renderer.getRenderTarget?renderer.getRenderTarget():null,vis=puddles.map(p=>p.visible);
  try{puddles.forEach(p=>p.visible=false);renderer.setRenderTarget(reflectTarget);renderer.clear();internal=true;nativeRender(scene,mirrorCamera);internal=false;}
  finally{internal=false;renderer.setRenderTarget(old||null);puddles.forEach((p,i)=>p.visible=vis[i]);}
  const amount=wet();puddles.forEach((p,i)=>{p.visible=true;p.material.uniforms.uOpacity.value=clamp(amount*(.42+(i%3)*.035),0,.58);p.material.uniforms.uTime.value=elapsed;});
 }

 // GPU vertex-animated falling leaves, a lightweight ambient particle layer.
 let leaves=null;
 try{
  const n=quality()==='high'?240:(quality()==='medium'?130:60),pos=new Float32Array(n*3),seed=new Float32Array(n);
  for(let i=0;i<n;i++){pos[i*3]=(Math.random()-.5)*58;pos[i*3+1]=Math.random()*13;pos[i*3+2]=(Math.random()-.5)*58;seed[i]=Math.random();}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('aSeed',new THREE.BufferAttribute(seed,1));
  const mat=new THREE.ShaderMaterial({
   uniforms:{uTime:{value:0},uPixelRatio:{value:Math.min(window.devicePixelRatio||1,1.5)}},transparent:true,depthWrite:false,
   vertexShader:[
    'attribute float aSeed;uniform float uTime;uniform float uPixelRatio;varying float vAlpha;varying float vSeed;',
    'void main(){vec3 p=position;p.y=mod(p.y+uTime*(.7+aSeed*.8),14.0)-1.0;',
    'p.x+=sin(uTime*.8+aSeed*19.0)*(1.0+aSeed*1.8);p.z+=cos(uTime*.65+aSeed*23.0)*1.2;',
    'vec4 mv=modelViewMatrix*vec4(p,1.0);gl_Position=projectionMatrix*mv;',
    'gl_PointSize=clamp((2.0+2.5*aSeed)*uPixelRatio*(24.0/max(1.0,-mv.z)),1.0,6.0);',
    'vAlpha=.18+.32*aSeed;vSeed=aSeed;}'
   ].join('\n'),
   fragmentShader:[
    'varying float vAlpha;varying float vSeed;',
    'void main(){vec2 q=gl_PointCoord-.5;q.x*=1.65;float d=length(q);',
    'float a=(1.0-smoothstep(.22,.5,d))*vAlpha;',
    'vec3 c=mix(vec3(.31,.48,.17),vec3(.76,.48,.16),vSeed);gl_FragColor=vec4(c,a);}'
   ].join('\n')
  });
  leaves=new THREE.Points(geo,mat);leaves.name='SehirGFX_FoliageParticles';leaves.frustumCulled=false;leaves.renderOrder=4;scene.add(leaves);G.systems.particles=true;
 }catch(e){leaves=null;}

 // Fullscreen color grading: contrast, saturation, day/night temperature, rain tint and vignette.
 let gradeTarget=null,gradeScene=null,gradeCamera=null,gradeMat=null;
 function resizeGrade(){
  if(!gradeTarget)return;const w=Math.max(1,renderer.domElement.width||window.innerWidth),h=Math.max(1,renderer.domElement.height||window.innerHeight);
  if(gradeTarget.width!==w||gradeTarget.height!==h)gradeTarget.setSize(w,h);
 }
 try{
  if(THREE.WebGLRenderTarget&&renderer.setRenderTarget){
   const w=Math.max(1,renderer.domElement.width||window.innerWidth),h=Math.max(1,renderer.domElement.height||window.innerHeight);
   gradeTarget=new THREE.WebGLRenderTarget(w,h,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,depthBuffer:true,stencilBuffer:false});
   if(gradeTarget.texture&&THREE.LinearEncoding!==undefined)gradeTarget.texture.encoding=THREE.LinearEncoding;
   gradeMat=new THREE.ShaderMaterial({
    uniforms:{tDiffuse:{value:gradeTarget.texture},uDay:{value:1},uWet:{value:0}},
    depthTest:false,depthWrite:false,toneMapped:false,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader:[
     'uniform sampler2D tDiffuse;uniform float uDay;uniform float uWet;varying vec2 vUv;',
     'vec3 toSRGB(vec3 c){vec3 lo=c*12.92;vec3 hi=1.055*pow(max(c,vec3(0.0)),vec3(1.0/2.4))-.055;return mix(lo,hi,step(vec3(.0031308),c));}',
     'void main(){vec3 c=max(texture2D(tDiffuse,vUv).rgb,vec3(0.0));',
     'c=(c-.5)*1.055+.5;float lum=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(lum),c,1.055+uDay*.025);',
     'vec3 warm=vec3(1.025,1.005,.985),cool=vec3(.91,.96,1.08);c*=mix(cool,warm,uDay);',
     'c=mix(c,c*vec3(.91,.96,1.04),uWet*.10);',
     'float v=1.0-smoothstep(.34,.78,distance(vUv,vec2(.5)))*.16;c*=v;',
     'float glow=smoothstep(.72,1.0,max(max(c.r,c.g),c.b));c+=glow*vec3(.018,.014,.008);',
     'gl_FragColor=vec4(toSRGB(clamp(c,0.0,1.0)),1.0);}'
    ].join('\n')
   });
   gradeScene=new THREE.Scene();gradeCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,10);gradeCamera.position.z=1;
   const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),gradeMat);quad.frustumCulled=false;gradeScene.add(quad);
   G.systems.colorGrading=true;
  }
 }catch(e){gradeTarget=null;G.systems.colorGrading=false;}
 window.addEventListener('resize',resizeGrade);

 // Dynamic FOV layers on top of the game's existing speed/nitro FOV.
 G.systems.fov=true;

 // Main-scene-only render hook. Showroom, garage previews and UI scenes retain their original pipeline.
 renderer.render=function(renderScene,renderCamera){
  if(disposed||internal||renderScene!==scene||renderCamera!==camera)return nativeRender(renderScene,renderCamera);
  frame++;elapsed+=clock.getDelta();wind.time.value=elapsed;skyU.time.value=elapsed*1000;
  skyU.day.value=typeof gunes!=='undefined'?clamp((Number(gunes.intensity)-.06)/.82,0,1):1;
  if(typeof gunes!=='undefined'&&gunes.position)skyU.sun.value.copy(gunes.position).normalize();
  if(leaves){leaves.position.copy(typeof carGroup!=='undefined'?carGroup.position:camera.position);leaves.material.uniforms.uTime.value=elapsed;}
  if(frame-lastScan>180){scanFoliage();lastScan=frame;}
  if(puddles.length){movePuddles();puddles.forEach(p=>{p.material.uniforms.uTime.value=elapsed;if(wet()<.12)p.visible=false;});}
  setReflectQuality();
  const baseFov=camera.fov,extra=Math.min(2.6,speedNow()*.018)+(nitroNow()?1.2:0);
  camera.fov=clamp(baseFov+extra,55,92);camera.updateProjectionMatrix();
  const old=renderer.getRenderTarget?renderer.getRenderTarget():null;
  try{
   if(puddles.length&&wet()>.12)renderReflection();
   if(G.systems.colorGrading&&gradeTarget){
    resizeGrade();gradeMat.uniforms.uDay.value=skyU.day.value;gradeMat.uniforms.uWet.value=wet();
    renderer.setRenderTarget(gradeTarget);internal=true;nativeRender(renderScene,renderCamera);internal=false;
    renderer.setRenderTarget(old||null);nativeRender(gradeScene,gradeCamera);
   }else nativeRender(renderScene,renderCamera);
  }catch(e){
   internal=false;try{renderer.setRenderTarget(old||null);}catch(restore){}
   G.systems.colorGrading=false;if(puddles.length)puddles.forEach(p=>p.visible=false);nativeRender(renderScene,renderCamera);
  }finally{internal=false;camera.fov=baseFov;camera.updateProjectionMatrix();}
  G.active=true;
 };
 const nativeSetSize=renderer.setSize.bind(renderer);
 renderer.setSize=function(w,h,updateStyle){const v=nativeSetSize(w,h,updateStyle);resizeGrade();return v;};
 G.dispose=function(){
  if(disposed)return;disposed=true;renderer.render=nativeRender;window.removeEventListener('resize',resizeGrade);
  if(reflectTarget)reflectTarget.dispose();if(gradeTarget)gradeTarget.dispose();
  if(sky.parent)sky.parent.remove(sky);skyMat.dispose();
  if(leaves&&leaves.parent)leaves.parent.remove(leaves);
  puddles.forEach(p=>{if(p.parent)p.parent.remove(p);p.geometry.dispose();p.material.dispose();});
  if(gradeMat)gradeMat.dispose();
 };
 G.active=true;
 console.info('[SehirGFX] Graphics upgrade loaded',G.systems);
} catch(e) {
 G.error=String(e&&e.message||e);G.active=false;
 console.error('[SehirGFX] Initialization failed:',e);
}
})();