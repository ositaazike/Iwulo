import {
  CircleContributionStatus,
  CircleFrequency,
  CircleRole,
  CircleType,
  ConversationState,
  type User,
} from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { resetSession, updateSession } from "../db/session.js";
import { getUserLanguage } from "../i18n/index.js";
import {
  circleFrequencyLabel,
  circleTypeLabel,
  createCircle,
  createCirclePaymentRequest,
  getCircleSummary,
  joinCircle,
  listUserCircles,
} from "../services/circles.js";
import { deliverPaymentLink } from "../services/contactless-pay.js";
import {
  buildWhatsAppContactShareUrl,
  sendButtons,
  sendCtaUrl,
  sendList,
  sendText,
  type InboundMessage,
} from "../services/whatsapp.js";
import { formatNaira, parseAmountToKobo } from "../utils/helpers.js";
import { MENU_ACTIONS } from "./states.js";

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function displayName(user: {
  displayName?: string | null;
  kycFirstName?: string | null;
  phone: string;
}): string {
  return user.displayName?.trim() || user.kycFirstName?.trim() || user.phone.slice(-4);
}

export async function sendCirclesMenu(phone: string, user: User) {
  await sendList(
    phone,
    "*Iwulo Circles*\nSave, contribute and organise money together on WhatsApp.",
    "Open Circles",
    [
      {
        title: "Circles",
        rows: [
          {
            id: MENU_ACTIONS.CIRCLE_CREATE,
            title: "Create a Circle",
            description: "Ajo, savings goal or joint contribution",
          },
          {
            id: MENU_ACTIONS.CIRCLE_JOIN,
            title: "Join a Circle",
            description: "Use an invite code",
          },
          {
            id: MENU_ACTIONS.CIRCLE_MY,
            title: "My Circles",
            description: "View contribution status and activity",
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

async function startCircleCreate(phone: string) {
  await sendButtons(phone, "*Create a Circle*\nWhat kind of contribution is this?", [
    { id: MENU_ACTIONS.CIRCLE_TYPE_AJO, title: "Ajo / Esusu" },
    { id: MENU_ACTIONS.CIRCLE_TYPE_GOAL, title: "Savings goal" },
    { id: MENU_ACTIONS.CIRCLE_TYPE_CONTRIBUTION, title: "Joint contribution" },
  ]);
}

async function selectCircleType(
  phone: string,
  sessionId: string,
  type: CircleType
) {
  await updateSession(sessionId, {
    state: ConversationState.CIRCLE_ENTER_NAME,
    context: { circleType: type },
  });
  const example =
    type === CircleType.AJO
      ? "e.g. Friends Monthly Ajo"
      : type === CircleType.GOAL
        ? "e.g. December Trip"
        : "e.g. Generator Contribution";
  await sendText(phone, `What should we call this Circle?\n\n${example}`);
}

async function promptFrequency(phone: string, context: SessionContext) {
  await sendButtons(
    phone,
    `How often should members contribute to *${context.circleName ?? "this Circle"}*?`,
    [
      { id: MENU_ACTIONS.CIRCLE_FREQ_WEEKLY, title: "Weekly" },
      { id: MENU_ACTIONS.CIRCLE_FREQ_MONTHLY, title: "Monthly" },
      { id: MENU_ACTIONS.CIRCLE_FREQ_ONE_OFF, title: "One-off" },
    ]
  );
}

async function finishCreate(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  frequency: CircleFrequency
) {
  if (
    !context.circleType ||
    !context.circleName ||
    !context.circleContributionAmountKobo
  ) {
    await resetSession(sessionId);
    await sendText(phone, "Circle setup expired. Please create it again.");
    await sendCirclesMenu(phone, user);
    return;
  }

  const circle = await createCircle({
    creatorId: user.id,
    name: context.circleName,
    type: context.circleType as CircleType,
    frequency,
    contributionAmountKobo: context.circleContributionAmountKobo,
    targetAmountKobo: context.circleTargetAmountKobo,
  });

  await resetSession(sessionId);
  await sendText(
    phone,
    [
      "Circle created ✅",
      "",
      `*${circle.name}*`,
      `Type: ${circleTypeLabel(circle.type)}`,
      `Contribution: ${formatNaira(circle.contributionAmountKobo)}`,
      `Frequency: ${circleFrequencyLabel(circle.frequency)}`,
      circle.targetAmountKobo
        ? `Target: ${formatNaira(circle.targetAmountKobo)}`
        : "",
      `Invite code: *${circle.inviteCode}*`,
    ]
      .filter(Boolean)
      .join("\n")
  );
  await sendCircleDetails(phone, user, circle.id);
}

async function sendMyCircles(phone: string, user: User) {
  const memberships = await listUserCircles(user.id);
  if (memberships.length === 0) {
    await sendButtons(
      phone,
      "You haven't joined any Circles yet.",
      [
        { id: MENU_ACTIONS.CIRCLE_CREATE, title: "Create one" },
        { id: MENU_ACTIONS.CIRCLE_JOIN, title: "Join one" },
        { id: MENU_ACTIONS.BACK_TO_MENU, title: "Main menu" },
      ]
    );
    return;
  }

  await sendList(phone, "*My Circles*", "Choose Circle", [
    {
      title: "Active Circles",
      rows: memberships.map((membership) => ({
        id: `${MENU_ACTIONS.CIRCLE_OPEN_PREFIX}${membership.circle.id}`,
        title: membership.circle.name,
        description:
          `${circleTypeLabel(membership.circle.type)} · ` +
          `${formatNaira(membership.circle.contributionAmountKobo)} · ` +
          `${membership.circle._count.members} member${membership.circle._count.members === 1 ? "" : "s"}`,
      })),
    },
  ]);
}

export async function sendCircleDetails(phone: string, user: User, circleId: string) {
  try {
    const summary = await getCircleSummary(user.id, circleId);
    const circle = summary.membership.circle;
    const paidMemberIds = new Set(
      summary.contributions
        .filter((c) => c.status === CircleContributionStatus.PAID)
        .map((c) => c.memberId)
    );

    const memberLines = circle.members.slice(0, 8).map((member) => {
      const paid = paidMemberIds.has(member.id) ? "✅" : "○";
      const role = member.role === CircleRole.ORGANIZER ? " · organiser" : "";
      return `${paid} ${displayName(member.user)}${role}`;
    });

    const currentPot = circle.contributionAmountKobo * summary.memberCount;
    const body = [
      `*${circle.name}*`,
      `${circleTypeLabel(circle.type)} · ${circleFrequencyLabel(circle.frequency)}`,
      "",
      `Contribution: *${formatNaira(circle.contributionAmountKobo)}*`,
      `Current cycle: ${summary.cycleKey}`,
      circle.type === CircleType.AJO
        ? `Current pot: ${formatNaira(currentPot)}`
        : circle.targetAmountKobo
          ? `Goal: ${formatNaira(circle.targetAmountKobo)}`
          : "",
      `Received this cycle: ${formatNaira(summary.totalPaidKobo)}`,
      `Members paid: ${summary.paidCount}/${summary.memberCount}`,
      "",
      ...memberLines,
      circle.members.length > 8 ? `…and ${circle.members.length - 8} more` : "",
      "",
      `Invite code: *${circle.inviteCode}*`,
    ]
      .filter(Boolean)
      .join("\n");

    await sendText(phone, body);
    await sendButtons(phone, "What would you like to do?", [
      {
        id: `${MENU_ACTIONS.CIRCLE_PAY_PREFIX}${circle.id}`,
        title: "Pay contribution",
      },
      {
        id: `${MENU_ACTIONS.CIRCLE_SHARE_PREFIX}${circle.id}`,
        title: "Share invite",
      },
      { id: MENU_ACTIONS.CIRCLE_MY, title: "My Circles" },
    ]);
  } catch {
    await sendText(phone, "I couldn't find that Circle.");
    await sendCirclesMenu(phone, user);
  }
}

async function shareCircle(phone: string, user: User, circleId: string) {
  const summary = await getCircleSummary(user.id, circleId);
  const circle = summary.membership.circle;
  const shareText = [
    `You're invited to join *${circle.name}* on Iwulo.`,
    "",
    `Type: ${circleTypeLabel(circle.type)}`,
    `Contribution: ${formatNaira(circle.contributionAmountKobo)}`,
    `Frequency: ${circleFrequencyLabel(circle.frequency)}`,
    "",
    `Invite code: ${circle.inviteCode}`,
    "",
    `Open Iwulo and send: join circle ${circle.inviteCode}`,
  ].join("\n");

  await sendCtaUrl(
    phone,
    `Share *${circle.name}* with people you want to invite.`,
    "Share invite",
    buildWhatsAppContactShareUrl(shareText)
  );
}

async function payCircleContribution(phone: string, user: User, circleId: string) {
  try {
    const { invoice } = await createCirclePaymentRequest(user, circleId);
    const lang = getUserLanguage(user);
    await sendText(
      phone,
      `Contribution request created. Reference: *${invoice.reference}*`
    );
    if (invoice.checkoutUrl) {
      await deliverPaymentLink(
        phone,
        lang,
        invoice.amountKobo,
        invoice.reference,
        invoice.checkoutUrl
      );
    } else {
      await sendText(
        phone,
        "A QR payment request was created. Open the payment QR from Iwulo to continue."
      );
    }
  } catch (err) {
    const code = err instanceof Error ? err.message : "UNKNOWN";
    if (code === "CIRCLE_PAYMENTS_DISABLED") {
      await sendText(
        phone,
        "Circle payment collection is currently in controlled rollout. Circle creation, invites and contribution tracking are active; online contribution payments remain off on this environment."
      );
      return;
    }
    if (code === "CIRCLE_ALREADY_PAID") {
      await sendText(phone, "Your contribution for this cycle is already marked paid ✅");
      await sendCircleDetails(phone, user, circleId);
      return;
    }
    if (code === "KYC_REQUIRED") {
      await sendText(
        phone,
        "The Circle organiser needs a verified Iwulo collection account before online contributions can be collected."
      );
      return;
    }
    console.error("Circle payment request failed:", err);
    await sendText(phone, "I couldn't start that contribution payment. Please try again.");
  }
}

async function processJoinCode(
  phone: string,
  user: User,
  sessionId: string,
  code: string
) {
  try {
    const result = await joinCircle(user.id, code);
    await resetSession(sessionId);
    await sendText(
      phone,
      result.alreadyMember
        ? `You're already a member of *${result.circle.name}*.`
        : `Joined *${result.circle.name}* ✅`
    );
    await sendCircleDetails(phone, user, result.circle.id);
  } catch (err) {
    const codeName = err instanceof Error ? err.message : "UNKNOWN";
    if (codeName === "CIRCLE_FULL") {
      await sendText(phone, "That Circle is already full.");
    } else {
      await sendText(phone, "I couldn't find an active Circle with that invite code.");
    }
  }
}

export async function tryHandleCircleIdleAction(
  phone: string,
  user: User,
  sessionId: string,
  rawInput: string
): Promise<boolean> {
  const input = rawInput.trim();
  const lower = input.toLowerCase();

  if (
    input === MENU_ACTIONS.CIRCLES_MENU ||
    lower === "circles" ||
    lower === "ajo" ||
    lower === "esusu" ||
    lower === "adashe"
  ) {
    await sendCirclesMenu(phone, user);
    return true;
  }

  if (input === MENU_ACTIONS.CIRCLE_CREATE) {
    await startCircleCreate(phone);
    return true;
  }
  if (input === MENU_ACTIONS.CIRCLE_JOIN) {
    await updateSession(sessionId, {
      state: ConversationState.CIRCLE_ENTER_INVITE,
      context: {},
    });
    await sendText(phone, "Send the Circle invite code.");
    return true;
  }
  if (input === MENU_ACTIONS.CIRCLE_MY) {
    await sendMyCircles(phone, user);
    return true;
  }

  const typeMap: Record<string, CircleType> = {
    [MENU_ACTIONS.CIRCLE_TYPE_AJO]: CircleType.AJO,
    [MENU_ACTIONS.CIRCLE_TYPE_GOAL]: CircleType.GOAL,
    [MENU_ACTIONS.CIRCLE_TYPE_CONTRIBUTION]: CircleType.CONTRIBUTION,
  };
  if (typeMap[input]) {
    await selectCircleType(phone, sessionId, typeMap[input]);
    return true;
  }

  if (input.startsWith(MENU_ACTIONS.CIRCLE_OPEN_PREFIX)) {
    await sendCircleDetails(
      phone,
      user,
      input.slice(MENU_ACTIONS.CIRCLE_OPEN_PREFIX.length)
    );
    return true;
  }
  if (input.startsWith(MENU_ACTIONS.CIRCLE_SHARE_PREFIX)) {
    await shareCircle(
      phone,
      user,
      input.slice(MENU_ACTIONS.CIRCLE_SHARE_PREFIX.length)
    );
    return true;
  }
  if (input.startsWith(MENU_ACTIONS.CIRCLE_PAY_PREFIX)) {
    await payCircleContribution(
      phone,
      user,
      input.slice(MENU_ACTIONS.CIRCLE_PAY_PREFIX.length)
    );
    return true;
  }

  const joinMatch = input.match(/^join\s+(?:circle\s+)?([a-z0-9]{4,10})$/i);
  if (joinMatch) {
    await processJoinCode(phone, user, sessionId, joinMatch[1]);
    return true;
  }

  return false;
}

export async function handleCircleSetupState(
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
    await sendCirclesMenu(phone, user);
    return;
  }

  if (state === ConversationState.CIRCLE_ENTER_INVITE) {
    await processJoinCode(phone, user, sessionId, input);
    return;
  }

  if (state === ConversationState.CIRCLE_ENTER_NAME) {
    if (input.length < 2) {
      await sendText(phone, "Give the Circle a short name.");
      return;
    }
    await updateSession(sessionId, {
      state: ConversationState.CIRCLE_ENTER_AMOUNT,
      context: { ...context, circleName: input.slice(0, 80) },
    });
    await sendText(
      phone,
      "How much should each member contribute?\n\nExample: 20000"
    );
    return;
  }

  if (state === ConversationState.CIRCLE_ENTER_AMOUNT) {
    const amountKobo = parseAmountToKobo(input);
    if (!amountKobo || amountKobo < 10_000) {
      await sendText(phone, "Enter at least ₦100. Example: 20000");
      return;
    }
    const next = { ...context, circleContributionAmountKobo: amountKobo };

    if (context.circleType === CircleType.CONTRIBUTION) {
      await finishCreate(phone, user, sessionId, next, CircleFrequency.ONE_OFF);
      return;
    }

    if (context.circleType === CircleType.GOAL) {
      await updateSession(sessionId, {
        state: ConversationState.CIRCLE_ENTER_TARGET,
        context: next,
      });
      await sendText(
        phone,
        "What is the total savings target?\n\nExample: 500000"
      );
      return;
    }

    await updateSession(sessionId, {
      state: ConversationState.CIRCLE_ENTER_FREQUENCY,
      context: next,
    });
    await promptFrequency(phone, next);
    return;
  }

  if (state === ConversationState.CIRCLE_ENTER_TARGET) {
    const targetKobo = parseAmountToKobo(input);
    if (
      !targetKobo ||
      targetKobo < (context.circleContributionAmountKobo ?? 0)
    ) {
      await sendText(
        phone,
        "Enter a target that is at least one contribution amount."
      );
      return;
    }
    const next = { ...context, circleTargetAmountKobo: targetKobo };
    await updateSession(sessionId, {
      state: ConversationState.CIRCLE_ENTER_FREQUENCY,
      context: next,
    });
    await promptFrequency(phone, next);
    return;
  }

  if (state === ConversationState.CIRCLE_ENTER_FREQUENCY) {
    const map: Record<string, CircleFrequency> = {
      [MENU_ACTIONS.CIRCLE_FREQ_WEEKLY]: CircleFrequency.WEEKLY,
      [MENU_ACTIONS.CIRCLE_FREQ_MONTHLY]: CircleFrequency.MONTHLY,
      [MENU_ACTIONS.CIRCLE_FREQ_ONE_OFF]: CircleFrequency.ONE_OFF,
    };
    const frequency = map[input];
    if (!frequency) {
      await promptFrequency(phone, context);
      return;
    }
    await finishCreate(phone, user, sessionId, context, frequency);
  }
}
