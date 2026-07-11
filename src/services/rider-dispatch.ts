import { RiderStatus, ShipmentJobStatus } from "@prisma/client";
import { prisma } from "../db/client.js";
import {
  getRiderDispatchRadiiKm,
  getRiderLocationTtlMinutes,
  isRiderProximityEnabled,
} from "../config/env.js";

export interface RiderDispatchResult {
  riderId: string;
  riderUserId: string;
  riderPhone: string;
  riderName: string;
  distanceKm: number;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function assignNearestRider(
  txRef: string,
  amountKobo: number,
  pickupLat: number,
  pickupLng: number,
  dropoffLat?: number,
  dropoffLng?: number
): Promise<RiderDispatchResult | null> {
  if (!isRiderProximityEnabled()) return null;

  const now = new Date();
  const ttlCutoff = new Date(now.getTime() - getRiderLocationTtlMinutes() * 60_000);

  const job = await prisma.shipmentJob.upsert({
    where: { transactionRef: txRef },
    create: {
      transactionRef: txRef,
      status: ShipmentJobStatus.PENDING_RIDER,
      pickupLat,
      pickupLng,
      dropoffLat,
      dropoffLng,
    },
    update: {
      status: ShipmentJobStatus.PENDING_RIDER,
      pickupLat,
      pickupLng,
      dropoffLat,
      dropoffLng,
      assignedRiderId: null,
      assignedDistance: null,
    },
  });

  const pool = await prisma.riderProfile.findMany({
    where: {
      isOnline: true,
      status: { in: [RiderStatus.ACTIVE, RiderStatus.PROBATION] },
      lastLat: { not: null },
      lastLng: { not: null },
      lastLocationAt: { gte: ttlCutoff },
      OR: [{ maxJobValueKobo: null }, { maxJobValueKobo: { gte: amountKobo } }],
    },
    include: {
      user: {
        select: {
          id: true,
          phone: true,
          displayName: true,
          kycFirstName: true,
        },
      },
    },
  });

  if (pool.length === 0) {
    await prisma.shipmentJob.update({
      where: { id: job.id },
      data: { status: ShipmentJobStatus.NO_RIDER },
    });
    return null;
  }

  const ranked = pool
    .map((rider) => ({
      rider,
      distanceKm: haversineKm(pickupLat, pickupLng, rider.lastLat!, rider.lastLng!),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const radii = getRiderDispatchRadiiKm();
  let selected = ranked.find((entry) => entry.distanceKm <= radii[0]!);
  if (!selected) {
    selected = ranked.find((entry) => radii.some((radius) => entry.distanceKm <= radius));
  }
  if (!selected) {
    await prisma.shipmentJob.update({
      where: { id: job.id },
      data: { status: ShipmentJobStatus.NO_RIDER },
    });
    return null;
  }

  await prisma.shipmentJob.update({
    where: { id: job.id },
    data: {
      status: ShipmentJobStatus.ASSIGNED,
      assignedRiderId: selected.rider.id,
      assignedDistance: selected.distanceKm,
    },
  });

  return {
    riderId: selected.rider.id,
    riderUserId: selected.rider.user.id,
    riderPhone: selected.rider.user.phone,
    riderName:
      selected.rider.user.displayName?.trim() ||
      selected.rider.user.kycFirstName?.trim() ||
      "iwulo rider",
    distanceKm: selected.distanceKm,
  };
}
