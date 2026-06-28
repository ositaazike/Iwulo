import "dotenv/config";

const token = process.env.WHATSAPP_TOKEN!;
const appId = process.env.WHATSAPP_APP_ID;
const appSecret = process.env.WHATSAPP_APP_SECRET;
const debugAccessToken =
  appId && appSecret ? `${appId}|${appSecret}` : token;

const res = await fetch(
  `https://graph.facebook.com/v25.0/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(debugAccessToken)}`
);
const data = (await res.json()) as {
  data?: { is_valid?: boolean; expires_at?: number; error?: { message?: string } };
};

console.log("\nWhatsApp Token Status\n" + "=".repeat(30));

if (data.data?.is_valid === false || data.data?.error) {
  console.log("✗ TOKEN INVALID OR EXPIRED");
  console.log(" ", data.data?.error?.message ?? "Generate a new token in Meta");
  console.log("\nFix: Meta → WhatsApp → API Setup → copy Temporary access token → update WHATSAPP_TOKEN in .env");
  process.exit(1);
}

if (data.data?.expires_at) {
  const exp = new Date(data.data.expires_at * 1000);
  const now = new Date();
  console.log("Expires:", exp.toLocaleString());
  if (exp < now) {
    console.log("✗ TOKEN EXPIRED — generate a new one in Meta → WhatsApp → API Setup");
    process.exit(1);
  }
  const hoursLeft = (exp.getTime() - now.getTime()) / (1000 * 60 * 60);
  console.log(`✓ Token valid (${hoursLeft.toFixed(1)} hours remaining)`);
} else {
  console.log("✓ Token appears valid (permanent or no expiry)");
}

console.log("\nAfter updating token, run:");
console.log("  npm run subscribe:waba");
console.log("  npm run subscribe:webhook");
console.log("  npm run send:whatsapp -- 2348062840136");
