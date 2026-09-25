import crypto from "node:crypto";
import type { FastifyInstance } from "fastify";
import { BusinessCollectionAmountMode } from "@prisma/client";
import { collectionQrUrl } from "../config/app.js";
import {
  getCollectPlatformFeeConfig,
  isCollectCampaignPaymentsEnabled,
} from "../config/env.js";
import {
  businessCollectionFeeKobo,
  businessCollectionFrequencyLabel,
  businessCollectionKindLabel,
  createBusinessCollectionPayment,
  getPublicBusinessCollection,
} from "../services/business-collections.js";
import { canFundWallet } from "../services/kyc.js";
import { formatNaira, parseAmountToKobo } from "../utils/helpers.js";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function publicCampaignPage(params: {
  campaign: NonNullable<Awaited<ReturnType<typeof getPublicBusinessCollection>>>;
  requestToken: string;
  paymentReady: boolean;
  error?: string;
}): string {
  const { campaign, requestToken, paymentReady } = params;
  const fixed =
    campaign.amountMode === BusinessCollectionAmountMode.FIXED &&
    campaign.fixedAmountKobo;
  const fixedFee = fixed ? businessCollectionFeeKobo(fixed) : 0;
  const fixedGross = fixed ? fixed + fixedFee : 0;
  const feeConfig = getCollectPlatformFeeConfig();
  const amountInput = fixed
    ? `<div class="amount-card">
        <span>Amount</span>
        <strong>${formatNaira(fixed)}</strong>
        <small id="fee-copy">${
          fixedFee > 0
            ? `Iwulo service fee: ${formatNaira(fixedFee)} · Total: ${formatNaira(fixedGross)}`
            : "No Iwulo service fee"
        }</small>
      </div>`
    : `<label for="amount">Amount (₦)</label>
      <input id="amount" name="amount" inputmode="decimal" type="number" min="100" step="1" placeholder="e.g. 15000" required />
      <p class="fee" id="fee-copy">Enter an amount to see the total.</p>`;

  const target = campaign.targetAmountKobo
    ? `<div class="meta"><span>Target</span><strong>${formatNaira(campaign.targetAmountKobo)}</strong></div>`
    : "";

  const disabled = paymentReady ? "" : "disabled";
  const buttonText = paymentReady ? "Continue to secure payment" : "Online payment unavailable";
  const error = params.error ? `<div class="error">${escapeHtml(params.error)}</div>` : "";
  const statusNotice = paymentReady
    ? ""
    : `<div class="notice">This collection is not accepting online payments yet. Contact the organiser for another payment option.</div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(campaign.name)} · Iwulo Collect</title>
  <style>
    *{box-sizing:border-box} body{margin:0;background:#041528;color:#0d1117;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;padding:32px 16px}
    .shell{max-width:470px;margin:0 auto}.brand{color:#fff;font-weight:800;letter-spacing:-.02em;font-size:24px;margin-bottom:18px}.brand span{color:#03c678}
    .card{background:#fff;border-radius:24px;padding:24px;box-shadow:0 20px 50px rgba(0,0,0,.22)}
    .eyebrow{font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#096cf2;margin-bottom:8px}
    h1{font-size:26px;line-height:1.1;margin:0 0 10px;letter-spacing:-.03em}.desc{color:#64748b;margin:0 0 18px;line-height:1.55}
    .meta-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:18px}.meta,.amount-card{border:1px solid #e2e8f0;background:#f8fafc;border-radius:14px;padding:13px}
    .meta span,.amount-card span{display:block;color:#64748b;font-size:11px;text-transform:uppercase;font-weight:700;letter-spacing:.05em}.meta strong,.amount-card strong{display:block;margin-top:4px;color:#041528}
    .amount-card{margin-bottom:16px}.amount-card strong{font-size:24px}.amount-card small{display:block;color:#64748b;margin-top:5px;line-height:1.4}
    label{display:block;font-size:12px;font-weight:800;color:#334155;margin:13px 0 6px}input{width:100%;border:1px solid #cbd5e1;border-radius:11px;padding:13px 12px;font-size:16px;outline:none}input:focus{border-color:#096cf2;box-shadow:0 0 0 3px rgba(9,108,242,.09)}
    .fee{font-size:12px;color:#64748b;margin:7px 0 0}.notice{background:#fff7ed;color:#9a3412;border:1px solid #fed7aa;padding:12px;border-radius:11px;font-size:13px;margin-bottom:15px}.error{background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;padding:12px;border-radius:11px;font-size:13px;margin-bottom:15px}
    button{width:100%;border:0;border-radius:12px;padding:15px;margin-top:18px;background:#096cf2;color:#fff;font-size:15px;font-weight:800;cursor:pointer}button:disabled{background:#94a3b8;cursor:not-allowed}.secure{text-align:center;color:#64748b;font-size:11px;margin:10px 0 0}
    .msg{display:none;border-radius:11px;padding:11px;margin-top:12px;font-size:13px}.msg.on{display:block;background:#fef2f2;color:#b91c1c}.footer{color:#94a3b8;font-size:11px;text-align:center;margin-top:15px;line-height:1.5}
  </style>
</head>
<body>
  <div class="shell">
    <div class="brand">iwulo<span>.</span></div>
    <main class="card">
      <div class="eyebrow">Iwulo Collect</div>
      <h1>${escapeHtml(campaign.name)}</h1>
      <p class="desc">${escapeHtml(campaign.description || "Make your payment securely and receive a transaction reference.")}</p>
      <div class="meta-grid">
        <div class="meta"><span>Collection</span><strong>${escapeHtml(businessCollectionKindLabel(campaign.kind))}</strong></div>
        <div class="meta"><span>Frequency</span><strong>${escapeHtml(businessCollectionFrequencyLabel(campaign.frequency))}</strong></div>
        ${target}
      </div>
      ${error}
      ${statusNotice}
      <form id="pay-form">
        <input type="hidden" name="requestToken" value="${escapeHtml(requestToken)}" />
        <label for="payerName">Your name</label>
        <input id="payerName" name="payerName" maxlength="100" autocomplete="name" placeholder="Full name" required />
        <label for="payerReference">Reference (optional)</label>
        <input id="payerReference" name="payerReference" maxlength="80" placeholder="Flat, member, student or invoice number" />
        <label for="payerPhone">Phone (optional)</label>
        <input id="payerPhone" name="payerPhone" maxlength="32" inputmode="tel" autocomplete="tel" placeholder="080..." />
        ${amountInput}
        <button type="submit" ${disabled}>${buttonText}</button>
        <div class="msg" id="msg"></div>
        <p class="secure">Payment is processed by Iwulo's configured payment provider.</p>
      </form>
    </main>
    <div class="footer">Iwulo helps organisations collect, reconcile and understand everyday money.</div>
  </div>
  <script>
    const form = document.getElementById("pay-form");
    const amountEl = document.getElementById("amount");
    const feeCopy = document.getElementById("fee-copy");
    const msg = document.getElementById("msg");
    const feeBps = ${feeConfig.bps};
    const flatKobo = ${feeConfig.flatKobo};
    const fixedAmountKobo = ${fixed || 0};

    function money(kobo) {
      return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);
    }
    function feeFor(kobo) {
      return Math.max(0, Math.floor((kobo * feeBps) / 10000) + flatKobo);
    }
    function updateFee() {
      const base = fixedAmountKobo || Math.round((Number(amountEl?.value || 0)) * 100);
      if (!base) {
        if (feeCopy) feeCopy.textContent = "Enter an amount to see the total.";
        return;
      }
      const fee = feeFor(base);
      if (feeCopy) feeCopy.textContent = fee > 0
        ? "Iwulo service fee: " + money(fee) + " · Total: " + money(base + fee)
        : "No Iwulo service fee";
    }
    amountEl?.addEventListener("input", updateFee);

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = form.querySelector("button");
      button.disabled = true;
      msg.className = "msg";
      const data = Object.fromEntries(new FormData(form).entries());
      try {
        const response = await fetch(location.pathname + "/pay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not start payment");
        location.href = result.redirectUrl;
      } catch (error) {
        msg.textContent = error.message || "Could not start payment";
        msg.className = "msg on";
        button.disabled = false;
      }
    });
  </script>
</body>
</html>`;
}

function friendlyPaymentError(error: unknown): string {
  const code = error instanceof Error ? error.message : "UNKNOWN";
  switch (code) {
    case "COLLECTION_CAMPAIGN_PAYMENTS_DISABLED":
      return "Online payments are not enabled for this collection yet.";
    case "KYC_REQUIRED":
      return "This organiser is still completing payment verification.";
    case "COLLECTION_WALLET_LIMIT":
      return "This collection is temporarily unable to accept more payments. Please contact the organiser.";
    case "COLLECTION_MIN_AMOUNT":
      return "The minimum payment is ₦100.";
    case "PAYER_NAME_REQUIRED":
      return "Enter your name.";
    case "COLLECTION_REQUEST_ALREADY_PAID":
      return "This payment request has already been completed. Refresh the collection page to start a new payment.";
    case "COLLECTION_NOT_FOUND":
      return "This collection is no longer available.";
    default:
      return "Could not start payment. Please try again.";
  }
}

export async function registerBusinessCollectionRoutes(app: FastifyInstance) {
  app.get<{ Params: { code: string } }>("/collect/:code", async (request, reply) => {
    const campaign = await getPublicBusinessCollection(request.params.code);
    if (!campaign || !campaign.active) {
      return reply.status(404).type("text/html; charset=utf-8").send("Collection not found");
    }

    const paymentReady =
      isCollectCampaignPaymentsEnabled() && canFundWallet(campaign.owner);

    return reply
      .type("text/html; charset=utf-8")
      .send(
        publicCampaignPage({
          campaign,
          requestToken: crypto.randomUUID(),
          paymentReady,
        })
      );
  });

  app.post<{
    Params: { code: string };
    Body: {
      requestToken?: string;
      payerName?: string;
      payerPhone?: string;
      payerReference?: string;
      amount?: string | number;
    };
  }>("/collect/:code/pay", async (request, reply) => {
    const body = request.body ?? {};
    const amountKobo =
      body.amount === undefined || body.amount === ""
        ? undefined
        : parseAmountToKobo(String(body.amount)) ?? undefined;

    try {
      const result = await createBusinessCollectionPayment({
        publicCode: request.params.code,
        requestToken: String(body.requestToken ?? ""),
        payerName: String(body.payerName ?? ""),
        payerPhone: body.payerPhone ? String(body.payerPhone) : undefined,
        payerReference: body.payerReference
          ? String(body.payerReference)
          : undefined,
        amountKobo,
      });

      return reply.send({
        reference: result.invoice.reference,
        baseAmountKobo: result.baseAmountKobo,
        platformFeeKobo: result.platformFeeKobo,
        grossAmountKobo: result.grossAmountKobo,
        redirectUrl:
          result.invoice.checkoutUrl ??
          collectionQrUrl(result.invoice.reference),
      });
    } catch (error) {
      console.error("Business collection payment init failed:", error);
      return reply.status(400).send({ error: friendlyPaymentError(error) });
    }
  });
}
