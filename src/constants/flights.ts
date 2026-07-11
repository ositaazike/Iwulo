/** Nigerian domestic airport IATA codes for iwulo flight MVP. */
export interface DomesticAirport {
  code: string;
  city: string;
  label: string;
}

export const DOMESTIC_AIRPORTS: DomesticAirport[] = [
  { code: "LOS", city: "Lagos", label: "Lagos (LOS)" },
  { code: "ABV", city: "Abuja", label: "Abuja (ABV)" },
  { code: "PHC", city: "Port Harcourt", label: "Port Harcourt (PHC)" },
  { code: "KAN", city: "Kano", label: "Kano (KAN)" },
  { code: "ENU", city: "Enugu", label: "Enugu (ENU)" },
  { code: "QRW", city: "Warri", label: "Warri (QRW)" },
  { code: "IBA", city: "Ibadan", label: "Ibadan (IBA)" },
  { code: "BNI", city: "Benin", label: "Benin (BNI)" },
];

export interface DomesticRoute {
  id: string;
  origin: string;
  destination: string;
  label: string;
  /** Typical flight duration for mock display. */
  duration: string;
}

/** High-volume domestic routes — expand as partner inventory confirms. */
export const DOMESTIC_ROUTES: DomesticRoute[] = [
  { id: "los-abv", origin: "LOS", destination: "ABV", label: "Lagos → Abuja", duration: "1h 15m" },
  { id: "los-phc", origin: "LOS", destination: "PHC", label: "Lagos → Port Harcourt", duration: "1h 10m" },
  { id: "los-kan", origin: "LOS", destination: "KAN", label: "Lagos → Kano", duration: "1h 30m" },
  { id: "los-enu", origin: "LOS", destination: "ENU", label: "Lagos → Enugu", duration: "1h 05m" },
  { id: "abv-los", origin: "ABV", destination: "LOS", label: "Abuja → Lagos", duration: "1h 15m" },
  { id: "abv-phc", origin: "ABV", destination: "PHC", label: "Abuja → Port Harcourt", duration: "1h 20m" },
  { id: "phc-los", origin: "PHC", destination: "LOS", label: "Port Harcourt → Lagos", duration: "1h 10m" },
  { id: "kan-los", origin: "KAN", destination: "LOS", label: "Kano → Lagos", duration: "1h 30m" },
];

export const DOMESTIC_CARRIERS = [
  "Air Peace",
  "Ibom Air",
  "United Nigeria",
  "Arik Air",
  "Max Air",
] as const;

export function getAirportByCode(code: string): DomesticAirport | undefined {
  return DOMESTIC_AIRPORTS.find((a) => a.code === code.toUpperCase());
}

export function getRouteById(id: string): DomesticRoute | undefined {
  return DOMESTIC_ROUTES.find((r) => r.id === id);
}

export function formatRouteLabel(origin: string, destination: string): string {
  const o = getAirportByCode(origin);
  const d = getAirportByCode(destination);
  return `${o?.city ?? origin} → ${d?.city ?? destination}`;
}
