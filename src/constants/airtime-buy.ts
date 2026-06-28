import { env } from "../config/env.js";
import { TELECOM_NETWORKS } from "./telcos.js";

export type PayoutMethod = "wallet" | "bank";

export interface BuyableTelco {
  id: string;
  name: string;
  collectionPhone: string;
  rateBps: number;
}

export function isAirtimeBuyEnabled(): boolean {
  return env.AIRTIME_BUY_ENABLED === true;
}

export function isAdminPhone(phone: string): boolean {
  if (!env.ADMIN_PHONE) return false;
  return normalizePhone(phone) === normalizePhone(env.ADMIN_PHONE);
}

export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function listBuyableTelcos(): BuyableTelco[] {
  const telcos: BuyableTelco[] = [];
  if (env.AIRTIME_BUY_MTN_PHONE?.trim()) {
    const mtn = TELECOM_NETWORKS.find((t) => t.id === "mtn");
    if (mtn) {
      telcos.push({
        id: "mtn",
        name: mtn.name,
        collectionPhone: normalizePhone(env.AIRTIME_BUY_MTN_PHONE),
        rateBps: env.AIRTIME_BUY_MTN_RATE_BPS,
      });
    }
  }
  return telcos;
}

export function getBuyableTelco(telcoId: string): BuyableTelco | undefined {
  return listBuyableTelcos().find((t) => t.id === telcoId);
}

export function payoutKoboForFaceValue(faceValueKobo: number, rateBps: number): number {
  return Math.round((faceValueKobo * rateBps) / 10_000);
}

export function buyRateLabel(rateBps: number): string {
  const pct = rateBps / 100;
  return pct % 1 === 0 ? `${pct}%` : `${pct.toFixed(1)}%`;
}

/** USSD hint for seller to Share/Sell airtime TO the collection number. */
export function shareToCollectionHint(
  telcoId: string,
  collectionPhone: string,
  amountNaira: number
): string {
  const amt = Math.round(amountNaira);
  const rec = collectionPhone.startsWith("234")
    ? `0${collectionPhone.slice(3)}`
    : collectionPhone;
  switch (telcoId) {
    case "mtn":
      return `MTN Share & Sell: *321*${rec}*${amt}*YOUR_PIN#`;
    case "glo":
      return `Glo: *131*${rec}*${amt}*YOUR_PIN#`;
    case "airtel":
      return `Airtel: *432*${rec}*${amt}# (follow prompts)`;
    case "9mobile":
      return `9mobile: *223*${rec}*${amt}*YOUR_PIN#`;
    default:
      return `Share ₦${amt} airtime to ${rec} using your network's share menu.`;
  }
}

export function minSellKobo(): number {
  return env.AIRTIME_BUY_MIN_KOBO;
}

export function maxSellKobo(): number {
  return env.AIRTIME_BUY_MAX_KOBO;
}

export function dailySellMaxKobo(): number {
  return env.AIRTIME_BUY_DAILY_MAX_KOBO;
}
