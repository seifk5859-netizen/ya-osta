// Turn indicators (غماز) for every vehicle body — one merged mesh
// per vehicle, both sides in it. The side is encoded in the vertex
// colour blue channel (left amber 0xe08a00 = b0, right 0xe08aff =
// b1); the shader strips blue from the diffuse and uses it only to
// pick which side's emissive blinks. That keeps the cost at +1 draw
// per near vehicle (far LOD keeps the static amber boxes, +0) and
// +0 triangles for sedan/microbus/truck front/side boxes that
// already existed as dead lens geometry — traffic turned at
// intersections with no signal at all, so the player could not
// anticipate a turn the lane graph had already chosen.
//
// side: -1 left, +1 right, 2 hazard (both), 0 off. The material is
// per-vehicle like head/tail; setIndicator only writes two uniforms,
// no allocation per frame.

export const INDICATOR_LEFT = 0xe08a00;
export const INDICATOR_RIGHT = 0xe08aff; // blue channel = side flag
export const indicatorColorForX = x => (x < 0 ? INDICATOR_LEFT : INDICATOR_RIGHT);

export function makeIndicatorMaterial(THREE) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.35, metalness: 0,
    emissive: 0xff9500, emissiveIntensity: 1,
  });
  const uniforms = { uIndSide: { value: 0 }, uIndOn: { value: 0 } };
  mat.userData = { ...(mat.userData || {}), indUniforms: uniforms };
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = ('uniform float uIndSide;\nuniform float uIndOn;\n'
      + shader.fragmentShader)
      .replace('#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.b = 0.0;')
      .replace('#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         float indSide = vColor.b > 0.5 ? 1.0 : -1.0;
         float indMatch = (uIndSide > 1.5 || abs(uIndSide - indSide) < 0.5)
           ? 1.0 : 0.0;
         totalEmissiveRadiance *= 0.10 + indMatch * uIndOn * 2.8;`);
  };
  // All indicator materials share one program; uniforms differ.
  mat.customProgramCacheKey = () => 'ya-indicator-v1';
  return mat;
}

/** Set side (-1/0/1/2 hazard) and blink phase on a material made
 * above. Corrupt input turns the signal off, never NaN uniforms. */
export function setIndicator(mat, side, on) {
  const u = mat?.userData?.indUniforms;
  if (!u) return false;
  u.uIndSide.value = side === -1 || side === 1 || side === 2 ? side : 0;
  u.uIndOn.value = on && u.uIndSide.value !== 0 ? 1 : 0;
  return true;
}
