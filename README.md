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
without it the page shows its loading text.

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
