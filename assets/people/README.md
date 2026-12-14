# People models

The two students, the principal and two parents for the walk. None of them carries the school's name or crest.

| Folder      | What it holds                                                                                                                                                            |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `source/`   | The textured meshes as Tripo made them from drawn references, one per person, no skeleton. The principal's is the cleaned one, with the brooch taken off.                |
| `rigged/`   | What the walk loads: each source mesh rigged by `tools/characters/rig_student.py` (19 bones, `idle`, `walk` and `run` from `tools/characters/gait.py`, 2048 px texture). |
| `rig_test/` | A rig comparison on the mother only, not used by the walk yet.                                                                                                           |

`rig_test/` holds three ways of rigging the same body:

- `spcc_mother_tripo_rig.glb`: Tripo's own auto-rig (65-bone Mixamo-style skeleton) with its free `idle`, `walk` and `run` presets, played in place.
- `spcc_mother_m2m_walk_jog.glb`: the Mesh2Motion human skeleton (66 bones) with its CC0 `idle`, `walk` and `jog` clips.
- `spcc_mother_m2m_female.glb`: the same skeleton with the CC0 female walk and run clips.

To build `rigged/` again:

```sh
python -I tools/characters/rig_student.py -- assets/people/source/spcc_girl_tripo.glb data/build/scene/people/spcc_girl.glb 1.60 0.25 --texture=2048
```

## Before the repo goes public

These models were made with Tripo. Tripo's terms (section 5.2.1) give the person who made a model all rights to it
when it was made on a paid plan, and keep them with Tripo when it was made on the free plan. Check which plan made
each model before the repository is made public. Mesh2Motion's skeleton and the animation clips in `rig_test/` are CC0.
