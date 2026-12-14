// Words on the walk page. Traditional Chinese first, English beside it.
import type { StudentKind } from "./sceneApi.ts";

export const WALK_COPY = {
  kinds: { boy: "男生 · Boy", girl: "女生 · Girl" } satisfies Record<StudentKind, string>,
  help: "WASD／方向鍵走路，Shift 跑，Q／E 或拖動轉鏡頭 · 手機：左邊拇指走路，右邊拖動。從正門或庭院進入主樓，在走廊兩端按 F 或點畫面按鈕轉樓層或離開。",
  helpEn:
    "Move with WASD or the arrow keys. Hold Shift to run. Turn with Q/E or drag. On a phone, slide your left thumb to move and drag on the right to turn. Enter from the front gate or courtyard. At either end of the corridor press F or tap the prompt to use the stairs or exit.",
  failed: "場景載入失敗，請重新整理 · The scene did not load. Please reload.",
};
