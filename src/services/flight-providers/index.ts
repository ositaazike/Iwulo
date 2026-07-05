import { env, type FlightProviderSetting } from "../../config/env.js";
import { mockFlightProvider } from "./mock.js";
import { travelstartFlightProvider } from "./travelstart.js";
import { wakanowFlightProvider } from "./wakanow.js";
import type {
  FlightBookingResult,
  FlightOffer,
  FlightProvider,
  FlightProviderId,
  FlightSearchParams,
} from "./types.js";

export type { FlightBookingResult, FlightOffer, FlightProviderId, FlightSearchParams };

const PROVIDERS: Record<FlightProviderId, FlightProvider> = {
  mock: mockFlightProvider,
  wakanow: wakanowFlightProvider,
  travelstart: travelstartFlightProvider,
};

export function listFlightProviders(): FlightProviderId[] {
  return Object.keys(PROVIDERS) as FlightProviderId[];
}

export function getConfiguredProviders(): FlightProviderId[] {
  return listFlightProviders().filter((id) => PROVIDERS[id]!.isConfigured());
}

export function resolveFlightProvider(): FlightProvider {
  const setting = env.FLIGHT_PROVIDER;

  if (setting === "mock") return mockFlightProvider;
  if (setting === "wakanow") {
    if (wakanowFlightProvider.isConfigured()) return wakanowFlightProvider;
    console.warn("FLIGHT_PROVIDER=wakanow but credentials missing — using mock");
    return mockFlightProvider;
  }
  if (setting === "travelstart") {
    if (travelstartFlightProvider.isConfigured()) return travelstartFlightProvider;
    console.warn("FLIGHT_PROVIDER=travelstart but credentials missing — using mock");
    return mockFlightProvider;
  }

  // auto: prefer wakanow → travelstart → mock
  if (wakanowFlightProvider.isConfigured()) return wakanowFlightProvider;
  if (travelstartFlightProvider.isConfigured()) return travelstartFlightProvider;
  return mockFlightProvider;
}

export async function searchFlights(params: FlightSearchParams): Promise<FlightOffer[]> {
  const provider = resolveFlightProvider();
  const offers = await provider.search(params);
  return offers.sort((a, b) => a.priceKobo - b.priceKobo);
}

export async function bookFlight(
  offer: FlightOffer,
  passengerName: string
): Promise<FlightBookingResult> {
  const provider = PROVIDERS[offer.provider] ?? resolveFlightProvider();
  return provider.book(offer, passengerName);
}

export function partnerOnboardStatus(): Record<
  FlightProviderId,
  { configured: boolean; notes: string }
> {
  return {
    mock: { configured: true, notes: "Always available for dev/testing" },
    wakanow: {
      configured: wakanowFlightProvider.isConfigured(),
      notes: "Apply: https://content.wakanow.com/integrations or partnerships@wakanow.com",
    },
    travelstart: {
      configured: travelstartFlightProvider.isConfigured(),
      notes: "API docs: https://docs.travelstart.com — Nigeria market username required",
    },
  };
}
