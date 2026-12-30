/* توصيل طاقم العمارة بالمشهد — شريحة شهد.
 *
 * الطاقم (cast.mjs) كان مظاهر وأوضاعًا بلا مكان. هنا يركب على
 * جداوله الحقيقية: العائلة والبواب من family.mjs والجيران الستة
 * من neighbors.mjs، في عمارة حقيقية من خطة المدينة (city.plan):
 * أقرب مدخل لنقطة بداية اللاعب في عمارة لا تقل عن 4 أدوار.
 * من مكانه في الجدول entrance/elevator/stairs يظهر عند المدخل،
 * ومن balcony يظهر في بلكونة دوره الفعلية من خطة المدينة، ومن
 * street يمشي على الرصيف قدام العمارة، ومن rooftop على سطحها.
 * داخل الشقة/النوم/الشغل/المدرسة/السوق/المسجد = مخفي، لأن
 * المشهد شارع ومدخل لا داخل الشقق.
 *
 * castPlacement دالة نقية قابلة للاختبار في Node بلا THREE:
 * id مجهول أو ساعة فاسدة = مخفي آمن، لا استثناء أبدًا.
 * mountCastScene يبني الـ11 مرة واحدة (detail low، رسم واحد لكل
 * شخصية) ويخفي/يظهر بتبديل visible فقط، فلا بناء عند الظهور
 * ولا تقطيع، ولا أوضاع تُحسب لمن هو مخفي أو بعيد عن اللاعب.
 */
import { CAST_IDS, makeCastMember } from './cast.mjs';
import { poseIdle, poseWalk, poseWave, poseSit, poseTea,
  posePhone, poseArmsCrossed } from './person.mjs';
import { whereAt } from '../home/family.mjs';
import { neighborAt, NEIGHBORS } from '../home/neighbors.mjs';

const FAMILY = new Set(['mother', 'father', 'sister', 'brother', 'bawab']);
const FACE_DIR = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
/* خانة ثابتة لكل شخصية على محور واجهة المدخل حتى لا يتداخل اثنان
 * في نفس النقطة مهما اجتمعوا (بواب وحاج وأبو فادي صباحًا). */
const SLOT = { brother: -4.5, mother: -3.6, karim_student: -2.7,
  bawab: -1.8, ostaz_samy: -0.9, father: 0, umm_karim: 0.9,
  hagg_mahmoud: 1.8, doaa_nurse: 2.7, abu_fady: 3.6, sister: 4.5 };
/* دور كل شخصية في العمارة: الجيران من NEIGHBORS، والعائلة في
 * الدور الثالث (شقة البطل) — للبلكونة والسطح فقط. */
const floorOf = id => NEIGHBORS[id]?.floor ?? 3;

const HIDDEN = Object.freeze({ visible: false, pose: 'idle',
  x: 0, y: 0, z: 0, facing: 0, place: 'hidden', activity: '' });

/* اختيار عمارة البطل من خطة المدينة: أقرب مدخل لنقطة البداية في
 * عمارة ≥4 أدوار (فيها أدوار الجيران الخمسة تقريبًا). خطة فاسدة
 * أو بلا مداخل = null والمشهد يكمل بلا طاقم. */
export function pickHomeBuilding(plan, near = { x: -3.5, z: 26 }) {
  const entrances = Array.isArray(plan?.entrances) ? plan.entrances : [];
  const buildings = Array.isArray(plan?.buildings) ? plan.buildings : [];
  const nx = Number.isFinite(near?.x) ? near.x : 0;
  const nz = Number.isFinite(near?.z) ? near.z : 0;
  let best = null;
  for (const e of entrances) {
    const b = buildings[e?.building];
    if (!b || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    if (!(b.floors >= 4)) continue;
    const d = Math.hypot(e.x - nx, e.z - nz);
    if (!best || d < best.dist) best = { building: b, entrance: e, dist: d };
  }
  if (!best) return null;
  const balconies = (Array.isArray(plan.balconies) ? plan.balconies : [])
    .filter(bl => bl && buildings[bl.building] === best.building
      && Number.isFinite(bl.x) && Number.isFinite(bl.z));
  return { ...best, balconies };
}

function poseFor(id, place, activity) {
  const a = typeof activity === 'string' ? activity : '';
  if (place === 'street') return 'walk';
  if (/بيسلّم|بيسلم/.test(a)) return 'wave';
  if (/شاي|قهوة|جرنال|قعدة|عصاري|سهرة|غدا وشاي|نوم خفيف/.test(a))
    return place === 'balcony' ? 'tea' : 'teaSeated';
  if (/موبايل|مذاكرة/.test(a)) return 'phone';
  if (/غسيل|مراقبة|شيشة|تعبانة|هوا/.test(a)) return 'arms';
  if (place === 'entrance' && (id === 'bawab' || id === 'hagg_mahmoud'))
    return 'teaSeated';
  if (place === 'elevator' || place === 'stairs')
    return id === 'bawab' ? 'idle' : 'phone';
  return 'idle';
}

/* موضع شخصية في ساعة معينة داخل عمارة البطل. يعيد دائمًا كائنًا
 * جديدًا: {visible, pose, x, y, z, facing, place, activity}. */
function basePlacement(id, hour, home) {
  if (!CAST_IDS.includes(id) || !home?.entrance || !home?.building)
    return { ...HIDDEN };
  if (!Number.isFinite(hour)) return { ...HIDDEN };
  const block = FAMILY.has(id) ? whereAt(id, hour) : neighborAt(id, hour);
  const { place, activity } = block;
  const ent = home.entrance, b = home.building;
  const dir = FACE_DIR[ent.face] ?? [0, 1];
  const tan = [dir[1], -dir[0]];
  const slot = SLOT[id] ?? 0;
  const facingOut = Math.atan2(dir[0], dir[1]);
  const at = (out, along, y = 0) => ({
    x: ent.x + dir[0] * out + tan[0] * along,
    y,
    z: ent.z + dir[1] * out + tan[1] * along,
  });
  const pose = poseFor(id, place, activity);
  switch (place) {
    case 'entrance': {
      const p = at(1.7, slot);
      return { visible: true, pose, ...p, facing: facingOut, place, activity };
    }
    case 'elevator':
    case 'stairs': {
      const p = at(0.95, slot);
      return { visible: true, pose, ...p, facing: facingOut, place, activity };
    }
    case 'street': {
      /* على الرصيف قدام العمارة، بعيدًا عن الأسفلت: 3.4م من الواجهة */
      const p = at(3.4, slot);
      return { visible: true, pose: 'walk', ...p,
        facing: Math.atan2(tan[0], tan[1]), place, activity };
    }
    case 'balcony': {
      const floor = floorOf(id);
      /* بلكونة الدور نفسه إن وجدت، وإلا أقرب دور (أعلى دور في
       * الخطة بلا بلكونة) مع إزاحة بخانة الشخصية حتى لا يقف اثنان
       * في نفس البلكونة في نفس النقطة. */
      const bl = [...home.balconies].sort((a, b2) =>
        (Math.abs(a.floor - floor) - Math.abs(b2.floor - floor))
        || ((b2.face === ent.face) - (a.face === ent.face)))[0];
      if (!bl) return { ...HIDDEN, place, activity };
      const bd = FACE_DIR[bl.face] ?? dir;
      const bt = [bd[1], -bd[0]];
      const off = bl.floor === floor ? 0 : slot * 0.35;
      return { visible: true, pose,
        x: bl.x + bd[0] * 0.35 + bt[0] * off, y: bl.y,
        z: bl.z + bd[1] * 0.35 + bt[1] * off,
        facing: Math.atan2(bd[0], bd[1]), place, activity };
    }
    case 'rooftop': {
      return { visible: true, pose,
        x: b.x + slot, y: Number.isFinite(b.h) ? b.h : 15.5,
        z: b.z, facing: facingOut, place, activity };
    }
    default:
      return { ...HIDDEN, place, activity };
  }
}

/* انتقالات المشي عند حدود الجدول: بدل الظهور/الاختفاء الفجائي عند
 * الخانة، الشخصية تمشي أول 0.05 ساعة لعب (3 دقائق لعب) من الباب
 * (لو جاية من داخل العمارة) أو من آخر الرصيف (لو جاية من شغل/
 * مدرسة/سوق/مسجد) أو من مكانها الأرضي السابق، وتمشي آخر 0.05
 * ساعة قبل الاختفاء إلى الباب أو آخر الرصيف حسب وجهتها. البلكونة
 * والسطح بلا مشي أرضي (طلوعها من داخل العمارة). دالة نقية من
 * الساعة فقط، فقفزة حفظ/تحميل لا تترك حالة انتقال عالقة، وكتلة
 * منتصف الليل بنفس المكان لا تصنع مشيًا وهميًا لأن الشرط اختلاف
 * المكان السابق/التالي فعلًا. */
const TRANSIT_H = 0.05;
const EXTERNAL = new Set(['work', 'school', 'market', 'mosque']);
const blockAt = (id, h) => FAMILY.has(id) ? whereAt(id, h)
  : neighborAt(id, h);
const smooth = p => p * p * (3 - 2 * p);

export function castPlacement(id, hour, home) {
  const cur = basePlacement(id, hour, home);
  if (!CAST_IDS.includes(id) || !home?.entrance || !Number.isFinite(hour))
    return cur;
  const h = ((hour % 24) + 24) % 24;
  const block = blockAt(id, h);
  const ent = home.entrance;
  const dir = FACE_DIR[ent.face] ?? [0, 1];
  const tan = [dir[1], -dir[0]];
  const slot = SLOT[id] ?? 0;
  const point = (out, along) => ({
    x: ent.x + dir[0] * out + tan[0] * along,
    z: ent.z + dir[1] * out + tan[1] * along });
  /* عتبة الباب مزاحة بخانة الشخصية حتى لا يعبر اثنان نفس النقطة،
   * وآخر الرصيف في جهة خانته حتى لا يعبر أمام الكل. */
  const door = point(0.35, slot * 0.3);
  const streetEnd = point(3.4, slot + (slot >= 0 ? 7 : -7));
  const ground = p => p.visible && p.y === 0;
  const walkTo = (from, to, progress, base) => {
    const e = smooth(Math.min(1, Math.max(0, progress)));
    const x = from.x + (to.x - from.x) * e;
    const z = from.z + (to.z - from.z) * e;
    const dx = to.x - from.x, dz = to.z - from.z;
    return { ...base, visible: true, pose: 'walk', x, y: 0, z,
      facing: Math.hypot(dx, dz) > 0.01 ? Math.atan2(dx, dz)
        : base.facing, transit: true };
  };
  /* خروج: آخر نافذة الانتقال قبل مكان مخفي/مرتفع */
  if (ground(cur) && block.to - h < TRANSIT_H) {
    const next = basePlacement(id, block.to + 0.001, home);
    if (!ground(next) && next.place !== cur.place) {
      const dest = EXTERNAL.has(next.place) ? streetEnd : door;
      return walkTo(cur, dest, 1 - (block.to - h) / TRANSIT_H, cur);
    }
  }
  /* دخول: أول نافذة الانتقال بعد حد الجدول */
  if (ground(cur) && h - block.from < TRANSIT_H) {
    const prev = basePlacement(id, block.from - 0.001, home);
    if (prev.place !== cur.place) {
      const start = ground(prev) ? prev
        : EXTERNAL.has(prev.place) ? streetEnd : door;
      if (Math.hypot(start.x - cur.x, start.z - cur.z) > 0.05)
        return walkTo(start, cur, (h - block.from) / TRANSIT_H, cur);
    }
  }
  return cur;
}

const POSES = {
  idle: (m, t) => poseIdle(m, t),
  walk: (m, t) => poseWalk(m, t * 4.2),
  wave: (m, t) => poseWave(m, t),
  sit: (m, t) => poseSit(m, t, { seatHeight: 0.45 }),
  tea: (m, t) => poseTea(m, t),
  teaSeated: (m, t) => poseTea(m, t, { seated: true, seatHeight: 0.45 }),
  phone: (m, t) => posePhone(m, t),
  arms: (m, t) => poseArmsCrossed(m, t),
};

/* تركيب الطاقم في المشهد. يعيد {home, update(hour, t, actorX, actorZ)}
 * أو null لو الخطة بلا عمارة مناسبة. update رخيص: مواضع من الجدول
 * كل إطار، وأوضاع للظاهرين القريبين فقط (<120م من اللاعب). */
export function mountCastScene(THREE, scene, plan, opts = {}) {
  const home = pickHomeBuilding(plan, opts.near);
  if (!home || !scene?.add) return null;
  const members = [];
  for (const id of CAST_IDS) {
    const mesh = makeCastMember(THREE, id, { detail: 'low' });
    if (!mesh) continue;
    mesh.visible = false;
    scene.add(mesh);
    members.push({ id, mesh, phase: members.length * 1.7 });
  }
  /* كرسيان خشب عند المدخل لقعدة البواب والحاج (صندوق واحد لكل
   * كرسي، ارتفاعه 0.45م مطابق seatHeight في poseSit). */
  const ent = home.entrance;
  const dir = FACE_DIR[ent.face] ?? [0, 1];
  const tan = [dir[1], -dir[0]];
  const stoolMat = new THREE.MeshStandardMaterial(
    { color: 0x8a6a42, roughness: 0.9 });
  for (const slot of [SLOT.bawab, SLOT.hagg_mahmoud]) {
    const stool = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.45, 0.44), stoolMat);
    stool.position.set(
      ent.x + dir[0] * 1.7 + tan[0] * slot, 0.225,
      ent.z + dir[1] * 1.7 + tan[1] * slot);
    stool.castShadow = true; stool.receiveShadow = true;
    scene.add(stool);
  }
  let visibleCount = 0;
  function update(hour, t, actorX = 0, actorZ = 0) {
    const tt = Number.isFinite(t) ? t : 0;
    const near = Math.hypot(ent.x - actorX, ent.z - actorZ) < 120;
    visibleCount = 0;
    for (const m of members) {
      if (!near) { m.mesh.visible = false; continue; }
      const p = castPlacement(m.id, hour, home);
      m.mesh.visible = p.visible;
      if (!p.visible) { m.streetSince = undefined; continue; }
      visibleCount++;
      let { x, z } = p;
      if (p.place === 'street' && !p.transit) {
        /* مشي رايح جاي على الرصيف ±6م من خانته، يبدأ من الصفر عند
         * دخوله الشارع حتى لا يقفز من موضع وصوله لموضع التأرجح */
        if (m.streetSince === undefined) m.streetSince = tt;
        const st = (tt - m.streetSince) * 0.35 + m.phase;
        const swing = (Math.sin(st) - Math.sin(m.phase)) * 3;
        x += tan[0] * swing; z += tan[1] * swing;
        const heading = Math.cos(st) >= 0 ? 1 : -1;
        m.mesh.rotation.y = Math.atan2(tan[0] * heading, tan[1] * heading);
      } else {
        if (p.place !== 'street') m.streetSince = undefined;
        m.mesh.rotation.y = p.facing;
      }
      m.mesh.position.set(x, p.y, z);
      (POSES[p.pose] ?? POSES.idle)(m.mesh, tt + m.phase);
    }
    return visibleCount;
  }
  return { home, members, update,
    get visibleCount() { return visibleCount; } };
}
