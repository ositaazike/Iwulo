import type { InboundMessage } from "../services/whatsapp.js";
import {
  geocodeAddress,
  googleMapsPinLink,
  googleMapsSearchLink,
} from "../services/geocode.js";

export interface SharedLocation {
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
}

export interface ShipLocationResult {
  label: string;
  lat?: number;
  lng?: number;
  mapsLink: string;
  /** True when we have exact coordinates (shared pin or geocoded). */
  pinned: boolean;
}

export function locationFromMessage(msg: InboundMessage): SharedLocation | null {
  if (msg.latitude == null || msg.longitude == null) return null;
  return {
    latitude: msg.latitude,
    longitude: msg.longitude,
    name: msg.locationName,
    address: msg.locationAddress,
  };
}

/** Human-readable label for quotes, receipts, and partner APIs. */
export function formatSharedLocation(loc: SharedLocation): string {
  const label = [loc.name, loc.address].filter(Boolean).join(" — ");
  if (label) return label;
  return `📍 ${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`;
}

export function mapsLinkFromCoords(latitude: number, longitude: number): string {
  return googleMapsPinLink(latitude, longitude);
}

/**
 * Resolve pickup/dropoff from a WhatsApp location pin or typed address.
 * Typed addresses are geocoded so we can pin on Google Maps.
 */
export async function resolveShipLocationInput(
  msg: InboundMessage,
  textInput: string
): Promise<ShipLocationResult | null> {
  const loc = locationFromMessage(msg);
  if (loc) {
    return {
      label: formatSharedLocation(loc),
      lat: loc.latitude,
      lng: loc.longitude,
      mapsLink: mapsLinkFromCoords(loc.latitude, loc.longitude),
      pinned: true,
    };
  }

  const text = textInput.trim();
  if (text.length < 8) return null;

  const geocoded = await geocodeAddress(text);
  if (geocoded) {
    return {
      label: geocoded.label,
      lat: geocoded.latitude,
      lng: geocoded.longitude,
      mapsLink: mapsLinkFromCoords(geocoded.latitude, geocoded.longitude),
      pinned: true,
    };
  }

  return {
    label: text,
    mapsLink: googleMapsSearchLink(text),
    pinned: false,
  };
}
