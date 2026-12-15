# People models

The two students, the principal and two parents for the walk. None of them carries the school's name or crest.

| Folder      | What it holds                                                                                                                                                                                            |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `source/`   | The textured meshes as Tripo made them from drawn references, one per person, no skeleton. The principal's is the cleaned one, with the brooch taken off.                                                |
| `rigged/`   | What the walk loads: each source mesh rigged by `tools/characters/rig_m2m.py` on the 66-bone Mesh2Motion skeleton (plus four bones for skirts) with CC0 `idle`, `walk` and `run` clips, 2048 px texture. |
| `rig_test/` | A rig comparison on the mother only, not used by the walk yet.                                                                                                                                           |

`rig_test/` holds three ways of rigging the same body:

- `spcc_mother_tripo_rig.glb`: Tripo's own auto-rig (65-bone Mixamo-style skeleton) with its free `idle`, `walk` and `run` presets, played in place.
- `spcc_mother_m2m_walk_jog.glb`: the Mesh2Motion human skeleton (66 bones) with its CC0 `idle`, `walk` and `jog` clips.
- `spcc_mother_m2m_female.glb`: the same skeleton with the CC0 female walk and run clips.

To build `rigged/` again, run `tools/characters/rig_m2m.py` once per person with `--role`, height, skirt and clips
in the People table of `tools/README.md`.

## Classroom cast

The 2026-12-15 Tripo Studio H3.5 batch adds four full-body teacher rigs
(`spcc_teacher*.glb`) and twelve static head meshes (`spcc_head*.glb`) in `rigged/`.
The original Studio exports are archived separately as `Tripo-Studio-SPCC-16.zip`.
Use the Studio batch instructions in `tools/README.md` to refit the originals.
The two student GLBs also provide the animated uniforms for classmates. Their head
and hair surfaces must remain disconnected from the uniform after welding UV seams.
Run `bun run test tests/campus-cast.test.js` and inspect the packed rigs in the classroom
after replacing either mesh.

## Before the repo goes public

These models were made with Tripo. Tripo's terms (section 5.2.1) give the person who made a model all rights to it
when it was made on a paid plan, and keep them with Tripo when it was made on the free plan. Check which plan made
each model before the repository is made public. Mesh2Motion's skeleton and its animation clips are CC0.

The 36 independent Tripo Studio community rigs in `community/` are already
compressed for the game. The new headmistress takes the gate position of the
original principal, whose source and rig remain archived here. The originals
for this batch are in `Tripo-SPCC-Community-36.zip`. See `tools/README.md`
for the rig and packing commands.
