import "dotenv/config";

const appId = process.env.WHATSAPP_APP_ID!;
const appSecret = process.env.WHATSAPP_APP_SECRET!;
const appToken = `${appId}|${appSecret}`;
const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
const to = process.env.ADMIN_PHONE ?? "2348062840136";
const ngrok = "https://treble-unroll-fragility.ngrok-free.dev";

console.log("=== Inbound Fix Test ===\n");

const subsRes = await fetch(
  `https://graph.facebook.com/v25.0/${appId}/subscriptions?access_token=${appToken}`
);
console.log("1. App subscriptions:", await subsRes.text());

const payload = {
  object: "whatsapp_business_account",
  entry: [
    {
      id: "WABA",
      changes: [
        {
          field: "messages",
          value: {
            messaging_product: "whatsapp",
            metadata: {
              display_phone_number: "15556597364",
              phone_number_id: phoneId,
            },
            contacts: [{ profile: { name: "User" }, wa_id: to }],
            messages: [
              {
                from: to,
                id: `wamid.fix.${Date.now()}`,
                timestamp: String(Math.floor(Date.now() / 1000)),
                type: "text",
                text: { body: "hi" },
              },
            ],
          },
        },
      ],
    },
  ],
};

console.log("\n2. POST to localhost...");
const local = await fetch("http://localhost:3000/webhooks/whatsapp", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload),
});
console.log("   Status:", local.status, await local.text());

console.log("\n3. POST via ngrok...");
const remote = await fetch(`${ngrok}/webhooks/whatsapp`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload),
});
console.log("   Status:", remote.status, await remote.text());

console.log("\nIf you received GetPower menu on WhatsApp, the BOT WORKS.");
console.log("If not, check server terminal for errors.");
console.log("\nMeta is NOT sending POSTs when you type hi — fix in Meta UI:");
console.log("- WhatsApp → Configuration → callback URL must match ngrok");
console.log("- WhatsApp → API Setup → add", to, "as test recipient");
console.log("- Message +1 555-659-7364 (not your own number)\n");
