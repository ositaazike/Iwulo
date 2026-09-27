import { isFincraConfigured } from "../../config/env.js";
import { initializeFincraCheckout } from "../fincra.js";
import type { PaymentProvider } from "./types.js";

export const fincraProvider: PaymentProvider = {
  id: "fincra",

  isConfigured(): boolean {
    return isFincraConfigured();
  },

  supportsVisaQr(): boolean {
    return false;
  },

  supportsCheckout(): boolean {
    return true;
  },

  supportsDedicatedAccount(): boolean {
    return false;
  },

  supportsBankTransferCharge(): boolean {
    return false;
  },

  canInitializeAmount(amountKobo: number): boolean {
    return Number.isInteger(amountKobo) && amountKobo >= 10_000 && amountKobo % 100 === 0;
  },

  async assignDedicatedAccount() {
    throw new Error("FINCRA_DVA_NOT_IMPLEMENTED");
  },

  async initializePaymentLink(params) {
    return initializeFincraCheckout(params);
  },

  async initializeBankTransferCharge() {
    throw new Error("FINCRA_DIRECT_BANK_TRANSFER_NOT_IMPLEMENTED");
  },
};
