import "dotenv/config";
import { env, vtpassBaseUrl } from "../src/config/env.js";

const headers = {
  "api-key": env.VTPASS_API_KEY,
  "public-key": env.VTPASS_PUBLIC_KEY,
};

async function listServices(identifier: string) {
  const res = await fetch(`${vtpassBaseUrl}/api/services?identifier=${identifier}`, {
    headers,
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json()) as {
    content?: Array<{ serviceID: string; name: string }>;
  };
  return data.content ?? [];
}

async function listVariations(serviceId: string) {
  const res = await fetch(
    `${vtpassBaseUrl}/api/service-variations?serviceID=${encodeURIComponent(serviceId)}`,
    { headers, signal: AbortSignal.timeout(20_000) }
  );
  const data = (await res.json()) as {
    content?: { variations?: Array<{ variation_code: string; name: string }> };
  };
  return data.content?.variations ?? [];
}

async function main() {
  console.log("VTpass base:", vtpassBaseUrl);

  for (const id of ["other-services", "foreign-airtime"]) {
    const services = await listServices(id);
    console.log(`\n=== ${id} (${services.length}) ===`);
    for (const s of services.slice(0, 20)) {
      console.log(`  ${s.serviceID} — ${s.name}`);
    }
  }

  const foreignVars = await listVariations("foreign-airtime");
  console.log(`\nforeign-airtime variations: ${foreignVars.length}`);
  const giftVars = foreignVars.filter((v) =>
    /gift|itunes|google|amazon|steam|netflix|spotify|xbox|playstation|pin/i.test(v.name)
  );
  for (const v of giftVars.slice(0, 20)) {
    console.log(`  ${v.variation_code} — ${v.name}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
