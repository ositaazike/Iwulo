import type { FastifyInstance } from "fastify";
import { merchantPosCardUrl, merchantPosPayUrl, collectionQrUrl } from "../config/app.js";
import {
  COLLECTION_MIN_KOBO,
  createCollectionInvoice,
} from "../services/collection.js";
import {
  findMerchantByPosCode,
  generatePosCardPng,
  type MerchantPosProfile,
} from "../services/merchant-pos.js";
import { formatNaira, parseAmountToKobo } from "../utils/helpers.js";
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
  const hasBank = Boolean(user.dvaAccountNumber && user.dvaBankName);
  return {
    user,
    payUrl: merchantPosPayUrl(code),
    cardUrl: merchantPosCardUrl(code),
    bankName: user.dvaBankName ?? undefined,
    accountNumber: user.dvaAccountNumber ?? undefined,
    accountName: merchantDisplayName(user),
    contactlessOnly: !hasBank,
  };
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function payerPageHtml(profile: MerchantPosProfile, error?: string): string {
  const name = escapeHtml(profile.accountName);
  const action = escapeHtml(profile.payUrl);
  const minNaira = formatNaira(COLLECTION_MIN_KOBO);
  const errorBlock = error
    ? `<p class="error">${escapeHtml(error)}</p>`
    : "";

  const fallbackBlock = profile.contactlessOnly
    ? `<p class="hint">Minimum contactless payment: ${minNaira}</p>`
    : `<div class="fallback">
      <h2>Or transfer manually</h2>
      <div class="bank">${escapeHtml(profile.bankName!)}</div>
      <div class="account">${escapeHtml(profile.accountNumber!)}</div>
      <div class="name">${name}</div>
      <p class="hint">Minimum contactless payment: ${minNaira}</p>
    </div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Pay ${name} · iwulo</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #041528; color: #fff; margin: 0; padding: 2rem 1rem; }
    .card { max-width: 24rem; margin: 0 auto; background: #fff; color: #0d1117; border-radius: 1rem; padding: 1.5rem; }
    h1 { font-size: 1.125rem; margin: 0 0 0.25rem; color: #096cf2; text-align: center; }
    .lead { margin: 0 0 1rem; color: #64748b; font-size: 0.875rem; text-align: center; }
    label { display: block; font-size: 0.8125rem; font-weight: 600; color: #334155; margin-bottom: 0.35rem; }
    input[type="number"] { width: 100%; box-sizing: border-box; font-size: 1.25rem; font-weight: 700; padding: 0.75rem; border: 1px solid #cbd5e1; border-radius: 0.5rem; margin-bottom: 1rem; }
    button { width: 100%; background: #096cf2; color: #fff; border: 0; border-radius: 0.5rem; padding: 0.875rem; font-size: 1rem; font-weight: 700; cursor: pointer; }
    .error { color: #dc2626; font-size: 0.8125rem; text-align: center; margin-bottom: 0.75rem; }
    .fallback { margin-top: 1.25rem; padding-top: 1.25rem; border-top: 1px solid #e2e8f0; text-align: center; }
    .fallback h2 { font-size: 0.8125rem; color: #64748b; margin: 0 0 0.5rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
    .bank { font-weight: 700; font-size: 0.9375rem; color: #0d1117; }
    .account { font-size: 1.375rem; font-weight: 800; letter-spacing: 0.04em; margin: 0.35rem 0; color: #041528; }
    .name { font-size: 0.875rem; color: #334155; }
    .hint { margin-top: 0.75rem; font-size: 0.75rem; color: #03c678; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Contactless pay</h1>
    <p class="lead">Pay <strong>${name}</strong> with card, USSD, or bank — no ATM needed.</p>
    ${errorBlock}
    <form method="get" action="${action}/pay">
      <label for="amount">Amount (₦)</label>
      <input id="amount" name="amount" type="number" min="100" step="1" placeholder="e.g. 5000" required autofocus />
      <button type="submit">Scan &amp; pay contactlessly</button>
    </form>
    ${fallbackBlock}
  </div>
</body>
</html>`;
}


export async function registerMerchantPosRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: { code: string } }>("/pay/pos/:code", async (request, reply) => {
    const user = await findMerchantByPosCode(request.params.code);
    if (!user?.merchantPosCode) {
      return reply.status(404).send("Not found");
    }
    return reply.type("text/html; charset=utf-8").send(payerPageHtml(profileFromUser(user)));
  });

  app.get<{ Params: { code: string }; Querystring: { amount?: string } }>(
    "/pay/pos/:code/pay",
    async (request, reply) => {
      const user = await findMerchantByPosCode(request.params.code);
      if (!user?.merchantPosCode) {
        return reply.status(404).send("Not found");
      }

      const profile = profileFromUser(user);
      const amountKobo = request.query.amount
        ? parseAmountToKobo(request.query.amount)
        : null;

      if (!amountKobo || amountKobo < COLLECTION_MIN_KOBO) {
        return reply
          .type("text/html; charset=utf-8")
          .send(
            payerPageHtml(
              profile,
              `Enter at least ${formatNaira(COLLECTION_MIN_KOBO)} for contactless payment.`
            )
          );
      }

      try {
        const invoice = await createCollectionInvoice(user, amountKobo, "merchant_pos");

        if (invoice.checkoutUrl) {
          return reply.redirect(invoice.checkoutUrl);
        }

        return reply.redirect(collectionQrUrl(invoice.reference));
      } catch (err) {
        console.error("POS contactless payment init failed:", err);
        return reply
          .type("text/html; charset=utf-8")
          .send(
            payerPageHtml(
              profile,
              profile.contactlessOnly
                ? "Could not start contactless payment. Try again in a moment."
                : "Could not start contactless payment. Try again or use bank transfer below."
            )
          );
      }
    }
  );

  app.get<{ Params: { code: string } }>(
    "/pay/pos/:code/card.png",
    async (request, reply) => {
      const user = await findMerchantByPosCode(request.params.code);
      if (!user?.merchantPosCode) {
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
