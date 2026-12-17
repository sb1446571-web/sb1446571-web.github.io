
(function(){
function showFallback(err){
  try{
    console.error('Project Four failed to start:', err);
    var el=document.getElementById('fallback-msg');
    var reason=document.getElementById('fallback-reason');
    if(reason && err) reason.textContent=(err && err.message)?err.message:String(err);
    if(el) el.style.display='grid';
    var c=document.getElementById('gl'); if(c) c.style.display='none';
  }catch(_){}
}
try{
if(typeof THREE==='undefined'){ showFallback(new Error('Three.js failed to load.')); return; }

// ep57 "I love you" globe. Every phrase: Wiktionary (research/LANGUAGES.md). Countries: Natural Earth 1:10m, India point of view.
// Everything on screen is a pure function of t (draw(t)); counters show the real number of words placed.
(async function(){
await fetch('./languages.json').then(function (r) { return r.json(); }).then(function (d) {
  window.LANGS = d.LANGS; window.C2L = d.C2L; window.REG = d.REG;
}).catch(function (e) { console.error('languages.json load failed', e); });
document.fonts.load('italic 64px IowanQ').catch(function () {});
await document.fonts.ready;
if (typeof window.LANGS === 'undefined') { console.error('LANGS missing: languages.json did not load'); throw new Error('LANGS missing'); }
var DUR=25, FL=1.15, VW=innerWidth, VH=innerHeight;
function rnd(a){return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
var R=rnd(7);
var LN=Object.keys(LANGS), LI={}; LN.forEach(function(k,i){LI[k]=i;});
// ---- atlas: one phrase per 1024x96 slot
var AW=2048,SH=96,COLS=2,ROWS=Math.ceil(LN.length/COLS),AH=ROWS*SH;
var cv=document.createElement('canvas');cv.width=AW;cv.height=AH;var cx=cv.getContext('2d');cx.fillStyle='#fff';cx.textBaseline='middle';var WID=[];
LN.forEach(function(l,i){var c=i%COLS,r=(i/COLS)|0,p=LANGS[l];cx.font='italic 64px IowanQ,serif';
  var w=Math.min(1000,cx.measureText(p).width);cx.save();cx.beginPath();cx.rect(c*1024,r*SH,1024,SH);cx.clip();cx.fillText(p,c*1024+8,r*SH+SH/2);cx.restore();WID.push(w+16);});
var tex=new THREE.CanvasTexture(cv);tex.anisotropy=8;tex.minFilter=THREE.LinearMipmapLinearFilter;
// ---- country index map
var CM=new Uint8Array(CW*CH);(function(){var r=atob(CRLE),k=0;for(var i=0;i<r.length;i+=2){var v=r.charCodeAt(i),n=r.charCodeAt(i+1);CM.fill(v,k,k+n);k+=n;}})();
function cid(u,v){return CM[Math.min(CH-1,(v*CH)|0)*CW+Math.min(CW-1,(((u%1)+1)%1*CW)|0)];}
function pick(iso,la,lo){for(var i=0;i<REG.length;i++){var g=REG[i];if(g[0]===iso&&la>=g[1]&&la<=g[2]&&lo>=g[3]&&lo<=g[4])return g[5];}return C2L[iso];}
function wpick(ls){if(ls.length===1)return ls[0];return R()<.55?ls[0]:ls[1+((R()*(ls.length-1))|0)];}
// ---- layout: rows of words; a word's midpoint decides land vs sea; land words take their country's (or region's) language
var H=.0068, LAND=[], SEA=[], CNT=LN.map(function(){return 0;});
for(var lat=-1.08;lat<1.45;lat+=H*1.18){var circ=Math.cos(lat),lon=-Math.PI+R()*.05;
  while(lon<Math.PI){var u=lon/(2*Math.PI)+.5,v=.5-lat/Math.PI,c=cid(u,v),iso=CISO[c],la=lat*180/Math.PI,lo=lon*180/Math.PI;
    var ls=c?pick(iso,la,lo):null, k=ls&&ls.length?LI[wpick(ls)]:((R()*LN.length)|0);
    var w=H*WID[k]/SH*.92,dl=w/Math.max(.05,circ),cm=cid(u+dl/(2*Math.PI)/2,v),j=.8+R()*.4;
    if(cm&&c&&ls&&ls.length){var sz=.86+R()*.3;LAND.push({lat:lat+(R()-.5)*H*.35,lon:lon,r:1.002,w:w*sz,k:k,c:[1.0*j,.40*j,.60*j],s:sz});CNT[k]++;}
    else if(!cm&&!c&&R()<.2){SEA.push({lat:lat,lon:lon,r:.999,w:w*.9,k:k,c:[.10,.42,.40]});CNT[k]++;}
    lon+=dl+H*.9/Math.max(.05,circ);}}
var TOTAL=LAND.length+SEA.length;
// ---- editor order: English, the 7 biggest, then India's languages (lit well before the camera dives there), then the rest by size
var INDIA=["Hindi","Bengali","Marathi","Telugu","Tamil","Gujarati","Kannada","Odia","Malayalam","Punjabi (Gurmukhi)","Assamese","Urdu"];
var ORD=LN.map(function(l,i){return i;}).filter(function(i){return CNT[i]>0&&INDIA.indexOf(LN[i])<0&&LN[i]!=="English";}).sort(function(a,b){return CNT[b]-CNT[a];});
ORD=[LI.English].concat(ORD.slice(0,7)).concat(INDIA.map(function(l){return LI[l];}).filter(function(i){return CNT[i]>0;})).concat(ORD.slice(7));
var NL=ORD.length, LS=[], LE=[], T0=-3.2, SLOW=8, TS=3.4, TEND=6.6;
ORD.forEach(function(k,n){var a,b;if(n<SLOW){a=T0+n*(TS-T0)/SLOW;b=a+(TS-T0)/SLOW;}else{a=TS+(n-SLOW)*(TEND-TS)/(NL-SLOW);b=a+(TEND-TS)/(NL-SLOW);}LS[k]=a;LE[k]=b;});
function revealT(k){return LS[k]+R()*Math.max(.7,Math.min(1.8,(LE[k]-LS[k])*2.2));}
var LANDT=[];
// ---- three.js scene
var renderer=new THREE.WebGLRenderer({canvas:document.getElementById('gl'),antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(1.75,(window.devicePixelRatio||1)));renderer.setSize(VW,VH);renderer.setClearColor(0x060509,1);
var scene=new THREE.Scene();var cam=new THREE.PerspectiveCamera(30,VW/VH,.005,80);
var globe=new THREE.Group();scene.add(globe);
globe.add(new THREE.Mesh(new THREE.SphereGeometry(.985,128,96),new THREE.MeshBasicMaterial({color:0x0b0710})));
var MESHES=[],SUN=new THREE.Vector3(-.55,.35,.76).normalize(),TIMES=[];
function makeMesh(items,sizeH){var n=items.length,g=new THREE.PlaneGeometry(1,1);g.translate(.5,0,0);
  var mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{map:{value:tex},sun:{value:SUN},boost:{value:1},uT:{value:0}},
    vertexShader:'uniform vec3 sun;uniform float uT;attribute vec4 aUv;attribute vec3 aCol;attribute float aT;varying vec2 vUv;varying vec3 vCol;varying float vF;varying float vL;varying float vA;'+
     'void main(){vUv=vec2(mix(aUv.x,aUv.z,uv.x),mix(aUv.y,aUv.w,uv.y));vCol=aCol;vec4 wp=modelMatrix*instanceMatrix*vec4(position,1.);vec3 n=normalize((modelMatrix*instanceMatrix*vec4(0.,0.,1.,0.)).xyz);'+
     'float p=clamp((uT-aT)/'+FL.toFixed(2)+',0.,1.);float e=1.-pow(1.-p,3.);wp.xyz+=n*(1.-e)*(.7+fract(aT*37.13)*1.5);'+
     'vF=dot(n,normalize(cameraPosition-wp.xyz));vL=.28+.72*smoothstep(-.25,.45,dot(n,sun));vA=smoothstep(0.,.3,p)*smoothstep(.015,.09,distance(cameraPosition,wp.xyz));gl_Position=projectionMatrix*viewMatrix*wp;}',
    fragmentShader:'uniform sampler2D map;uniform float boost;varying vec2 vUv;varying vec3 vCol;varying float vF;varying float vL;varying float vA;void main(){float a=texture2D(map,vUv).a;float f=smoothstep(-.02,.3,vF)*vL*boost*vA;gl_FragColor=vec4(vCol*a*f,a*f);}'});
  var m=new THREE.InstancedMesh(g,mat,n),uvs=new Float32Array(n*4),cols=new Float32Array(n*3),ts=new Float32Array(n),o=new THREE.Object3D();
  items.forEach(function(it,i){var p=new THREE.Vector3(Math.cos(it.lat)*Math.sin(it.lon),Math.sin(it.lat),Math.cos(it.lat)*Math.cos(it.lon)).multiplyScalar(it.r);
    o.position.copy(p);o.up.set(0,1,0);o.lookAt(p.clone().multiplyScalar(2));o.scale.set(it.w,sizeH*(it.s||1),1);o.updateMatrix();m.setMatrixAt(i,o.matrix);
    var k=it.k,c=k%COLS,rr=(k/COLS)|0;uvs.set([c*1024/AW,1-(rr*SH+SH)/AH,(c*1024+WID[k])/AW,1-rr*SH/AH],i*4);cols.set(it.c,i*3);ts[i]=revealT(k);TIMES.push(ts[i]+FL*.6);});
  g.setAttribute('aUv',new THREE.InstancedBufferAttribute(uvs,4));g.setAttribute('aCol',new THREE.InstancedBufferAttribute(cols,3));g.setAttribute('aT',new THREE.InstancedBufferAttribute(ts,1));
  m.frustumCulled=false;globe.add(m);MESHES.push(m);return m;}
makeMesh(LAND,H);makeMesh(SEA,H*.9);TIMES.sort(function(a,b){return a-b;});
// land fill + borders (index map edges), fades out as the camera gets close
var lc=document.createElement('canvas');lc.width=CW;lc.height=CH;var lx=lc.getContext('2d'),id=lx.createImageData(CW,CH),D=id.data;
for(var y=0;y<CH;y++)for(var x=0;x<CW;x++){var i=y*CW+x,c=CM[i];if(!c)continue;var e=(x>0&&CM[i-1]!==c)||(y>0&&CM[i-CW]!==c)||(x<CW-1&&CM[i+1]!==c)||(y<CH-1&&CM[i+CW]!==c);var o=i*4;
  if(e){D[o]=255;D[o+1]=150;D[o+2]=185;D[o+3]=255;}else{D[o]=230;D[o+1]=70;D[o+2]=120;D[o+3]=150;}}
lx.putImageData(id,0,0);var ltex=new THREE.CanvasTexture(lc);ltex.anisotropy=8;
var LMAT=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{map:{value:ltex},sun:{value:SUN},op:{value:.6}},
  vertexShader:'varying vec2 vUv;varying vec3 wn;void main(){vUv=uv;wn=normalize((modelMatrix*vec4(normal,0.)).xyz);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform sampler2D map;uniform vec3 sun;uniform float op;varying vec2 vUv;varying vec3 wn;void main(){vec4 c=texture2D(map,vUv);float l=.25+.75*smoothstep(-.25,.45,dot(wn,sun));gl_FragColor=vec4(c.rgb*c.a*l*op,c.a*op);}'});
var lsph=new THREE.Mesh(new THREE.SphereGeometry(1.001,256,160),LMAT);lsph.rotation.y=-Math.PI/2;globe.add(lsph);
var sg=new THREE.BufferGeometry(),sp=new Float32Array(3500*3);for(var i=0;i<3500;i++){var a1=R()*6.283,b1=Math.acos(2*R()-1);sp.set([Math.sin(b1)*Math.cos(a1)*30,Math.sin(b1)*Math.sin(a1)*30,Math.cos(b1)*30],i*3);}
sg.setAttribute('position',new THREE.BufferAttribute(sp,3));var stars=new THREE.Points(sg,new THREE.PointsMaterial({color:0xffffff,size:.07,transparent:true,opacity:.5}));scene.add(stars);
globe.add(new THREE.Mesh(new THREE.SphereGeometry(1.06,128,96),new THREE.ShaderMaterial({transparent:true,side:THREE.BackSide,blending:THREE.AdditiveBlending,depthWrite:false,
  vertexShader:'varying vec3 n;varying vec3 vp;void main(){n=normalize(normalMatrix*normal);vp=(modelViewMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*vec4(vp,1.);}',
  fragmentShader:'varying vec3 n;varying vec3 vp;void main(){float i=pow(clamp(1.-abs(dot(n,normalize(-vp))),0.,1.),4.5);gl_FragColor=vec4(vec3(1.,.38,.6)*i*.6,i);}'})));
// ---- camera path: build wide, then three close-ups (US, Europe, India) with slow pans and quick hops between them
// [t, lat, lon, distance above the target point, tilt deg, look (0 = globe centre, 1 = target), screen lift, mode to next key, hop arc]
// modes: p = constant-speed pan, h = eased hop/dive (arc lifts the camera mid-hop so it swings over the curve)
var K=[[-1,24,-12,3.4,0,0,0,'p',0],[6.9,33,-84,3.2,0,0,0,'h',0],[8.0,35.5,-101,.2,50,1,0,'p',0],[11.15,36,-109,.17,56,1,0,'h',1.1],
       [12.15,48.4,1.5,.2,50,1,0,'p',0],[14.55,49.8,10.5,.17,56,1,0,'h',.9],[15.6,12.5,77.6,.2,50,1,0,'p',0],[18.7,22.5,80,.17,56,1,0,'h',0],
       [21.0,19,104,3.9,0,0,.27,'p',0],[25,16,128,4.25,0,0,.3,'p',0],[27,16,138,4.3,0,0,.3,'p',0]];
function eio(x){return x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;}
function camAt(t){var i=0;while(i<K.length-2&&t>=K[i+1][0])i++;var a=K[i],b=K[i+1],s=Math.min(1,Math.max(0,(t-a[0])/(b[0]-a[0])));
  var e=a[7]==='h'?eio(s):s,arc=Math.sin(Math.PI*e)*a[8],r=[];
  for(var j=1;j<7;j++){var v=j===3?Math.exp(Math.log(a[j])+(Math.log(b[j])-Math.log(a[j]))*e)+arc:a[j]+(b[j]-a[j])*e;if(j===4){if(b[4]<a[4]&&a[7]==='h')v=a[4]+(b[4]-a[4])*Math.min(1,e*2.2);v*=1-.7*Math.min(1,arc);}r.push(v);}return r;}
var DEG=Math.PI/180,TG=new THREE.Vector3(),LK=new THREE.Vector3();
function draw(t){var p=camAt(t),la=p[0]*DEG,lo=p[1]*DEG,dist=p[2],th=Math.max(0,p[3])*DEG,lk=Math.min(1,Math.max(0,p[4])),lift=p[5];
  globe.rotation.set(la,-lo,0);
  cam.position.set(0,-Math.sin(th)*dist,1+Math.cos(th)*dist);TG.set(0,0,1);LK.set(0,-lift*0,0).lerp(TG,lk);
  cam.up.set(0,1,0);cam.lookAt(LK);cam.updateProjectionMatrix();
  if(lift){cam.setViewOffset(VW,VH,0,lift*VH*.5,VW,VH);}else cam.clearViewOffset();
  var far=Math.min(1,Math.max(0,(dist-.3)/2.6));LMAT.uniforms.op.value=.1+.32*far;
  MESHES.forEach(function(m){m.material.uniforms.boost.value=1.1+2.6*far;m.material.uniforms.uT.value=t;});
  stars.rotation.y=-lo*.15;renderer.render(scene,cam);}
document.title=TOTAL+" sentences, "+NL+" languages, land "+LAND.length;
// ---- interactive: play the build once, then drag to spin, scroll / pinch to zoom (zooming in tilts toward the horizon)
var t0=performance.now(),free=false,ex={lat:16,lon:128,d:4.25},ptr={},pinch=0,camVideo=camAt;
camAt=function(t){if(!free)return camVideo(t);var c=Math.min(1,Math.max(0,(1.6-ex.d)/1.3));c=c*c*(3-2*c);return [ex.lat,ex.lon,ex.d,52*c,c,0];};
function goFree(){if(free)return;var p=camVideo(Math.min(DUR,(performance.now()-t0)/1000));ex.lat=p[0];ex.lon=p[1];ex.d=Math.max(.15,p[2]);free=true;}
var cvs=renderer.domElement;
cvs.addEventListener('pointerdown',function(e){goFree();cvs.setPointerCapture(e.pointerId);ptr[e.pointerId]={x:e.clientX,y:e.clientY};pinch=0;});
function endP(e){delete ptr[e.pointerId];pinch=0;}
cvs.addEventListener('pointerup',endP);cvs.addEventListener('pointercancel',endP);
cvs.addEventListener('pointermove',function(e){var p=ptr[e.pointerId];if(!p)return;var ids=Object.keys(ptr);
  if(ids.length>=2){var a=ptr[ids[0]],b=ptr[ids[1]];p.x=e.clientX;p.y=e.clientY;var dd=Math.hypot(a.x-b.x,a.y-b.y);
    if(pinch)ex.d=Math.max(.12,Math.min(6,ex.d*pinch/dd));pinch=dd;return;}
  var k=.22*Math.min(1,ex.d);ex.lon-=(e.clientX-p.x)*k;ex.lat=Math.max(-75,Math.min(80,ex.lat+(e.clientY-p.y)*k));p.x=e.clientX;p.y=e.clientY;});
cvs.addEventListener('wheel',function(e){e.preventDefault();goFree();ex.d=Math.max(.12,Math.min(6,ex.d*Math.exp(e.deltaY*.0015)));},{passive:false});
function fit(){VW=innerWidth;VH=innerHeight;renderer.setSize(VW,VH);cam.aspect=VW/VH;cam.fov=VW<VH?2*Math.atan(Math.tan(15*DEG)/cam.aspect)/DEG:30;cam.updateProjectionMatrix();}
fit();addEventListener('resize',fit);
function frame(now){var t=(now-t0)/1000;draw(free?Math.max(t,DUR+5):t);requestAnimationFrame(frame);}
requestAnimationFrame(frame);
document.addEventListener('keydown',function(e){if(e.key==='0'){free=false;t0=performance.now();}});
})();

}catch(e){ showFallback(e); }
})();
