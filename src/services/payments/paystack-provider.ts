import {
  assignDedicatedAccount,
  createTransferRecipient,
  initializeBankTransferCharge,
  initializePaymentLink,
  initializeVisaQrCharge,
  initiateTransfer,
  isPaystackTestMode,
} from "../paystack.js";
import type {
  BankTransferChargeResult,
  CheckoutResult,
  DedicatedAccountResult,
  PaymentProvider,
  PayoutResult,
  VisaQrChargeResult,
} from "./types.js";

export const paystackProvider: PaymentProvider = {
  id: "paystack",

  isConfigured(): boolean {
    return !!process.env.PAYSTACK_SECRET_KEY?.trim();
  },

  supportsVisaQr(): boolean {
    return !isPaystackTestMode();
  },

  supportsCheckout(): boolean {
    return true;
  },

  supportsDedicatedAccount(): boolean {
    return true;
  },

  supportsBankTransferCharge(): boolean {
    return true;
  },

  canInitializeAmount(amountKobo: number): boolean {
    return Number.isInteger(amountKobo) && amountKobo >= 100;
  },

  async assignDedicatedAccount(params) {
    const dva = await assignDedicatedAccount(params);
    return {
      accountNumber: dva.account_number,
      bankName: dva.bank.name,
      customerReference: dva.customer.customer_code,
      provider: "paystack",
    };
  },

  async initializePaymentLink(params) {
    const init = await initializePaymentLink(params);
    return {
      checkoutUrl: init.authorization_url,
      reference: init.reference,
    };
  },

  async initializeBankTransferCharge(params) {
    const charge = await initializeBankTransferCharge(params);
    return {
      reference: charge.reference,
      accountNumber: charge.account_number ?? "",
      bankName: charge.bank?.name ?? "Paystack-Titan",
      expiresAt: charge.account_expires_at
        ? new Date(charge.account_expires_at)
        : undefined,
    };
  },

  async initializeVisaQrCharge(params) {
    const qr = await initializeVisaQrCharge(params);
    return {
      url: qr.url,
      reference: qr.reference,
    };
  },

  async initiatePayout(params) {
    const recipient = await createTransferRecipient({
      name: params.accountName,
      accountNumber: params.accountNumber,
      bankCode: params.bankCode,
    });
    const transfer = await initiateTransfer({
      amountKobo: params.amountKobo,
      recipientCode: recipient.recipient_code,
      reason: params.narration,
      reference: params.reference,
    });
    return {
      reference: transfer.reference,
      status: transfer.status,
    };
  },
};
