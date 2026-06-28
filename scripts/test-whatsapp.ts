import "dotenv/config";

async function testWhatsApp() {
  const token = process.env.WHATSAPP_TOKEN?.trim();
  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();

  console.log("\nGetPower WhatsApp Credential Test\n" + "=".repeat(40));

  if (!token || token.includes("placeholder")) {
    console.log("✗ WHATSAPP_TOKEN not set — paste from Meta API Setup");
    process.exit(1);
  }
  if (!phoneId || phoneId.includes("placeholder")) {
    console.log("✗ WHATSAPP_PHONE_NUMBER_ID not set");
    process.exit(1);
  }
  if (!verifyToken) {
    console.log("✗ WHATSAPP_VERIFY_TOKEN not set");
    process.exit(1);
  }

  console.log("✓ All three env vars present\n");

  // Test Meta API
  const res = await fetch(`https://graph.facebook.com/v25.0/${phoneId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const err = await res.text();
    console.log("✗ Meta API rejected credentials:", res.status);
    console.log(err.slice(0, 300));
    console.log("\n→ Token may be expired (24h limit) or phone ID is wrong");
    process.exit(1);
  }

  const data = (await res.json()) as { display_phone_number?: string; verified_name?: string };
  console.log("✓ Meta API accepted token + phone ID");
  if (data.display_phone_number) console.log(`  Phone: ${data.display_phone_number}`);
  if (data.verified_name) console.log(`  Business name: ${data.verified_name}`);

  // Test local webhook verify endpoint
  const port = process.env.PORT ?? "3000";
  const challenge = "test_challenge_12345";
  const verifyUrl = `http://localhost:${port}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(verifyToken)}&hub.challenge=${challenge}`;

  try {
    const local = await fetch(verifyUrl);
    const body = await local.text();
    if (local.ok && body === challenge) {
      console.log("✓ Local webhook verification endpoint works");
    } else {
      console.log("✗ Local webhook returned", local.status, body);
      console.log("→ Start the server: npm run dev");
    }
  } catch {
    console.log("⚠ Server not running — start with: npm run dev");
    console.log("  (Meta API credentials are OK; webhook test skipped)");
  }

  console.log("\nNext: ngrok http 3000 → set webhook in Meta Configuration");
  console.log("See WHATSAPP-SETUP.md for full steps.\n");
}

testWhatsApp().catch((err) => {
  console.error(err);
  process.exit(1);
});
