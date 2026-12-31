// Run: node tests/indicators.test.mjs (from repo root)
// غماز المرور: العربيات كانت تلف في التقاطعات بلا إشارة رغم إن
// الخروج مختار مسبقًا في lane graph، والميكروباص يقف للركاب بلا
// انتظار، والموتوسيكل بلا غمازات أصلًا. هنا: منطق الجهة/التوقيت،
// خامة الوميض بجهة واحدة في mesh واحد، أجسام كل الأنواع، وتوصيل
// المضيف (مرور + انتظار تاكسي الركوب + تكة ريليه).
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { buildLaneGraph, makeVehicle, turnInfo, signalFor, signalBlink }
  from "../src/roads/traffic.mjs";
import { makeIndicatorMaterial, setIndicator, indicatorColorForX,
  INDICATOR_LEFT, INDICATOR_RIGHT } from "../src/vehicles/indicator.mjs";
import { buildTrafficVehicle, _PARTS_FOR_TEST }
  from "../src/vehicles/traffic_bodies.mjs";
import { rowGroup, _PARTS_FOR_TEST as CAR_PARTS }
  from "../src/vehicles/car_model.mjs";

let pass = 0;
const check = (name, cond) => { assert.ok(cond, name); pass++;
  console.log("ok", name); };

/* ---- منطق الجهة والتوقيت ---- */
const graph = buildLaneGraph([-60, 0, 60], 60);
const into = graph.edges.find(e => e.vertical && e.dir === 1 && e.lane === 0
  && graph.nodes[e.to].z === 0);
const outs = graph.outgoing.get(into.to);
const straight = outs.find(e => e.vertical && e.dir === 1);
const rightTurn = outs.find(e => !e.vertical && e.dir === -1); // جنوبًا يمينه غرب
const leftTurn = outs.find(e => !e.vertical && e.dir === 1);
const veh = (nextEdge, s, speed = 10) => {
  const v = makeVehicle(into, { s, speed }); v.nextEdge = nextEdge; return v;
};
check("مستقيم بلا غماز أبدًا", signalFor(graph, veh(straight, 55)) === 0);
check("لفة يمين بعيدة لسه مطفية (لا غماز من أول الشارع)",
  signalFor(graph, veh(rightTurn, 0)) === 0);
check("لفة يمين تغمز يمين قبل التقاطع بمسافة قيادة",
  signalFor(graph, veh(rightTurn, 40)) === 1);
check("لفة شمال تغمز شمال", signalFor(graph, veh(leftTurn, 40)) === -1);
check("واقف في طابور قبل اللفة يفضل مغمز",
  signalFor(graph, veh(rightTurn, 45, 0)) === 1);
check("أسرع يغمز أبكر (مسافة لا زمن ثابت)",
  signalFor(graph, veh(rightTurn, 30, 13)) === 1
  && signalFor(graph, veh(rightTurn, 30, 3)) === 0);
{
  const v = veh(rightTurn, 53.2);
  v.turn = { ...turnInfo(graph, into, rightTurn),
    fromEdge: into, toEdge: rightTurn, dist: 2 };
  check("الغماز يكمل طول قوس اللفة", signalFor(graph, v) === 1);
}
check("مدخلات فاسدة مطفية بلا NaN",
  signalFor(graph, null) === 0 && signalFor(graph, {}) === 0
  && signalFor(graph, veh(null, 40)) === 0);
check("وميض ~90/دقيقة بدورة تشغيل أغلبية",
  signalBlink(0) === true && signalBlink(0.5) === false
  && signalBlink(2 / 3) === true && signalBlink(NaN) === false);

/* ---- خامة الوميض: جهة واحدة، mesh واحد ---- */
class Mat { constructor(o) { Object.assign(this, o); this.userData = {}; }
  dispose() {} }
const THREE = { MeshStandardMaterial: Mat };
{
  const mat = makeIndicatorMaterial(THREE);
  const shader = { uniforms: {}, fragmentShader:
    "#include <color_fragment>\n#include <emissivemap_fragment>\n" };
  mat.onBeforeCompile(shader);
  check("الشيدر يقرأ جهة اللون ويطفي الأزرق من الانتشار",
    shader.fragmentShader.includes("vColor.b")
    && shader.fragmentShader.includes("diffuseColor.b = 0.0")
    && shader.uniforms.uIndSide === mat.userData.indUniforms.uIndSide);
  check("برنامج واحد مشترك لكل الغمازات",
    mat.customProgramCacheKey() === "ya-indicator-v1");
  setIndicator(mat, 1, true);
  check("يمين وامض", mat.userData.indUniforms.uIndSide.value === 1
    && mat.userData.indUniforms.uIndOn.value === 1);
  setIndicator(mat, 2, false);
  check("انتظار في طور الإطفاء", mat.userData.indUniforms.uIndSide.value === 2
    && mat.userData.indUniforms.uIndOn.value === 0);
  setIndicator(mat, 99, true);
  check("جهة فاسدة تطفي لا تسمم", mat.userData.indUniforms.uIndSide.value === 0
    && mat.userData.indUniforms.uIndOn.value === 0);
  check("ترميز الجهة في قناة الأزرق",
    indicatorColorForX(-0.8) === INDICATOR_LEFT
    && indicatorColorForX(0.8) === INDICATOR_RIGHT
    && (INDICATOR_LEFT & 0xff) === 0 && (INDICATOR_RIGHT & 0xff) === 0xff);
}

/* ---- أجسام الأنواع: غمازات أمام وخلف بجهتين ---- */
for (const type of ["microbus", "truck", "motorcycle"]) {
  const rows = _PARTS_FOR_TEST.PART_BUILDERS[type]()
    .filter(r => r[0] === "ind");
  check(`${type}: غمازات أمامية وخلفية يمين وشمال`,
    rows.some(r => r[2] < 0 && r[4] < 0) && rows.some(r => r[2] > 0 && r[4] < 0)
    && rows.some(r => r[2] < 0 && r[4] > 0) && rows.some(r => r[2] > 0 && r[4] > 0));
}
{
  const amber = CAR_PARTS.PARTS.filter(r => CAR_PARTS.MATERIALS[r[0]] === "amberLens");
  const ext = amber.filter(r => rowGroup(r) === "ind");
  check("سيدان: الخارجي فقط يغمز (تابلوه/لافتة ثابتان)",
    ext.length >= 12 && ext.every(r => r[2] === 0)
    && amber.some(r => r[2] === 1 && rowGroup(r) === "lens")
    && amber.some(r => r[2] === 2 && rowGroup(r) === "lens"));
  check("سيدان: غماز خلفي بجهتين للي وراها",
    ext.some(r => r[3] < 0 && r[5] > 2) && ext.some(r => r[3] > 0 && r[5] > 2));
}

/* ---- بناء فعلي على stub: عقد setIndicator وmesh واحد ---- */
class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; } }
class Obj { constructor() { this.children = []; this.parent = null;
    this.position = new V3(); this.userData = {};
    this.rotation = { x: 0, y: 0, z: 0,
      copy(r) { this.x = r.x; this.y = r.y; this.z = r.z; },
      set(x, y, z) { this.x = x; this.y = y; this.z = z; } }; }
  add(...cs) { for (const c of cs) { c.parent = this; this.children.push(c); } } }
class Geo { constructor() { const a = { count: 3, getX: () => 0,
      getY: () => 0, getZ: () => 0 };
    this.attributes = { position: a, normal: a, uv: a };
    this.index = { count: 3, getX: i => i }; }
  applyMatrix4() {} setAttribute() {} setIndex() {} setDrawRange() {}
  translate() {} dispose() {} }
class Mat2 extends Mat { constructor(o) { super(o);
    this.color = { hex: o?.color, setHex(h) { this.hex = h; } }; }
  clone() { return new Mat2({ ...this }); } }
const THREE2 = { Group: Obj,
  Mesh: class extends Obj { constructor(g, m) { super();
    this.geometry = g; this.material = m; } },
  BoxGeometry: Geo, CylinderGeometry: Geo, PlaneGeometry: Geo,
  BufferGeometry: Geo, Float32BufferAttribute: class {},
  MeshStandardMaterial: Mat2, MeshBasicMaterial: Mat2,
  MeshPhysicalMaterial: Mat2,
  Color: class { setHex() { this.r = this.g = this.b = 0; } },
  Euler: class { constructor(x, y, z) { this.x = x; this.y = y; this.z = z; } },
  Matrix4: class { makeRotationFromEuler() { return this; }
    setPosition() { return this; } } };
const meshesOf = root => { const out = [];
  (function walk(o) { if (o.geometry) out.push(o);
    o.children.forEach(walk); })(root); return out; };
for (const type of ["car", "taxi", "microbus", "truck", "motorcycle"]) {
  const v = buildTrafficVehicle(THREE2, { type, detail: "low", color: 0x1565c0 });
  const ind = meshesOf(v).filter(m => m.name === "ind");
  check(`${type}: mesh غماز واحد وخامة مستقلة وعقد setIndicator`,
    ind.length === 1 && !!v.userData.indMat
    && ind[0].material === v.userData.indMat
    && v.userData.setIndicator(-1, true) === true
    && v.userData.indMat.userData.indUniforms.uIndSide.value === -1);
  v.userData.dispose?.();
}
{
  const player = buildTrafficVehicle(THREE2,
    { type: "taxi", detail: "high", taxi: true, cabinCutaway: true });
  player.userData.setIndicator(2, true);
  player.userData.setQuality("low");
  player.userData.setIndicator(2, false);
  const indMats = [...new Set(meshesOf(player)
    .filter(m => m.name === "ind").map(m => m.material))];
  check("تاكسي اللاعب: مفصّل ومدمج يتبعان نفس الانتظار",
    indMats.length === 2 && indMats.every(m =>
      m.userData.indUniforms.uIndSide.value === 2
      && m.userData.indUniforms.uIndOn.value === 0));
  player.userData.dispose?.();
}

/* ---- توصيل المضيف والصوت ---- */
{
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  check("المضيف يغمز المرور من signalFor وميكروباص الوقفة يمين/انتظار",
    html.includes("signalFor(trafficGraph, t.vehicle)")
    && html.includes("t._stopSoon ? 1") && html.includes("t._doorOpen > .02) ? 2"));
  check("انتظار التاكسي طول الركوب/النزول وتكة ريليه مع الومضة",
    html.includes("const hazard = !!rideAnim")
    && html.includes("slice?.sfx?.('indicator')"));
  const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  check("موديول الغماز في precache الأوفلاين",
    sw.includes("'./src/vehicles/indicator.mjs'"));
}
console.log(`\n${pass} checks passed`);
