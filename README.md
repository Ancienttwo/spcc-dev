# spcc.dev · 舊校舍漫遊

非官方的個人作品：在瀏覽器裏走一遍重建前（2008 年前）的半山舊校舍，連同山頂纜車和香港公園。
地形和周邊建築來自地政總署公開的三維數據，學校主樓按舊照片推想重建，建築內部全屬想像。

An unofficial personal project: walk the old Mid-Levels school campus as it stood before
its 2008 rebuild, together with the Peak Tram and Hong Kong Park, in the browser.

**Please read [DISCLAIMER.md](DISCLAIMER.md).** This project is not affiliated with the school.

校內教職員、家長、纜車站職員及公園遊人均屬虛構。大部分角色沿用日式校園動畫風格，音樂室和電腦室各有一位歐美動畫風格的外籍老師。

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

Start at the front gate with `/walk`, or choose any of the thirteen places listed in `data/walk/grid.json`.
For example, `/walk?lang=en&spot=courtyard` starts in the courtyard in English. The map menu switches
places during the walk. Use WASD or the arrow keys to move, Shift to run and Q/E or dragging to turn.
On touchscreens, slide on the left to move and drag on the right to look around.

在正門或庭院按 F 或點按鈕，跟隨學生進入想像重建的校舍。走廊盡頭左上右下，
走到半層平台後橫過扶手，再折返。主樓 2 樓向左通體育館，2、3 樓向右通東翼。
手機可用左拇指移動、右側拖動轉向，或點 180° 回頭。

Press F or tap at the front gate (3/F) or courtyard (2/F). Walk the stairs at the end of each
corridor. Take the left flight up or the right flight down, cross the landing and turn back.
The map lists the imagined rooms. Two covered walks link Main 3/F to East 5/F and Main 2/F to
East 4/F. Walk west from Main 2/F to the sports hall. Press F or tap to practise shooting there.

從正門進入主樓 3 樓，左邊第一間是中三課室。點按倒數下的地點打開校園手帳，可以走到房間、直接前往門口，或跳到下一時段。
數學、科學和美術課可按 F 答題。小息去圖書館、午膳去飯堂、放學前去音樂室，與同學對話。回憶保存在本機瀏覽器中。

The same fictional timetable runs indoors and outdoors. Open the school diary below
the bell to see today's rooms, visit a doorway or skip a period. Walk into the room
and press F or tap to answer a question or talk to a classmate. Each correct lesson
awards one star per play session. Conversations are saved once per school day in
local browser storage. Continue from the character picker to return to the last
campus period at its doorway. The exact position, seconds and quiz stars reset.
Dialogs pause the clock. The walk menu controls weather and sound. The bell, bird calls and tram sounds are synthesized.
Running uses [concrete and wood footstep recordings](public/audio/credits.txt)
by swuing, mastered by congusbongus (CC BY 3.0), timed to the player's stride. Cantonese playback is optional and
uses a local Cantonese voice when available on the device.
Classmates share the uniform rigs and have twelve different looks. Four teachers use
independent models. All activities and dialogue are fictional.

### 同學與活動 / Friends and clubs

點開校園手帳，選「同學與活動」，便可前往體育館、乒乓球室或音樂室。到場後按 F 或點畫面上的活動。
合奏時段的音樂室會另外顯示「彈鋼琴」。按 Esc 或右上角的關閉鍵返回原地。

| 活動   | 玩法                                                                 |
| ------ | -------------------------------------------------------------------- |
| 籃球   | 指針進入金色區域時按空格或點投籃，每局五球。                         |
| 乒乓球 | 按空格或點發球，等球落台，在金色區域內回擊，目標是連續八球。         |
| 鋼琴   | 按提示彈奏或切換自由彈奏。白鍵為 A S D F G H J K，黑鍵為 W E T Y U。 |

Open **Friends & clubs** in the school diary or walk to the sports hall, a table tennis
room or a music room. Tap the activity or press F. During club time use the separate
piano button. Space or a tap shoots or returns the ball in the gold zone. The piano
supports a guided melody and free play. Press Escape or close the activity to continue
walking. A completed round with a positive score or a completed melody earns one heart
per activity per school day. Replays keep the better score. Three hearts with a friend
unlock a challenge, and six unlock a harder variation. Memories and daily bests live in
the browser alongside the existing conversations.

從後門沿纜車徑上行至麥當勞道站，或下行經天橋前往堅尼地道站。岔路向東沿堅尼地道通往香港公園。
走到站台按 F 或點「乘車」選目的地。途中按 F 切換車外、車廂及車頭視角。地圖也可直接選站。

Walk uphill from the back gate to MacDonnell Road station or downhill along Tramway Path
to Kennedy Road station. Take the eastern fork towards Hong Kong Park. Both stations
are also map destinations. Press F or tap at the landing to board and choose a station.
F cycles exterior, interior and front views. The stairs, footbridge and platforms are approximate.
The six stations follow the [Transport Department route](https://www.td.gov.hk/filemanager/en/content_13/peaktram_e.pdf).
Journey times are compressed. Only the two campus connections lead to walkable streets.
Rebuild the scene and walk grid together after updating street geometry.

從堅尼地道沿指示牌進入香港公園，岔路通往兒童遊樂場。沿尤德觀鳥園的架空步道繼續前行，
可到人工湖和瀑布，或走上坡道參觀霍士傑溫室。遊樂設施只供觀賞。

Follow Kennedy Road into Hong Kong Park. Branch off for the six play terraces or follow
the Edward Youde Aviary boardwalk to the lake, waterfall and Forsgate Conservatory.
The map links directly to each attraction. The play equipment is scenery. The paths,
terraces and planting are artistic approximations based on modern terrain and park references.
Regenerate the scene and walk grid together following [the build instructions](tools/README.md).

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
