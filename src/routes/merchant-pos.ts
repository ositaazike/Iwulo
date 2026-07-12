import type { FastifyInstance } from "fastify";
import { merchantPosCardUrl, merchantPosPayUrl } from "../config/app.js";
import {
  findMerchantByPosCode,
  generatePosCardPng,
  type MerchantPosProfile,
} from "../services/merchant-pos.js";
import type { User } from "@prisma/client";

function merchantDisplayName(user: User): string {
  const parts = [user.kycFirstName, user.kycLastName].filter(Boolean);
  if (parts.length) return parts.join(" ");
  if (user.displayName?.trim()) return user.displayName.trim();
  if (user.kycMaskedName?.trim()) return user.kycMaskedName.trim();
  return "iwulo Merchant";
}

function profileFromUser(user: User): MerchantPosProfile {
  const code = user.merchantPosCode!;
  return {
    user,
    payUrl: merchantPosPayUrl(code),
    cardUrl: merchantPosCardUrl(code),
    bankName: user.dvaBankName!,
    accountNumber: user.dvaAccountNumber!,
    accountName: merchantDisplayName(user),
  };
}

function payerPageHtml(profile: MerchantPosProfile): string {
  const bank = profile.bankName;
  const account = profile.accountNumber;
  const name = profile.accountName;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Pay ${name} · iwulo</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #041528; color: #fff; margin: 0; padding: 2rem 1rem; }
    .card { max-width: 24rem; margin: 0 auto; background: #fff; color: #0d1117; border-radius: 1rem; padding: 1.5rem; text-align: center; }
    h1 { font-size: 1.125rem; margin: 0 0 0.25rem; color: #096cf2; }
    p { margin: 0.35rem 0; color: #64748b; font-size: 0.875rem; }
    .bank { font-weight: 700; font-size: 1rem; margin-top: 1rem; color: #0d1117; }
    .account { font-size: 1.75rem; font-weight: 800; letter-spacing: 0.04em; margin: 0.5rem 0; color: #041528; }
    .name { font-size: 0.9375rem; color: #334155; }
    .hint { margin-top: 1rem; font-size: 0.8125rem; color: #03c678; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Pay with iwulo</h1>
    <p>Transfer any amount to this account</p>
    <div class="bank">${bank}</div>
    <div class="account">${account}</div>
    <div class="name">${name}</div>
    <p class="hint">Payment credits the merchant wallet automatically.</p>
  </div>
</body>
</html>`;
}

export async function registerMerchantPosRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: { code: string } }>("/pay/pos/:code", async (request, reply) => {
    const user = await findMerchantByPosCode(request.params.code);
    if (!user?.dvaAccountNumber || !user.dvaBankName) {
      return reply.status(404).send("Not found");
    }
    return reply.type("text/html; charset=utf-8").send(payerPageHtml(profileFromUser(user)));
  });

  app.get<{ Params: { code: string } }>(
    "/pay/pos/:code/card.png",
    async (request, reply) => {
      const user = await findMerchantByPosCode(request.params.code);
      if (!user?.dvaAccountNumber || !user.dvaBankName || !user.merchantPosCode) {
        return reply.status(404).send("Not found");
      }
      const png = await generatePosCardPng(profileFromUser(user));
      return reply
        .header("Content-Type", "image/png")
        .header("Cache-Control", "public, max-age=3600")
        .send(png);
    }
  );
}
