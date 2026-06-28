import type { User } from "@prisma/client";
import { getMonthlySpending } from "./spending.js";
import { getSpendingRecommendation } from "./insights.js";
import { sendText } from "./whatsapp.js";
import { formatNaira } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";

function formatRecommendation(lang: Language, tip: string | null): string {
  if (!tip) return "";
  if (tip.startsWith("spendTipUp:")) {
    const pct = tip.split(":")[1] ?? "0";
    return `\n\n${t(lang, "spendingRecommendationUp", { pct })}`;
  }
  if (tip.startsWith("spendTipDataBundle:")) {
    const pct = tip.split(":")[1] ?? "0";
    return `\n\n${t(lang, "spendingRecommendationData", { pct })}`;
  }
  if (tip === "spendTipTryAirtime") {
    return `\n\n${t(lang, "spendingRecommendationAirtime")}`;
  }
  return "";
}

export async function sendSpendingSummaryToUser(phone: string, user: User) {
  const lang = getUserLanguage(user);
  const spending = await getMonthlySpending(user.id);

  if (spending.totalCount === 0) {
    await sendText(phone, t(lang, "noSpendingThisMonth"));
  } else {
    const tip = await getSpendingRecommendation(user.id);
    const body = t(lang, "spendingSummary", {
      month: spending.monthLabel,
      electricity: formatNaira(spending.electricity.totalKobo),
      elecCount: String(spending.electricity.count),
      airtime: formatNaira(spending.airtime.totalKobo),
      airCount: String(spending.airtime.count),
      data: formatNaira(spending.data.totalKobo),
      dataCount: String(spending.data.count),
      education: formatNaira(spending.education.totalKobo),
      eduCount: String(spending.education.count),
      total: formatNaira(spending.grandTotalKobo),
    });
    await sendText(phone, body + formatRecommendation(lang, tip));
  }

  const { sendMainMenuToUser } = await import("../bot/menu.js");
  await sendMainMenuToUser(phone, user);
}
