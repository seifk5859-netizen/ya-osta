#!/usr/bin/env python3
"""Rebuild the ya-osta taxi in Blender from src/vehicles/car_model.mjs.

Run:  blender -b --python tools/blender/build_taxi.py
Exports assets/vehicles/taxi.glb (and taxi.blend next to it).

The part list in car_model.mjs is the single source of truth (12 agents:
body, cabin, front, rear, sides, wheel, dashboard, steering, seats, trim,
taxi kit, performance). The site loads the procedural model today (no
external models); this script produces the same car as a Blender/GLB asset
for inspection and future use. Not run in CI: no Blender on the build box.

Coordinates: model space is Three.js (x right, y up, forward -Z, metres,
origin at ground centre). Blender space here is x right, y forward
(-model z), z up (model y); every part matrix is conjugated by that
basis change, so geometry is identical, not re-approximated.
"""
import json, math, os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MODEL = os.path.join(ROOT, "src", "vehicles", "car_model.mjs")

COLORS = {
    "paint": (0.98, 0.66, 0.14, 1), "paintDark": (0.02, 0.02, 0.02, 1),
    "glass": (0.35, 0.55, 0.65, 0.45), "chrome": (0.85, 0.88, 0.90, 1),
    "blackPlastic": (0.03, 0.03, 0.03, 1), "rubber": (0.01, 0.01, 0.01, 1),
    "interiorDark": (0.05, 0.06, 0.07, 1), "interiorLight": (0.55, 0.50, 0.42, 1),
    "seatFabric": (0.14, 0.10, 0.07, 1), "redLens": (0.65, 0.02, 0.02, 1),
    "amberLens": (0.85, 0.35, 0.0, 1), "headLens": (1.0, 0.95, 0.80, 1),
    "whitePlate": (0.95, 0.95, 0.95, 1), "metal": (0.45, 0.48, 0.52, 1),
}

def load_parts():
    src = open(MODEL, encoding="utf-8").read()
    def arr(name):
        return json.loads(re.search(name + r"\s*=\s*(\[.*?\]);", src, re.S).group(1))
    mats = json.loads(re.search(r"MATERIALS\s*=\s*(\[.*?\]);", src, re.S).group(1))
    return mats, arr("PARTS"), arr("WHEEL_PARTS"), arr("WHEEL_STATIC_PARTS"), arr("STEERING_PARTS")

def main():
    import bmesh, bpy
    from mathutils import Euler, Matrix, Vector
    mats, parts, wheel, caliper, steering = load_parts()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Basis change Three (x, y-up, z-back) -> Blender (x, y-fwd, z-up)
    M = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    materials = {}
    for name in mats:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = COLORS[name]
        if name == "glass":
            bsdf.inputs["Alpha"].default_value = 0.45
            m.surface_render_method = "DITHERED" if hasattr(m, "surface_render_method") else m.blend_method
        materials[name] = m

    def part_matrix(row, offset=(0, 0, 0), flip_y=False):
        x, y, z = row[3] + offset[0], row[4] + offset[1], row[5] + offset[2]
        ang = row[9:12] if row[1] == 0 else row[10:13]
        R = Euler(ang, "XYZ").to_matrix().to_4x4()
        T = Matrix.Translation((x, y, z))
        local = T @ R
        if flip_y:  # left wheels: rotate pi about model Y at wheel centre
            cx, cy, cz = offset
            local = (Matrix.Translation((cx, cy, cz)) @
                     Euler((0, math.pi, 0), "XYZ").to_matrix().to_4x4() @
                     Matrix.Translation((-cx, -cy, -cz)) @ local)
        return M @ local

    def build_object(name, rows, offset=(0, 0, 0), flip_y=False):
        """One mesh object, faces grouped by material via material slots."""
        bm = bmesh.new()
        slot = {}
        for row in rows:
            mat_name = mats[row[0]]
            if mat_name not in slot:
                slot[mat_name] = len(slot)
            before = set(bm.faces)
            mat4 = part_matrix(row, offset, flip_y)
            if row[1] == 0:  # box sx, sy, sz
                scale = Matrix.Diagonal((row[6], row[7], row[8], 1))
                bmesh.ops.create_cube(bm, size=1.0, matrix=mat4 @ scale)
            else:  # cylinder rTop, rBot, h, segments; model axis = Y
                # bmesh cone axis is Z; rotate Z->Y in model space first
                axis = Euler((math.pi / 2, 0, 0), "XYZ").to_matrix().to_4x4()
                bmesh.ops.create_cone(
                    bm, segments=max(5, int(row[9])), radius1=row[7], radius2=row[6],
                    depth=row[8], matrix=mat4 @ axis)
            for f in set(bm.faces) - before:
                f.material_index = slot[mat_name]
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh); bm.free()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        for mat_name, _ in sorted(slot.items(), key=lambda kv: kv[1]):
            mesh.materials.append(materials[mat_name])
        return obj

    build_object("taxi_body", parts)
    for sx, z, label in [(-1, -1.35, "FL"), (1, -1.35, "FR"), (-1, 1.35, "RL"), (1, 1.35, "RR")]:
        centre = (sx * 0.79, 0.33, z)
        build_object(f"wheel_{label}", wheel, centre, flip_y=sx < 0)
        build_object(f"caliper_{label}", caliper, centre, flip_y=sx < 0)
    # Steering wheel: tilt mount at (-0.38, 0.92, -0.48), tiltX -0.42
    mount_rows = []
    for row in steering:
        r = list(row)
        mount_rows.append(r)
    obj = build_object("steering_wheel", mount_rows)
    # Rebuild steering transform: parts are local to the wheel centre, so
    # move the finished object (model-space tilt conjugated into Blender).
    tilt = Matrix.Translation((-0.38, 0.92, -0.48)) @ Euler((-0.42, 0, 0), "XYZ").to_matrix().to_4x4()
    obj.matrix_world = M @ tilt @ M.inverted()

    out_dir = os.path.join(ROOT, "assets", "vehicles")
    os.makedirs(out_dir, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out_dir, "taxi.blend"))
    bpy.ops.export_scene.gltf(filepath=os.path.join(out_dir, "taxi.glb"), export_format="GLB")
    print("exported", os.path.join(out_dir, "taxi.glb"))

if __name__ == "__main__":
    main()
