# spcc.dev · 舊校舍漫遊

非官方的個人作品：在瀏覽器裏走一遍重建前（2008 年前）的半山舊校舍，連同山頂纜車和香港公園。
地形和周邊建築來自地政總署公開的三維數據，學校主樓按舊照片推想重建，建築內部全屬想像。

An unofficial personal project: walk the old Mid-Levels school campus as it stood before
its 2008 rebuild, together with the Peak Tram and Hong Kong Park, in the browser.

**Please read [DISCLAIMER.md](DISCLAIMER.md).** This project is not affiliated with the school.

## 開發 / Development

需要 [Bun](https://bun.sh) 1.4 或以上。

```sh
bun install
bun run dev      # local server
bun run check    # lint + typecheck + tests + build
# static site output: dist/client (deployed to Cloudflare Pages)
```

### 場景數據 / Scene data

`/walk` reads its terrain, buildings and trees from `public/scene/`, which is generated and never committed.
Build it with the pipeline in [`tools/`](tools/README.md) (Lands Department sheets → about 13 MB of served files);
without it the walk shows a retry button and a link home. The entry page uses a baked WebP view of
the reconstructed portico so it can open without loading Three.js or the packed scene.

Start at the front gate with `/walk`, or choose any of the seven places listed in `data/walk/grid.json`.
For example, `/walk?lang=en&spot=courtyard` starts in the courtyard in English. The map menu switches
places during the walk. Use WASD or the arrow keys to move, Shift to run and Q/E or dragging to turn.
On touchscreens, slide on the left to move and drag on the right to look around.

在正門或庭院按 F 或點按鈕，跟隨學生進入想像重建的校舍。走廊盡頭左上右下，
走到半層平台後橫過扶手，再折返。主樓 2 樓向左通體育館，2、3 樓向右通東翼。
手機可用左拇指移動、右側拖動轉向，或點 180° 回頭。

Press F or tap at the front gate (3/F) or courtyard (2/F). Walk the stairs at the end of each
corridor. Take the left flight up or the right flight down, cross the landing and turn back.
The map lists the imagined rooms. Two covered walks link Main 3/F to East 5/F and Main 2/F to
East 4/F. Walk west from Main 2/F to the sports hall. The sports equipment is scenery.

從地圖選「後門」或「纜車旁」，按 F 或點按鈕接駁至麥當勞道站或堅尼地道站，再選目的地。
途中按 F 切換車外、車廂及車頭視角。到站後可轉乘，兩個接駁站可返回步行區，其他站可直接返回校園。

Choose Back gate or By the tram to connect to MacDonnell Road or Kennedy Road. Press F or tap
to reach the platform, then select a destination. F cycles exterior, interior and front views.
The six stations follow the [Transport Department route](https://www.td.gov.hk/filemanager/en/content_13/peaktram_e.pdf).
Journey times are compressed. Only the two campus connections lead to walkable streets.
Rebuild the scene from all nine sheets when upgrading from the short shuttle.

Use `?quality=low` for a lighter render or `?capture=1` to preserve the drawing buffer for a capture.
At medium quality the front gate uses a warm afternoon light. Brickwork, windows and the doors are
an artistic interpretation. The source data and school disclaimer still apply.

## 目錄 / Layout

| Path      | What                                                                                             |
| --------- | ------------------------------------------------------------------------------------------------ |
| `src/`    | TanStack Start app (React, TanStack Router + Query), prerendered to static files                 |
| `tests/`  | Vitest                                                                                           |
| `tools/`  | Scene pipeline: Lands Department sheets → terrain, buildings, trees → packed files, budget check |
| `vendor/` | Vendored Painted Valley renderer (MIT), see `vendor/painted-valley/UPSTREAM.md`                  |
| `data/`   | Hand-made parameters only; raw downloads and built assets are not committed                      |

## 授權 / Licence

只限非商業用途 / Noncommercial use only. Code: PolyForm Noncommercial 1.0.0; assets: CC BY-NC 4.0. See [LICENSE](LICENSE). Third-party data and code keep their own terms, see [NOTICE](NOTICE).
3D data © The Government of the HKSAR, Lands Department.
