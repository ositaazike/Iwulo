import crypto from "node:crypto";
import {
  CircleContributionStatus,
  CircleFrequency,
  CircleRole,
  CircleType,
  TransactionStatus,
  type User,
} from "@prisma/client";
import { prisma } from "../db/client.js";
import { isCirclePaymentsEnabled } from "../config/env.js";
import { createCollectionInvoice, type CollectionInvoiceResult } from "./collection.js";
import { sendText } from "./whatsapp.js";
import { formatNaira } from "../utils/helpers.js";

const INVITE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function makeInviteCode(length = 6): string {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += INVITE_ALPHABET[crypto.randomInt(0, INVITE_ALPHABET.length)];
  }
  return code;
}

async function uniqueInviteCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const inviteCode = makeInviteCode();
    const exists = await prisma.circle.findUnique({
      where: { inviteCode },
      select: { id: true },
    });
    if (!exists) return inviteCode;
  }
  throw new Error("CIRCLE_INVITE_GENERATION_FAILED");
}

export function circleTypeLabel(type: CircleType): string {
  if (type === CircleType.AJO) return "Ajo";
  if (type === CircleType.GOAL) return "Savings goal";
  return "Joint contribution";
}

export function circleFrequencyLabel(frequency: CircleFrequency): string {
  if (frequency === CircleFrequency.WEEKLY) return "Weekly";
  if (frequency === CircleFrequency.MONTHLY) return "Monthly";
  return "One-off";
}

function isoWeekKey(date: Date): string {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((utc.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function contributionCycleKey(frequency: CircleFrequency, now = new Date()): string {
  if (frequency === CircleFrequency.ONE_OFF) return "one-off";
  if (frequency === CircleFrequency.WEEKLY) return isoWeekKey(now);
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

export async function createCircle(params: {
  creatorId: string;
  name: string;
  type: CircleType;
  frequency: CircleFrequency;
  contributionAmountKobo: number;
  targetAmountKobo?: number;
}) {
  const inviteCode = await uniqueInviteCode();
  return prisma.$transaction(async (tx) => {
    const circle = await tx.circle.create({
      data: {
        name: params.name.trim().slice(0, 80),
        type: params.type,
        frequency: params.frequency,
        inviteCode,
        createdById: params.creatorId,
        contributionAmountKobo: params.contributionAmountKobo,
        targetAmountKobo: params.targetAmountKobo,
      },
    });
    await tx.circleMember.create({
      data: {
        circleId: circle.id,
        userId: params.creatorId,
        role: CircleRole.ORGANIZER,
        slot: 1,
      },
    });
    return circle;
  });
}

export async function joinCircle(userId: string, rawCode: string) {
  const inviteCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  const circle = await prisma.circle.findUnique({
    where: { inviteCode },
    include: { _count: { select: { members: true } } },
  });
  if (!circle || !circle.active) throw new Error("CIRCLE_NOT_FOUND");
  if (circle.maxMembers && circle._count.members >= circle.maxMembers) {
    throw new Error("CIRCLE_FULL");
  }

  const existing = await prisma.circleMember.findUnique({
    where: { circleId_userId: { circleId: circle.id, userId } },
  });
  if (existing) return { circle, membership: existing, alreadyMember: true };

  const membership = await prisma.circleMember.create({
    data: {
      circleId: circle.id,
      userId,
      role: CircleRole.MEMBER,
      slot: circle._count.members + 1,
    },
  });
  return { circle, membership, alreadyMember: false };
}

export async function listUserCircles(userId: string) {
  return prisma.circleMember.findMany({
    where: { userId, circle: { active: true } },
    include: {
      circle: {
        include: {
          _count: { select: { members: true } },
        },
      },
    },
    orderBy: { joinedAt: "desc" },
    take: 10,
  });
}

export async function getCircleMembership(userId: string, circleId: string) {
  return prisma.circleMember.findUnique({
    where: { circleId_userId: { circleId, userId } },
    include: {
      user: true,
      circle: {
        include: {
          createdBy: true,
          members: { include: { user: true }, orderBy: { joinedAt: "asc" } },
        },
      },
    },
  });
}

export async function getCircleSummary(userId: string, circleId: string) {
  const membership = await getCircleMembership(userId, circleId);
  if (!membership) throw new Error("CIRCLE_NOT_FOUND");

  const cycleKey = contributionCycleKey(membership.circle.frequency);
  const contributions = await prisma.circleContribution.findMany({
    where: { circleId, cycleKey },
    include: { member: { include: { user: true } } },
    orderBy: { createdAt: "asc" },
  });

  const paid = contributions.filter((c) => c.status === CircleContributionStatus.PAID);
  const totalPaidKobo = paid.reduce((sum, c) => sum + c.amountKobo, 0);

  return {
    membership,
    cycleKey,
    contributions,
    paidCount: paid.length,
    totalPaidKobo,
    memberCount: membership.circle.members.length,
  };
}

export async function createCirclePaymentRequest(
  user: User,
  circleId: string
): Promise<{ invoice: CollectionInvoiceResult; contributionId: string }> {
  if (!isCirclePaymentsEnabled()) throw new Error("CIRCLE_PAYMENTS_DISABLED");

  const membership = await getCircleMembership(user.id, circleId);
  if (!membership) throw new Error("CIRCLE_NOT_FOUND");

  const circle = membership.circle;
  const cycleKey = contributionCycleKey(circle.frequency);
  const existing = await prisma.circleContribution.findUnique({
    where: {
      circleId_memberId_cycleKey: {
        circleId,
        memberId: membership.id,
        cycleKey,
      },
    },
  });
  if (existing?.status === CircleContributionStatus.PAID) {
    throw new Error("CIRCLE_ALREADY_PAID");
  }

  if (existing?.paymentReference) {
    const tx = await prisma.transaction.findUnique({
      where: { reference: existing.paymentReference },
    });
    const meta =
      tx?.metadata && typeof tx.metadata === "object" && !Array.isArray(tx.metadata)
        ? (tx.metadata as Record<string, unknown>)
        : {};
    const expiresAt =
      typeof meta.expiresAt === "string" ? new Date(meta.expiresAt) : null;
    const checkoutUrl =
      typeof meta.checkoutUrl === "string" ? meta.checkoutUrl : undefined;
    const qrImageUrl =
      typeof meta.qrImageUrl === "string" ? meta.qrImageUrl : "";
    const paymentChannel =
      meta.paymentChannel === "visa_qr" ? "visa_qr" : "checkout_link";

    if (
      tx?.status === TransactionStatus.AWAITING_PAYMENT &&
      expiresAt &&
      expiresAt.getTime() > Date.now()
    ) {
      return {
        contributionId: existing.id,
        invoice: {
          reference: existing.paymentReference,
          amountKobo: existing.amountKobo,
          qrImageUrl,
          checkoutUrl,
          paymentChannel,
          expiresAt,
        },
      };
    }
  }

  const organizer = circle.createdBy;
  const invoice = await createCollectionInvoice(
    organizer,
    circle.contributionAmountKobo,
    `${circle.name} · ${cycleKey}`,
    {
      source: "circle_contribution",
      extraMetadata: {
        circle_id: circle.id,
        circle_member_id: membership.id,
        contributor_user_id: user.id,
        cycle_key: cycleKey,
      },
      persistedMetadata: {
        source: "circle_contribution",
        circleId: circle.id,
        circleMemberId: membership.id,
      },
    }
  );

  const contribution = await prisma.circleContribution.upsert({
    where: {
      circleId_memberId_cycleKey: {
        circleId,
        memberId: membership.id,
        cycleKey,
      },
    },
    create: {
      circleId,
      memberId: membership.id,
      cycleKey,
      amountKobo: circle.contributionAmountKobo,
      status: CircleContributionStatus.PENDING,
      paymentReference: invoice.reference,
    },
    update: {
      amountKobo: circle.contributionAmountKobo,
      status: CircleContributionStatus.PENDING,
      paymentReference: invoice.reference,
    },
  });

  return { invoice, contributionId: contribution.id };
}

export async function completeCircleContributionFromCollection(reference: string) {
  const contribution = await prisma.circleContribution.findUnique({
    where: { paymentReference: reference },
    include: {
      member: { include: { user: true } },
      circle: { include: { createdBy: true } },
    },
  });
  if (!contribution || contribution.status === CircleContributionStatus.PAID) return contribution;

  const updated = await prisma.circleContribution.update({
    where: { id: contribution.id },
    data: {
      status: CircleContributionStatus.PAID,
      paidAt: new Date(),
    },
  });

  const payerName =
    contribution.member.user.displayName ??
    contribution.member.user.kycFirstName ??
    "A member";
  const message =
    `Contribution received ✅\n\n` +
    `${contribution.circle.name}\n` +
    `Amount: ${formatNaira(contribution.amountKobo)}\n` +
    `Member: ${payerName}\n` +
    `Cycle: ${contribution.cycleKey}\n` +
    `Ref: ${reference}`;

  try {
    await sendText(contribution.member.user.phone, message);
    if (contribution.circle.createdBy.phone !== contribution.member.user.phone) {
      await sendText(contribution.circle.createdBy.phone, message);
    }
  } catch (err) {
    console.warn("Circle payment notification failed:", err);
  }

  return updated;
}
