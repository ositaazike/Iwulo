import { ConversationState, type SupermarketProduct, type User } from "@prisma/client";
import type { SessionContext } from "../constants/discos.js";
import { isSupermarketEnabled } from "../config/env.js";
import { prisma } from "../db/client.js";
import { updateSession } from "../db/session.js";
import {
  addToCart,
  clearCart,
  getCartItemCount,
  getCartLines,
  getCartTotalKobo,
  getCategorySummaries,
  getProductsByCategory,
  searchProducts,
  validateCartStock,
} from "../services/supermarket-inventory.js";
import { sendButtons, sendList, sendText, type InboundMessage } from "../services/whatsapp.js";
import { formatNaira } from "../utils/helpers.js";
import { getUserLanguage, t, type Language } from "../i18n/index.js";
import { showReviewOrder } from "./order-review.js";
import { stepHeader } from "./progress-ui.js";
import {
  MENU_ACTIONS,
  SUPERMARKET_ACTION_BACK,
  SUPERMARKET_ACTION_BROWSE,
  SUPERMARKET_ACTION_CART,
  SUPERMARKET_ACTION_HELP,
  SUPERMARKET_ACTION_SEARCH,
  SUPERMARKET_CART_ADD,
  SUPERMARKET_CART_CLEAR,
  SUPERMARKET_CART_PAY,
  SUPERMARKET_CATEGORY_PREFIX,
  SUPERMARKET_KEEP_SHOPPING,
  SUPERMARKET_PAGE_PREFIX,
  SUPERMARKET_PRODUCT_PREFIX,
  SUPERMARKET_QTY_PREFIX,
  SUPERMARKET_VIEW_CART,
} from "./states.js";

const LIST_PAGE_SIZE = 8;
const QTY_OPTIONS = [1, 2, 3, 5, 10] as const;

function langOf(user: User): Language {
  return getUserLanguage(user);
}

function getInput(msg: InboundMessage): string {
  return (msg.text ?? msg.buttonId ?? msg.listId ?? "").trim();
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

function productIcon(p: SupermarketProduct): string {
  return p.image && p.image.length <= 4 ? `${p.image} ` : "";
}

async function goMainMenu(phone: string, user: User) {
  const { sendMainMenuToUser } = await import("./router.js");
  await sendMainMenuToUser(phone, user);
}

async function cartMeta(userId: string): Promise<{ count: number; total: string }> {
  const [count, totalKobo] = await Promise.all([
    getCartItemCount(userId),
    getCartTotalKobo(userId),
  ]);
  return { count, total: formatNaira(totalKobo) };
}

function parseQtySelection(input: string): { productId: string; qty: number | "custom" } | null {
  if (!input.startsWith(SUPERMARKET_QTY_PREFIX)) return null;
  const rest = input.slice(SUPERMARKET_QTY_PREFIX.length);
  if (rest.endsWith("_custom")) {
    return { productId: rest.slice(0, -"_custom".length), qty: "custom" };
  }
  const sep = rest.indexOf("_");
  if (sep <= 0) return null;
  const qty = parseInt(rest.slice(0, sep), 10);
  const productId = rest.slice(sep + 1);
  if (!Number.isFinite(qty) || qty < 1 || !productId) return null;
  return { productId, qty };
}

export async function startSupermarketFlow(phone: string, user: User, sessionId: string) {
  if (!isSupermarketEnabled()) {
    await sendText(phone, t(langOf(user), "supermarketUnavailable"));
    await goMainMenu(phone, user);
    return;
  }

  await updateSession(sessionId, {
    state: ConversationState.SUPERMARKET_MENU,
    context: { productType: "supermarket", supermarketBrowseIds: [] },
  });

  await sendSupermarketHub(phone, user, langOf(user));
}

async function sendSupermarketHub(phone: string, user: User, lang: Language) {
  const { count, total } = await cartMeta(user.id);
  const cartDesc =
    count > 0
      ? t(lang, "supermarketCartTotal", { total, itemCount: String(count) })
      : t(lang, "supermarketEmptyCart");

  const header = stepHeader(lang, "supermarketHubTitle", 1, 4);
  await sendList(
    phone,
    `${header}\n\n${t(lang, "supermarketWelcome")}`,
    t(lang, "supermarketHubListButton"),
    [
      {
        title: t(lang, "supermarketHubTitle"),
        rows: [
          {
            id: SUPERMARKET_ACTION_BROWSE,
            title: clip(t(lang, "supermarketBrowseTitle"), 24),
            description: clip("Shop by aisle", 72),
          },
          {
            id: SUPERMARKET_ACTION_SEARCH,
            title: clip(t(lang, "supermarketSearchTitle"), 24),
            description: clip("Find by name", 72),
          },
          {
            id: SUPERMARKET_ACTION_CART,
            title: clip(t(lang, "supermarketCartRow"), 24),
            description: clip(cartDesc, 72),
          },
          {
            id: SUPERMARKET_ACTION_HELP,
            title: clip(t(lang, "help"), 24),
            description: clip("How shopping works", 72),
          },
        ],
      },
    ]
  );
}

async function sendCategoryList(
  phone: string,
  lang: Language,
  categories: Array<{ category: string; count: number; floor: string }>,
  page: number
) {
  const start = page * LIST_PAGE_SIZE;
  const slice = categories.slice(start, start + LIST_PAGE_SIZE);
  const rows = slice.map((c) => ({
    id: `${SUPERMARKET_CATEGORY_PREFIX}${c.category}`,
    title: clip(c.category, 24),
    description: clip(`${c.count} items · ${c.floor}`, 72),
  }));

  const hasMore = start + LIST_PAGE_SIZE < categories.length;
  const hasPrev = page > 0;
  if (hasMore && rows.length < LIST_PAGE_SIZE) {
    rows.push({
      id: `${SUPERMARKET_PAGE_PREFIX}cat_${page + 1}`,
      title: clip(t(lang, "supermarketNextPage"), 24),
      description: clip(`${categories.length - start - slice.length} more`, 72),
    });
  }
  if (hasPrev && rows.length < LIST_PAGE_SIZE) {
    rows.push({
      id: `${SUPERMARKET_PAGE_PREFIX}cat_${page - 1}`,
      title: clip(t(lang, "supermarketPrevPage"), 24),
      description: clip("Earlier aisles", 72),
    });
  }

  const header = stepHeader(lang, "supermarketBrowseTitle", 2, 4);
  await sendList(
    phone,
    `${header}\n\n${t(lang, "supermarketBrowsePrompt")}`,
    t(lang, "supermarketBrowseListButton"),
    [{ title: t(lang, "supermarketBrowseTitle"), rows }]
  );
}

async function sendProductList(
  phone: string,
  lang: Language,
  products: SupermarketProduct[],
  category: string,
  page: number
) {
  const start = page * LIST_PAGE_SIZE;
  const slice = products.slice(start, start + LIST_PAGE_SIZE);
  const rows = slice.map((p) => ({
    id: `${SUPERMARKET_PRODUCT_PREFIX}${p.id}`,
    title: clip(`${productIcon(p)}${p.name}`, 24),
    description: clip(`${formatNaira(p.priceKobo)}/${p.unit} · ${p.floor}`, 72),
  }));

  const hasMore = start + LIST_PAGE_SIZE < products.length;
  const hasPrev = page > 0;
  if (hasMore && rows.length < LIST_PAGE_SIZE) {
    rows.push({
      id: `${SUPERMARKET_PAGE_PREFIX}prod_${page + 1}`,
      title: clip(t(lang, "supermarketNextPage"), 24),
      description: clip(`${products.length - start - slice.length} more`, 72),
    });
  }
  if (hasPrev && rows.length < LIST_PAGE_SIZE) {
    rows.push({
      id: `${SUPERMARKET_PAGE_PREFIX}prod_${page - 1}`,
      title: clip(t(lang, "supermarketPrevPage"), 24),
      description: clip("Earlier items", 72),
    });
  }

  const header = stepHeader(lang, "supermarketBrowseTitle", 3, 4);
  await sendList(
    phone,
    `${header}\n\n*${category}*\n${t(lang, "supermarketAddHint")}`,
    t(lang, "supermarketPickProduct"),
    [{ title: clip(category, 24), rows }]
  );
}

async function sendSearchResultsList(
  phone: string,
  lang: Language,
  products: SupermarketProduct[],
  query: string,
  page: number
) {
  const start = page * LIST_PAGE_SIZE;
  const slice = products.slice(start, start + LIST_PAGE_SIZE);
  const rows = slice.map((p) => ({
    id: `${SUPERMARKET_PRODUCT_PREFIX}${p.id}`,
    title: clip(`${productIcon(p)}${p.name}`, 24),
    description: clip(`${formatNaira(p.priceKobo)}/${p.unit} · ${p.category}`, 72),
  }));

  const hasMore = start + LIST_PAGE_SIZE < products.length;
  const hasPrev = page > 0;
  if (hasMore && rows.length < LIST_PAGE_SIZE) {
    rows.push({
      id: `${SUPERMARKET_PAGE_PREFIX}search_${page + 1}`,
      title: clip(t(lang, "supermarketNextPage"), 24),
      description: clip("More results", 72),
    });
  }
  if (hasPrev && rows.length < LIST_PAGE_SIZE) {
    rows.push({
      id: `${SUPERMARKET_PAGE_PREFIX}search_${page - 1}`,
      title: clip(t(lang, "supermarketPrevPage"), 24),
      description: clip("Earlier results", 72),
    });
  }

  const header = stepHeader(lang, "supermarketSearchTitle", 2, 4);
  await sendList(
    phone,
    `${header}\n\n${t(lang, "supermarketSearchResults")}: *${query}*`,
    t(lang, "supermarketPickProduct"),
    [{ title: t(lang, "supermarketSearchResults"), rows }]
  );
}

async function sendQtyList(phone: string, lang: Language, product: SupermarketProduct) {
  const stockLabel = product.stock > 0 ? `${product.stock} in stock` : "Out of stock";
  const detail = t(lang, "supermarketProductDetail", {
    icon: productIcon(product).trim(),
    name: product.name,
    price: formatNaira(product.priceKobo),
    unit: product.unit,
    category: product.category,
    floor: product.floor,
    stock: stockLabel,
  });

  const rows = QTY_OPTIONS.map((qty) => ({
    id: `${SUPERMARKET_QTY_PREFIX}${qty}_${product.id}`,
    title: clip(`+${qty}`, 24),
    description: clip(formatNaira(product.priceKobo * qty), 72),
  }));

  if (rows.length < 10) {
    rows.push({
      id: `${SUPERMARKET_QTY_PREFIX}${product.id}_custom`,
      title: clip(t(lang, "supermarketQtyOther"), 24),
      description: clip("Type your own amount", 72),
    });
  }

  await sendText(phone, detail);
  await sendList(phone, t(lang, "supermarketPickQty"), t(lang, "supermarketChooseAction"), [
    { title: clip(product.name, 24), rows },
  ]);
}

async function sendPostAddActions(phone: string, lang: Language) {
  await sendButtons(phone, t(lang, "supermarketChooseAction"), [
    { id: SUPERMARKET_VIEW_CART, title: t(lang, "supermarketViewCart") },
    { id: SUPERMARKET_KEEP_SHOPPING, title: t(lang, "supermarketKeepShopping") },
    { id: SUPERMARKET_ACTION_BACK, title: t(lang, "supermarketHubTitle") },
  ]);
}

async function promptCustomQty(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  product: SupermarketProduct
) {
  await updateSession(sessionId, {
    context: {
      ...context,
      supermarketPendingProductId: product.id,
      supermarketAwaitingQty: true,
    },
  });
  await sendText(
    phone,
    t(langOf(user), "supermarketEnterQty", {
      name: product.name,
      max: String(product.stock),
    })
  );
}

async function addProductToCart(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  productId: string,
  qty: number
) {
  const lang = langOf(user);
  try {
    const { product, quantity } = await addToCart(user.id, productId, qty);
    const [totalKobo, itemCount] = await Promise.all([
      getCartTotalKobo(user.id),
      getCartItemCount(user.id),
    ]);
    await updateSession(sessionId, {
      context: {
        ...context,
        supermarketAwaitingQty: false,
        supermarketPendingProductId: undefined,
      },
    });
    await sendText(
      phone,
      t(lang, "supermarketAdded", {
        name: product.name,
        qty: String(quantity),
        lineTotal: formatNaira(product.priceKobo * qty),
        cartTotal: formatNaira(totalKobo),
        itemCount: String(itemCount),
      })
    );
    await sendPostAddActions(phone, lang);
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "INSUFFICIENT_STOCK") {
      await sendText(phone, t(lang, "supermarketOutOfStock"));
    } else {
      await sendText(phone, t(lang, "supermarketInvalidAdd"));
    }
  }
}

async function showProductPicker(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  productId: string
) {
  const product = await prisma.supermarketProduct.findFirst({
    where: { id: productId, active: true, stock: { gt: 0 } },
  });
  if (!product) {
    await sendText(phone, t(langOf(user), "supermarketNoProducts"));
    return;
  }

  await updateSession(sessionId, {
    context: {
      ...context,
      supermarketBrowseIds: [product.id],
      supermarketAwaitingQty: false,
      supermarketPendingProductId: undefined,
    },
  });
  await sendQtyList(phone, langOf(user), product);
}

async function showCart(phone: string, user: User, sessionId: string, context: SessionContext) {
  const lang = langOf(user);
  const lines = await getCartLines(user.id);
  if (lines.length === 0) {
    await sendText(phone, t(lang, "supermarketEmptyCart"));
    await updateSession(sessionId, { state: ConversationState.SUPERMARKET_MENU, context });
    await sendSupermarketHub(phone, user, lang);
    return;
  }

  const body = lines
    .map((l) => {
      const icon = l.image && l.image.length <= 4 ? `${l.image} ` : "";
      return `• ${icon}${l.name} × ${l.quantity} — ${formatNaira(l.lineTotalKobo)}`;
    })
    .join("\n");
  const [total, itemCount] = await Promise.all([
    formatNaira(await getCartTotalKobo(user.id)),
    getCartItemCount(user.id),
  ]);

  const header = stepHeader(lang, "supermarketCartHeader", 4, 4);
  await updateSession(sessionId, { state: ConversationState.SUPERMARKET_VIEW_CART, context });
  await sendText(
    phone,
    `${header}\n\n${body}\n\n${t(lang, "supermarketCartTotal", { total, itemCount: String(itemCount) })}\n\n${t(lang, "supermarketCartActions")}`
  );
  await sendButtons(phone, t(lang, "supermarketChooseAction"), [
    { id: SUPERMARKET_CART_PAY, title: t(lang, "supermarketPayNow") },
    { id: SUPERMARKET_CART_ADD, title: t(lang, "supermarketAddMore") },
    { id: SUPERMARKET_CART_CLEAR, title: t(lang, "supermarketClearCart") },
  ]);
}

async function startCheckout(phone: string, user: User, sessionId: string, context: SessionContext) {
  const lang = langOf(user);
  const stockErr = await validateCartStock(user.id);
  if (stockErr === "EMPTY_CART") {
    await sendText(phone, t(lang, "supermarketEmptyCart"));
    await sendSupermarketHub(phone, user, lang);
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

async function handleHubAction(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  input: string
): Promise<boolean> {
  const lang = langOf(user);

  if (input === SUPERMARKET_ACTION_BROWSE) {
    const categories = await getCategorySummaries();
    if (categories.length === 0) {
      await sendText(phone, t(lang, "supermarketNoProducts"));
      return true;
    }
    await updateSession(sessionId, {
      state: ConversationState.SUPERMARKET_BROWSE,
      context: { ...context, supermarketCategories: categories.map((c) => c.category), supermarketCategoryPage: 0 },
    });
    await sendCategoryList(phone, lang, categories, 0);
    return true;
  }

  if (input === SUPERMARKET_ACTION_SEARCH) {
    await updateSession(sessionId, {
      state: ConversationState.SUPERMARKET_SEARCH,
      context: { ...context, supermarketSearchQuery: undefined, supermarketSearchPage: 0 },
    });
    await sendText(phone, stepHeader(lang, "supermarketSearchTitle", 1, 3) + `\n\n${t(lang, "supermarketSearchPrompt")}`);
    return true;
  }

  if (input === SUPERMARKET_ACTION_CART || input === SUPERMARKET_VIEW_CART) {
    await showCart(phone, user, sessionId, context);
    return true;
  }

  if (input === SUPERMARKET_ACTION_HELP) {
    await sendText(phone, t(lang, "supermarketHelp"));
    await sendSupermarketHub(phone, user, lang);
    return true;
  }

  if (input === SUPERMARKET_ACTION_BACK || input === SUPERMARKET_KEEP_SHOPPING || input === SUPERMARKET_CART_ADD) {
    await updateSession(sessionId, { state: ConversationState.SUPERMARKET_MENU, context });
    await sendSupermarketHub(phone, user, lang);
    return true;
  }

  if (input === SUPERMARKET_CART_PAY) {
    await startCheckout(phone, user, sessionId, context);
    return true;
  }

  if (input === SUPERMARKET_CART_CLEAR) {
    await clearCart(user.id);
    await sendText(phone, t(lang, "supermarketCartCleared"));
    await sendSupermarketHub(phone, user, lang);
    return true;
  }

  return false;
}

async function handleCategoryPage(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  page: number
) {
  const categories = await getCategorySummaries();
  await updateSession(sessionId, {
    context: { ...context, supermarketCategoryPage: page },
  });
  await sendCategoryList(phone, langOf(user), categories, page);
}

async function handleProductPage(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  page: number,
  mode: "browse" | "search"
) {
  const lang = langOf(user);
  if (mode === "browse") {
    const category = context.supermarketActiveCategory;
    if (!category) return;
    const products = await getProductsByCategory(category);
    const nextContext = {
      ...context,
      supermarketProductPage: page,
      supermarketBrowseIds: products.map((p) => p.id),
    };
    await updateSession(sessionId, { context: nextContext });
    await sendProductList(phone, lang, products, category, page);
    return;
  }

  const query = context.supermarketSearchQuery ?? "";
  const products = await searchProducts(query);
  const nextContext = {
    ...context,
    supermarketSearchPage: page,
    supermarketBrowseIds: products.map((p) => p.id),
  };
  await updateSession(sessionId, { context: nextContext });
  await sendSearchResultsList(phone, lang, products, query, page);
}

async function handleAwaitingCustomQty(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  input: string
): Promise<boolean> {
  if (!context.supermarketAwaitingQty || !context.supermarketPendingProductId) return false;

  const qty = parseInt(input, 10);
  if (!Number.isFinite(qty) || qty < 1) {
    await sendText(phone, t(langOf(user), "supermarketInvalidAdd"));
    return true;
  }

  await addProductToCart(phone, user, sessionId, context, context.supermarketPendingProductId, qty);
  return true;
}

async function handleInteractiveSelection(
  phone: string,
  user: User,
  sessionId: string,
  context: SessionContext,
  input: string
): Promise<boolean> {
  const lang = langOf(user);

  if (input.startsWith(SUPERMARKET_PAGE_PREFIX)) {
    const rest = input.slice(SUPERMARKET_PAGE_PREFIX.length);
    const [kind, pageStr] = rest.split("_");
    const page = parseInt(pageStr ?? "0", 10);
    if (!Number.isFinite(page)) return false;
    if (kind === "cat") {
      await handleCategoryPage(phone, user, sessionId, context, page);
      return true;
    }
    if (kind === "prod") {
      await handleProductPage(phone, user, sessionId, context, page, "browse");
      return true;
    }
    if (kind === "search") {
      await handleProductPage(phone, user, sessionId, context, page, "search");
      return true;
    }
  }

  if (input.startsWith(SUPERMARKET_CATEGORY_PREFIX)) {
    const category = input.slice(SUPERMARKET_CATEGORY_PREFIX.length);
    const products = await getProductsByCategory(category);
    if (products.length === 0) {
      await sendText(phone, t(lang, "supermarketNoProducts"));
      return true;
    }
    await updateSession(sessionId, {
      state: ConversationState.SUPERMARKET_BROWSE,
      context: {
        ...context,
        supermarketActiveCategory: category,
        supermarketProductPage: 0,
        supermarketBrowseIds: products.map((p) => p.id),
      },
    });
    await sendProductList(phone, lang, products, category, 0);
    return true;
  }

  if (input.startsWith(SUPERMARKET_PRODUCT_PREFIX)) {
    const productId = input.slice(SUPERMARKET_PRODUCT_PREFIX.length);
    await showProductPicker(phone, user, sessionId, context, productId);
    return true;
  }

  const qtyPick = parseQtySelection(input);
  if (qtyPick) {
    if (qtyPick.qty === "custom") {
      const product = await prisma.supermarketProduct.findUnique({
        where: { id: qtyPick.productId },
      });
      if (!product) {
        await sendText(phone, t(lang, "supermarketInvalidAdd"));
        return true;
      }
      await promptCustomQty(phone, user, sessionId, context, product);
      return true;
    }
    await addProductToCart(phone, user, sessionId, context, qtyPick.productId, qtyPick.qty);
    return true;
  }

  return false;
}

export async function handleSupermarketMenu(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL || input.toLowerCase() === "menu") {
    await goMainMenu(phone, user);
    return;
  }

  if (await handleHubAction(phone, user, sessionId, context, input)) return;
  if (await handleInteractiveSelection(phone, user, sessionId, context, input)) return;

  await sendText(phone, t(langOf(user), "supermarketInvalidOption"));
  await sendSupermarketHub(phone, user, langOf(user));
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

  if (input === MENU_ACTIONS.CANCEL || input.toLowerCase() === "menu") {
    await goMainMenu(phone, user);
    return;
  }

  if (await handleAwaitingCustomQty(phone, user, sessionId, context, input)) return;
  if (await handleHubAction(phone, user, sessionId, context, input)) return;
  if (await handleInteractiveSelection(phone, user, sessionId, context, input)) return;

  await sendText(phone, t(lang, "supermarketInvalidOption"));
  if (context.supermarketActiveCategory) {
    const products = await getProductsByCategory(context.supermarketActiveCategory);
    await sendProductList(phone, lang, products, context.supermarketActiveCategory, context.supermarketProductPage ?? 0);
  } else {
    const categories = await getCategorySummaries();
    await sendCategoryList(phone, lang, categories, context.supermarketCategoryPage ?? 0);
  }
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

  if (input === MENU_ACTIONS.CANCEL || input.toLowerCase() === "menu") {
    await goMainMenu(phone, user);
    return;
  }

  if (await handleAwaitingCustomQty(phone, user, sessionId, context, input)) return;
  if (await handleHubAction(phone, user, sessionId, context, input)) return;
  if (await handleInteractiveSelection(phone, user, sessionId, context, input)) return;

  if (!input || input.startsWith("sm_")) {
    await sendText(phone, t(lang, "supermarketSearchPrompt"));
    return;
  }

  const products = await searchProducts(input);
  if (products.length === 0) {
    await sendText(phone, t(lang, "supermarketNoResults", { query: input }));
    return;
  }

  await updateSession(sessionId, {
    context: {
      ...context,
      supermarketSearchQuery: input,
      supermarketSearchPage: 0,
      supermarketBrowseIds: products.map((p) => p.id),
    },
  });
  await sendSearchResultsList(phone, lang, products, input, 0);
}

export async function handleSupermarketViewCart(
  phone: string,
  user: User,
  sessionId: string,
  msg: InboundMessage,
  context: SessionContext
) {
  const input = getInput(msg);

  if (input === MENU_ACTIONS.CANCEL || input.toLowerCase() === "menu") {
    await goMainMenu(phone, user);
    return;
  }

  if (await handleHubAction(phone, user, sessionId, context, input)) return;
  if (await handleInteractiveSelection(phone, user, sessionId, context, input)) return;

  await showCart(phone, user, sessionId, context);
}
