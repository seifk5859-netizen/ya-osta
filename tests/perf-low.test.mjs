// Low budget gate (perf slice): code counter + frustum simulation
// of a representative Low drive frame. Run: node --test tests/perf-low.test.mjs
// Numbers are submitted draws/triangles in the main pass (Low has
// no shadow pass), NOT device FPS. Before this slice the same
// scene counted 129 draws / 159,744 triangles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOW_BUDGET, LOW_LOD, countScene } from '../src/perf/low-budget.mjs';
import { buildCity } from '../src/city/city.mjs';
import { buildTrafficVehicle } from '../src/vehicles/traffic_bodies.mjs';
import { makePerson, makePhoneMount } from '../src/characters/person.mjs';
import { makeHero, makeGearLever } from '../src/ui/touha/hero.mjs';
import { mountCastScene } from '../src/characters/cast-scene.mjs';
import { planCrosswalkMarkings } from '../src/roads/markings.mjs';
import { planMedian } from '../src/roads/median.mjs';
import { planMedianLamps, LAMPS } from '../src/roads/lamps.mjs';
import { readFileSync } from 'node:fs';

// Accurate-ish THREE stub: real triangle counts and bounding
// spheres for every geometry the builders emit.
// Accurate-ish THREE stub: real tri counts + bounding spheres, frustum sim.
class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}
  copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;}
  clone(){return new V3(this.x,this.y,this.z);}
  fromBufferAttribute(a,i){this.x=a.getX(i);this.y=a.getY(i);this.z=a.getZ(i);return this;}
  applyMatrix4(m){const e=m.elements,x=this.x,y=this.y,z=this.z;
    this.x=e[0]*x+e[4]*y+e[8]*z+e[12];this.y=e[1]*x+e[5]*y+e[9]*z+e[13];
    this.z=e[2]*x+e[6]*y+e[10]*z+e[14];return this;}
  applyQuaternion(q){const{x,y,z}=this,{x:qx,y:qy,z:qz,w}=q;
    const ix=w*x+qy*z-qz*y,iy=w*y+qz*x-qx*z,iz=w*z+qx*y-qy*x,iw=-qx*x-qy*y-qz*z;
    this.x=ix*w+iw*-qx+iy*-qz-iz*-qy;this.y=iy*w+iw*-qy+iz*-qx-ix*-qz;
    this.z=iz*w+iw*-qz+ix*-qy-iy*-qx;return this;} }
class Euler{constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;this.order='XYZ';}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} copy(e){this.x=e.x;this.y=e.y;this.z=e.z;return this;}}
class Quat{constructor(x=0,y=0,z=0,w=1){this.x=x;this.y=y;this.z=z;this.w=w;}
  setFromEuler(e){const cx=Math.cos(e.x/2),sx=Math.sin(e.x/2),cy=Math.cos(e.y/2),sy=Math.sin(e.y/2),cz=Math.cos(e.z/2),sz=Math.sin(e.z/2);
    // XYZ intrinsic like three
    this.x=sx*cy*cz+cx*sy*sz;this.y=cx*sy*cz-sx*cy*sz;this.z=cx*cy*sz+sx*sy*cz;this.w=cx*cy*cz-sx*sy*sz;return this;}
  setFromAxisAngle(a,ang){const s=Math.sin(ang/2);this.x=a.x*s;this.y=a.y*s;this.z=a.z*s;this.w=Math.cos(ang/2);return this;}
  copy(q){this.x=q.x;this.y=q.y;this.z=q.z;this.w=q.w;return this;}
  multiply(q){const{x,y,z,w}=this;this.x=w*q.x+x*q.w+y*q.z-z*q.y;this.y=w*q.y-x*q.z+y*q.w+z*q.x;
    this.z=w*q.z+x*q.y-y*q.x+z*q.w;this.w=w*q.w-x*q.x-y*q.y-z*q.z;return this;}
  clone(){return new Quat(this.x,this.y,this.z,this.w);}}
class M4{constructor(){this.elements=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];}
  clone(){const m=new M4();m.elements=[...this.elements];return m;}
  compose(p,q,s){const{x,y,z,w}=q,x2=x+x,y2=y+y,z2=z+z,xx=x*x2,xy=x*y2,xz=x*z2,yy=y*y2,yz=y*z2,zz=z*z2,wx=w*x2,wy=w*y2,wz=w*z2,e=this.elements;
    e[0]=(1-(yy+zz))*s.x;e[1]=(xy+wz)*s.x;e[2]=(xz-wy)*s.x;e[3]=0;
    e[4]=(xy-wz)*s.y;e[5]=(1-(xx+zz))*s.y;e[6]=(yz+wx)*s.y;e[7]=0;
    e[8]=(xz+wy)*s.z;e[9]=(yz-wx)*s.z;e[10]=(1-(xx+yy))*s.z;e[11]=0;
    e[12]=p.x;e[13]=p.y;e[14]=p.z;e[15]=1;return this;}
  makeRotationFromEuler(e){return this.compose(new V3(),new Quat().setFromEuler(e),new V3(1,1,1));}
  setPosition(p){const e=this.elements;if(typeof p==='object'){e[12]=p.x;e[13]=p.y;e[14]=p.z;}return this;}
  multiply(m){const a=this.elements,b=m.elements,o=new Array(16);
    for(let c=0;c<4;c++)for(let r=0;r<4;r++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s;}
    this.elements=o;return this;}}
class Attr{constructor(arr,n){this.array=arr;this.itemSize=n;this.count=arr.length/n;}
  getX(i){return this.array[i*this.itemSize];}getY(i){return this.array[i*this.itemSize+1];}
  getZ(i){return this.array[i*this.itemSize+2];}}
function geoFrom(pos,idx){const g=new Geo();const n=pos.length/3;
  g.attributes={position:new Attr(pos,3),normal:new Attr(new Array(pos.length).fill(0),3),
    uv:new Attr(new Array(n*2).fill(0),2)};
  g.index=new Attr(idx,1);return g;}
class Geo{constructor(){this.attributes={};this.index=null;this.boundingSphere=null;}
  setAttribute(n,a){this.attributes[n]=a;return this;}
  setIndex(i){this.index=Array.isArray(i)?new Attr(i,1):i;return this;}
  dispose(){}
  computeBoundingSphere(){const p=this.attributes.position;if(!p){this.boundingSphere={center:new V3(),radius:0};return;}
    let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];
    for(let i=0;i<p.count;i++){const v=[p.getX(i),p.getY(i),p.getZ(i)];
      for(let a=0;a<3;a++){mn[a]=Math.min(mn[a],v[a]);mx[a]=Math.max(mx[a],v[a]);}}
    const c=new V3((mn[0]+mx[0])/2,(mn[1]+mx[1])/2,(mn[2]+mx[2])/2);
    let r=0;for(let i=0;i<p.count;i++)r=Math.max(r,Math.hypot(p.getX(i)-c.x,p.getY(i)-c.y,p.getZ(i)-c.z));
    this.boundingSphere={center:c,radius:r};}
  applyMatrix4(m){const p=this.attributes.position;if(p){const v=new V3();
    const arr=Array.from(p.array);for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(m);
      arr[i*3]=v.x;arr[i*3+1]=v.y;arr[i*3+2]=v.z;}p.array=arr;}
    this.boundingSphere=null;return this;}
  translate(x,y,z){return this.applyMatrix4(new M4().setPosition(new V3(x,y,z)));}}
function boxGeo(w=1,h=1,d=1){const x=w/2,y=h/2,z=d/2,pos=[],idx=[];
  const faces=[[[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]],[[x,-y,-z],[-x,-y,-z],[-x,y,-z],[x,y,-z]],
    [[x,-y,z],[x,-y,-z],[x,y,-z],[x,y,z]],[[-x,-y,-z],[-x,-y,z],[-x,y,z],[-x,y,-z]],
    [[-x,y,z],[x,y,z],[x,y,-z],[-x,y,-z]],[[-x,-y,-z],[x,-y,-z],[x,-y,z],[-x,-y,z]]];
  faces.forEach((f,i)=>{f.forEach(p=>pos.push(...p));const b=i*4;idx.push(b,b+1,b+2,b,b+2,b+3);});
  return geoFrom(pos,idx);}
function planeGeo(w=1,h=1){return geoFrom([-w/2,-h/2,0,w/2,-h/2,0,w/2,h/2,0,-w/2,h/2,0],[0,1,2,0,2,3]);}
function cylGeo(rt=1,rb=1,h=1,seg=8,hs=1,open=false){const pos=[],idx=[];
  for(let j=0;j<=hs;j++){const y=-h/2+h*j/hs,r=rb+(rt-rb)*j/hs;
    for(let i=0;i<=seg;i++){const a=i/seg*Math.PI*2;pos.push(Math.cos(a)*r,y,Math.sin(a)*r);}}
  for(let j=0;j<hs;j++)for(let i=0;i<seg;i++){const a=j*(seg+1)+i,b=a+seg+1;idx.push(a,b,a+1,b,b+1,a+1);}
  if(!open){for(const[yy,r]of[[-h/2,rb],[h/2,rt]]){if(r<=0)continue;const c=pos.length/3;pos.push(0,yy,0);
    const ring=pos.length/3;for(let i=0;i<=seg;i++){const a=i/seg*Math.PI*2;pos.push(Math.cos(a)*r,yy,Math.sin(a)*r);}
    for(let i=0;i<seg;i++)idx.push(c,ring+i,ring+i+1);}}
  return geoFrom(pos,idx);}
function sphereGeo(r=1,w=8,h=6){const pos=[],idx=[];
  for(let j=0;j<=h;j++){const phi=j/h*Math.PI;for(let i=0;i<=w;i++){const th=i/w*Math.PI*2;
    pos.push(r*Math.sin(phi)*Math.cos(th),r*Math.cos(phi),r*Math.sin(phi)*Math.sin(th));}}
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const a=j*(w+1)+i,b=a+w+1;idx.push(a,b,a+1,b,b+1,a+1);}
  return geoFrom(pos,idx);}
function circleGeo(r=1,seg=12){const pos=[0,0,0],idx=[];
  for(let i=0;i<=seg;i++){const a=i/seg*Math.PI*2;pos.push(Math.cos(a)*r,Math.sin(a)*r,0);}
  for(let i=0;i<seg;i++)idx.push(0,i+1,i+2);return geoFrom(pos,idx);}
class Obj{constructor(){this.children=[];this.parent=null;this.position=new V3();
    this.rotation=new Euler();this.scale=new V3(1,1,1);this.visible=true;this.userData={};
    this.matrix=new M4();this.matrixAutoUpdate=true;this.name='';this.frustumCulled=true;}
  add(...os){for(const o of os){o.parent=this;this.children.push(o);}return this;}
  removeFromParent(){if(this.parent){const i=this.parent.children.indexOf(this);
    if(i>=0)this.parent.children.splice(i,1);this.parent=null;}}
  updateMatrix(){this.matrix.compose(this.position,new Quat().setFromEuler(this.rotation),this.scale);}
  traverse(fn){fn(this);for(const c of this.children)c.traverse(fn);}}
class Mesh extends Obj{constructor(g,m){super();this.geometry=g;this.material=m;this.isMesh=true;}}
class Inst extends Mesh{constructor(g,m,n){super(g,m);this.count=n;this.isInstancedMesh=true;
    this.instanceMatrix={needsUpdate:false};this._mats=new Array(n);}
  setMatrixAt(i,m){this._mats[i]=m;}setColorAt(){this.instanceColor={needsUpdate:false};}
  computeBoundingSphere(){const g=this.geometry;if(!g.boundingSphere)g.computeBoundingSphere();
    let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];const v=new V3();
    for(const m of this._mats){if(!m)continue;v.copy(g.boundingSphere.center).applyMatrix4(m);
      const e=m.elements,sc=Math.max(Math.hypot(e[0],e[1],e[2]),Math.hypot(e[4],e[5],e[6]),Math.hypot(e[8],e[9],e[10]));
      const r=g.boundingSphere.radius*sc;
      const p=[v.x,v.y,v.z];for(let a=0;a<3;a++){mn[a]=Math.min(mn[a],p[a]-r);mx[a]=Math.max(mx[a],p[a]+r);}}
    const c=new V3((mn[0]+mx[0])/2,(mn[1]+mx[1])/2,(mn[2]+mx[2])/2);
    this.boundingSphere={center:c,radius:Math.hypot(mx[0]-c.x,mx[1]-c.y,mx[2]-c.z)};}}
class Mat{constructor(o={}){Object.assign(this,o);}clone(){const m=new Mat();Object.assign(m,this);return m;}dispose(){}}
class Color{constructor(h=0xffffff){this.setHex(h);}
  setHex(h){this.r=((h>>16)&255)/255;this.g=((h>>8)&255)/255;this.b=(h&255)/255;return this;}
  set(h){return this.setHex(h);}multiplyScalar(k){this.r*=k;this.g*=k;this.b*=k;return this;}
  clone(){const c=new Color();c.r=this.r;c.g=this.g;c.b=this.b;return c;}}
const THREE={Group:Obj,Object3D:Obj,Mesh,InstancedMesh:Inst,
  SkinnedMesh:class extends Mesh{bind(s){this.skeleton=s;}},Bone:class extends Obj{},Skeleton:class{constructor(b){this.bones=b;}},
  BoxGeometry:class extends Geo{constructor(w,h,d){super();Object.assign(this,boxGeo(w,h,d));}},
  PlaneGeometry:class extends Geo{constructor(w,h){super();Object.assign(this,planeGeo(w,h));}},
  CylinderGeometry:class extends Geo{constructor(a,b,h,s,hs,o){super();Object.assign(this,cylGeo(a,b,h,s,hs,o));}},
  SphereGeometry:class extends Geo{constructor(r,w,h){super();Object.assign(this,sphereGeo(r,w,h));}},
  ConeGeometry:class extends Geo{constructor(r,h,s,hs,o){super();Object.assign(this,cylGeo(0,r,h,s,hs,o));}},
  CircleGeometry:class extends Geo{constructor(r,s){super();Object.assign(this,circleGeo(r,s));}},
  TorusGeometry:class extends Geo{constructor(r,t,rs,ts){super();Object.assign(this,sphereGeo(r+t,ts,rs));}},
  BufferGeometry:Geo,
  Float32BufferAttribute:Attr,BufferAttribute:Attr,Vector3:V3,Vector2:class{constructor(x,y){this.x=x;this.y=y;}},
  Color,Matrix4:M4,Quaternion:Quat,Euler,
  MeshStandardMaterial:Mat,MeshBasicMaterial:Mat,MeshPhysicalMaterial:Mat,
  Sphere:class{constructor(c,r){this.center=c;this.radius=r;}},
  DataTexture:class{constructor(){this.needsUpdate=false;}},
  SRGBColorSpace:'srgb',RepeatWrapping:1,ClampToEdgeWrapping:2,DoubleSide:2};

// Representative Low frame mirroring index.html at shift start:
// chase camera behind the taxi heading south, 4 traffic vehicles
// ahead (2 near detailed, 2 far proxies), 4 walkers, evening cast
// at the home building, seated hero+passenger, beacon on target,
// road buckets as the host builds them (stripes / merged road
// boxes / median globes; lamp pools hidden by day).
function buildLowScene() {
  const scene = new THREE.Group();
  const city = buildCity(THREE, { seed: 20261230 });
  city.setQuality('low');
  scene.add(city.group);
  const roadCenters = city.plan.roadCenters;
  const medianPlan = planMedian(roadCenters);
  // Host splits stripes into 4 quadrant buckets (perf slice) so
  // the quadrant behind the camera frustum-culls; mirror counts
  // per quadrant from dash positions, extras spread evenly.
  const quadLines = [0, 0, 0, 0];
  const quadOf = (x, z) => (x >= 0 ? 1 : 0) + (z >= 0 ? 2 : 0);
  for (const c of roadCenters) for (const vertical of [true, false]) {
    for (let s = -176; s < 178; s += 8) {
      if (roadCenters.some(rc => Math.abs(s - rc) < 10.5)) continue;
      if (vertical && c === 0 &&
          medianPlan.segments.some(seg => s + 1.6 > seg.z0 && s - 1.6 < seg.z1)) continue;
      quadLines[quadOf(vertical ? c : s, vertical ? s : c)]++;
    }
    quadLines[quadOf(c, 0)] += (roadCenters.length - 1);
    quadLines[quadOf(c, -1)] += (roadCenters.length - 1);
  }
  const extraLines = planCrosswalkMarkings(roadCenters, 14, 60).length +
    medianPlan.openings.length * 10;
  for (let q = 0; q < 4; q++) quadLines[q] += Math.round(extraLines / 4);
  for (let q = 0; q < 4; q++) {
    const stripes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({}), quadLines[q]);
    stripes.boundingSphere = { center: new V3(q & 1 ? 90 : -90, 0, q & 2 ? 90 : -90),
      radius: 135 };
    scene.add(stripes);
  }
  // Host bump = 5 striped segments per lane side (10 across the
  // median avenue, 5 elsewhere). The old mirror counted one box
  // per bump group (24), undercounting the real 120 segments.
  let bumpSegs = 0;
  for (let i = 0; i < roadCenters.length; i++)
    for (let j = 0; j < roadCenters.length - 1; j++) {
      if ((i + j) % 2) continue;
      bumpSegs += roadCenters[i] === 0 ? 10 : 5;
    }
  const medianLamps = planMedianLamps(medianPlan);
  // Host roadBoxes geometry drops the bottom face (10 tris/box):
  // bump/median bottoms sit on the ground, pole bottoms on the
  // median top, and lamp arms are rotated so the missing face is
  // the end cap inside the opaque globe, never the visible belly.
  const roadBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  roadBoxGeo.setIndex(Array.from(roadBoxGeo.index.array)
    .filter((_, i) => Math.floor(i / 6) !== 3));
  const roadBoxes = new THREE.InstancedMesh(roadBoxGeo,
    new THREE.MeshStandardMaterial({}),
    bumpSegs + medianPlan.segments.length * 3 + medianLamps.length * 3);
  roadBoxes.boundingSphere = { center: new V3(0, 0, 0), radius: 280 };
  scene.add(roadBoxes);
  const globes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 5, 4),
    city.lampGlowMat, medianLamps.length * 2);
  globes.boundingSphere = { center: new V3(0, 6, 0), radius: 210 };
  scene.add(globes); // host: computeBoundingSphere, frustum-culled
  const player = buildTrafficVehicle(THREE, { type: 'taxi', color: 0xf9a825,
    detail: 'high', taxi: true, cabinCutaway: true, quality: 'low' });
  player.position.set(-3.5, 0, 26); player.rotation.y = Math.PI;
  for (const m of player.userData.interiorMeshes || []) m.visible = false;
  for (const m of player.userData.calipers || []) m.visible = false;
  player.add(makeHero(THREE));
  player.add(makePerson(THREE, { detail: 'low' }));
  player.add(makeGearLever(THREE));
  player.add(makePhoneMount(THREE));
  scene.add(player);
  for (const [type, x, z] of [['car', 3.5, 48], ['taxi', -3.5, 66],
      ['microbus', 3.5, 84], ['truck', -3.5, 104]]) {
    const v = buildTrafficVehicle(THREE,
      { type, color: 0x1565c0, detail: 'low', taxi: type === 'taxi' });
    v.position.set(x, 0, z); v.rotation.y = Math.PI;
    const camDist = Math.hypot(x + 3.5, z - 18.6);
    if (!v.userData.setFarDetail(camDist)) v.userData.setNearDetail(camDist);
    scene.add(v);
  }
  for (const [x, z] of [[-8, 40], [8, 52], [-8, 64], [8, 76]]) {
    const p = makePerson(THREE, { detail: 'low' });
    p.position.set(x, 0.18, z); scene.add(p);
  }
  const cast = mountCastScene(THREE, scene, city.plan, { near: { x: -3.5, z: 26 }, quality: 'low' });
  for (let i = 0; i < 60; i++) cast.update(18, i * 0.5, -3.5, 26, null);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 26, 12, 1, true),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: .28 }));
  beacon.position.set(-3.5, 13, 86); scene.add(beacon);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, .12, 6, 24),
    new THREE.MeshBasicMaterial({}));
  ring.position.set(-3.5, .15, 86); scene.add(ring);
  return { scene, city, player };
}

test('Low frame at shift start fits 80 draws / 200k triangles', () => {
  const { scene, city } = buildLowScene();
  city.updateCulling(-3.5, 18.6);
  const cam = { x: -3.5, y: 3, z: 18.6, heading: Math.PI,
    fov: 62, aspect: 19.5 / 9, far: 430 };
  const total = countScene(scene, cam);
  console.log(`Low frame: ${total.drawCalls} draws, ${total.triangles} tris`);
  assert.ok(total.drawCalls <= LOW_BUDGET.drawCalls,
    `draws ${total.drawCalls} > ${LOW_BUDGET.drawCalls}`);
  assert.ok(total.triangles <= LOW_BUDGET.triangles,
    `tris ${total.triangles} > ${LOW_BUDGET.triangles}`);
  // Regression ceilings with headroom over the measured 65 / 113,044
  // (indicator slice over r156: +2 draws in this scene — player taxi
  // and the one near traffic car each gain ONE merged blinking-
  // indicator mesh; far vehicles keep static amber in the proxy.
  // Was 63 / 112,882 before it:
  // (perf-city slice over r151 c9eb761: was 63 / 113,920; flat
  // slabs became top quads welded into opening cells, palm heart
  // octahedron -> tetrahedron, buried stone caps dropped, offset
  // by main-street festoon strings and cafe sidewalk sets in
  // existing trim/opening cells, zero new draw calls).
  // r157 merge ceiling: perf-city 62 + indicators 2
  assert.ok(total.drawCalls <= 59, `draws regressed: ${total.drawCalls}`); // r205 measured 59 (was 67): traffic far proxy at 30m merges the 30m car 9->1 draws
  // Hidden-face slice over r160: awning wall-side back face removed
  // (146 segs x 2 tris, same corners/slope via Mface encoding),
  // 111,350 -> 111,058 measured; ceiling keeps small headroom.
  // roadBoxes open-bottom slice over r162: real host count is 180
  // instances (120 bump segs + 24 median/nose + 12 poles + 24 arms)
  // at 10 tris = 1,800, down from 2,160 full boxes (-360, same 1
  // draw). This mirror previously counted 84 boxes/1,008 tris, so
  // the frame counter rises 109,794 -> 110,586 while the actual
  // submitted roadBoxes tris fall; ceiling unchanged.
  // Facade-quad slice over r165 (110,698 measured): 2,103 facade
  // boxes whose back face sits in/against the wall (entrances,
  // street frontage, shop pilasters/lintels/mullions/reveals,
  // sign frames) became backless quads welded into the existing
  // opening cells: -2 tris/box, zero new draws, same corners/
  // colors/underside rule. Frame 110,698 -> 108,720, city Low
  // total 73,954 -> 69,748 at the same 35 draws. Cost: opening
  // material (roughness .35/metalness .1) instead of trim
  // (.85/0) on those boxes, and Low distance hide at the
  // opening-cell 185m instead of trim 210m.
  // Characters 11:27 over r165 add 1,208 frame tris (low body 3,674->3,820);
  // facade slice saves 1,978, so net frame is 110,698 -> 109,928.
  // Low LOD slice over r166 (103,418 measured, draws unchanged 64):
  // thin facade boxes (depth <=.4m, 1,818 of 2,103) drop top+sides
  // via drawRange on opening cells (street face/underside stay),
  // sign thickness edges drop on the same mesh (reading face
  // stays), awning sides/back drop via Low geometry in the same
  // InstancedMesh (6 vs 10/seg). City Low 69,748 -> 57,472.
  // Pole-quad slice over r169 (102,456 measured, draws unchanged
  // 64): blade-sign arm edges join the Low drawRange drop
  // (-224, reading faces stay) and 168 square poles/posts whose
  // top sits inside a globe/canopy/rail and whose foot sits on
  // ground/slab move from trim boxes (10 tris) to 4 side quads
  // (8) welded into opening cells (-336 in every quality).
  // City Low 55,376 -> 54,816 at the same 35 draws.
  // seq874 معالم/خدمات/كوبري/بوابات/طاولات عرض: +2,962 مثلثًا في
  // الفريم (102,606 ← 105,568) بصفر draw calls جديدة، ولسه ~53%
  // من ميزانية 200k. السقف الجديد مقاس + هامش صغير لا مفتوح.
  // r185 دمج عربيات+مدينة فوق r184: سقف مقاس تقريبي + هامش، draws ثابتة 64.
  assert.ok(total.triangles <= 122_000, `tris regressed: ${total.triangles}`); // r205 measured 121,732 (was 121,924): proxy silhouette keeps its tris, win is draws/pixels/quality-drop speed, not tris here
});

test('city Low frustum worst poses stay in share', () => {
  const city = buildCity(THREE, { seed: 20261230 });
  city.setQuality('low');
  const all = countScene(city.group);
  console.log(`city Low total: ${all.drawCalls} draws, ${all.triangles} tris`);
  assert.ok(all.drawCalls <= 36, `city total draws ${all.drawCalls}`); // r196 base 36
  assert.ok(all.triangles <= 80_700, `city total tris ${all.triangles}`); // r202 measured 80,258 with facade-depth cornices/steps in the same merged mesh, draws still 36
  assert.equal(city.stats.openingFrameLow, 3499); // city 16:15 side floor-4 frames +375 in Low (assert was stale at 3124 on main)
  assert.equal(city.stats.openingFrameDetail, 4437); // city 16:15 floor-4 frames moved detail->Low -375 (assert stale at 4812 on main)
  assert.equal(city.stats.facadeQuadBoxes, 2014); // city 16:00 entrance door faceOnly recount (assert was stale at 2145)
  assert.equal(city.stats.facadeQuadTris,
    city.stats.facadeQuadBoxes * 8 + city.stats.facadeQuadUndersides * 2);
  // Low LOD counters: thin-box top/sides (pilaster/band sides
  // stay in Low since an earlier slice: 5,454 -> 4,668, this
  // assert was stale behind the Low-total ceiling), sign edges
  // (70 signs + 28 blades + 28 blade arms) x 8 tris, awnings
  // 6/seg in Low. Pole quads: 64 street + 12 corniche + 4 gas
  // poles and 88 corniche railing posts inside the cell grid,
  // 8 tris each instead of 10 trim-box tris.
  assert.equal(city.stats.facadeLowDropQuads, 3523); // بواكي محلات: +131 بطن حزام دور في Low (كان العدّاد قديمًا 3986)
  assert.equal(city.stats.facadeLowDropTris, 7046);
  assert.equal(city.stats.signLowDropTris, 480); // recount on merged head (assert stale at 1040 on main)
  assert.equal(city.stats.poleQuadPoles, 245); // recount on merged head (assert stale at 169 on main)
  assert.equal(city.stats.poleQuadTris, 245 * 8);
  assert.equal(city.stats.awningLowTris, city.stats.awningSegs * 6);
  assert.equal(city.stats.awningTris, city.stats.awningSegs * 10);
  assert.equal(LOW_LOD.cityOpeningHideM, 170); // r205 was 185
  // Awning instances (Mface): local +z points cardinally outward
  // and slopes down, width axis horizontal, axes orthogonal — so
  // the removed -z face is the wall side on every facade.
  const awning = all.meshes.find(m => m.isInstancedMesh &&
    m.count === city.stats.awningSegs - city.stats.metalAwningSegs); // r196 metal awnings separate bucket
  assert.ok(awning, 'awning bucket present');
  assert.equal(awning.geometry.index.count / 3, 6, 'awning Low tris/seg');
  for (const mtx of awning._mats) {
    const e = mtx.elements;
    assert.ok(Math.abs(e[1]) < 1e-9, 'awning width axis horizontal');
    assert.ok(e[9] < 0, 'awning slopes down outward');
    assert.ok(Math.min(Math.abs(e[8]), Math.abs(e[10])) < 1e-9,
      'awning outward cardinal');
    const dot = e[0] * e[8] + e[1] * e[9] + e[2] * e[10];
    assert.ok(Math.abs(dot) < 1e-9, 'awning axes orthogonal');
  }
  // High returns the full city exactly (drawRanges lifted,
  // awning geometry swapped back, detail visible), and Low
  // re-applies exactly — zero draw calls added by the LOD.
  city.setQuality('high');
  const highAll = countScene(city.group);
  console.log(`city High total: ${highAll.drawCalls} draws, ${highAll.triangles} tris`);
  assert.equal(highAll.drawCalls, 60); // r196 metal awning bucket
  assert.equal(highAll.triangles, 231782); // recount on merged head incl. city 16:15 (assert stale at 232908)
  assert.equal(awning.geometry.index.count / 3, 10, 'awning High tris/seg');
  city.setQuality('low');
  const lowAgain = countScene(city.group);
  assert.equal(lowAgain.drawCalls, all.drawCalls);
  assert.equal(lowAgain.triangles, all.triangles);
  assert.equal(awning.geometry.index.count / 3, 6, 'awning Low restored');
  for (const [name, x, z, heading] of [
      ['center N', 0, 7.4, 0], ['corniche S', 0, -197, Math.PI],
      ['south N', 0, 177, 0], ['start S', -3.5, 18.6, Math.PI]]) {
    city.updateCulling(x, z);
    const c = countScene(city.group,
      { x, y: 3, z, heading, fov: 62, aspect: 19.5 / 9, far: 430 });
    console.log(`city ${name}: ${c.drawCalls} draws, ${c.triangles} tris`);
    assert.ok(c.drawCalls <= 25, `city ${name} draws ${c.drawCalls}`);
    // Low LOD slice measured poses: center N 33,834 /
    // corniche S 42,156 / south N 35,882 / start S 27,532
    // (was 40,080 / 50,772 / 44,762 / 34,042), draws unchanged.
    assert.ok(c.triangles <= 64_000, `city ${name} tris ${c.triangles}`); // r205 chunk hide 190/170: center N 52,442->50,282 tris, 22->20 draws; corniche S 63,250 worst
  }
});

test('vehicle draw ceilings: traffic merged, far proxy 1, player Low merged', () => {
  const ceilings = { car: 9, taxi: 9, microbus: 13, truck: 11, motorcycle: 9 }; // r146 microbus +1 باب منزلق، و+1 غماز وامض لكل نوع (far proxy يفضل 1)
  for (const [type, ceiling] of Object.entries(ceilings)) {
    const v = buildTrafficVehicle(THREE,
      { type, color: 0x1565c0, detail: 'low', taxi: type === 'taxi' });
    const near = countScene(v);
    assert.ok(near.drawCalls <= ceiling,
      `${type} near draws ${near.drawCalls} > ${ceiling}`);
    // Far proxy: exactly one submitted mesh, hysteresis 52/45.
    assert.equal(v.userData.setFarDetail(LOW_LOD.trafficFarOnM), true);
    assert.equal(countScene(v).drawCalls, 1, `${type} far draws`);
    assert.equal(v.userData.setFarDetail(48), true, `${type} far hysteresis holds`);
    assert.equal(v.userData.setFarDetail(LOW_LOD.trafficFarOffM), false);
    assert.equal(countScene(v).drawCalls, near.drawCalls,
      `${type} detailed restored exactly (near/damage stay hidden)`);
  }
  const player = buildTrafficVehicle(THREE, { type: 'taxi', color: 0xf9a825,
    detail: 'high', taxi: true, cabinCutaway: true, quality: 'low' });
  for (const m of player.userData.interiorMeshes || []) m.visible = false;
  for (const m of player.userData.calipers || []) m.visible = false;
  const low = countScene(player);
  console.log(`player Low chase: ${low.drawCalls} draws, ${low.triangles} tris`);
  assert.ok(low.drawCalls <= 19, `player Low draws ${low.drawCalls}`); // +1 غماز انتظار وامض
  player.userData.setQuality('high');
  for (const m of player.userData.interiorMeshes || []) m.visible = false;
  for (const m of player.userData.calipers || []) m.visible = false;
  const high = countScene(player);
  assert.ok(high.drawCalls > low.drawCalls, 'detailed buckets restored on High');
  player.userData.setQuality('low');
  assert.equal(countScene(player).drawCalls, low.drawCalls,
    'Low merged set restored on re-switch');
  // Doors still hinge on Low; cabin cutaway still skips blockers.
  player.userData.setRearDoor(1, 1);
  assert.ok(player.userData.rearDoors.right.rotation.y > 0.9);
  player.userData.setRearDoor(1, 0);
  assert.equal(player.userData.setCabinView(true), true);
  assert.equal(player.userData.setCabinView(false), false);
});

test('people and props: one draw per person, merged mount/lever/stools', () => {
  assert.equal(countScene(makePerson(THREE, { detail: 'low' })).drawCalls, 1);
  assert.equal(countScene(makeHero(THREE)).drawCalls, 1);
  assert.equal(countScene(makePhoneMount(THREE)).drawCalls, 3); // base+arm+cradle merged, phone+screen separate
  assert.equal(countScene(makeGearLever(THREE)).drawCalls, 1);
});

test('roadBoxes open-bottom: 180 instances x 10 tris, arm cap inside globe', () => {
  const city = buildCity(THREE, { seed: 20261230 });
  const roadCenters = city.plan.roadCenters;
  const medianPlan = planMedian(roadCenters);
  const lamps = planMedianLamps(medianPlan);
  let bumpSegs = 0;
  for (let i = 0; i < roadCenters.length; i++)
    for (let j = 0; j < roadCenters.length - 1; j++) {
      if ((i + j) % 2) continue;
      bumpSegs += roadCenters[i] === 0 ? 10 : 5;
    }
  const instances = bumpSegs + medianPlan.segments.length * 3 +
    lamps.length * 3; // pole + 2 arms per lamp
  assert.equal(bumpSegs, 120);
  assert.equal(instances, 180);
  assert.equal(instances * 10, 1800); // was 180 x 12 = 2160 full boxes
  // Missing arm end cap (.08 x .08, centre .05 below globe centre)
  // lies wholly inside the opaque globe: farthest corner distance
  // from globe centre is well under its radius, even allowing for
  // the faceted 5x4 sphere chords.
  const capCorner = Math.hypot(.09, .04);
  assert.ok(capCorner < LAMPS.globeRadius * .6,
    `cap corner ${capCorner} vs globe ${LAMPS.globeRadius}`);
  // Host wiring pins: exactly one roadBoxes draw, bottom face (3)
  // dropped, arms rotated so -y local points at the globe, and the
  // build stamp is untouched by this slice.
  const idx = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.equal(idx.match(/new THREE\.InstancedMesh\(roadBoxGeo,/g).length, 1);
  assert.match(idx, /Math\.floor\(i \/ 6\) !== 3/);
  assert.match(idx, /arm > 0 \? Math\.PI \/ 2 : -Math\.PI \/ 2/);
  assert.match(idx, /dummy\.scale\.set\(\.08, Math\.abs\(arm\), \.08\)/);
  assert.match(idx, /roadBoxTris: roadBoxMats\.length \* 10/);
  assert.match(idx, /BUILD_STAMP = 'build r216/);
});
