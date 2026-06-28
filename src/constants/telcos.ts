export interface TelecomNetwork {
  id: string;
  name: string;
  airtimeServiceId: string;
  dataServiceId: string;
}

export const TELECOM_NETWORKS: TelecomNetwork[] = [
  { id: "mtn", name: "MTN", airtimeServiceId: "mtn", dataServiceId: "mtn-data" },
  { id: "glo", name: "Glo", airtimeServiceId: "glo", dataServiceId: "glo-data" },
  { id: "airtel", name: "Airtel", airtimeServiceId: "airtel", dataServiceId: "airtel-data" },
  { id: "9mobile", name: "9mobile", airtimeServiceId: "etisalat", dataServiceId: "etisalat-data" },
];

export function getTelcoById(id: string): TelecomNetwork | undefined {
  return TELECOM_NETWORKS.find((t) => t.id === id);
}

export type ProductType = "electricity" | "airtime" | "data";

export function normalizeNgPhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("234") && digits.length === 13) return digits;
  if (digits.startsWith("0") && digits.length === 11) return `234${digits.slice(1)}`;
  if (digits.length === 10) return `234${digits}`;
  return null;
}
