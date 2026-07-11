import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../db/client.js";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

export interface InventoryRow {
  category: string;
  floor: string;
  name: string;
  unit: string;
  priceKobo: number;
  stock: number;
  image: string;
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  fields.push(current.trim());
  return fields;
}

export function parseInventoryCsv(content: string): InventoryRow[] {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const rows: InventoryRow[] = [];
  for (const line of lines.slice(1)) {
    const [category, floor, name, unit, price, stock, image] = parseCsvLine(line);
    if (!category || !name || !price) continue;
    const priceNaira = parseFloat(price.replace(/,/g, ""));
    if (!Number.isFinite(priceNaira)) continue;
    rows.push({
      category,
      floor: floor ?? "",
      name,
      unit: unit ?? "unit",
      priceKobo: Math.round(priceNaira * 100),
      stock: parseInt(stock ?? "0", 10) || 0,
      image: image ?? "",
    });
  }
  return rows;
}

export async function importInventoryFromFile(
  filePath = join(repoRoot, "data", "supermarket-inventory.csv")
): Promise<number> {
  const content = await readFile(filePath, "utf8");
  const rows = parseInventoryCsv(content);
  let count = 0;
  for (const row of rows) {
    const existing = await prisma.supermarketProduct.findFirst({
      where: { name: row.name, category: row.category },
    });
    if (existing) {
      await prisma.supermarketProduct.update({
        where: { id: existing.id },
        data: {
          floor: row.floor,
          unit: row.unit,
          priceKobo: row.priceKobo,
          stock: row.stock,
          image: row.image,
          active: true,
        },
      });
    } else {
      await prisma.supermarketProduct.create({ data: row });
    }
    count++;
  }
  return count;
}

export async function getCartItemCount(userId: string): Promise<number> {
  const agg = await prisma.supermarketCartItem.aggregate({
    where: { userId },
    _sum: { quantity: true },
  });
  return agg._sum.quantity ?? 0;
}

export async function getCategorySummaries(): Promise<
  Array<{ category: string; count: number; floor: string }>
> {
  const products = await prisma.supermarketProduct.findMany({
    where: { active: true, stock: { gt: 0 } },
    select: { category: true, floor: true },
    orderBy: { category: "asc" },
  });
  const map = new Map<string, { count: number; floor: string }>();
  for (const p of products) {
    const existing = map.get(p.category);
    if (existing) {
      existing.count++;
    } else {
      map.set(p.category, { count: 1, floor: p.floor });
    }
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, meta]) => ({ category, ...meta }));
}

export async function listCategories(): Promise<string[]> {
  const rows = await prisma.supermarketProduct.findMany({
    where: { active: true, stock: { gt: 0 } },
    select: { category: true },
    distinct: ["category"],
    orderBy: { category: "asc" },
  });
  return rows.map((r) => r.category);
}

export async function searchProducts(query?: string, category?: string) {
  const where: {
    active: boolean;
    stock: { gt: number };
    category?: string;
    OR?: Array<{ name: { contains: string; mode: "insensitive" } }>;
  } = { active: true, stock: { gt: 0 } };
  if (category) where.category = category;
  if (query?.trim()) {
    where.OR = [{ name: { contains: query.trim(), mode: "insensitive" } }];
  }
  return prisma.supermarketProduct.findMany({
    where,
    orderBy: [{ category: "asc" }, { name: "asc" }],
    take: 20,
  });
}

export async function getProductsByCategory(category: string) {
  return prisma.supermarketProduct.findMany({
    where: { active: true, stock: { gt: 0 }, category },
    orderBy: { name: "asc" },
    take: 20,
  });
}

export interface CartLine {
  productId: string;
  name: string;
  unit: string;
  quantity: number;
  priceKobo: number;
  lineTotalKobo: number;
  image: string;
  floor: string;
}

export async function getCartLines(userId: string): Promise<CartLine[]> {
  const items = await prisma.supermarketCartItem.findMany({
    where: { userId },
    include: { product: true },
    orderBy: { createdAt: "asc" },
  });
  return items.map((item) => ({
    productId: item.productId,
    name: item.product.name,
    unit: item.product.unit,
    quantity: item.quantity,
    priceKobo: item.product.priceKobo,
    lineTotalKobo: item.product.priceKobo * item.quantity,
    image: item.product.image,
    floor: item.product.floor,
  }));
}

export async function getCartTotalKobo(userId: string): Promise<number> {
  const lines = await getCartLines(userId);
  return lines.reduce((sum, l) => sum + l.lineTotalKobo, 0);
}

export async function addToCart(userId: string, productId: string, quantity: number) {
  const product = await prisma.supermarketProduct.findFirst({
    where: { id: productId, active: true },
  });
  if (!product) throw new Error("PRODUCT_NOT_FOUND");
  if (product.stock < quantity) throw new Error("INSUFFICIENT_STOCK");

  const existing = await prisma.supermarketCartItem.findUnique({
    where: { userId_productId: { userId, productId } },
  });
  const newQty = (existing?.quantity ?? 0) + quantity;
  if (product.stock < newQty) throw new Error("INSUFFICIENT_STOCK");

  if (existing) {
    await prisma.supermarketCartItem.update({
      where: { id: existing.id },
      data: { quantity: newQty },
    });
  } else {
    await prisma.supermarketCartItem.create({
      data: { userId, productId, quantity },
    });
  }
  return { product, quantity: newQty };
}

export async function clearCart(userId: string) {
  await prisma.supermarketCartItem.deleteMany({ where: { userId } });
}

export async function decrementStockForLines(
  lines: Array<{ productId: string; quantity: number }>
) {
  for (const line of lines) {
    await prisma.supermarketProduct.update({
      where: { id: line.productId },
      data: { stock: { decrement: line.quantity } },
    });
  }
}

export async function validateCartStock(userId: string): Promise<string | null> {
  const lines = await getCartLines(userId);
  if (lines.length === 0) return "EMPTY_CART";
  for (const line of lines) {
    const product = await prisma.supermarketProduct.findUnique({
      where: { id: line.productId },
    });
    if (!product || product.stock < line.quantity) {
      return `OUT_OF_STOCK:${line.name}`;
    }
  }
  return null;
}
