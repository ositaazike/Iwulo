/**
 * Diagnose Meta WhatsApp webhook + send test message.
 */
import "dotenv/config";

const token = process.env.WHATSAPP_TOKEN!;
const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN!;
const to = process.env.ADMIN_PHONE ?? "2348062840136";
const ngrokUrl = process.argv[2] ?? "https://treble-unroll-fragility.ngrok-free.dev";

console.log("\n=== GetPower WhatsApp Diagnostics ===\n");

// 1. Debug token → app id
const debugRes = await fetch(
  `https://graph.facebook.com/v25.0/debug_token?input_token=${token}&access_token=${token}`
);
const debug = (await debugRes.json()) as {
  data?: { app_id?: string; is_valid?: boolean; expires_at?: number };
};
console.log("1. Token valid:", debug.data?.is_valid);
console.log("   App ID:", debug.data?.app_id ?? "unknown");
if (debug.data?.expires_at) {
  const exp = new Date(debug.data.expires_at * 1000);
  console.log("   Expires:", exp.toLocaleString(), exp < new Date() ? "(EXPIRED!)" : "");
}

const appId = debug.data?.app_id;

// 2. Phone number info
const phoneRes = await fetch(`https://graph.facebook.com/v25.0/${phoneId}?fields=display_phone_number,verified_name,quality_rating,account_mode`, {
  headers: { Authorization: `Bearer ${token}` },
});
console.log("\n2. Phone number:", await phoneRes.json());

// 3. App webhook subscriptions
if (appId) {
  const subRes = await fetch(
    `https://graph.facebook.com/v25.0/${appId}/subscriptions?access_token=${token}`
  );
  console.log("\n3. App subscriptions:", JSON.stringify(await subRes.json(), null, 2));
}

// 4. Test ngrok webhook POST externally
const testPayload = {
  object: "whatsapp_business_account",
  entry: [{
    id: "0",
    changes: [{
      value: {
        messaging_product: "whatsapp",
        metadata: { phone_number_id: phoneId },
        messages: [{
          from: to,
          id: `wamid.diag.${Date.now()}`,
          timestamp: String(Math.floor(Date.now() / 1000)),
          text: { body: "hi" },
          type: "text",
        }],
      },
      field: "messages",
    }],
  }],
};

console.log("\n4. Testing ngrok POST →", `${ngrokUrl}/webhooks/whatsapp`);
const ngrokPost = await fetch(`${ngrokUrl}/webhooks/whatsapp`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(testPayload),
});
console.log("   Status:", ngrokPost.status, await ngrokPost.text());

// 5. Test ngrok GET verify
const challenge = "diag123";
const verifyUrl = `${ngrokUrl}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(verifyToken)}&hub.challenge=${challenge}`;
const ngrokGet = await fetch(verifyUrl);
console.log("\n5. Testing ngrok GET verify:", ngrokGet.status, await ngrokGet.text());

// 6. Send outbound ping
console.log("\n6. Sending outbound test to", to);
const sendRes = await fetch(`https://graph.facebook.com/v25.0/${phoneId}/messages`, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({
    messaging_product: "whatsapp",
    to,
    type: "text",
    text: { body: "GetPower ping — please reply *hi* in THIS chat now." },
  }),
});
const sendBody = await sendRes.text();
console.log("   Status:", sendRes.status, sendBody.slice(0, 200));

console.log("\n=== Done ===");
console.log("If step 4 works but Meta still sends nothing, re-save webhook URL in Meta Configuration.");
console.log("Callback URL must be:", `${ngrokUrl}/webhooks/whatsapp`);
console.log("Verify token must be:", verifyToken, "\n");
