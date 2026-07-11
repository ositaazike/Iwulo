import type { User } from "@prisma/client";
import { DISCOS } from "../constants/discos.js";
import { sendList } from "../services/whatsapp.js";
import { getUserLanguage, t } from "../i18n/index.js";
import { DISCO_LIST_PREFIX } from "./states.js";

export async function sendDiscoList(phone: string, user: User) {
  const lang = getUserLanguage(user);
  const sections = [
    {
      title: t(lang, "chooseDisco"),
      rows: DISCOS.map((d) => ({
        id: `${DISCO_LIST_PREFIX}${d.id}`,
        title: d.name.split(" (")[0].slice(0, 24),
        description: d.name.includes("(") ? d.name.match(/\(([^)]+)\)/)?.[1] : d.serviceId,
      })),
    },
  ];
  await sendList(phone, t(lang, "selectDisco"), t(lang, "chooseDisco"), sections);
}

export { DISCO_LIST_PREFIX };
