/** Site-wide copy. Traditional Chinese first, English second. */

export type Lang = "zh-Hant" | "en";

export const GATE = "front_gate";
export const CONTACT_EMAIL = "hello@spcc.dev";

export interface SiteCopy {
  title: string;
  intro: string;
  enter: string;
  disclaimer: string;
  dataCredit: string;
}

const COPY: Record<Lang, SiteCopy> = {
  "zh-Hant": {
    title: "舊校舍漫遊",
    intro: "重建前的半山舊校舍，連同山頂纜車和香港公園。場景仍在建設中。",
    disclaimer:
      "本網站為非官方的個人作品，與聖保羅男女中學沒有任何關聯，亦未獲其認可或授權。" +
      "校園按公開的地政總署三維數據和舊照片推想重建，並非準確記錄；建築內部全屬想像，並非實際格局。" +
      "如有關注，請電郵我們，我們會盡快處理或下架。",
    enter: "從正門出發",
    dataCredit: "三維數據 © 香港特別行政區政府 地政總署",
  },
  en: {
    title: "Old Campus Walk",
    intro:
      "The old Mid-Levels campus as it stood before its rebuild, with the Peak Tram and Hong Kong Park. Work in progress.",
    disclaimer:
      "This is an unofficial personal project. It is not affiliated with, endorsed by or authorised by " +
      "St. Paul's Co-educational College. The campus is reconstructed from public Lands Department 3D data " +
      "and old photographs and may not be accurate; all building interiors are imagined. " +
      "If you have any concerns, please email us and we will respond or take it down promptly.",
    enter: "Start at the front gate",
    dataCredit: "3D data © The Government of the HKSAR, Lands Department",
  },
};

export function siteCopy(lang: Lang): SiteCopy {
  return COPY[lang];
}

export const LANGS: readonly Lang[] = ["zh-Hant", "en"];
