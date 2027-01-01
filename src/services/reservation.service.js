const crypto = require('crypto');
const prisma = require('../../prisma');
const config = require('../config/config');
const ApiError = require('../utils/ApiError');
const auditService = require('./audit.service');

const RESERVATION_INCLUDE = {
  space: {
    select: {
      id: true,
      name: true,
      address: true,
      pricePerHour: true,
      vendorId: true,
      vendor: { select: { id: true, name: true, email: true } },
    },
  },
  customer: { select: { id: true, name: true, email: true } },
  payment: {
    select: {
      id: true,
      amount: true,
      method: true,
      status: true,
      externalRef: true,
      idempotencyKey: true,
      paidAt: true,
      expiresAt: true,
    },
  },
};

const createReservation = async (reservationBody, customerId, req = null) => {
  const { spaceId, startTime, endTime, paymentMethod = 'QRIS' } = reservationBody;
  const start = new Date(startTime);
  const end = new Date(endTime);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    throw new ApiError(400, 'Invalid startTime or endTime');
  }

  const now = new Date();
  const holdExpiresAt = new Date(now.getTime() + config.payment.holdMinutes * 60 * 1000);

  const reservation = await prisma.$transaction(async (tx) => {
    // Acquire PostgreSQL transaction-scoped advisory lock per spaceId to prevent concurrent double-booking.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${spaceId}))`;

    const space = await tx.space.findUnique({
      where: { id: spaceId },
    });

    if (!space || space.approvalStatus !== 'APPROVED') {
      throw new ApiError(404, 'Approved space not found');
    }

    // Validate operating hours (UTC day boundary)
    const startUtcDay = start.toISOString().slice(0, 10);
    const endUtcDay = end.toISOString().slice(0, 10);
    const startHour = start.getUTCHours() + start.getUTCMinutes() / 60;
    const endHour = end.getUTCHours() + end.getUTCMinutes() / 60;
    if (startUtcDay !== endUtcDay || startHour < space.openHour || endHour > space.closeHour) {
      throw new ApiError(400, `Booking must be within operating hours (${space.openHour}:00 - ${space.closeHour}:00 UTC)`);
    }

    // Check overlapping active reservations (CONFIRMED or unexpired PENDING_PAYMENT)
    const overlapping = await tx.reservation.findFirst({
      where: {
        spaceId,
        AND: [{ startTime: { lt: end } }, { endTime: { gt: start } }],
        OR: [
          { status: 'CONFIRMED' },
          {
            status: 'PENDING_PAYMENT',
            expiresAt: { gt: now },
          },
        ],
      },
    });

    if (overlapping) {
      throw new ApiError(409, 'Space is already booked for the selected time slot');
    }

    const durationInHours = Math.max(1, Math.ceil((end - start) / (1000 * 60 * 60)));
    const totalPrice = durationInHours * space.pricePerHour;
    const idempotencyKey = crypto.randomUUID();
    const externalRef = `BH-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    return tx.reservation.create({
      data: {
        spaceId,
        customerId,
        startTime: start,
        endTime: end,
        totalPrice,
        status: 'PENDING_PAYMENT',
        expiresAt: holdExpiresAt,
        payment: {
          create: {
            amount: totalPrice,
            method: paymentMethod,
            status: 'PENDING',
            idempotencyKey,
            externalRef,
            expiresAt: holdExpiresAt,
          },
        },
      },
      include: RESERVATION_INCLUDE,
    });
  });

  await auditService.record({
    actorId: customerId,
    action: 'RESERVATION_CREATED',
    entityType: 'Reservation',
    entityId: reservation.id,
    metadata: {
      spaceId,
      totalPrice: reservation.totalPrice,
      status: reservation.status,
    },
    req,
  });

  return reservation;
};

const queryReservations = async (filter = {}, user) => {
  const { status, spaceId, page = 1, limit = 20 } = filter;
  const where = {};

  if (status) {
    where.status = status;
  }
  if (spaceId) {
    where.spaceId = spaceId;
  }

  if (user.role === 'CUSTOMER') {
    where.customerId = user.id;
  } else if (user.role === 'VENDOR') {
    where.space = { vendorId: user.id };
  }

  const numericPage = Number(page) || 1;
  const numericLimit = Number(limit) || 20;
  const skip = (numericPage - 1) * numericLimit;

  const [items, totalItems] = await Promise.all([
    prisma.reservation.findMany({
      where,
      include: RESERVATION_INCLUDE,
      orderBy: { createdAt: 'desc' },
      skip,
      take: numericLimit,
    }),
    prisma.reservation.count({ where }),
  ]);

  return {
    items,
    meta: {
      page: numericPage,
      limit: numericLimit,
      totalItems,
      totalPages: Math.ceil(totalItems / numericLimit),
    },
  };
};

const getReservationById = async (id, user) => {
  const reservation = await prisma.reservation.findUnique({
    where: { id },
    include: RESERVATION_INCLUDE,
  });

  if (!reservation) {
    throw new ApiError(404, 'Reservation not found');
  }

  // Strict authorization (anti-IDOR): only booking customer, owning vendor, or ADMIN may access
  const isAdmin = user.role === 'ADMIN';
  const isBookingCustomer = user.role === 'CUSTOMER' && reservation.customerId === user.id;
  const isSpaceVendor = user.role === 'VENDOR' && reservation.space?.vendorId === user.id;

  if (!isAdmin && !isBookingCustomer && !isSpaceVendor) {
    throw new ApiError(403, 'Forbidden: You do not have access to this reservation');
  }

  return reservation;
};

const cancelReservation = async (id, { reason = null } = {}, user, req = null) => {
  const reservation = await getReservationById(id, user);

  if (reservation.status === 'CANCELLED' || reservation.status === 'EXPIRED') {
    throw new ApiError(400, `Cannot cancel a reservation that is already ${reservation.status}`);
  }

  // Customer may only cancel their own PENDING_PAYMENT reservation
  if (user.role === 'CUSTOMER' && reservation.status !== 'PENDING_PAYMENT') {
    throw new ApiError(403, 'Forbidden: Customers can only cancel PENDING_PAYMENT reservations');
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (reservation.payment) {
      const nextPaymentStatus = reservation.payment.status === 'PAID' ? 'REFUNDED' : 'EXPIRED';
      await tx.payment.update({
        where: { id: reservation.payment.id },
        data: { status: nextPaymentStatus },
      });
    }

    return tx.reservation.update({
      where: { id },
      data: {
        status: 'CANCELLED',
        cancelReason: reason,
        cancelledById: user.id,
      },
      include: RESERVATION_INCLUDE,
    });
  });

  await auditService.record({
    actorId: user.id,
    action: 'RESERVATION_CANCELLED',
    entityType: 'Reservation',
    entityId: id,
    metadata: { previousStatus: reservation.status, reason },
    req,
  });

  return updated;
};

module.exports = {
  RESERVATION_INCLUDE,
  createReservation,
  queryReservations,
  getReservationById,
  cancelReservation,
};
