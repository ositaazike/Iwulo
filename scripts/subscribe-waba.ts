/**
 * Subscribe the WhatsApp Business Account to this app (required for inbound webhooks).
 * WABA ID is read from token scopes — not from the phone number object.
 */
import "dotenv/config";

const token = process.env.WHATSAPP_TOKEN!;
const appId = process.env.WHATSAPP_APP_ID!;
const appSecret = process.env.WHATSAPP_APP_SECRET!;
const appToken = `${appId}|${appSecret}`;

const debugRes = await fetch(
  `https://graph.facebook.com/v25.0/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(appToken)}`
);
const debug = (await debugRes.json()) as {
  data?: { granular_scopes?: Array<{ scope: string; target_ids?: string[] }> };
};

const wabaIds = new Set<string>();
for (const g of debug.data?.granular_scopes ?? []) {
  if (g.scope.includes("whatsapp") && g.target_ids) {
    for (const id of g.target_ids) wabaIds.add(id);
  }
}

if (wabaIds.size === 0) {
  console.error("No WABA ID found in token scopes. Regenerate token from Meta → WhatsApp → API Setup.");
  process.exit(1);
}

for (const wabaId of wabaIds) {
  console.log("WABA:", wabaId);

  const before = await fetch(`https://graph.facebook.com/v25.0/${wabaId}/subscribed_apps`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log("Before:", await before.text());

  const sub = await fetch(`https://graph.facebook.com/v25.0/${wabaId}/subscribed_apps`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log("Subscribe:", sub.status, await sub.text());

  const after = await fetch(`https://graph.facebook.com/v25.0/${wabaId}/subscribed_apps`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log("After:", await after.text());
}

console.log("\nDone. Send 'hi' to +1 555-659-7364 or reply in the GetPower chat.");
