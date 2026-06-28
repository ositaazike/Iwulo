/**
 * Register Meta app webhook subscription (requires App Secret).
 * Get App Secret: Meta Developer → Your App → App Settings → Basic → App Secret
 *
 * Usage: npm run subscribe:webhook
 */
import "dotenv/config";

const appId = process.env.WHATSAPP_APP_ID ?? "1926313831553118";
const appSecret = process.env.WHATSAPP_APP_SECRET;
const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN!;
const callbackUrl =
  process.env.WEBHOOK_CALLBACK_URL ??
  "https://treble-unroll-fragility.ngrok-free.dev/webhooks/whatsapp";

if (!appSecret) {
  console.error("WHATSAPP_APP_SECRET is required in .env");
  console.error("Get it from: Meta Developer → App Settings → Basic → App Secret");
  process.exit(1);
}

const appToken = `${appId}|${appSecret}`;

console.log("Registering webhook subscription...");
console.log("Callback URL:", callbackUrl);
console.log("App ID:", appId);

const params = new URLSearchParams({
  object: "whatsapp_business_account",
  callback_url: callbackUrl,
  verify_token: verifyToken,
  fields: "messages",
  include_values: "true",
  access_token: appToken,
});

const res = await fetch(`https://graph.facebook.com/v25.0/${appId}/subscriptions`, {
  method: "POST",
  body: params,
});

const body = await res.text();
console.log("Status:", res.status);
console.log(body);

if (res.ok) {
  console.log("\n✓ Webhook subscription registered. Send 'hi' to +1 555-659-7364 now.");
} else {
  console.error("\n✗ Failed. Check App Secret and callback URL.");
}
