export interface GeocodeResult {
  latitude: number;
  longitude: number;
  /** Best display label (formatted address or original query). */
  label: string;
  formattedAddress?: string;
}

function queryWithNigeriaBias(query: string): string {
  const trimmed = query.trim();
  if (/\bnigeria\b/i.test(trimmed)) return trimmed;
  return `${trimmed}, Nigeria`;
}

async function geocodeWithNominatim(query: string): Promise<GeocodeResult | null> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", queryWithNigeriaBias(query));
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  url.searchParams.set("countrycodes", "ng");

  const res = await fetch(url.toString(), {
    headers: { "User-Agent": "iwulo/1.0 (logistics; contact@iwulo.app)" },
  });

  if (!res.ok) return null;

  const data = (await res.json()) as Array<{
    lat: string;
    lon: string;
    display_name?: string;
  }>;

  const hit = data[0];
  if (!hit) return null;

  const latitude = parseFloat(hit.lat);
  const longitude = parseFloat(hit.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  return {
    latitude,
    longitude,
    label: hit.display_name ?? query.trim(),
    formattedAddress: hit.display_name,
  };
}

async function geocodeWithGoogle(
  query: string,
  apiKey: string
): Promise<GeocodeResult | null> {
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("address", queryWithNigeriaBias(query));
  url.searchParams.set("key", apiKey);
  url.searchParams.set("region", "ng");

  const res = await fetch(url.toString());
  if (!res.ok) return null;

  const data = (await res.json()) as {
    status: string;
    results?: Array<{
      formatted_address?: string;
      geometry?: { location?: { lat?: number; lng?: number } };
    }>;
  };

  if (data.status !== "OK" || !data.results?.[0]) return null;

  const result = data.results[0];
  const lat = result.geometry?.location?.lat;
  const lng = result.geometry?.location?.lng;
  if (lat == null || lng == null) return null;

  return {
    latitude: lat,
    longitude: lng,
    label: result.formatted_address ?? query.trim(),
    formattedAddress: result.formatted_address,
  };
}

/** Try to convert a typed address into coordinates (Nigeria-biased). */
export async function geocodeAddress(query: string): Promise<GeocodeResult | null> {
  const trimmed = query.trim();
  if (trimmed.length < 8) return null;

  const googleKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (googleKey) {
    try {
      const google = await geocodeWithGoogle(trimmed, googleKey);
      if (google) return google;
    } catch (err) {
      console.warn("Google geocode failed, falling back to Nominatim:", err);
    }
  }

  try {
    return await geocodeWithNominatim(trimmed);
  } catch (err) {
    console.warn("Nominatim geocode failed:", err);
    return null;
  }
}

export function googleMapsSearchLink(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryWithNigeriaBias(query))}`;
}

export function googleMapsPinLink(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}
