/**
 * Full inbound webhook diagnostic — finds WABA, checks subscriptions, watches for Meta POSTs.
 */
import "dotenv/config";

const token = process.env.WHATSAPP_TOKEN!;
const appId = process.env.WHATSAPP_APP_ID!;
const appSecret = process.env.WHATSAPP_APP_SECRET!;
const appToken = `${appId}|${appSecret}`;
const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN!;
const to = process.env.ADMIN_PHONE ?? "2348062840136";
const ngrok = process.env.WEBHOOK_CALLBACK_URL?.replace(/\/webhooks\/whatsapp$/, "") ??
  "https://treble-unroll-fragility.ngrok-free.dev";

console.log("=== GetPower Inbound Diagnostic ===\n");

// 1. Token + granular scopes (WABA IDs live here)
const debugRes = await fetch(
  `https://graph.facebook.com/v25.0/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(appToken)}`
);
const debug = (await debugRes.json()) as {
  data?: {
    is_valid?: boolean;
    expires_at?: number;
    granular_scopes?: Array<{ scope: string; target_ids?: string[] }>;
  };
};
console.log("1. Token valid:", debug.data?.is_valid);
if (debug.data?.expires_at) {
  const exp = new Date(debug.data.expires_at * 1000);
  console.log("   Expires:", exp.toLocaleString(), exp < new Date() ? "(EXPIRED!)" : "");
}
const wabaIds = new Set<string>();
for (const g of debug.data?.granular_scopes ?? []) {
  if (g.scope.includes("whatsapp") && g.target_ids) {
    for (const id of g.target_ids) wabaIds.add(id);
  }
}
console.log("   WABA IDs from token scopes:", [...wabaIds].join(", ") || "(none)");

// 2. Phone webhook config
const phoneRes = await fetch(
  `https://graph.facebook.com/v25.0/${phoneId}?fields=display_phone_number,verified_name,webhook_configuration,status,account_mode`,
  { headers: { Authorization: `Bearer ${token}` } }
);
console.log("\n2. Phone:", JSON.stringify(await phoneRes.json(), null, 2));

// 3. App subscriptions
const subsRes = await fetch(
  `https://graph.facebook.com/v25.0/${appId}/subscriptions?access_token=${appToken}`
);
console.log("\n3. App subscriptions:", await subsRes.text());

// 4. WABA subscribed_apps — subscribe if missing
for (const wabaId of wabaIds) {
  const listRes = await fetch(`https://graph.facebook.com/v25.0/${wabaId}/subscribed_apps`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const listText = await listRes.text();
  console.log(`\n4. WABA ${wabaId} subscribed_apps:`, listText);

  if (!listText.includes(appId)) {
    console.log(`   → Subscribing app ${appId} to WABA ${wabaId}...`);
    const subRes = await fetch(`https://graph.facebook.com/v25.0/${wabaId}/subscribed_apps`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    console.log("   Result:", await subRes.text());
  }
}

// 5. Re-register app webhook (idempotent)
const params = new URLSearchParams({
  object: "whatsapp_business_account",
  callback_url: `${ngrok}/webhooks/whatsapp`,
  verify_token: verifyToken,
  fields: "messages",
  include_values: "true",
  access_token: appToken,
});
const regRes = await fetch(`https://graph.facebook.com/v25.0/${appId}/subscriptions`, {
  method: "POST",
  body: params,
});
console.log("\n5. Re-register webhook:", regRes.status, await regRes.text());

// 6. Send ping — user must reply IN THIS CHAT within 60s
console.log("\n6. Sending ping to", to, "— reply *hi* in that WhatsApp chat NOW...");
const sendRes = await fetch(`https://graph.facebook.com/v25.0/${phoneId}/messages`, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({
    messaging_product: "whatsapp",
    to,
    type: "text",
    text: {
      body: "GetPower test — reply *hi* in THIS chat right now (within 60 seconds). Do NOT start a new chat.",
    },
  }),
});
console.log("   Send:", sendRes.status, (await sendRes.text()).slice(0, 150));

// 7. Watch ngrok for Meta POST for 45 seconds
console.log("\n7. Watching ngrok for Meta POST (45s)...");
const start = Date.now();
let metaPost = false;
while (Date.now() - start < 45000) {
  await new Promise((r) => setTimeout(r, 3000));
  try {
    const ngRes = await fetch("http://127.0.0.1:4040/api/requests/http?limit=5");
    const ngData = (await ngRes.json()) as {
      requests?: Array<{
        start: string;
        request: { method: string; headers: Record<string, string[]>; uri: string };
      }>;
    };
    for (const req of ngData.requests ?? []) {
      const ua = req.request.headers["User-Agent"]?.[0] ?? "";
      const isMeta = ua.includes("facebook") || ua.includes("Facebot");
      const isPost = req.request.method === "POST";
      const isWebhook = req.request.uri.startsWith("/webhooks/whatsapp");
      const reqTime = new Date(req.start).getTime();
      if (isMeta && isPost && isWebhook && reqTime > start - 5000) {
        metaPost = true;
        console.log("   ✓ Meta POST detected!", req.start, ua);
      }
    }
  } catch {
    // ngrok API unavailable
  }
  process.stdout.write(".");
}

console.log(metaPost ? "\n\n✓ Meta delivered inbound webhook!" : "\n\n✗ No Meta POST received in 45s.");

console.log("\n=== If still failing ===");
console.log("A. Reply in the chat where you received the ping (not a new chat)");
console.log("B. Meta → WhatsApp → API Setup → confirm", to, "is in 'To' field / test recipients");
console.log("C. Meta → WhatsApp → Configuration → Webhook → click 'Test' on messages field");
console.log("D. Open: https://wa.me/15556597364?text=hi");
console.log("E. Callback URL must be:", `${ngrok}/webhooks/whatsapp`);
