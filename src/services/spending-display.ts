import type { User } from "@prisma/client";
import { getMonthlySpending } from "./spending.js";
import { getSpendingRecommendation } from "./insights.js";
import { sendText } from "./whatsapp.js";
import { formatNaira } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { spendingCategoryRow } from "../bot/card-ui.js";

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

function pctOfTotal(partKobo: number, totalKobo: number): number {
  if (totalKobo <= 0) return 0;
  return Math.round((partKobo / totalKobo) * 100);
}

export async function sendSpendingSummaryToUser(phone: string, user: User) {
  const lang = getUserLanguage(user);
  const spending = await getMonthlySpending(user.id);

  if (spending.totalCount === 0) {
    await sendText(phone, t(lang, "noSpendingThisMonth"));
  } else {
    const tip = await getSpendingRecommendation(user.id);
    const total = spending.grandTotalKobo;
    const rows = [
      spendingCategoryRow(
        "⚡",
        "Light",
        formatNaira(spending.electricity.totalKobo),
        spending.electricity.count,
        pctOfTotal(spending.electricity.totalKobo, total)
      ),
      spendingCategoryRow(
        "📱",
        "Airtime",
        formatNaira(spending.airtime.totalKobo),
        spending.airtime.count,
        pctOfTotal(spending.airtime.totalKobo, total)
      ),
      spendingCategoryRow(
        "📶",
        "Data",
        formatNaira(spending.data.totalKobo),
        spending.data.count,
        pctOfTotal(spending.data.totalKobo, total)
      ),
      spendingCategoryRow(
        "🎓",
        "Exams",
        formatNaira(spending.education.totalKobo),
        spending.education.count,
        pctOfTotal(spending.education.totalKobo, total)
      ),
    ]
      .filter((_, i) => {
        const counts = [
          spending.electricity.count,
          spending.airtime.count,
          spending.data.count,
          spending.education.count,
        ];
        return counts[i] > 0;
      })
      .join("\n\n");

    const body = t(lang, "spendingSummaryCard", {
      month: spending.monthLabel,
      rows,
      total: formatNaira(total),
    });
    await sendText(phone, body + formatRecommendation(lang, tip));
  }

  const { sendTrackHubMenu } = await import("../bot/menu.js");
  await sendTrackHubMenu(phone, user);
}
