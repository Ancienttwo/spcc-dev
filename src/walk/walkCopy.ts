// Words on the walk page. Traditional Chinese first, English beside it.
import type { StudentKind } from "./sceneApi.ts";

export const WALK_COPY = {
  choose: "選一位學生 · Choose a student",
  kinds: { boy: "男生 · Boy", girl: "女生 · Girl" } satisfies Record<StudentKind, string>,
  goTo: "去 · Go to",
  help: "WASD／方向鍵走路，Shift 跑，Q／E 或拖動轉鏡頭 · 手機：左邊拇指走路，右邊拖動",
  failed: "場景載入失敗，請重新整理 · The scene did not load. Please reload.",
};
