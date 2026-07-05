import { env } from "../../config/env.js";
import { mockFlightProvider } from "./mock.js";
import type { FlightBookingResult, FlightOffer, FlightProvider, FlightSearchParams } from "./types.js";

/**
 * Travelstart Flight API uses SOAP/WSDL (docs.travelstart.com).
 * Full SOAP client is deferred; this module validates credentials and documents the integration path.
 * When TRAVELSTART_API_USER is set, a future SOAP adapter can replace the mock fallback.
 */
export const travelstartFlightProvider: FlightProvider = {
  id: "travelstart",

  isConfigured(): boolean {
    return !!(env.TRAVELSTART_API_USER && env.TRAVELSTART_API_PASSWORD);
  },

  async search(params: FlightSearchParams): Promise<FlightOffer[]> {
    if (!this.isConfigured()) {
      throw new Error(
        "Travelstart API not configured — set TRAVELSTART_API_USER and TRAVELSTART_API_PASSWORD (Nigeria market)"
      );
    }

    // SOAP integration placeholder: partner docs at https://docs.travelstart.com/api/
    // WSDL: https://testapi.travelstart.com/ts-ext-services/flight-service?wsdl
    // Beta: https://betaapi.travelstart.com/ts-ext-services/flight-service
    throw new Error(
      "Travelstart SOAP adapter not yet implemented — use FLIGHT_PROVIDER=mock or wakanow until SOAP client is wired"
    );
  },

  async book(offer: FlightOffer, passengerName: string): Promise<FlightBookingResult> {
    if (!this.isConfigured()) {
      throw new Error("Travelstart API not configured");
    }
    throw new Error("Travelstart SOAP book adapter not yet implemented");
  },
};

export async function searchTravelstartOrMock(params: FlightSearchParams): Promise<FlightOffer[]> {
  if (travelstartFlightProvider.isConfigured()) {
    try {
      return await travelstartFlightProvider.search(params);
    } catch (err) {
      console.warn("Travelstart search failed, falling back to mock:", err);
    }
  }
  const offers = await mockFlightProvider.search(params);
  return offers.map((o) => ({ ...o, provider: "travelstart" as const }));
}
