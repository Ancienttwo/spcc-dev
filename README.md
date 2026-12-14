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
Build it with the pipeline in [`tools/`](tools/README.md) (Lands Department sheets → about 7 MB of served files);
without it the walk shows a retry button and a link home. The entry page uses a baked WebP view of
the reconstructed portico so it can open without loading Three.js or the packed scene.

Start at the front gate with `/walk`, or choose any of the seven places listed in `data/walk/grid.json`.
For example, `/walk?lang=en&spot=courtyard` starts in the courtyard in English. The map menu switches
places during the walk. Use WASD or the arrow keys to move, Shift to run and Q/E or dragging to turn.
On touchscreens, slide on the left to move and drag on the right to look around.

在正門或庭院按 F 或點「進入主樓」，以第一身走進想像重建的校舍。課室等房間可直接走入，
走廊兩端可轉樓層或離開。地圖會標出所在房間。

At the front gate or courtyard press F or tap the entrance prompt to explore the imagined main
block in first person. Walk through open room doors. Use the prompt at the far end of the corridor
to change floors and the other end to go outside. Open the map to locate your room.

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
