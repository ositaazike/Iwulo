import { env } from "../../config/env.js";
import { mockFlightProvider } from "./mock.js";
import type { FlightBookingResult, FlightOffer, FlightProvider, FlightSearchParams } from "./types.js";

/**
 * Wakanow B2B — requires partner API credentials from partnerships@wakanow.com
 * or https://content.wakanow.com/integrations
 */
export const wakanowFlightProvider: FlightProvider = {
  id: "wakanow",

  isConfigured(): boolean {
    return !!(env.WAKANOW_API_KEY && env.WAKANOW_API_BASE_URL);
  },

  async search(params: FlightSearchParams): Promise<FlightOffer[]> {
    if (!this.isConfigured()) {
      throw new Error("Wakanow API not configured — set WAKANOW_API_KEY and WAKANOW_API_BASE_URL");
    }

    const base = env.WAKANOW_API_BASE_URL!.replace(/\/$/, "");
    const url = new URL(`${base}/flights/search`);
    url.searchParams.set("origin", params.origin);
    url.searchParams.set("destination", params.destination);
    url.searchParams.set("departureDate", params.departureDate);
    url.searchParams.set("passengers", String(params.passengers));

    const res = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${env.WAKANOW_API_KEY}`,
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Wakanow search failed (${res.status}): ${body.slice(0, 200)}`);
    }

    const data = (await res.json()) as { offers?: FlightOffer[] };
    if (!Array.isArray(data.offers) || data.offers.length === 0) {
      throw new Error("Wakanow returned no offers for this route");
    }
    return data.offers.map((o) => ({ ...o, provider: "wakanow" as const }));
  },

  async book(offer: FlightOffer, passengerName: string): Promise<FlightBookingResult> {
    if (!this.isConfigured()) {
      throw new Error("Wakanow API not configured");
    }

    const base = env.WAKANOW_API_BASE_URL!.replace(/\/$/, "");
    const res = await fetch(`${base}/flights/book`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.WAKANOW_API_KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ offerId: offer.id, passengerName }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Wakanow book failed (${res.status}): ${body.slice(0, 200)}`);
    }

    const data = (await res.json()) as FlightBookingResult;
    return { ...data, offer, passengerName };
  },
};

/** Fallback to mock when Wakanow creds missing (dev only). */
export async function searchWakanowOrMock(params: FlightSearchParams): Promise<FlightOffer[]> {
  if (wakanowFlightProvider.isConfigured()) {
    return wakanowFlightProvider.search(params);
  }
  const offers = await mockFlightProvider.search(params);
  return offers.map((o) => ({ ...o, provider: "wakanow" as const }));
}
