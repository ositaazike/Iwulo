import { ConversationState, type User } from "@prisma/client";

import { type SessionContext } from "../constants/discos.js";

import { getContext, resetSession, updateSession } from "../db/session.js";

import { billProvider } from "../services/vtpass.js";

import { sendButtons, sendText, type InboundMessage } from "../services/whatsapp.js";

import { formatNaira } from "../utils/helpers.js";

import {

  interpretMessage,

  mergeContextFromAi,

  type AiInterpretation,

} from "../services/ai.js";

import {

  getUserLanguage,

  meterAction,

  t,

  type Language,

} from "../i18n/index.js";

import {

  advanceToReviewOrder,

  handleFundWalletFlow,

  sendHistoryToUser,

  sendMainMenuToUser,

  sendMeterTypePrompt,

  sendAmountPrompt,

  startElectricityFlow,

} from "./router.js";

import {
  startCollectFlow,
} from "./collection-router.js";

import {
  startCryptoFlow,
  startCryptoFlowWithAmount,
} from "./crypto-router.js";

import { MENU_ACTIONS } from "./states.js";



const CONFIDENCE_THRESHOLD = 0.65;



function langOf(user: User): Language {

  return getUserLanguage(user);

}



export async function tryAiNavigation(

  msg: InboundMessage,

  user: User,

  session: { id: string; state: ConversationState; context: unknown }

): Promise<boolean> {

  if (msg.type !== "text" || !msg.text?.trim()) return false;



  const text = msg.text.trim();

  const context = getContext(session);

  const ai = await interpretMessage(text, session.state, context);

  const lang = langOf(user);



  if (ai.intent === "unknown" && ai.confidence < CONFIDENCE_THRESHOLD) {

    return false;

  }

  if (ai.confidence < CONFIDENCE_THRESHOLD && ai.reply) {

    await sendText(msg.from, ai.reply);

    return true;

  }

  const phone = msg.from;

  switch (ai.intent) {

    case "cancel":

      await resetSession(session.id);

      await sendText(phone, t(lang, "cancelled"));

      await sendMainMenuToUser(phone, user);

      return true;



    case "check_balance":

      await sendText(

        phone,

        t(lang, "balanceMessage", { balance: formatNaira(user.walletBalanceKobo) })

      );

      await sendMainMenuToUser(phone, user);

      return true;



    case "fund_wallet":

      await handleFundWalletFlow(phone, user, session.id);

      return true;



    case "collect_payment":
      await startCollectFlow(phone, user, session.id);
      return true;



    case "sell_crypto":

      if (ai.amountNaira && ai.amountNaira >= 1) {

        await startCryptoFlowWithAmount(

          phone,

          user,

          session.id,

          String(ai.amountNaira)

        );

        return true;

      }

      await startCryptoFlow(phone, user, session.id);

      return true;



    case "history":

      await sendHistoryToUser(phone, user);

      await sendMainMenuToUser(phone, user);

      return true;



    case "help":

      await sendText(phone, t(lang, "helpText"));

      await sendMainMenuToUser(phone, user);

      return true;

    case "view_budget": {
      const { sendBudgetSummaryToUser } = await import("../services/budget-display.js");
      await sendBudgetSummaryToUser(phone, user);
      return true;
    }

    case "start_budget_coach": {
      const { beginBudgetCoach } = await import("./budget-coach-router.js");
      await beginBudgetCoach(phone, user, session.id);
      return true;
    }

    case "view_spending": {
      const { sendMoneyPictureToUser } = await import("../services/money-picture.js");
      await sendMoneyPictureToUser(phone, user);
      return true;
    }

    case "view_ledger": {
      const { sendHouseholdLedger } = await import("./household-expense-router.js");
      await sendHouseholdLedger(phone, user);
      return true;
    }

    case "log_expense": {
      await sendText(phone, t(lang, "aiLogExpenseHint"));
      return true;
    }

    case "rename_household": {
      const { applyHouseholdRename, beginHouseholdRename } = await import(
        "./household-budget-router.js"
      );
      if (ai.householdName) {
        await applyHouseholdRename(phone, user, session.id, ai.householdName);
      } else {
        await beginHouseholdRename(phone, user, session.id);
      }
      return true;
    }

    case "create_household": {
      const household = await import("./household-budget-router.js");
      if (ai.householdName) {
        const { createHousehold, HouseholdError } = await import("../services/household.js");
        try {
          const created = await createHousehold(user.id, ai.householdName);
          await resetSession(session.id);
          await sendText(
            phone,
            t(lang, "householdCreated", {
              name: created.name,
              code: created.inviteCode,
            })
          );
          const { sendHouseholdInviteShare } = await import("../services/household-invite.js");
          await sendHouseholdInviteShare(phone, lang, {
            familyName: created.name,
            inviteCode: created.inviteCode,
          });
        } catch (err) {
          if (err instanceof HouseholdError && err.code === "ALREADY_IN_HOUSEHOLD") {
            await household.applyHouseholdRename(
              phone,
              user,
              session.id,
              ai.householdName
            );
          } else {
            await household.handleHouseholdBudgetAction(
              phone,
              user,
              session.id,
              MENU_ACTIONS.BUDGET_FAMILY_CREATE
            );
          }
        }
      } else {
        await household.handleHouseholdBudgetAction(
          phone,
          user,
          session.id,
          MENU_ACTIONS.BUDGET_FAMILY_CREATE
        );
      }
      return true;
    }

    case "join_household": {
      const household = await import("./household-budget-router.js");
      if (ai.householdName) {
        await household.handleHouseholdJoin(phone, user, session.id, {
          id: "ai-join",
          from: phone,
          type: "text",
          text: `join ${ai.householdName}`,
        });
      } else {
        await household.handleHouseholdBudgetAction(
          phone,
          user,
          session.id,
          MENU_ACTIONS.BUDGET_FAMILY_JOIN
        );
      }
      return true;
    }

    case "confirm":

      if (session.state === ConversationState.CONFIRM_METER) {

        const merged = mergeContextFromAi(context, ai);

        await updateSession(session.id, {

          state: ConversationState.ENTER_AMOUNT,

          context: merged,

        });

        await sendAmountPrompt(phone, user, merged.meterType ?? "prepaid");

        return true;

      }

      return false;



    case "buy_electricity":

      return handleBuyIntent(phone, user, session.id, session.state, context, ai);



    default:

      return false;

  }

}



async function handleBuyIntent(

  phone: string,

  user: User,

  sessionId: string,

  currentState: ConversationState,

  context: SessionContext,

  ai: AiInterpretation

): Promise<boolean> {

  const lang = langOf(user);

  const switchingFromOtherService =
    context.productType === "airtime" || context.productType === "data";

  if (switchingFromOtherService) {
    await resetSession(sessionId);
    context = { productType: "electricity" };
  }

  const merged = mergeContextFromAi(context, ai);
  merged.productType = "electricity";



  if (!merged.discoId) {

    if (ai.confidence >= CONFIDENCE_THRESHOLD) {

      await sendText(phone, t(lang, "gotItBuyElectricity"));

    }

    await startElectricityFlow(phone, user, sessionId);

    return true;

  }



  if (!merged.meterType) {

    await updateSession(sessionId, {

      state: ConversationState.SELECT_METER_TYPE,

      context: merged,

    });

    await sendText(

      phone,

      t(lang, "prepaidOrPostpaid", { disco: merged.discoName ?? "" })

    );

    await sendMeterTypePrompt(phone, user, merged.discoName!);

    return true;

  }



  if (!merged.meterNumber) {

    await updateSession(sessionId, {

      state: ConversationState.ENTER_METER,

      context: merged,

    });

    await sendText(

      phone,

      t(lang, "enterMeter", {

        meterType: t(lang, merged.meterType),

        disco: merged.discoName ?? "",

      })

    );

    return true;

  }



  const needsVerification =

    !merged.customerName ||

    merged.meterNumber !== context.meterNumber ||

    currentState !== ConversationState.CONFIRM_METER;



  if (needsVerification) {

    await sendText(phone, t(lang, "verifyingMeter"));

    const verification = await billProvider.verifyMeter({

      serviceId: merged.serviceId!,

      meterNumber: merged.meterNumber,

      meterType: merged.meterType,

    });



    if (!verification.success) {

      await updateSession(sessionId, {

        state: ConversationState.ENTER_METER,

        context: { ...merged, meterNumber: undefined, customerName: undefined },

      });

      await sendText(

        phone,

        verification.error ?? t(lang, "meterVerificationFailed")

      );

      return true;

    }



    merged.customerName = verification.customerName;

    merged.customerAddress = verification.customerAddress;



    if (!merged.amountKobo) {

      await updateSession(sessionId, {

        state: ConversationState.CONFIRM_METER,

        context: merged,

      });

      const action = meterAction(lang, merged.meterType);

      await sendButtons(

        phone,

        `*${t(lang, "meterVerified", {

          name: verification.customerName ?? "N/A",

          disco: merged.discoName ?? "",

          meter: merged.meterNumber,

          type: t(lang, merged.meterType),

          address: verification.customerAddress

            ? `\n${t(lang, "address")}: ${verification.customerAddress}\n`

            : "",

        })}*\n\n${t(lang, "enterAmount", { action })}`,

        [

          { id: MENU_ACTIONS.CONFIRM_METER, title: t(lang, "chooseAmount") },

          { id: MENU_ACTIONS.REENTER_METER, title: t(lang, "wrongMeter") },

          { id: MENU_ACTIONS.CANCEL, title: t(lang, "cancel") },

        ]

      );

      return true;

    }

  }



  if (!merged.amountKobo) {

    await updateSession(sessionId, {

      state: ConversationState.ENTER_AMOUNT,

      context: merged,

    });

    await sendAmountPrompt(phone, user, merged.meterType!);

    return true;

  }



  if (merged.amountKobo < 10_000) {

    await sendText(phone, t(lang, "minimumAmount"));

    return true;

  }



  await advanceToReviewOrder(phone, user, sessionId, merged);

  return true;

}

