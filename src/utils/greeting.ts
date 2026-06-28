const NAME_PREFIXES = new Set(["dr", "mr", "mrs", "ms", "miss", "chief", "eng", "prof", "sir", "bar"]);

/** First usable given name from WhatsApp profile display name. */
export function firstNameFromProfile(profileName?: string | null): string | null {
  if (!profileName?.trim()) return null;

  const parts = profileName.trim().split(/\s+/);
  for (const part of parts) {
    const normalized = part.toLowerCase().replace(/\./g, "");
    if (normalized && !NAME_PREFIXES.has(normalized)) {
      return part.charAt(0).toUpperCase() + part.slice(1);
    }
  }

  return parts[0] ?? null;
}
