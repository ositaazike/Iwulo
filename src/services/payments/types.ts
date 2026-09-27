export type PaymentProviderId = "paystack" | "monnify" | "fincra";

export interface DedicatedAccountResult {
  accountNumber: string;
  bankName: string;
  customerReference: string;
  provider: PaymentProviderId;
}

export interface CheckoutResult {
  checkoutUrl: string;
  reference: string;
}

export interface BankTransferChargeResult {
  reference: string;
  accountNumber: string;
  bankName: string;
  expiresAt?: Date;
}

export interface VisaQrChargeResult {
  url?: string;
  reference: string;
}

export interface PayoutResult {
  reference: string;
  status: string;
}

export interface PaymentProvider {
  id: PaymentProviderId;
  isConfigured(): boolean;
  supportsVisaQr(): boolean;
  supportsCheckout(): boolean;
  supportsDedicatedAccount(): boolean;
  supportsBankTransferCharge(): boolean;
  canInitializeAmount(amountKobo: number): boolean;
  assignDedicatedAccount(params: {
    phone: string;
    firstName?: string;
    lastName?: string;
    bvn?: string;
  }): Promise<DedicatedAccountResult>;
  initializePaymentLink(params: {
    email: string;
    amountKobo: number;
    reference: string;
    metadata?: Record<string, unknown>;
    callbackUrl?: string;
    customerName?: string;
  }): Promise<CheckoutResult>;
  initializeBankTransferCharge(params: {
    email: string;
    amountKobo: number;
    reference: string;
    metadata?: Record<string, unknown>;
    customerName?: string;
  }): Promise<BankTransferChargeResult>;
  initializeVisaQrCharge?(params: {
    email: string;
    amountKobo: number;
    reference: string;
    metadata?: Record<string, unknown>;
  }): Promise<VisaQrChargeResult>;
  initiatePayout?(params: {
    amountKobo: number;
    reference: string;
    bankCode: string;
    accountNumber: string;
    accountName: string;
    narration: string;
  }): Promise<PayoutResult>;
}
