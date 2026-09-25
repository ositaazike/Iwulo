export interface Disco {
  id: string;
  name: string;
  serviceId: string;
  pilot?: boolean;
}

export const DISCOS: Disco[] = [
  { id: "ikedc", name: "Ikeja Electric (IKEDC)", serviceId: "ikeja-electric", pilot: true },
  { id: "ibedc", name: "Ibadan Electric (IBEDC)", serviceId: "ibadan-electric", pilot: true },
  { id: "ekedc", name: "Eko Electric (EKEDC)", serviceId: "eko-electric" },
  { id: "aedc", name: "Abuja Electric (AEDC)", serviceId: "abuja-electric" },
  { id: "bedc", name: "Benin Electric (BEDC)", serviceId: "benin-electric" },
  { id: "eedc", name: "Enugu Electric (EEDC)", serviceId: "enugu-electric" },
  { id: "jed", name: "Jos Electric (JED)", serviceId: "jos-electric" },
  { id: "kaedco", name: "Kaduna Electric (KAEDCO)", serviceId: "kaduna-electric" },
  { id: "kedco", name: "Kano Electric (KEDCO)", serviceId: "kano-electric" },
  { id: "phed", name: "Port Harcourt (PHED)", serviceId: "portharcourt-electric" },
  { id: "yedc", name: "Yola Electric (YEDC)", serviceId: "yola-electric" },
];

export function getDiscoById(id: string): Disco | undefined {
  return DISCOS.find((d) => d.id === id);
}

export function getDiscoByServiceId(serviceId: string): Disco | undefined {
  return DISCOS.find((d) => d.serviceId === serviceId);
}

export type MeterType = "prepaid" | "postpaid";

export type ProductType = "electricity" | "airtime" | "data" | "education" | "airtime_sell" | "gift_card" | "ship_parcel" | "flight" | "supermarket";

export interface SessionContext {
  productType?: ProductType;
  faceValueKobo?: number;
  payoutMethod?: "wallet" | "bank";
  sellerPhone?: string;
  educationExamId?: string;
  educationExamName?: string;
  jambProfileId?: string;
  jambProfileName?: string;
  quantity?: number;
  discoId?: string;
  serviceId?: string;
  discoName?: string;
  telcoId?: string;
  telcoName?: string;
  recipientPhone?: string;
  variationCode?: string;
  planName?: string;
  dataPlans?: Array<{ variationCode: string; name: string; amountKobo: number }>;
  meterType?: MeterType;
  meterNumber?: string;
  customerName?: string;
  customerAddress?: string;
  amountKobo?: number;
  pendingTransactionRef?: string;
  paymentAccountNumber?: string;
  paymentBankName?: string;
  paymentMethod?: "link" | "transfer";
  /** Transient — cleared after KYC completes. Never persisted on User. */
  kycBvn?: string;
  kycFirstName?: string;
  kycLastName?: string;
  kycDob?: string;
  kycBankCode?: string;
  kycBankName?: string;
  kycPhoneMatched?: boolean;
  kycBankLinkOnly?: boolean;
  onboardingStep?: number;
  kycStep?: number;
  kycTotalSteps?: number;
  collectionNote?: string;
  pendingCollectionRef?: string;
  circleType?: "AJO" | "GOAL" | "CONTRIBUTION";
  circleName?: string;
  circleContributionAmountKobo?: number;
  circleTargetAmountKobo?: number;
  circleId?: string;
  businessCollectionKind?: "ESTATE" | "CHURCH" | "SCHOOL" | "ASSOCIATION" | "BUSINESS" | "EVENT" | "OTHER";
  businessCollectionName?: string;
  businessCollectionAmountMode?: "FIXED" | "FLEXIBLE";
  businessCollectionFixedAmountKobo?: number;
  businessCollectionTargetAmountKobo?: number;
  cryptoNetwork?: "bep20" | "trc20";
  cryptoFromAmount?: string;
  cryptoExpectedNgn?: string;
  cryptoStep?: number;
  giftCardBrandId?: string;
  giftCardBrandName?: string;
  shipSizeId?: string;
  shipSizeLabel?: string;
  shipPickup?: string;
  shipDropoff?: string;
  shipPickupLat?: number;
  shipPickupLng?: number;
  shipDropoffLat?: number;
  shipDropoffLng?: number;
  shipPartner?: string;
  shipEta?: string;
  flightRouteId?: string;
  flightOrigin?: string;
  flightDestination?: string;
  flightRouteLabel?: string;
  flightDepartureDate?: string;
  flightOffers?: unknown[];
  flightOffer?: unknown;
  passengerName?: string;
  lastActivityAt?: string;
  /** ISO timestamp — last idle navigation nudge sent for the current wait. */
  lastNavigationNudgeAt?: string;
  /** Pending transcribed voice awaiting user confirmation */
  pendingVoiceText?: string;
  awaitingVoiceConfirm?: boolean;
  /** Monnify reserved account requires BVN at creation */
  awaitingMonnifyBvn?: boolean;
  awaitingBusinessBvn?: boolean;
  supermarketBrowseIds?: string[];
  supermarketCategories?: string[];
  supermarketCartSummary?: string;
  supermarketActiveCategory?: string;
  supermarketCategoryPage?: number;
  supermarketProductPage?: number;
  supermarketSearchQuery?: string;
  supermarketSearchPage?: number;
  supermarketPendingProductId?: string;
  supermarketAwaitingQty?: boolean;
  cryptoPayoutDestination?: "bank" | "spend_balance";
  cryptoAwaitingPayout?: boolean;
  riderMode?: "await_location";
  budgetDraft?: {
    electricity?: number;
    airtime?: number;
    data?: number;
    education?: number;
  };
  budgetCategoryIndex?: number;
  /** 0=needs, 1=wants, 2=savings when setting life envelopes (not bill products). */
  budgetEnvelopeIndex?: number;
  budgetScope?: "personal" | "household";
  budgetHouseholdId?: string;
  budgetTier?: "CUSTOM" | "FLEX_502020" | "ZERO_BASED";
  budgetIncomeKobo?: number;
  budgetNeedsKobo?: number;
  budgetWantsKobo?: number;
  budgetSavingsKobo?: number;
  budgetAssignWants?: boolean;
  /** AI coach intake: income | goal | fixed | notes | tweak */
  budgetCoachStep?: "income" | "goal" | "fixed" | "notes" | "tweak";
  budgetCoachGoal?: string;
  budgetCoachFixedCosts?: string;
  budgetCoachNotes?: string;
  budgetCoachRationale?: string;
  budgetCoachHouseholdName?: string;
  budgetCoachTweakEnvelope?: "needs" | "wants" | "savings";
  /** True when BUDGET_HOUSEHOLD_NAME is a rename, not create */
  householdRename?: boolean;
  /** Pending household bill draft fields while setting reminders. */
  householdBillLabel?: string;
  householdBillDueDay?: number;
  householdBillId?: string;
  /** ID of the HouseholdExpense draft currently being reviewed/edited. */
  householdExpenseId?: string;
  /** ID of the PersonalExpense draft currently being reviewed/edited. */
  personalExpenseId?: string;
  /** True when the review card is expecting an amount entry from the user. */
  householdExpenseAwaitingAmount?: boolean;
  /** True when the review card is expecting a category entry from the user. */
  householdExpenseAwaitingCategory?: boolean;
}

export const AMOUNT_PRESETS_KOBO = [100_000, 200_000, 500_000, 1_000_000] as const;

export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
