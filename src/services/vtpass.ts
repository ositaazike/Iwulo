import { env, vtpassBaseUrl } from "../config/env.js";
import type {
  BillProvider,
  DataVariation,
  JambVerificationResult,
  MeterVerificationResult,
  PurchaseResult,
} from "./bill-provider.js";

interface VtpassResponse {
  code?: string;
  response_description?: string;
  content?: {
    transactions?: {
      status?: string;
      product_name?: string;
      unique_element?: string;
      unit_price?: string;
      quantity?: number;
      transactionId?: string;
      commission?: number;
    };
  };
}

interface VtpassVerifyContent {
  Customer_Name?: string;
  Address?: string;
  Meter_Number?: string;
  Customer_Account_Type?: string;
}

function authHeaders(): Record<string, string> {
  return {
    "api-key": env.VTPASS_API_KEY,
    "public-key": env.VTPASS_PUBLIC_KEY,
    "Content-Type": "application/json",
  };
}

function mapPurchaseResult(data: VtpassResponse): PurchaseResult {
  const tx = data.content?.transactions;
  const status = tx?.status?.toLowerCase() ?? "";

  if (data.code === "000" && (status === "delivered" || status === "successful")) {
    const token = extractToken(data);
    const units = extractUnits(data);
    return {
      success: true,
      status: "delivered",
      token,
      units,
      transactionId: tx?.transactionId,
      message: data.response_description,
      raw: data,
    };
  }

  if (status === "pending" || data.code === "099") {
    return {
      success: false,
      status: "pending",
      transactionId: tx?.transactionId,
      message: data.response_description ?? "Transaction pending",
      raw: data,
    };
  }

  return {
    success: false,
    status: "failed",
    message: data.response_description ?? "Purchase failed",
    raw: data,
  };
}

function extractToken(data: unknown): string | undefined {
  const d = data as Record<string, unknown>;
  const content = d.content as Record<string, unknown> | undefined;
  if (!content) return undefined;

  const tokenFields = ["token", "Token", "purchased_code", "Purchased_Code", "mainToken", "cards"];
  for (const field of tokenFields) {
    if (typeof content[field] === "string") return content[field] as string;
  }

  const transactions = content.transactions as Record<string, unknown> | undefined;
  if (transactions && typeof transactions.extras === "string") {
    const match = (transactions.extras as string).match(/Token\s*:\s*([^\s]+)/i);
    if (match) return match[1];
  }

  const str = JSON.stringify(content);
  const tokenMatch = str.match(/"token"\s*:\s*"([^"]+)"/i);
  return tokenMatch?.[1];
}

function extractUnits(data: unknown): string | undefined {
  const d = data as Record<string, unknown>;
  const content = d.content as Record<string, unknown> | undefined;
  if (!content) return undefined;

  const unitFields = ["units", "Units", "unit"];
  for (const field of unitFields) {
    if (typeof content[field] === "string") return content[field] as string;
  }

  const str = JSON.stringify(content);
  const unitsMatch = str.match(/"units"\s*:\s*"([^"]+)"/i);
  return unitsMatch?.[1];
}

export class VtpassProvider implements BillProvider {
  async verifyMeter(params: {
    serviceId: string;
    meterNumber: string;
    meterType: "prepaid" | "postpaid";
  }): Promise<MeterVerificationResult> {
    const body = {
      billersCode: params.meterNumber,
      serviceID: params.serviceId,
      type: params.meterType,
    };

    const res = await fetch(`${vtpassBaseUrl}/api/merchant-verify`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
    });

    const data = (await res.json()) as VtpassResponse & { content?: VtpassVerifyContent };

    if (data.code === "000" && data.content) {
      return {
        success: true,
        customerName: data.content.Customer_Name,
        customerAddress: data.content.Address,
        meterType: data.content.Customer_Account_Type,
      };
    }

    return {
      success: false,
      error: data.response_description ?? "Could not verify meter number. Please check and try again.",
    };
  }

  async purchaseElectricity(params: {
    serviceId: string;
    meterNumber: string;
    meterType: "prepaid" | "postpaid";
    amount: number;
    phone: string;
    requestId: string;
  }): Promise<PurchaseResult> {
    const body = {
      request_id: params.requestId,
      serviceID: params.serviceId,
      billersCode: params.meterNumber,
      variation_code: params.meterType,
      amount: params.amount,
      phone: params.phone,
    };

    const res = await fetch(`${vtpassBaseUrl}/api/pay`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
    });

    const data = (await res.json()) as VtpassResponse;
    return mapPurchaseResult(data);
  }

  async purchaseAirtime(params: {
    serviceId: string;
    recipientPhone: string;
    amount: number;
    phone: string;
    requestId: string;
  }): Promise<PurchaseResult> {
    const body = {
      request_id: params.requestId,
      serviceID: params.serviceId,
      amount: params.amount,
      phone: params.recipientPhone,
    };

    const res = await fetch(`${vtpassBaseUrl}/api/pay`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
    });

    const data = (await res.json()) as VtpassResponse;
    return mapPurchaseResult(data);
  }

  async purchaseData(params: {
    serviceId: string;
    recipientPhone: string;
    variationCode: string;
    amount: number;
    phone: string;
    requestId: string;
  }): Promise<PurchaseResult> {
    const body = {
      request_id: params.requestId,
      serviceID: params.serviceId,
      billersCode: params.recipientPhone,
      variation_code: params.variationCode,
      amount: params.amount,
      phone: params.phone,
    };

    const res = await fetch(`${vtpassBaseUrl}/api/pay`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
    });

    const data = (await res.json()) as VtpassResponse;
    return mapPurchaseResult(data);
  }

  async getDataVariations(serviceId: string): Promise<DataVariation[]> {
    return this.getServiceVariations(serviceId);
  }

  async getServiceVariations(serviceId: string): Promise<DataVariation[]> {
    const res = await fetch(
      `${vtpassBaseUrl}/api/service-variations?serviceID=${encodeURIComponent(serviceId)}`,
      { method: "GET", headers: authHeaders() }
    );

    const data = (await res.json()) as {
      content?: {
        variations?: Array<{
          variation_code?: string;
          name?: string;
          variation_amount?: string;
        }>;
      };
    };

    const variations = data.content?.variations ?? [];
    return variations
      .filter((v) => v.variation_code && v.name)
      .map((v) => ({
        variationCode: v.variation_code!,
        name: v.name!,
        amountNaira: parseFloat(v.variation_amount ?? "0") || 0,
      }))
      .filter((v) => v.amountNaira > 0);
  }

  async verifyJambProfile(params: {
    profileId: string;
    variationCode: string;
  }): Promise<JambVerificationResult> {
    const body = {
      billersCode: params.profileId.trim(),
      serviceID: "jamb",
      type: params.variationCode,
    };

    const res = await fetch(`${vtpassBaseUrl}/api/merchant-verify`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
    });

    const data = (await res.json()) as VtpassResponse & {
      content?: { Customer_Name?: string; Name?: string };
    };

    if (data.code === "000") {
      return {
        success: true,
        customerName: data.content?.Customer_Name ?? data.content?.Name,
      };
    }

    return {
      success: false,
      error:
        data.response_description ??
        "Could not verify JAMB Profile ID. Check the ID and try again.",
    };
  }

  async purchaseEducation(params: {
    serviceId: string;
    variationCode: string;
    phone: string;
    requestId: string;
    billersCode?: string;
    quantity?: number;
    amountNaira: number;
  }): Promise<PurchaseResult> {
    const body: Record<string, string | number> = {
      request_id: params.requestId,
      serviceID: params.serviceId,
      variation_code: params.variationCode,
      amount: params.amountNaira,
      phone: params.phone,
    };

    if (params.billersCode) {
      body.billersCode = params.billersCode;
    }
    if (params.quantity && params.quantity > 1) {
      body.quantity = params.quantity;
    }

    const res = await fetch(`${vtpassBaseUrl}/api/pay`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
    });

    const data = (await res.json()) as VtpassResponse;
    return mapPurchaseResult(data);
  }

  async purchaseGiftCard(params: {
    serviceId: string;
    variationCode: string;
    phone: string;
    requestId: string;
    amountNaira: number;
    quantity?: number;
  }): Promise<PurchaseResult> {
    return this.purchaseEducation({
      serviceId: params.serviceId,
      variationCode: params.variationCode,
      phone: params.phone,
      requestId: params.requestId,
      amountNaira: params.amountNaira,
      quantity: params.quantity ?? 1,
    });
  }

  async requeryTransaction(requestId: string): Promise<PurchaseResult> {
    const res = await fetch(
      `${vtpassBaseUrl}/api/requery?request_id=${encodeURIComponent(requestId)}`,
      {
        method: "GET",
        headers: authHeaders(),
      }
    );

    const data = (await res.json()) as VtpassResponse;
    return mapPurchaseResult(data);
  }
}

export const billProvider: BillProvider = new VtpassProvider();
