import { ConversationState, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import {
  EDUCATION_EXAMS,
  getEducationExamById,
  isJambExam,
} from "../constants/education.js";
import { updateSession } from "../db/session.js";
import { billProvider } from "../services/vtpass.js";
import { sendButtons, sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import { formatNaira } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { withNavigationHint } from "./navigation.js";
import { showReviewOrder } from "./order-review.js";
import {
  EDUCATION_EXAM_PREFIX,
  EDUCATION_PLAN_PREFIX,
  MENU_ACTIONS,
} from "./states.js";

async function goMainMenu(phone: string, user: User) {
  const { sendMainMenuToUser } = await import("./router.js");
  await sendMainMenuToUser(phone, user);
}

function getInput(msg: InboundMessage): string {
  return msg.text ?? msg.buttonId ?? msg.listId ?? "";
}

function langOf(user: User): Language {
  return getUserLanguage(user);
}

export async function startEducationFlow(phone: string, user: User, sessionId: string) {
  await updateSession(sessionId, {
    state: ConversationState.SELECT_EDUCATION,
    context: { productType: "education" },
  });
  await sendEducationExamList(phone, user);
}

async function sendEducationExamList(phone: string, user: User) {
  const lang = langOf(user);
  await sendList(phone, t(lang, "selectEducationExam"), t(lang, "chooseExam"), [
    {
      title: t(lang, "chooseExam"),
      rows: EDUCATION_EXAMS.map((exam) => ({
        id: `${EDUCATION_EXAM_PREFIX}${exam.id}`,
        title: exam.name.slice(0, 24),
        description: exam.description.slice(0, 72),
      })),
    },
  ]);
}

export async function handleSelectEducation(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    const { resetSession } = await import("../db/session.js");
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  if (!input.startsWith(EDUCATION_EXAM_PREFIX)) {
    await sendText(phone, withNavigationHint(lang, t(lang, "selectEducationHint")));
    await sendEducationExamList(phone, user);
    return;
  }

  const examId = input.slice(EDUCATION_EXAM_PREFIX.length);
  const exam = getEducationExamById(examId);
  if (!exam) {
    await sendText(phone, withNavigationHint(lang, t(lang, "invalidEducationExam")));
    await sendEducationExamList(phone, user);
    return;
  }

  await sendEducationPlanList(phone, user, sessionId, {
    ...context,
    productType: "education",
    educationExamId: exam.id,
    educationExamName: exam.name,
    serviceId: exam.serviceId,
  });
}

async function sendEducationPlanList(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext
) {
  const lang = langOf(user);
  await sendText(phone, t(lang, "loadingEducationPlans"));

  const plans = await billProvider.getDataVariations(context.serviceId!);

  if (plans.length === 0) {
    await sendText(phone, t(lang, "educationPlansUnavailable"));
    const { resetSession } = await import("../db/session.js");
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.SELECT_EDUCATION_PLAN,
    context: {
      ...context,
      dataPlans: plans.map((p) => ({
        variationCode: p.variationCode,
        name: p.name,
        amountKobo: Math.round(p.amountNaira * 100),
      })),
    },
  });

  const rows = plans.slice(0, 10).map((p) => ({
    id: `${EDUCATION_PLAN_PREFIX}${p.variationCode}|${Math.round(p.amountNaira * 100)}`,
    title: p.name.slice(0, 24),
    description: formatNaira(Math.round(p.amountNaira * 100)),
  }));

  await sendList(phone, t(lang, "selectEducationPlan"), t(lang, "choosePlan"), [
    { title: context.educationExamName ?? "Exam", rows },
  ]);
}

export async function handleSelectEducationPlan(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    const { resetSession } = await import("../db/session.js");
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  if (!input.startsWith(EDUCATION_PLAN_PREFIX)) {
    await sendText(phone, withNavigationHint(lang, t(lang, "selectEducationPlanHint")));
    await sendEducationPlanList(phone, user, sessionId, context);
    return;
  }

  const payload = input.slice(EDUCATION_PLAN_PREFIX.length);
  const pipeIdx = payload.lastIndexOf("|");
  const variationCode = pipeIdx >= 0 ? payload.slice(0, pipeIdx) : payload;
  const amountKobo = pipeIdx >= 0 ? parseInt(payload.slice(pipeIdx + 1), 10) : 0;

  const plan = context.dataPlans?.find((p) => p.variationCode === variationCode);

  if (!variationCode || !amountKobo) {
    await sendText(phone, withNavigationHint(lang, t(lang, "invalidEducationPlan")));
    return;
  }

  const updated: SessionContext = {
    ...context,
    variationCode,
    amountKobo: plan?.amountKobo ?? amountKobo,
    planName: plan?.name ?? variationCode,
    quantity: 1,
  };

  if (isJambExam(context.educationExamId)) {
    await updateSession(sessionId, {
      state: ConversationState.ENTER_JAMB_PROFILE,
      context: updated,
    });
    await sendText(phone, t(lang, "enterJambProfile"));
    await sendText(phone, t(lang, "enterJambProfileHint"));
    return;
  }

  await showReviewOrder(phone, user, sessionId, updated);
}

export async function handleEnterJambProfile(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg).trim();

  if (input === MENU_ACTIONS.CANCEL) {
    const { resetSession } = await import("../db/session.js");
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  const profileId = input.replace(/\D/g, "");
  if (profileId.length < 8) {
    await sendText(phone, withNavigationHint(lang, t(lang, "enterJambProfileHint")));
    return;
  }

  await sendText(phone, t(lang, "verifyingJambProfile"));

  const verify = await billProvider.verifyJambProfile({
    profileId,
    variationCode: context.variationCode!,
  });

  if (!verify.success) {
    await sendText(phone, verify.error ?? t(lang, "jambProfileFailed"));
    return;
  }

  const updated: SessionContext = {
    ...context,
    jambProfileId: profileId,
    jambProfileName: verify.customerName,
  };

  await updateSession(sessionId, {
    state: ConversationState.CONFIRM_JAMB_PROFILE,
    context: updated,
  });

  const confirmText = verify.customerName
    ? t(lang, "jambProfileVerified", { name: verify.customerName, profileId })
    : t(lang, "confirmJambProfile", { profileId });

  await sendButtons(phone, confirmText, [
    { id: MENU_ACTIONS.CONFIRM, title: t(lang, "yesContinue") },
    { id: MENU_ACTIONS.REENTER_METER, title: t(lang, "reenterMeter") },
    { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },
  ]);
}

export async function handleConfirmJambProfile(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL) {
    const { resetSession } = await import("../db/session.js");
    await resetSession(sessionId);
    await goMainMenu(phone, user);
    return;
  }

  if (input === MENU_ACTIONS.REENTER_METER) {
    await updateSession(sessionId, {
      state: ConversationState.ENTER_JAMB_PROFILE,
      context,
    });
    await sendText(phone, t(lang, "enterJambProfile"));
    return;
  }

  if (input !== MENU_ACTIONS.CONFIRM) {
    await sendText(phone, t(lang, "confirmOrReenter"));
    return;
  }

  await showReviewOrder(phone, user, sessionId, context);
}
