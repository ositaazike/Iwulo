export interface GiftCardBrand {
  id: string;
  name: string;
  /** Provider product/service id when Reloadly is integrated */
  serviceId: string;
  description: string;
}

/** Curated brands for Reloadly / gift-card API (not VTpass). */
export const GIFT_CARD_BRANDS: GiftCardBrand[] = [
  {
    id: "itunes",
    name: "Apple / iTunes",
    serviceId: "itunes",
    description: "App Store, Apple Music & more",
  },
  {
    id: "google-play",
    name: "Google Play",
    serviceId: "google-play",
    description: "Apps, games, movies & books",
  },
  {
    id: "amazon",
    name: "Amazon",
    serviceId: "amazon",
    description: "Amazon.com shopping credit",
  },
  {
    id: "steam",
    name: "Steam",
    serviceId: "steam",
    description: "PC games on Steam",
  },
  {
    id: "netflix",
    name: "Netflix",
    serviceId: "netflix",
    description: "Streaming subscription credit",
  },
  {
    id: "spotify",
    name: "Spotify",
    serviceId: "spotify",
    description: "Music streaming credit",
  },
  {
    id: "xbox",
    name: "Xbox",
    serviceId: "xbox",
    description: "Xbox games & Game Pass",
  },
  {
    id: "playstation",
    name: "PlayStation",
    serviceId: "playstation",
    description: "PS Store games & content",
  },
];

export function getGiftCardBrandById(id: string): GiftCardBrand | undefined {
  return GIFT_CARD_BRANDS.find((b) => b.id === id);
}
