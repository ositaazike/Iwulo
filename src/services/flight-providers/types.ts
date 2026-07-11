export type FlightProviderId = "mock" | "wakanow" | "travelstart";

export interface FlightSearchParams {
  origin: string;
  destination: string;
  departureDate: string;
  passengers: number;
}

export interface FlightOffer {
  id: string;
  provider: FlightProviderId;
  airline: string;
  flightNumber: string;
  origin: string;
  destination: string;
  departureDate: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  cabin: string;
  priceKobo: number;
  currency: "NGN";
}

export interface FlightBookingResult {
  pnr: string;
  ticketRef: string;
  offer: FlightOffer;
  passengerName: string;
}

export interface FlightProvider {
  id: FlightProviderId;
  isConfigured(): boolean;
  search(params: FlightSearchParams): Promise<FlightOffer[]>;
  book(offer: FlightOffer, passengerName: string): Promise<FlightBookingResult>;
}
