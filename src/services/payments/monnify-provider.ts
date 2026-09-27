import { isMonnifyConfigured } from "../../config/env.js";
import {
  initializeMonnifyBankTransfer,
  initializeMonnifyTransaction,
  initiateMonnifySingleTransfer,
  reserveMonnifyAccount,
} from "../monnify.js";
import type {
  BankTransferChargeResult,
  CheckoutResult,
  DedicatedAccountResult,
  PaymentProvider,
  PayoutResult,
} from "./types.js";

export const monnifyProvider: PaymentProvider = {
  id: "monnify",

  isConfigured(): boolean {
    return isMonnifyConfigured();
  },

  supportsVisaQr(): boolean {
    return false;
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
    if (!params.bvn) {
      throw new Error("MONNIFY_BVN_REQUIRED");
    }
    const customerName =
      [params.firstName, params.lastName].filter(Boolean).join(" ").trim() ||
      "iwulo User";
    const email = `${params.phone.replace(/\D/g, "")}@iwulo.app`;
    const account = await reserveMonnifyAccount({
      phone: params.phone,
      email,
      customerName,
      bvn: params.bvn,
    });
    return {
      accountNumber: account.accountNumber,
      bankName: account.bankName,
      customerReference: account.accountReference,
      provider: "monnify",
    };
  },

  async initializePaymentLink(params) {
    const init = await initializeMonnifyTransaction({
      email: params.email,
      amountKobo: params.amountKobo,
      reference: params.reference,
      customerName: params.customerName ?? "iwulo Customer",
      metadata: params.metadata,
    });
    return {
      checkoutUrl: init.checkoutUrl,
      reference: init.paymentReference,
    };
  },

  async initializeBankTransferCharge(params) {
    const init = await initializeMonnifyTransaction({
      email: params.email,
      amountKobo: params.amountKobo,
      reference: params.reference,
      customerName: params.customerName ?? "iwulo Customer",
      metadata: params.metadata,
    });
    const bank = await initializeMonnifyBankTransfer({
      transactionReference: init.transactionReference,
    });
    return {
      reference: init.paymentReference,
      accountNumber: bank.accountNumber,
      bankName: bank.bankName,
      expiresAt: bank.accountDurationSeconds
        ? new Date(Date.now() + bank.accountDurationSeconds * 1000)
        : new Date(Date.now() + 30 * 60 * 1000),
    };
  },

  async initiatePayout(params) {
    const result = await initiateMonnifySingleTransfer(params);
    return {
      reference: result.reference,
      status: result.status,
    };
  },
};
