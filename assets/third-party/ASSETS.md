# Third-party assets — provenance

## Quaternius Universal Animation Library [Standard] (CC0 1.0)
- Source: https://quaternius.itch.io/universal-animation-library (free Standard tier)
- Downloaded: 2026-12-31 by شهد (seq944 order)
- Zip: `Universal Animation Library[Standard].zip`, 15,904,933 bytes,
  sha256 `cc73fc4e495b82958207316596317a3f40b9fa38065bde1027937452da537724`
- Used file: `Unreal-Godot/UAL1_Standard.glb`, sha256
  `69591853d817488edaa8fd9bf8fc1d821eaeaf789f8627b3cd23b41c4ed67997`
- License: CC0 1.0 Universal (see `UAL-License.txt` beside this file).
  Attribution not required; recorded here for provenance.
- Derived work in this repo: `src/characters/clips.mjs` — 14 clips
  (Walk_Loop, Walk_Formal_Loop, Jog_Fwd_Loop, Sprint_Loop, Idle_Loop,
  Idle_Talking_Loop, Sitting_Idle_Loop, Sitting_Talking_Loop,
  Sitting_Enter, Sitting_Exit, Driving_Loop, Interact, PickUp_Table,
  Fixing_Kneeling)
  retargeted onto our person rig and baked at 10-20 Hz. The raw GLB is
  not committed (7.6 MB); regenerate by re-downloading and re-baking.
- Remaining Standard clips not baked yet (43 total): crouch, dance,
  death, hit, jump, pistol, punch, push, roll, spell, swim, sword, etc.

## KayKit Adventurers Character Pack 1.0 (CC0 1.0) — downloaded, not used
- Source: https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0
- Downloaded: 2026-12-31; `Knight.glb` sha256
  `60428e3abc09ba83e595d256e3af8c5c976b46cdae599f0802fc82b4a3445168`
- 76 clips, but stylized proportions/motion measured on our rig:
  walk knee flexion up to 134°, elbow held ~85°, arms ~68° abducted.
  Rejected for realistic characters; kept as reference only, nothing
  from it is committed.

## Not used
- Mixamo: Adobe account required and raw clips may not be redistributed
  in this public repo.
