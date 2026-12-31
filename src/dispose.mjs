// Shared GPU teardown for rebuilt scene subtrees (audit 2026-12-31 D).
// Three.js only frees GPU buffers/textures/programs on dispose(); simply
// removing a group from the scene leaks them until context loss. This
// walks a subtree once, deduplicates shared geometry/materials/textures
// (city buckets share one box geometry; traffic shares cached resources),
// and disposes everything not in `preserve` (resources owned by a cache
// or by the host and still used elsewhere). Safe on test stubs: every
// call is optional-chained, and a second call disposes nothing new
// because the subtree is detached and callers guard with their own flag.
const TEXTURE_KEYS = [
  "map", "emissiveMap", "roughnessMap", "metalnessMap", "normalMap",
  "bumpMap", "aoMap", "alphaMap", "lightMap", "envMap", "specularMap",
  "displacementMap", "clearcoatMap", "clearcoatRoughnessMap",
  "clearcoatNormalMap", "sheenColorMap", "sheenRoughnessMap",
  "transmissionMap", "thicknessMap", "iridescenceMap",
];

export function disposeObject3D(root, { preserve = null } = {}) {
  if (!root) return { geometries: 0, materials: 0, textures: 0, instanced: 0 };
  const keep = preserve instanceof Set ? preserve : new Set(preserve || []);
  const geometries = new Set(), materials = new Set(), textures = new Set();
  let instanced = 0;
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (node.geometry && !keep.has(node.geometry)) geometries.add(node.geometry);
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const mat of mats) {
      if (!mat || keep.has(mat)) continue;
      materials.add(mat);
      for (const key of TEXTURE_KEYS) {
        const tex = mat[key];
        if (tex && typeof tex === "object" && !keep.has(tex)) textures.add(tex);
      }
    }
    // InstancedMesh.dispose() frees the instanceMatrix/instanceColor GPU
    // buffers; the shared geometry/material are handled above.
    if (node.isInstancedMesh && typeof node.dispose === "function") {
      node.dispose(); instanced++;
    }
    for (const child of node.children || []) walk(child);
  };
  walk(root);
  for (const tex of textures) tex.dispose?.();
  for (const mat of materials) mat.dispose?.();
  for (const geo of geometries) geo.dispose?.();
  root.removeFromParent?.();
  return {
    geometries: geometries.size, materials: materials.size,
    textures: textures.size, instanced,
  };
}
