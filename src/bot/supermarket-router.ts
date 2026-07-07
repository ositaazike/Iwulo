import { ConversationState, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { isSupermarketEnabled } from "../config/env.js";
import { updateSession } from "../db/session.js";
import {
  addToCart,
  getCartLines,
  getCartTotalKobo,
  getProductsByCategory,
  listCategories,
  searchProducts,
  validateCartStock,
} from "../services/supermarket-inventory.js";
import { sendText, type InboundMessage } from "../services/whatsapp.js";
import { formatNaira } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { withNavigationHint } from "./navigation.js";
import { showReviewOrder } from "./order-review.js";
import { MENU_ACTIONS } from "./states.js";
import type { SupermarketProduct } from "@prisma/client";

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return (msg.text ?? msg.buttonId ?? msg.listId ?? "").trim();
}

async function goMainMenu(phone: string, user: User) {
  const { sendMainMenuToUser } = await import("./router.js");
  await sendMainMenuToUser(phone, user);
}

function formatProductLine(index: number, p: SupermarketProduct): string {
  const price = formatNaira(p.priceKobo);
  const stock = p.stock > 0 ? "🟢" : "🔴";
  const icon = p.image && p.image.length <= 4 ? `${p.image} ` : "";
  return `${index}. ${icon}${p.name} — ${price}/${p.unit} · ${p.category} ${p.floor} ${stock}`;
}

function setBrowseResults(context: SessionContext, products: SupermarketProduct[]): SessionContext {
  return {
    ...context,
    supermarketBrowseIds: products.map((p) => p.id),
  };
}

export async function startSupermarketFlow(phone: string, user: User, sessionId: string) {
  if (!isSupermarketEnabled()) {
    await sendText(phone, t(langOf(user), "supermarketUnavailable"));
    await goMainMenu(phone, user);
    return;
  }

  const lang = langOf(user);
  await updateSession(sessionId, {
    state: ConversationState.SUPERMARKET_MENU,
    context: { productType: "supermarket", supermarketBrowseIds: [] },
  });

  await sendSupermarketMenu(phone, lang);
}

async function sendSupermarketMenu(phone: string, lang: Language) {
  await sendText(
    phone,
    withNavigationHint(
      lang,
      t(lang, "supermarketWelcome")
    )
  );
}

export async function handleSupermarketMenu(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg).toLowerCase();

  if (input === MENU_ACTIONS.CANCEL || input === "menu") {
    await goMainMenu(phone, user);
    return;
  }

  const addMatch = input.match(/^(\d+)x(\d+)$/i);
  if (addMatch) {
    await handleAddToCart(phone, user, sessionId, context, parseInt(addMatch[1], 10), parseInt(addMatch[2], 10));
    return;
  }

  if (input === "1" || input === "browse") {
    const categories = await listCategories();
    if (categories.length === 0) {
      await sendText(phone, t(lang, "supermarketNoProducts"));
      return;
    }
    const list = categories.map((c, i) => `${i + 1}. ${c}`).join("\n");
    await updateSession(sessionId, {
      state: ConversationState.SUPERMARKET_BROWSE,
      context: { ...context, supermarketCategories: categories },
    });
    await sendText(phone, `${t(lang, "supermarketBrowsePrompt")}\n\n${list}`);
    return;
  }

  if (input === "2" || input === "search") {
    await updateSession(sessionId, {
      state: ConversationState.SUPERMARKET_SEARCH,
      context,
    });
    await sendText(phone, t(lang, "supermarketSearchPrompt"));
    return;
  }

  if (input === "3" || input === "cart") {
    await showCart(phone, user, sessionId, context);
    return;
  }

  if (input === "4" || input === "pay") {
    await startCheckout(phone, user, sessionId, context);
    return;
  }

  if (input === "5" || input === "help") {
    await sendText(phone, t(lang, "supermarketHelp"));
    return;
  }

  await sendText(phone, t(lang, "supermarketInvalidOption"));
  await sendSupermarketMenu(phone, lang);
}

export async function handleSupermarketBrowse(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  const addMatch = input.match(/^(\d+)x(\d+)$/i);
  if (addMatch) {
    await handleAddToCart(phone, user, sessionId, context, parseInt(addMatch[1], 10), parseInt(addMatch[2], 10));
    return;
  }

  if (input === "0" || input.toLowerCase() === "back") {
    await updateSession(sessionId, { state: ConversationState.SUPERMARKET_MENU, context });
    await sendSupermarketMenu(phone, lang);
    return;
  }

  const categories = context.supermarketCategories ?? [];
  const catIndex = parseInt(input, 10) - 1;
  if (!Number.isFinite(catIndex) || catIndex < 0 || catIndex >= categories.length) {
    await sendText(phone, t(lang, "supermarketInvalidOption"));
    return;
  }

  const category = categories[catIndex];
  const products = await getProductsByCategory(category);
  if (products.length === 0) {
    await sendText(phone, t(lang, "supermarketNoProducts"));
    return;
  }

  const lines = products.map((p, i) => formatProductLine(i + 1, p));
  const nextContext = setBrowseResults(context, products);
  await updateSession(sessionId, { context: nextContext });
  await sendText(
    phone,
    `${t(lang, "supermarketResultsHeader", { category })}\n\n${lines.join("\n")}\n\n${t(lang, "supermarketAddHint")}`
  );
}

export async function handleSupermarketSearch(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg);

  const addMatch = input.match(/^(\d+)x(\d+)$/i);
  if (addMatch) {
    await handleAddToCart(phone, user, sessionId, context, parseInt(addMatch[1], 10), parseInt(addMatch[2], 10));
    return;
  }

  if (input === "0" || input.toLowerCase() === "back") {
    await updateSession(sessionId, { state: ConversationState.SUPERMARKET_MENU, context });
    await sendSupermarketMenu(phone, lang);
    return;
  }

  const products = await searchProducts(input);
  if (products.length === 0) {
    await sendText(phone, t(lang, "supermarketNoResults", { query: input }));
    return;
  }

  const lines = products.map((p, i) => formatProductLine(i + 1, p));
  const nextContext = setBrowseResults(context, products);
  await updateSession(sessionId, { context: nextContext });
  await sendText(
    phone,
    `${t(lang, "supermarketSearchResults")}\n\n${lines.join("\n")}\n\n${t(lang, "supermarketAddHint")}`
  );
}

export async function handleSupermarketViewCart(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const lang = langOf(user);
  const input = getInput(msg).toLowerCase();

  if (input === "0" || input === "back" || input === "menu") {
    await updateSession(sessionId, { state: ConversationState.SUPERMARKET_MENU, context });
    await sendSupermarketMenu(phone, lang);
    return;
  }

  if (input === "4" || input === "pay") {
    await startCheckout(phone, user, sessionId, context);
    return;
  }

  await showCart(phone, user, sessionId, context);
}

async function handleAddToCart(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  itemNum: number,
  qty: number
) {
  const lang = langOf(user);
  const ids = context.supermarketBrowseIds ?? [];
  const productId = ids[itemNum - 1];
  if (!productId || qty < 1) {
    await sendText(phone, t(lang, "supermarketInvalidAdd"));
    return;
  }

  try {
    const { product, quantity } = await addToCart(user.id, productId, qty);
    const total = await getCartTotalKobo(user.id);
    await sendText(
      phone,
      t(lang, "supermarketAdded", {
        name: product.name,
        qty: String(quantity),
        lineTotal: formatNaira(product.priceKobo * qty),
        cartTotal: formatNaira(total),
      })
    );
    await updateSession(sessionId, { context });
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "INSUFFICIENT_STOCK") {
      await sendText(phone, t(lang, "supermarketOutOfStock"));
    } else {
      await sendText(phone, t(lang, "supermarketInvalidAdd"));
    }
  }
}

async function showCart(phone: string, user: User, sessionId: string, context: SessionContext) {
  const lang = langOf(user);
  const lines = await getCartLines(user.id);
  if (lines.length === 0) {
    await sendText(phone, t(lang, "supermarketEmptyCart"));
    await updateSession(sessionId, { state: ConversationState.SUPERMARKET_MENU, context });
    await sendSupermarketMenu(phone, lang);
    return;
  }

  const body = lines
    .map((l, i) => `${i + 1}. ${l.name} × ${l.quantity} — ${formatNaira(l.lineTotalKobo)}`)
    .join("\n");
  const total = formatNaira(await getCartTotalKobo(user.id));
  await updateSession(sessionId, { state: ConversationState.SUPERMARKET_VIEW_CART, context });
  await sendText(phone, `${t(lang, "supermarketCartHeader")}\n\n${body}\n\n${t(lang, "supermarketCartTotal", { total })}\n\n${t(lang, "supermarketCartActions")}`);
}

async function startCheckout(phone: string, user: User, sessionId: string, context: SessionContext) {
  const lang = langOf(user);
  const stockErr = await validateCartStock(user.id);
  if (stockErr === "EMPTY_CART") {
    await sendText(phone, t(lang, "supermarketEmptyCart"));
    return;
  }
  if (stockErr?.startsWith("OUT_OF_STOCK:")) {
    const name = stockErr.split(":")[1];
    await sendText(phone, t(lang, "supermarketOutOfStockItem", { name }));
    return;
  }

  const total = await getCartTotalKobo(user.id);
  const lines = await getCartLines(user.id);
  await showReviewOrder(phone, user, sessionId, {
    ...context,
    productType: "supermarket",
    amountKobo: total,
    supermarketCartSummary: lines.map((l) => `${l.name} × ${l.quantity}`).join(", "),
  });
}
