import crypto from "node:crypto";

export function hmacSha512Hex(secret: string, payload: string): string {
  return crypto.createHmac("sha512", secret).update(payload, "utf8").digest("hex");
}

export function hmacSha256Hex(secret: string, payload: string): string {
  return crypto.createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

export function timingSafeEqualHex(left: string | undefined, right: string | undefined): boolean {
  if (!left || !right) return false;
  const a = Buffer.from(left.trim().toLowerCase(), "hex");
  const b = Buffer.from(right.trim().toLowerCase(), "hex");
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function safeProviderErrorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message
    .replace(/[A-Za-z0-9_\-]{24,}/g, "[redacted]")
    .replace(/\s+/g, " ")
    .slice(0, 120);
}
