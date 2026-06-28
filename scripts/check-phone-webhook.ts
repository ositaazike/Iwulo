import "dotenv/config";

const token = process.env.WHATSAPP_TOKEN!;
const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID!;

const res = await fetch(
  `https://graph.facebook.com/v25.0/${phoneId}?fields=display_phone_number,verified_name,webhook_configuration,status`,
  { headers: { Authorization: `Bearer ${token}` } }
);
console.log(JSON.stringify(await res.json(), null, 2));
