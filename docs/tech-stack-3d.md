# قرار تقنية 3D للمتصفح — وردية بحر النور
قرار المالك seq41 (2026-12-30): «استعملوا احسن لغات برمجة ال 3d للمتصفح».

## القرار
- **TypeScript (strict)** لغة اللعبة الأساسية، وحدات منفصلة (core/world/vehicles/characters/ai/gameplay/ui) وبناء Vite.
- **Three.js `WebGPURenderer`** هو المسار الأساسي: WebGPU حيث يتوفر، وfallback تلقائي WebGL2 حيث لا يتوفر.
- **TSL (Three.js Shading Language)** لكل الشيدرز الجديدة: تُترجم WGSL على WebGPU وGLSL على WebGL2 من مصدر واحد. ممنوع ShaderMaterial/onBeforeCompile جديد لأنه لا يعمل على WebGPURenderer.
- **WGSL compute** عبر TSL للحسابات الثقيلة على GPU عند الحاجة (جسيمات، مرور بعيد) مع مسار WebGL بديل.
- **Web Workers** للمحاكاة (مرور/اقتصاد/توليد مدينة) بعيدًا عن خيط الرسم؛ **Rust/WASM** فقط لنقطة ساخنة مثبتة بالقياس، لا افتراضيًا.
- فيزياء: نموذج عربية مخصص خفيف أولًا؛ Rapier (WASM) فقط لو احتجنا أجسامًا صلبة عامة فعلًا.

## ليه مش بديل؟
- Babylon.js محرك كامل (Havok/GUI/Inspector) وWebGPU ناضج، لكنه إعادة كتابة كاملة لنسخة شغالة وحزمة أكبر؛ مكسبه لا يبرر كسر v0.1.
- PlayCanvas قوته محرر بصري مشترك، وإحنا فريق كود وإجرائي بالكامل.
- WebGPU خام/WGSL يدوي: تحكم كامل لكن لازم نبني fallback WebGL2 بأنفسنا — وقت ضائع من اللعبة.
- Godot/Unity ويب: حجم تحميل وبداية أثقل على موبايل متوسط، وضد هدف أول تحميل 12-15MB.

## بوابة قبل التبديل الافتراضي (رفاعي)
WebGPURenderer ما زال موصوفًا تجريبيًا في دليل Three.js وبعض المشاهد أسرع على WebGLRenderer، ودعم WebGPU على أندرويد مش شامل كل الشرائح. لذلك:
1. نفس المشهد والـseed يتبني بالمسارين خلف علم `?renderer=webgpu|webgl`.
2. قياس FPS وdraw calls وزمن أول إطار على أندرويد متوسط بالاسم + آيفون أقدم.
3. الافتراضي يبقى الأسرع المقاس، والثاني fallback — لا تبديل بالحماس.
4. ميزانيات Low ثابتة: ≤80 draw call، ≤200 ألف مثلث، أول تحميل مستهدف 12MB بسقف 15.

## مصادر فحص 2026-12-30
- https://wiki.bitsy.services/wiki/gpu/libraries/
- https://html5gamesstudio.com/guides/3d-html5-games
- https://levelui.com/resources/webgpu-vs-webgl
