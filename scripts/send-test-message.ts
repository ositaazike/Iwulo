/**
 * Send a test WhatsApp message to verify outbound API works.
 * Usage: npm run send:whatsapp -- 2348012345678
 */
import "dotenv/config";

const to = process.argv[2] ?? process.env.ADMIN_PHONE;
if (!to) {
  console.error("Usage: npm run send:whatsapp -- YOUR_PHONE_NUMBER");
  console.error("Example: npm run send:whatsapp -- 2348012345678");
  process.exit(1);
}

const token = process.env.WHATSAPP_TOKEN;
const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
if (!token || !phoneId) {
  console.error("WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID required in .env");
  process.exit(1);
}

const url = `https://graph.facebook.com/v25.0/${phoneId}/messages`;

const res = await fetch(url, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    messaging_product: "whatsapp",
    to: to.replace(/\D/g, ""),
    type: "text",
    text: {
      body: "GetPower test ✅ — if you see this, outbound WhatsApp is working! Reply *hi* to test the bot.",
    },
  }),
});

const data = await res.text();
if (res.ok) {
  console.log("✓ Message sent to", to);
  console.log(data);
} else {
  console.error("✗ Send failed:", res.status, data);
  if (data.includes("131030")) {
    console.error("\n→ Your number is not in the Meta test recipient list.");
    console.error("  Add it in Meta → WhatsApp → API Setup → send test messages → Manage phone number list");
  }
  process.exit(1);
}
