export type ParcelSizeId = "small" | "medium" | "large";

export interface ParcelSize {
  id: ParcelSizeId;
  label: string;
  description: string;
  maxKg: number;
  baseFeeKobo: number;
}

/** Mock rate card — replace with Shipbubble / Topship API quotes in production. */
export const PARCEL_SIZES: ParcelSize[] = [
  {
    id: "small",
    label: "Small envelope",
    description: "Documents, small items — up to 1 kg",
    maxKg: 1,
    baseFeeKobo: 1_500_00,
  },
  {
    id: "medium",
    label: "Medium box",
    description: "Shoes, gadgets — up to 5 kg",
    maxKg: 5,
    baseFeeKobo: 2_500_00,
  },
  {
    id: "large",
    label: "Large box",
    description: "Bulk items — up to 15 kg",
    maxKg: 15,
    baseFeeKobo: 4_000_00,
  },
];

export const MOCK_LOGISTICS_PARTNER = "Shipbubble (mock → GIGL/Kwik)";

export function getParcelSizeById(id: string): ParcelSize | undefined {
  return PARCEL_SIZES.find((s) => s.id === id);
}

/** Simple zone heuristic for mock quotes (Lagos intra vs inter-zone). */
export function zoneSurchargeKobo(pickup: string, dropoff: string): number {
  const p = pickup.toLowerCase();
  const d = dropoff.toLowerCase();
  const islands = ["lekki", "vi", "victoria island", "ikoyi", "ajah", "chevron"];
  const mainland = ["ikeja", "yaba", "surulere", "maryland", "gbagada", "oshodi"];

  const pIsland = islands.some((z) => p.includes(z));
  const dIsland = islands.some((z) => d.includes(z));
  const pMain = mainland.some((z) => p.includes(z));
  const dMain = mainland.some((z) => d.includes(z));

  if ((pIsland && dMain) || (pMain && dIsland)) return 300_00;
  if (p.includes("lagos") || d.includes("lagos")) return 0;
  return 500_00;
}

export function estimateEtaLabel(pickup: string, dropoff: string): string {
  const surcharge = zoneSurchargeKobo(pickup, dropoff);
  if (surcharge >= 500_00) return "2–4 days";
  if (surcharge >= 300_00) return "1–2 days";
  return "Same day – 1 day";
}
