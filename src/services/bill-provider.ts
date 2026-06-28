export interface MeterVerificationResult {
  success: boolean;
  customerName?: string;
  customerAddress?: string;
  meterType?: string;
  error?: string;
}

export interface PurchaseResult {
  success: boolean;
  status: "delivered" | "pending" | "failed";
  token?: string;
  units?: string;
  transactionId?: string;
  message?: string;
  raw?: unknown;
}

/** @deprecated use PurchaseResult */
export type ElectricityPurchaseResult = PurchaseResult;

export interface DataVariation {
  variationCode: string;
  name: string;
  amountNaira: number;
}

export interface BillProvider {
  verifyMeter(params: {
    serviceId: string;
    meterNumber: string;
    meterType: "prepaid" | "postpaid";
  }): Promise<MeterVerificationResult>;

  purchaseElectricity(params: {
    serviceId: string;
    meterNumber: string;
    meterType: "prepaid" | "postpaid";
    amount: number;
    phone: string;
    requestId: string;
  }): Promise<PurchaseResult>;

  purchaseAirtime(params: {
    serviceId: string;
    recipientPhone: string;
    amount: number;
    phone: string;
    requestId: string;
  }): Promise<PurchaseResult>;

  purchaseData(params: {
    serviceId: string;
    recipientPhone: string;
    variationCode: string;
    amount: number;
    phone: string;
    requestId: string;
  }): Promise<PurchaseResult>;

  getDataVariations(serviceId: string): Promise<DataVariation[]>;

  requeryTransaction(requestId: string): Promise<PurchaseResult>;
}
