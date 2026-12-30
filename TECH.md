# TECH

- v0.1: ملف واحد `index.html` — Three.js (WebGL2) من CDN، واجهة HTML/CSS عربية RTL.
- المدينة من seed ثابت (20261230): نفس المدينة كل مرة، قابلة للاختبار.
- كل الخامات كانفس إجرائية (أسفلت، واجهات، يفط) — مفيش ملفات أصول.
- ميزانيات الأداء (رفاعي): أول تحميل مستهدف 12MB وسقف 15، Low: draw calls ≤ 80،
  مثلثات مرئية ≤ 200 ألف، 30 FPS مستدامة على أندرويد متوسط؛ التأثيرات التقيلة
  (planar reflections / volumetric / SSS / motion blur) على High/Ultra بس.
- الخطوة الجاية تقنيًا: تقسيم وحدات (core/world/vehicles/characters/ai/gameplay/ui)
  لما كل وكيل يرفع شريحته، من غير كسر النسخة الشغالة.

## قرار صاحب اللعبة 2026-12-30: أقوى تقنيات 3D للمتصفح
- TypeScript + Vite وتقسيم وحدات (core/world/vehicles/characters/ai/gameplay/ui).
- Three.js WebGPURenderer مع fallback تلقائي لـ WebGL2.
- Rapier (WASM) لفيزياء عربية اللاعب بخطوة ثابتة 60Hz؛ المرور kinematic.
- Web Workers لتوليد المدينة والبحث عن الطرق.
- InstancedMesh + LOD + dynamic resolution؛ التأثيرات التقيلة High/Ultra فقط.
- الترقية تدريجية من غير كسر النسخة القابلة للعب.
