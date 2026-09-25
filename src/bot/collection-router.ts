import {
  BusinessCollectionAmountMode,
  BusinessCollectionFrequency,
  BusinessCollectionKind,
  ConversationState,
  type User,
} from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { resetSession, updateSession } from "../db/session.js";
import {
  businessCollectionFrequencyLabel,
  businessCollectionKindLabel,
  createBusinessCollectionCampaign,
  getBusinessCollectionSummary,
  listBusinessCollections,
} from "../services/business-collections.js";
import { ensureMerchantPos, type MerchantPosProfile } from "../services/merchant-pos.js";
import { isBusinessAccount } from "../services/account-type.js";
import { canFundWallet } from "../services/kyc.js";
import {
  buildWhatsAppContactShareUrl,
  sendButtons,
  sendCtaUrl,
  sendImage,
  sendList,
  sendText,
  type InboundMessage,
} from "../services/whatsapp.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { formatNaira, parseAmountToKobo } from "../utils/helpers.js";
import { MENU_ACTIONS } from "./states.js";

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function buildPosCaption(lang: Language, profile: MerchantPosProfile): string {
  let caption = `${t(lang, "collectPosTitle")}\n\n${t(lang, "collectPosCaption")}\n\n${t(lang, "collectPosPayLink", {
    url: profile.payUrl,
  })}`;

  if (profile.contactlessOnly) {
    caption += `\n\n${t(lang, "collectPosContactlessOnly")}`;
  } else if (profile.bankName && profile.accountNumber) {
    caption += `\n\n${t(lang, "collectPosAccount", {
      bank: profile.bankName,
      account: profile.accountNumber,
      name: profile.accountName,
    })}`;
  }

  return caption;
}

async function deliverPosCard(phone: string, user: User, sessionId: string, bvn?: string) {
  const lang = langOf(user);

  try {
    const profile = await ensureMerchantPos(phone, user, bvn);
    const caption = buildPosCaption(lang, profile);

    if (profile.contactlessOnly) {
      await sendText(phone, t(lang, "collectPosDvaUnavailable"));
    }

    try {
      await sendImage(phone, profile.cardUrl, caption);
    } catch (imgErr) {
      console.error("POS card image send failed:", imgErr);
      await sendText(phone, `${caption}\n\n${t(lang, "collectImageFallback")}`);
    }

    await sendButtons(phone, t(lang, "collectPrintHint"), [
      { id: MENU_ACTIONS.COLLECT_NEW, title: t(lang, "collectResendCard") },
      { id: MENU_ACTIONS.COLLECT_HOME, title: "Iwulo Collect" },
    ]);

    await updateSession(sessionId, {
      state: ConversationState.IDLE,
      context: {},
    });
  } catch (err) {
    if (err instanceof Error && err.message === "MONNIFY_BVN_REQUIRED") {
      await updateSession(sessionId, {
        state: ConversationState.COLLECT_ENTER_AMOUNT,
        context: { awaitingMonnifyBvn: true },
      });
      await sendText(phone, t(lang, "kycEnterBvn"));
      return;
    }
    if (err instanceof Error && err.message === "KYC_REQUIRED") {
      await sendText(phone, t(lang, "collectKycRequired"));
      await sendButtons(phone, t(lang, "navigationPrompt"), [
        { id: MENU_ACTIONS.VERIFY_ACCOUNT, title: t(lang, "verifyAccount") },
        { id: MENU_ACTIONS.COLLECT_HOME, title: "Iwulo Collect" },
      ]);
      return;
    }
    console.error("POS card delivery failed:", err);
    await sendText(phone, t(lang, "errorGeneric"));
    await resetSession(sessionId);
    const router = await import("./router.js");
    await router.sendMainMenuToUser(phone, user);
  }
}

async function ensureBusinessOrPrompt(phone: string, user: User): Promise<boolean> {
  if (isBusinessAccount(user)) return true;
  const { promptOpenBusinessAccount } = await import("./onboarding.js");
  await promptOpenBusinessAccount(phone, user);
  return false;
}

export async function sendCollectHome(phone: string, user: User) {
  if (!(await ensureBusinessOrPrompt(phone, user))) return;

  await sendList(
    phone,
    "*Iwulo Collect*\nCollect dues, levies, fees and invoices with automatic payment records.",
    "Open Collect",
    [
      {
        title: "Collections",
        rows: [
          {
            id: MENU_ACTIONS.COLLECT_CREATE,
            title: "Create collection",
            description: "Estate levy, church project, school fee, dues or invoice",
          },
          {
            id: MENU_ACTIONS.COLLECT_MY,
            title: "My collections",
            description: "See collected, pending and outstanding amounts",
          },
          {
            id: MENU_ACTIONS.COLLECT_POS,
            title: "My POS",
            description: "Reusable contactless merchant payment card",
          },
          {
            id: MENU_ACTIONS.BACK_TO_MENU,
            title: "Main menu",
          },
        ],
      },
    ]
  );
}

export async function startCollectFlow(phone: string, user: User, _sessionId: string) {
  await sendCollectHome(phone, user);
}

async function startPosFlow(phone: string, user: User, sessionId: string) {
  if (!(await ensureBusinessOrPrompt(phone, user))) return;
  const lang = langOf(user);

  if (!canFundWallet(user)) {
    await sendText(phone, t(lang, "collectKycRequired"));
    await sendButtons(phone, t(lang, "navigationPrompt"), [
      { id: MENU_ACTIONS.VERIFY_ACCOUNT, title: t(lang, "verifyAccount") },
      { id: MENU_ACTIONS.COLLECT_HOME, title: "Iwulo Collect" },
    ]);
    return;
  }

  await deliverPosCard(phone, user, sessionId);
}

async function sendCollectionKindMenu(phone: string) {
  await sendList(
    phone,
    "*Create a collection*\nWhat are you collecting for?",
    "Choose type",
    [
      {
        title: "Collection type",
        rows: [
          { id: MENU_ACTIONS.COLLECT_KIND_ESTATE, title: "Estate / residents", description: "Service charge, security, water, diesel or levy" },
          { id: MENU_ACTIONS.COLLECT_KIND_CHURCH, title: "Church / ministry", description: "Projects, pledges, dues or contributions" },
          { id: MENU_ACTIONS.COLLECT_KIND_SCHOOL, title: "School / education", description: "Fees, PTA, trips or activities" },
          { id: MENU_ACTIONS.COLLECT_KIND_ASSOCIATION, title: "Association / group", description: "Dues, levies and cooperative payments" },
          { id: MENU_ACTIONS.COLLECT_KIND_BUSINESS, title: "Business / invoice", description: "Customer invoices and recurring payments" },
          { id: MENU_ACTIONS.COLLECT_KIND_EVENT, title: "Event / project", description: "Tickets, project or event contributions" },
          { id: MENU_ACTIONS.COLLECT_KIND_OTHER, title: "Other", description: "Any structured collection" },
        ],
      },
    ]
  );
}

function kindFromAction(input: string): BusinessCollectionKind | null {
  const map: Record<string, BusinessCollectionKind> = {
    [MENU_ACTIONS.COLLECT_KIND_ESTATE]: BusinessCollectionKind.ESTATE,
    [MENU_ACTIONS.COLLECT_KIND_CHURCH]: BusinessCollectionKind.CHURCH,
    [MENU_ACTIONS.COLLECT_KIND_SCHOOL]: BusinessCollectionKind.SCHOOL,
    [MENU_ACTIONS.COLLECT_KIND_ASSOCIATION]: BusinessCollectionKind.ASSOCIATION,
    [MENU_ACTIONS.COLLECT_KIND_BUSINESS]: BusinessCollectionKind.BUSINESS,
    [MENU_ACTIONS.COLLECT_KIND_EVENT]: BusinessCollectionKind.EVENT,
    [MENU_ACTIONS.COLLECT_KIND_OTHER]: BusinessCollectionKind.OTHER,
  };
  return map[input] ?? null;
}

async function startCampaignCreate(phone: string, user: User) {
  if (!(await ensureBusinessOrPrompt(phone, user))) return;
  await sendCollectionKindMenu(phone);
}

async function chooseCampaignKind(
  phone: string,
  sessionId: string,
  kind: BusinessCollectionKind
) {
  await updateSession(sessionId, {
    state: ConversationState.COLLECT_CAMPAIGN_NAME,
    context: { businessCollectionKind: kind },
  });
  await sendText(
    phone,
    `What should this collection be called?\n\nExample: *September Estate Levy*`
  );
}

async function promptAmountMode(phone: string) {
  await sendButtons(
    phone,
    "Should everyone pay the same amount?",
    [
      { id: MENU_ACTIONS.COLLECT_AMOUNT_FIXED, title: "Fixed amount" },
      { id: MENU_ACTIONS.COLLECT_AMOUNT_FLEXIBLE, title: "Flexible amount" },
      { id: MENU_ACTIONS.CANCEL, title: "Cancel" },
    ]
  );
}

async function promptTarget(phone: string) {
  await sendButtons(
    phone,
    "Optional: set a total collection target. You can also skip this.",
    [
      { id: MENU_ACTIONS.COLLECT_TARGET_SKIP, title: "Skip target" },
      { id: MENU_ACTIONS.CANCEL, title: "Cancel" },
    ]
  );
  await sendText(phone, "Or send the target amount, e.g. 500000");
}

async function promptFrequency(phone: string) {
  await sendButtons(phone, "How often is this collected?", [
    { id: MENU_ACTIONS.COLLECT_FREQ_ONE_OFF, title: "One-off" },
    { id: MENU_ACTIONS.COLLECT_FREQ_MONTHLY, title: "Monthly" },
    { id: MENU_ACTIONS.CANCEL, title: "Cancel" },
  ]);
}

async function finishCampaignCreate(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  frequency: BusinessCollectionFrequency
) {
  if (
    !context.businessCollectionKind ||
    !context.businessCollectionName ||
    !context.businessCollectionAmountMode
  ) {
    await resetSession(sessionId);
    await sendText(phone, "Collection setup expired. Please create it again.");
    await sendCollectHome(phone, user);
    return;
  }

  try {
    const campaign = await createBusinessCollectionCampaign({
      owner: user,
      name: context.businessCollectionName,
      kind: context.businessCollectionKind as BusinessCollectionKind,
      frequency,
      amountMode:
        context.businessCollectionAmountMode as BusinessCollectionAmountMode,
      fixedAmountKobo: context.businessCollectionFixedAmountKobo,
      targetAmountKobo: context.businessCollectionTargetAmountKobo,
    });

    await resetSession(sessionId);
    await sendText(phone, "Collection created ✅");
    if (!canFundWallet(user)) {
      await sendText(
        phone,
        "You can set up and share this collection now, but online payments will remain unavailable until your Iwulo business account is verified."
      );
    }
    await sendBusinessCollectionDetails(phone, user, campaign.id);
  } catch (err) {
    console.error("Business collection create failed:", err);
    await sendText(phone, "I couldn't create that collection. Please try again.");
  }
}

async function sendMyCollections(phone: string, user: User) {
  if (!(await ensureBusinessOrPrompt(phone, user))) return;
  const campaigns = await listBusinessCollections(user.id);

  if (campaigns.length === 0) {
    await sendButtons(phone, "You haven't created any collections yet.", [
      { id: MENU_ACTIONS.COLLECT_CREATE, title: "Create collection" },
      { id: MENU_ACTIONS.COLLECT_POS, title: "My POS" },
      { id: MENU_ACTIONS.BACK_TO_MENU, title: "Main menu" },
    ]);
    return;
  }

  await sendList(phone, "*My Collections*", "Choose collection", [
    {
      title: "Active collections",
      rows: campaigns.map((campaign) => ({
        id: `${MENU_ACTIONS.COLLECT_OPEN_PREFIX}${campaign.id}`,
        title: campaign.name,
        description:
          `${businessCollectionKindLabel(campaign.kind)} · ` +
          `${businessCollectionFrequencyLabel(campaign.frequency)}`,
      })),
    },
  ]);
}

export async function sendBusinessCollectionDetails(
  phone: string,
  user: User,
  campaignId: string
) {
  try {
    const summary = await getBusinessCollectionSummary(user.id, campaignId);
    const campaign = summary.campaign;
    const recent = summary.recentPaid.length
      ? [
          "",
          "*Recent payments*",
          ...summary.recentPaid.map(
            (payment) =>
              `✅ ${payment.payerName}${payment.payerReference ? ` · ${payment.payerReference}` : ""} — ${formatNaira(payment.baseAmountKobo)}`
          ),
        ]
      : [];

    const amountLine =
      campaign.amountMode === BusinessCollectionAmountMode.FIXED
        ? `Payment amount: ${formatNaira(campaign.fixedAmountKobo ?? 0)}`
        : "Payment amount: Flexible";

    const lines = [
      `*${campaign.name}*`,
      `${businessCollectionKindLabel(campaign.kind)} · ${businessCollectionFrequencyLabel(campaign.frequency)}`,
      "",
      amountLine,
      `Cycle: ${summary.cycleKey}`,
      `Collected: *${formatNaira(summary.collectedKobo)}*`,
      `Successful payments: ${summary.paidCount}`,
      summary.pendingCount > 0 ? `Pending checkouts: ${summary.pendingCount}` : "",
      campaign.targetAmountKobo
        ? `Target: ${formatNaira(campaign.targetAmountKobo)}`
        : "",
      summary.outstandingKobo !== null
        ? `Outstanding to target: ${formatNaira(summary.outstandingKobo)}`
        : "",
      summary.platformFeeKobo > 0
        ? `Payer service fees: ${formatNaira(summary.platformFeeKobo)} (not included in your collections)`
        : "",
      ...recent,
      "",
      `Payment link: ${summary.publicUrl}`,
    ]
      .filter(Boolean)
      .join("\n");

    await sendText(phone, lines);
    await sendButtons(phone, "Manage this collection:", [
      {
        id: `${MENU_ACTIONS.COLLECT_SHARE_PREFIX}${campaign.id}`,
        title: "Share payment link",
      },
      { id: MENU_ACTIONS.COLLECT_MY, title: "My collections" },
      { id: MENU_ACTIONS.COLLECT_HOME, title: "Collect home" },
    ]);
  } catch {
    await sendText(phone, "I couldn't find that collection.");
    await sendCollectHome(phone, user);
  }
}

async function shareBusinessCollection(
  phone: string,
  user: User,
  campaignId: string
) {
  const summary = await getBusinessCollectionSummary(user.id, campaignId);
  const campaign = summary.campaign;
  const amount =
    campaign.amountMode === BusinessCollectionAmountMode.FIXED
      ? `Amount: ${formatNaira(campaign.fixedAmountKobo ?? 0)}\n`
      : "";

  const shareText = [
    `*${campaign.name}*`,
    amount.trim(),
    campaign.description ?? "",
    "",
    "Pay securely via Iwulo:",
    summary.publicUrl,
  ]
    .filter(Boolean)
    .join("\n");

  await sendCtaUrl(
    phone,
    `Share the payment link for *${campaign.name}*.`,
    "Share link",
    buildWhatsAppContactShareUrl(shareText)
  );
}

export async function tryHandleCollectIdleAction(
  phone: string,
  user: User,
  sessionId: string,
  rawInput: string
): Promise<boolean> {
  const input = rawInput.trim();
  const lower = input.toLowerCase();

  if (
    input === MENU_ACTIONS.COLLECT_PAYMENT ||
    input === MENU_ACTIONS.COLLECT_HOME ||
    lower === "collect" ||
    lower === "collections" ||
    lower === "iwulo collect"
  ) {
    await sendCollectHome(phone, user);
    return true;
  }

  if (input === MENU_ACTIONS.COLLECT_CREATE) {
    await startCampaignCreate(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.COLLECT_MY) {
    await sendMyCollections(phone, user);
    return true;
  }
  if (input === MENU_ACTIONS.COLLECT_POS || input === MENU_ACTIONS.COLLECT_NEW) {
    await startPosFlow(phone, user, sessionId);
    return true;
  }

  const kind = kindFromAction(input);
  if (kind) {
    await chooseCampaignKind(phone, sessionId, kind);
    return true;
  }

  if (input.startsWith(MENU_ACTIONS.COLLECT_OPEN_PREFIX)) {
    await sendBusinessCollectionDetails(
      phone,
      user,
      input.slice(MENU_ACTIONS.COLLECT_OPEN_PREFIX.length)
    );
    return true;
  }

  if (input.startsWith(MENU_ACTIONS.COLLECT_SHARE_PREFIX)) {
    await shareBusinessCollection(
      phone,
      user,
      input.slice(MENU_ACTIONS.COLLECT_SHARE_PREFIX.length)
    );
    return true;
  }

  return false;
}

export async function handleBusinessCollectSetupState(
  phone: string,
  user: User,
  sessionId: string,
  state: ConversationState,
  msg: InboundMessage,
  context: SessionContext
) {
  const input = getInput(msg).trim();

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    await sendCollectHome(phone, user);
    return;
  }

  if (state === ConversationState.COLLECT_CAMPAIGN_NAME) {
    if (input.length < 2) {
      await sendText(phone, "Give the collection a short name.");
      return;
    }
    await updateSession(sessionId, {
      state: ConversationState.COLLECT_CAMPAIGN_AMOUNT_MODE,
      context: { ...context, businessCollectionName: input.slice(0, 100) },
    });
    await promptAmountMode(phone);
    return;
  }

  if (state === ConversationState.COLLECT_CAMPAIGN_AMOUNT_MODE) {
    if (input === MENU_ACTIONS.COLLECT_AMOUNT_FIXED) {
      await updateSession(sessionId, {
        state: ConversationState.COLLECT_CAMPAIGN_AMOUNT,
        context: {
          ...context,
          businessCollectionAmountMode: BusinessCollectionAmountMode.FIXED,
        },
      });
      await sendText(phone, "How much should each person pay?\n\nExample: 15000");
      return;
    }
    if (input === MENU_ACTIONS.COLLECT_AMOUNT_FLEXIBLE) {
      const next = {
        ...context,
        businessCollectionAmountMode: BusinessCollectionAmountMode.FLEXIBLE,
      };
      await updateSession(sessionId, {
        state: ConversationState.COLLECT_CAMPAIGN_TARGET,
        context: next,
      });
      await promptTarget(phone);
      return;
    }
    await promptAmountMode(phone);
    return;
  }

  if (state === ConversationState.COLLECT_CAMPAIGN_AMOUNT) {
    const amountKobo = parseAmountToKobo(input);
    if (!amountKobo || amountKobo < 10_000) {
      await sendText(phone, "Enter at least ₦100. Example: 15000");
      return;
    }
    const next = {
      ...context,
      businessCollectionFixedAmountKobo: amountKobo,
    };
    await updateSession(sessionId, {
      state: ConversationState.COLLECT_CAMPAIGN_TARGET,
      context: next,
    });
    await promptTarget(phone);
    return;
  }

  if (state === ConversationState.COLLECT_CAMPAIGN_TARGET) {
    let targetAmountKobo: number | undefined;
    if (
      input !== MENU_ACTIONS.COLLECT_TARGET_SKIP &&
      input.toLowerCase() !== "skip"
    ) {
      const parsed = parseAmountToKobo(input);
      if (!parsed || parsed < 10_000) {
        await sendText(phone, "Send a target of at least ₦100, or tap Skip target.");
        return;
      }
      targetAmountKobo = parsed;
    }

    const next = {
      ...context,
      businessCollectionTargetAmountKobo: targetAmountKobo,
    };
    await updateSession(sessionId, {
      state: ConversationState.COLLECT_CAMPAIGN_FREQUENCY,
      context: next,
    });
    await promptFrequency(phone);
    return;
  }

  if (state === ConversationState.COLLECT_CAMPAIGN_FREQUENCY) {
    const frequency =
      input === MENU_ACTIONS.COLLECT_FREQ_MONTHLY
        ? BusinessCollectionFrequency.MONTHLY
        : input === MENU_ACTIONS.COLLECT_FREQ_ONE_OFF
          ? BusinessCollectionFrequency.ONE_OFF
          : null;

    if (!frequency) {
      await promptFrequency(phone);
      return;
    }
    await finishCampaignCreate(phone, user, sessionId, context, frequency);
  }
}

export async function handleCollectAmount(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg).trim();

  if (input === MENU_ACTIONS.CANCEL || input === MENU_ACTIONS.BACK_TO_MENU) {
    await resetSession(sessionId);
    await sendCollectHome(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.COLLECT_NEW || input === MENU_ACTIONS.COLLECT_POS) {
    await startPosFlow(phone, user, sessionId);
    return;
  }

  if (context.awaitingMonnifyBvn) {
    const bvn = input.replace(/\D/g, "");
    if (bvn.length !== 11) {
      await sendText(phone, t(lang, "kycEnterBvn"));
      return;
    }
    await deliverPosCard(phone, user, sessionId, bvn);
    return;
  }

  await startPosFlow(phone, user, sessionId);
}

export async function createCollectInvoiceFromAmount(
  phone: string,
  user: User,
  sessionId: string,
  _amountKobo: number,
  _note?: string
) {
  await startPosFlow(phone, user, sessionId);
}

/** Resend legacy POS card. */
export async function resendPosCard(phone: string, user: User, sessionId: string) {
  await startPosFlow(phone, user, sessionId);
}
