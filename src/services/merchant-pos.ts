import crypto from "node:crypto";
import type { User } from "@prisma/client";
import sharp from "sharp";
import { merchantPosCardUrl, merchantPosPayUrl } from "../config/app.js";
import { prisma } from "../db/client.js";
import { canFundWallet } from "./kyc.js";
import { assignWalletFundingAccount } from "./wallet-dva.js";

const POS_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export interface MerchantPosProfile {
  user: User;
  payUrl: string;
  cardUrl: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
}

function merchantDisplayName(user: User): string {
  const parts = [user.kycFirstName, user.kycLastName].filter(Boolean);
  if (parts.length) return parts.join(" ");
  if (user.displayName?.trim()) return user.displayName.trim();
  if (user.kycMaskedName?.trim()) return user.kycMaskedName.trim();
  return "iwulo Merchant";
}

function generatePosCode(): string {
  let code = "";
  for (let i = 0; i < 8; i++) {
    const idx = crypto.randomInt(0, POS_CODE_ALPHABET.length);
    code += POS_CODE_ALPHABET[idx];
  }
  return code;
}

async function ensureMerchantPosCode(user: User): Promise<User> {
  if (user.merchantPosCode) return user;

  for (let attempt = 0; attempt < 8; attempt++) {
    const merchantPosCode = generatePosCode();
    try {
      return await prisma.user.update({
        where: { id: user.id },
        data: { merchantPosCode },
      });
    } catch {
      // unique collision — retry
    }
  }
  throw new Error("POS_CODE_GENERATION_FAILED");
}

export async function ensureMerchantPos(
  phone: string,
  user: User,
  bvn?: string
): Promise<MerchantPosProfile> {
  if (!canFundWallet(user)) {
    throw new Error("KYC_REQUIRED");
  }

  let current = user;
  if (!current.dvaAccountNumber) {
    current = await assignWalletFundingAccount(phone, current, bvn);
  }
  current = await ensureMerchantPosCode(current);

  if (!current.merchantPosCode || !current.dvaAccountNumber || !current.dvaBankName) {
    throw new Error("POS_SETUP_INCOMPLETE");
  }

  const code = current.merchantPosCode;
  return {
    user: current,
    payUrl: merchantPosPayUrl(code),
    cardUrl: merchantPosCardUrl(code),
    bankName: current.dvaBankName,
    accountNumber: current.dvaAccountNumber,
    accountName: merchantDisplayName(current),
  };
}

export async function findMerchantByPosCode(code: string): Promise<User | null> {
  return prisma.user.findFirst({
    where: { merchantPosCode: code.toUpperCase() },
  });
}

function escapeSvg(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function generatePosCardPng(profile: MerchantPosProfile): Promise<Buffer> {
  const QRCode = await import("qrcode");
  const qrSize = 360;
  const qrBuffer = await QRCode.toBuffer(profile.payUrl, {
    type: "png",
    margin: 1,
    width: qrSize,
    color: { dark: "#041528", light: "#ffffff" },
  });

  const cardWidth = 420;
  const textHeight = 200;
  const cardHeight = qrSize + textHeight + 48;

  const svg = `
<svg width="${cardWidth}" height="${textHeight}" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="#ffffff"/>
  <text x="50%" y="36" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="#096cf2">iwulo POS</text>
  <text x="50%" y="68" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="#64748b">Scan to pay contactlessly</text>
  <text x="50%" y="96" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#03c678">Card · USSD · bank — no ATM</text>
  <text x="50%" y="124" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="700" fill="#0d1117">${escapeSvg(profile.bankName)}</text>
  <text x="50%" y="152" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="#041528">${escapeSvg(profile.accountNumber)}</text>
  <text x="50%" y="176" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#334155">${escapeSvg(profile.accountName)}</text>
  <text x="50%" y="198" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" fill="#64748b">Or transfer to account above</text>
</svg>`;

  const textBuffer = await sharp(Buffer.from(svg)).png().toBuffer();

  return sharp({
    create: {
      width: cardWidth,
      height: cardHeight,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite([
      { input: qrBuffer, top: 20, left: Math.floor((cardWidth - qrSize) / 2) },
      { input: textBuffer, top: qrSize + 28, left: 0 },
    ])
    .png()
    .toBuffer();
}

export async function getPosCardPngForUser(user: User): Promise<Buffer> {
  if (!user.merchantPosCode || !user.dvaAccountNumber || !user.dvaBankName) {
    throw new Error("POS_NOT_READY");
  }
  const profile: MerchantPosProfile = {
    user,
    payUrl: merchantPosPayUrl(user.merchantPosCode),
    cardUrl: merchantPosCardUrl(user.merchantPosCode),
    bankName: user.dvaBankName,
    accountNumber: user.dvaAccountNumber,
    accountName: merchantDisplayName(user),
  };
  return generatePosCardPng(profile);
}
