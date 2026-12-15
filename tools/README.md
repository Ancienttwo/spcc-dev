# tools

Builds the `/walk` scene from the Lands Department's open 3D data. The terrain and buildings use the modern
3D Visualisation Map. The tram alignment is traced from its orthophoto. Station anchors in
`data/tram.json` approximate the stops. The builder smooths grades, cuts clearance through
solid building shells and generates the passing loop uphill of May Road
([EMSD, p. 7](https://emya.emsd.gov.hk/filemanager/Newsletter/tc/upload/61/EMYA_newsletter_jun%26july22_final_20220728.pdf#page=7)).
The [fifth-generation](https://www.thepeak.com.hk/en/heritage/history-of-the-peak-tram)
carriages are modelled from [historical photographs](https://www.hkrail.net/hk/RollingStockPeakTram/PEAKTRAM_5G/).
Platforms, shelters, interiors and track geometry are game reconstructions, not survey data.

## What you need

- Python 3.11+ with `numpy` and `pillow` (`python3 -m pip install -r tools/requirements.txt`)
- Bun (the repo's version, see `package.json`) for the pack step

## 1. Get the nine sheets

Download these "3D Visualisation Map (non-textured, GLTF0, tile based)" sheets from the
[dataset page on data.gov.hk](https://data.gov.hk/en-data/dataset/hk-landsd-openmap-3d-visualisation-map-tile-based-models)
and put the zips in `data/raw/` (about 495 MB in all):

11-SW-8C, 11-SW-8D, 11-SW-9C, 11-SW-13A, 11-SW-13B, 11-SW-13C, 11-SW-13D, 11-SW-14A, 11-SW-14C

`tools/landsd/sheets.json` holds the size and SHA-256 of each zip this scene was built from.
The data is free to use under the [data.gov.hk terms](https://data.gov.hk/en/terms-and-conditions)
and must credit the Government of the HKSAR, Lands Department (the site does, on the walk page and in `NOTICE`).

## 2. Build

```sh
python3 -I tools/landsd/unpack.py data/raw data/build/sheets
python3 -I tools/scene/terrain_ext.py data/build/kit data/build/sheets/*
python3 -I tools/scene/build_kit.py data/build/scene data/build/kit data/build/sheets/*
python3 -I tools/scene/walk_grid.py data/build/scene data/walk
bun tools/pack/index.ts data/build/scene public/scene
```

| Step                   | Makes                                                                                                 | Time (cloud VM) |
| ---------------------- | ----------------------------------------------------------------------------------------------------- | --------------- |
| `landsd/unpack.py`     | checks each zip's SHA-256, unpacks to `data/build/sheets/<sheet>/`                                    | seconds         |
| `scene/terrain_ext.py` | 1 m height grid, ground classes (trees, paving, water, building plans), orthophoto                    | ~30 s           |
| `scene/build_kit.py`   | raw glbs (school with its facades, city split into near and far rings, roads, tram), trees, tram line | ~7 s            |
| `scene/walk_grid.py`   | the walk grid in `data/walk/` (kept in git), from zones, spots and streets                            | ~3 s            |
| `pack/index.ts`        | the served files in `public/scene/`, `manifest.json`, and the budget check                            | ~5 s            |

`terrain_ext.py`, `build_kit.py` and `walk_grid.py` give the same bytes on every run.

## The walk

`data/walk/zones.json` supplies the ground-level walk areas. The grid filters those cells by
slope, building and water classes, track clearance and trees. The elevated walks in
`data/walk/streets.json` use site X, Y and height above 62 mPD. These estimated profiles
drive scene clearance, treads, walk heights, station entrances and the raised crossing.
`walk_grid.py` samples a 0.5 m grid and keeps connected cells. `data/walk/spots.json`
holds the other starting points and the reachability and exclusion checks. The exterior grid still has separate front gate and
courtyard components. The main block connects them through the 3/F and 2/F corridors.
`src/walk/interior.ts` holds the imagined floor plans, passage locations and collision footprints.
The indoor follow camera, stairs and furnishings use those plans directly. Main B2–5/F and
East G/F–6/F use the storey intervals from `pre2008.py`. Room assignments, the bridges,
the sports facilities and their placement are invented. No additional GLB build is needed.

## Hong Kong Park

`data/walk/park.json` locates the lake, terraces, conservatory and paths in site coordinates.
The stair connection east of the Kennedy Road junction is an imagined route.
Its `groundExit` marks the final level section. The grid leaves its far end open
and the terrain bake blends the apron into the hillside. Rebuild the walk grid
when changing the section endpoints, as the landing radii depend on all branches.

The scene builder grades the basin and terraces, clears corridors and replaces the solid
conservatory shell. The walk grid and rendered surfaces use the same profiles.
`scene/landings.py` sizes a level landing wherever two or more sections meet. The terrain
builder uses its setbacks, and the walk grid records the radii for the renderer and player.
Rebuild both outputs when changing a path's width, endpoints or elevation. The
[park layout](https://hkp.lcsd.gov.hk/en/visit) and [district plan, page 3](https://www.districtcouncils.gov.hk/central/doc/2024_2027/sc/committee_meetings_doc/ttc/30043/20250925_TTC_Paper_41_2025.pdf#page=3)
inform the placement. The reconstruction uses the [aviary's four arches](https://www.halvorsen-architects.co.uk/youde-aviary-hong-kong/),
[three planting zones](https://hkp.lcsd.gov.hk/en/facilities/conservatory) and
[six play levels](https://hkp.lcsd.gov.hk/en/facilities/children-playground).
The playground location, deck elevations and equipment are estimates. The landscape is
not an archival survey of the pre-2008 park.

## People

The two students, the principal and two parents are Tripo models made from drawn references (no school
crest or name on them), then rigged in Blender by `tools/characters/rig_m2m.py` on the Mesh2Motion human
skeleton (66 bones, CC0, in `vendor/mesh2motion`). The skeleton is fitted to each body, weights come from bone
distance, and Mesh2Motion's clips are copied on: `idle-a` for everyone, `walk-female` and `run-female` for the
girl, the principal and the mother, `walk-formal` and `run-female` for the boy and the father. Use the Person column for `--role`.
Each idle holds its own stance and hand positions while the spine and head follow the small movements
of the source clip. The rig fits the knees and
ankles from the lower leg, subdivides long edges around the knee and softens the highest steps. For a skirt,
choose a cut just below its hem. The mesh below that cut identifies the legs by connectivity. Four extra
bones on the pelvis move the skirt panels around the knees and trailing calves. These are baked into each
clip, with no cloth simulation in the browser.

Both students roll from heel to toe with a low swing and opposing arm motion. The girl retains
29% of the source torso rotation and lateral hip movement. The rig solves the legs after this adjustment
so the supporting foot stays planted. For adult walks and all runs the script measures
the cycle distance from the planted foot. It aligns the left foot contact near a quarter cycle
and writes both distances to the scene extras (`walk_stride`, `run_stride`).
The walk page does not play walk and run on the clock: it moves them on by the distance the student really
walked over those strides, so the feet keep to the ground at any speed and against walls, and walk and run stay
in step while one turns into the other.

```sh
# Blender 5.3 as a Python module (pip install bpy==5.3.0); one run per person
python -I tools/characters/rig_m2m.py -- assets/people/source/spcc_girl_tripo.glb data/build/scene/people/spcc_girl.glb \
  1.60 0.25 vendor/mesh2motion/human --role=girl --clips=idle-a,walk-female,run-female
```

| Person    | Height | Skirt from | Clips (idle, walk, run)         | Strides (walk, run) |
| --------- | ------ | ---------- | ------------------------------- | ------------------- |
| boy       | 1.66 m | none       | idle-a, walk-formal, run-female | 1.320 m, 2.703 m    |
| girl      | 1.60 m | 0.25       | idle-a, walk-female, run-female | 1.240 m, 2.588 m    |
| principal | 1.58 m | 0.28       | idle-a, walk-female, run-female | 1.001 m, 2.528 m    |
| father    | 1.72 m | none       | idle-a, walk-formal, run-female | 1.206 m, 3.203 m    |
| mother    | 1.60 m | 0.265      | idle-a, walk-female, run-female | 1.064 m, 2.553 m    |

For an already rigged Tripo export, keep its skin and set the root to the intended height in metres.
Use an embedded base colour texture and put the file at `data/build/scene/people/spcc_mother.glb`
for the mother, or use the corresponding name from the table. The loader accepts Blender suffixes
such as `idle.001`. Students need all three actions and parents can use just an idle animation.
Check the orientation, foot height and root movement in the walk after packing. The packer resizes character textures to WebP and simplifies classroom assets.

The Tripo source meshes and the rigged models are in `assets/people/` (see its README; check Tripo's terms
before the repo goes public). The pack step serves the rigs in `data/build/scene/people/` as `people/`, so
copy `assets/people/rigged/*.glb` there; without them the walk draws the stand-in student from PR 5. The
principal and the parents stand at the MacDonnell Road front gate.

### Tripo Studio classroom batch

The prepared classroom GLBs are checked in. To reproduce them from the separately
archived 16 named Studio GLBs, extract the archive to `data/raw/studio/` and run
the following from the repository root with the Blender Python environment above.

```sh
PYTHON=python3 node tools/characters/studio.mjs data/raw/studio data/build/studio assets/people/rigged
mkdir -p data/build/scene/people
cp assets/people/rigged/*.glb data/build/scene/people/
bun tools/pack/index.ts data/build/scene public/scene
```

The batch script decodes meshopt and turns the +X-facing models to +Z. Individual
neck cuts and pivots fit each head to a uniform. Recalibrate these values for new
exports. Teachers use a dedicated stance, idle clip and live classroom gestures.
The four teachers and twelve heads share the existing people budget with the original rigs.

### Community cast

The roster in `data/walk/community.json` assigns each fictional character a height,
idle pose and location. A destination adds a walking route or a run. The two visiting
teachers use Western animation designs. The rest follow the Japanese school anime brief.
For walking patrols, `at` and `to` define the two ends. An optional `pause` in seconds
adds gradual starts and stops, with the idle facing `face` at each end. Rebuild the
rig when adding a route to a stationary member so it has a walk clip and stride.
The pack step reads the compressed rigs directly from `assets/people/community/`.
To rebuild those files, extract the named originals from `Tripo-SPCC-Community-32.zip`
to `data/raw/community/` and run the following with Blender Python.

```sh
PYTHON=python3 node tools/characters/studio.mjs data/raw/community data/build/community-work data/build/community-rigs --community
bun tools/pack/community.ts data/build/community-rigs assets/people/community
bun tools/pack/index.ts data/build/scene public/scene
```

## Download budget

The pack step fails if the scene is over the budget in the implementation plan:

| Group                                                   | Limit |
| ------------------------------------------------------- | ----- |
| Near buildings (city within 450 m of the school, roads) | 8 MB  |
| Far buildings                                           | 4 MB  |
| Terrain                                                 | 3 MB  |
| School, tram, trees, walk grid                          | 3 MB  |
| Packed interior assets (2 MB per building)              | 8 MB  |
| People (playable rigs, gate figures and classroom cast) | 4 MB  |
| Community rigs fetched on demand                        | 10 MB |
| Everything loaded before you can walk                   | 15 MB |
| Everything                                              | 45 MB |

How it gets there: glbs drop their flat normals (the building shader works them out per pixel),
are welded, quantized and meshopt-compressed; the far ring is also simplified to about half its
triangles, with no vertex moved more than about 1 m. Terrain is stored as 16-bit heights
(2 cm steps) as differences along each row, then gzipped; the format is in `src/scene/terrainPack.ts`.

## The school before 2008

The walk shows the school as it stood before the 2008–13 rebuild, because many students never saw it.
`scene/pre2008.py` holds what changes from today's LandsD model, with its sources:

- The 1927 main block is the one fronting MacDonnell Road (red brick, flat roof since 1985). Its floors are
  set so 3/F meets the road, as the Heritage Impact Assessment (AMO, 2011) describes.
- The MacDonnell Road portico goes back into the recess the model keeps: granite step, two pairs of columns,
  entablature, a solid balcony front with a stone urn at each end (HIA text; photos c.1950 and 2001 on gwulo.com).
  The runtime portico adds the raised bilingual inscriptions and framed crest.
- The 1971 East Wing stood where the 2011 building is. The HIA (draft, 2011-02-14) has no plan or elevation of
  it, only "T-shaped building of 7-storey high", an entrance photo and an aerial taken after 1971. **Its shape is
  an estimate** from that aerial and photo: the T's head runs along Calder Path, its stem reaches west to the main
  block, both about 13 m deep, flat roof at 91 mPD, pale grey-green walls. The 2011 building's mesh is dropped.
- Two later additions come off the main block: the lift tower beside the 3/F flat roof (marked "NEW LIFT TOWER"
  on the HIA's 3/F plan, p.67) and the saw-tooth glass roof on the east side of the main roof. Both are picked
  out of the LandsD mesh by position, so both are judgement calls.
