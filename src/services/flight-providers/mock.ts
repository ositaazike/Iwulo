import { getRouteById } from "../../constants/flights.js";
import type { FlightBookingResult, FlightOffer, FlightProvider, FlightSearchParams } from "./types.js";

const MOCK_CARRIER_SLOTS = [
  { airline: "Air Peace", flightNumber: "P47120", dep: "07:30", arr: "08:45", price: 85_000_00 },
  { airline: "Ibom Air", flightNumber: "QI2301", dep: "11:00", arr: "12:10", price: 92_000_00 },
  { airline: "United Nigeria", flightNumber: "UN504", dep: "16:45", arr: "18:00", price: 78_500_00 },
] as const;

function routeDuration(origin: string, destination: string): string {
  const route = getRouteById(`${origin.toLowerCase()}-${destination.toLowerCase()}`);
  return route?.duration ?? "1h 15m";
}

export const mockFlightProvider: FlightProvider = {
  id: "mock",

  isConfigured(): boolean {
    return true;
  },

  async search(params: FlightSearchParams): Promise<FlightOffer[]> {
    const duration = routeDuration(params.origin, params.destination);
    return MOCK_CARRIER_SLOTS.map((slot, i) => ({
      id: `mock_${params.origin}_${params.destination}_${params.departureDate}_${i}`,
      provider: "mock" as const,
      airline: slot.airline,
      flightNumber: slot.flightNumber,
      origin: params.origin,
      destination: params.destination,
      departureDate: params.departureDate,
      departureTime: slot.dep,
      arrivalTime: slot.arr,
      duration,
      cabin: "Economy",
      priceKobo: slot.price,
      currency: "NGN" as const,
    }));
  },

  async book(offer: FlightOffer, passengerName: string): Promise<FlightBookingResult> {
    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    return {
      pnr: `IW${suffix}`,
      ticketRef: `TKT-${offer.flightNumber}-${suffix}`,
      offer,
      passengerName,
    };
  },
};
