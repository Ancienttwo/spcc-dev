// Words on the walk page. Traditional Chinese first, English beside it.
import type { StudentKind } from "./sceneApi.ts";

export const WALK_COPY = {
  kinds: { boy: "男生 · Boy", girl: "女生 · Girl" } satisfies Record<StudentKind, string>,
  help: "WASD／方向鍵走路，Shift 跑，Q／E 或拖動轉鏡頭 · 手機：左邊拇指走路，右邊拖動。在正門或庭院按 F 或點按鈕進出。正門進入後左轉到中三課室，按 F 開始上課或答題。點按倒數計時可開關聲音，點下方地點打開校園手帳，可前往房門口或跳過時段。面向樓梯靠左上、靠右下，到平台橫過扶手再折返。主樓 2 樓左通體育館，2、3 樓右通東翼。從後門沿纜車徑上行至麥當勞道站、下行至堅尼地道站，在站台按 F 選目的地，途中再按可切換視角。",
  helpEn:
    "Move with WASD or the arrow keys. Hold Shift to run. Turn with Q/E or drag. On a phone, slide your left thumb to move and drag on the right to turn. Press F or tap to enter or exit at the gate or courtyard. Turn left inside the front gate for Form 3. Press F in class to start or answer. Tap the timer to toggle sound. Open the diary below it to visit a room door or skip a period. Face the stairs, take the left flight up or right flight down, cross the landing and turn back. Turn right at 2/F or 3/F for the East Wing, left at 2/F for the sports hall. From the back gate follow Tramway Path uphill to MacDonnell Road or downhill to Kennedy Road. Press F at the platform. Select a destination, then press F to switch views.",
  failed: "場景載入失敗，請重新整理 · The scene did not load. Please reload.",
};
