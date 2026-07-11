import type { User } from "@prisma/client";
import { prisma } from "../db/client.js";

export function needsOnboarding(user: User): boolean {
  return !user.onboardingCompletedAt;
}

export async function completeOnboarding(userId: string): Promise<User> {
  return prisma.user.update({
    where: { id: userId },
    data: { onboardingCompletedAt: new Date() },
  });
}
