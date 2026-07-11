import {
  PAYOUT_DESTINATION_BANK,
  PAYOUT_DESTINATION_SPEND,
  type PayoutDestination,
} from "../constants/payout-destination.js";
import { sendList } from "../services/whatsapp.js";
import { t, type Language } from "../i18n/index.js";
import { stepHeader } from "./progress-ui.js";

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

export async function sendPayoutDestinationList(
  phone: string,
  lang: Language,
  params: {
    intro: string;
    includeSpendBalance: boolean;
  }
) {
  const rows = [
    {
      id: PAYOUT_DESTINATION_BANK,
      title: clip(t(lang, "payoutBankCash"), 24),
      description: clip(t(lang, "payoutBankCashDesc"), 72),
    },
  ];

  if (params.includeSpendBalance) {
    rows.push({
      id: PAYOUT_DESTINATION_SPEND,
      title: clip(t(lang, "payoutSpendBalance"), 24),
      description: clip(t(lang, "payoutSpendBalanceDesc"), 72),
    });
  }

  await sendList(phone, params.intro, t(lang, "payoutChooseDestination"), [
    { title: t(lang, "payoutChooseDestination"), rows },
  ]);
}

export function payoutDestinationLabel(lang: Language, destination: PayoutDestination): string {
  return destination === "bank"
    ? t(lang, "payoutBankCash")
    : t(lang, "payoutSpendBalance");
}
