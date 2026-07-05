/**
 * Create or update the iwulo buy-electricity WhatsApp Flow in Meta and publish it.
 * Prints WHATSAPP_ELECTRICITY_FLOW_ID for Railway / .env.
 *
 * Requires: WHATSAPP_TOKEN, WHATSAPP_APP_ID, WHATSAPP_APP_SECRET in .env
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const token = process.env.WHATSAPP_TOKEN!;
const appId = process.env.WHATSAPP_APP_ID ?? "1926313831553118";
const appSecret = process.env.WHATSAPP_APP_SECRET!;
const flowName = process.env.WHATSAPP_ELECTRICITY_FLOW_NAME ?? "iwulo-buy-electricity";
const apiVersion = "v25.0";

if (!token?.trim()) {
  console.error("WHATSAPP_TOKEN is required");
  process.exit(1);
}
if (!appSecret?.trim()) {
  console.error("WHATSAPP_APP_SECRET is required");
  process.exit(1);
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const flowPath = join(__dirname, "..", "flows", "iwulo-buy-electricity.flow.json");
const flowJson = readFileSync(flowPath, "utf8");

async function graphGet(path: string): Promise<unknown> {
  const res = await fetch(`https://graph.facebook.com/${apiVersion}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`GET ${path} → ${res.status}: ${text}`);
  return JSON.parse(text) as unknown;
}

async function graphPost(path: string, body: unknown): Promise<unknown> {
  const res = await fetch(`https://graph.facebook.com/${apiVersion}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`POST ${path} → ${res.status}: ${text}`);
  return JSON.parse(text) as unknown;
}

async function getWabaId(): Promise<string> {
  const appToken = `${appId}|${appSecret}`;
  const debugRes = await fetch(
    `https://graph.facebook.com/${apiVersion}/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(appToken)}`
  );
  const debug = (await debugRes.json()) as {
    data?: { granular_scopes?: Array<{ scope: string; target_ids?: string[] }> };
  };
  for (const g of debug.data?.granular_scopes ?? []) {
    if (g.scope.includes("whatsapp") && g.target_ids?.[0]) {
      return g.target_ids[0];
    }
  }
  throw new Error("No WABA ID in token scopes");
}

async function findFlowId(wabaId: string): Promise<string | null> {
  const list = (await graphGet(`/${wabaId}/flows?fields=id,name,status`)) as {
    data?: Array<{ id: string; name: string }>;
  };
  const match = list.data?.find((f) => f.name === flowName);
  return match?.id ?? null;
}

async function createFlow(wabaId: string): Promise<string> {
  const created = (await graphPost(`/${wabaId}/flows`, {
    name: flowName,
    categories: ["OTHER"],
  })) as { id: string };
  return created.id;
}

async function uploadFlowJson(flowId: string): Promise<void> {
  const form = new FormData();
  form.append("name", "flow.json");
  form.append("asset_type", "FLOW_JSON");
  form.append(
    "file",
    new Blob([flowJson], { type: "application/json" }),
    "flow.json"
  );

  const res = await fetch(`https://graph.facebook.com/${apiVersion}/${flowId}/assets`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Upload flow JSON → ${res.status}: ${text}`);
  console.log("Uploaded flow JSON:", text);
}

async function publishFlow(flowId: string): Promise<void> {
  const res = await fetch(`https://graph.facebook.com/${apiVersion}/${flowId}/publish`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Publish flow → ${res.status}: ${text}`);
  console.log("Published:", text);
}

async function main(): Promise<void> {
  const wabaId = await getWabaId();
  console.log("WABA:", wabaId);

  let flowId = await findFlowId(wabaId);
  if (flowId) {
    console.log("Updating existing flow:", flowId);
  } else {
    flowId = await createFlow(wabaId);
    console.log("Created flow:", flowId);
  }

  await uploadFlowJson(flowId);
  await publishFlow(flowId);

  console.log("\n✅ Flow ready. Add to Railway / .env:");
  console.log(`ELECTRICITY_FLOW_ENABLED=true`);
  console.log(`WHATSAPP_ELECTRICITY_FLOW_ID=${flowId}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
