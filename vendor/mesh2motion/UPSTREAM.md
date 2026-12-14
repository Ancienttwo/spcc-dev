# Mesh2Motion human skeleton and clips (vendored)

- Upstream: github.com/scottpetrovic/mesh2motion-app at commit `342da14`, `static/assets/human`.
- Licence: the models, rigs and animations are CC0 1.0 (`LICENSE-CC0.md`); Mesh2Motion's code (MIT) is not copied.

## What is here

| Path | Use |
| ---- | --- |
| `human/skeleton.glb` | the 66-joint human skeleton `tools/characters/rig_m2m.py` fits to each person |
| `human/animations/idle-a.glb` | everyone's idle |
| `human/animations/walk-female.glb`, `run-female.glb` | walk and run for the girl, the principal and the mother; run for the boy and the father too |
| `human/animations/walk-formal.glb` | walk for the boy and the father |

The clips are upstream's meshopt-compressed files written out again uncompressed (`gltf-transform copy`), because
Blender's glTF importer has no meshopt decoder. Nothing else is changed.
