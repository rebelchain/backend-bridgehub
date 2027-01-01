const crypto = require('crypto');
const prisma = require('../../prisma');
const config = require('../config/config');
const ApiError = require('../utils/ApiError');
const auditService = require('./audit.service');
const emailService = require('./email.service');
const logger = require('../config/logger');

const signWebhookPayload = (payload) => {
  const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return crypto.createHmac('sha256', config.payment.webhookSecret).update(serialized).digest('hex');
};

const verifyWebhookSignature = (payload, providedSignature) => {
  if (!providedSignature || typeof providedSignature !== 'string') {
    return false;
  }

  const expectedHex = signWebhookPayload(payload);
  const providedClean = providedSignature.trim().toLowerCase();

  if (!/^[0-9a-f]{64}$/.test(providedClean)) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const providedBuf = Buffer.from(providedClean, 'hex');

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
};

const settlePayment = async ({ externalRef, status = 'PAID', idempotencyKey = null, actorId = null, source = 'WEBHOOK', req = null }) => {
  const payment = await prisma.payment.findUnique({
    where: { externalRef },
    include: {
      reservation: {
        include: {
          space: { select: { id: true, name: true, vendorId: true } },
          customer: { select: { id: true, name: true, email: true } },
        },
      },
    },
  });

  if (!payment) {
    throw new ApiError(404, 'Payment record not found');
  }

  // Idempotent replay: if already PAID and incoming event is PAID, return 200 without re-processing
  if (payment.status === 'PAID' && status === 'PAID') {
    return {
      payment,
      reservation: payment.reservation,
      idempotentReplay: true,
    };
  }

  if (payment.status !== 'PENDING') {
    throw new ApiError(409, `Payment cannot be settled because current status is ${payment.status}`);
  }

  const now = new Date();
  if (payment.expiresAt && new Date(payment.expiresAt) < now) {
    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'EXPIRED' },
      });
      await tx.reservation.update({
        where: { id: payment.reservationId },
        data: { status: 'EXPIRED' },
      });
    });

    throw new ApiError(409, 'Payment hold window has expired');
  }

  const settled = await prisma.$transaction(async (tx) => {
    if (status === 'FAILED') {
      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED' },
      });
      const updatedReservation = await tx.reservation.update({
        where: { id: payment.reservationId },
        data: { status: 'CANCELLED', cancelReason: 'Payment failed' },
      });
      return { payment: updatedPayment, reservation: updatedReservation };
    }

    // PAID -> Auto-CONFIRMED reservation
    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: { status: 'PAID', paidAt: now },
    });

    const updatedReservation = await tx.reservation.update({
      where: { id: payment.reservationId },
      data: { status: 'CONFIRMED' },
    });

    return { payment: updatedPayment, reservation: updatedReservation };
  });

  await auditService.record({
    actorId: actorId || payment.reservation?.customerId || null,
    action: source === 'WEBHOOK' ? 'PAYMENT_WEBHOOK_VERIFIED' : 'PAYMENT_SIMULATED',
    entityType: 'Payment',
    entityId: payment.id,
    metadata: {
      externalRef,
      idempotencyKey,
      paymentStatus: settled.payment.status,
      reservationStatus: settled.reservation.status,
    },
    req,
  });

  if (settled.payment.status === 'PAID' && payment.reservation?.customer?.email) {
    emailService
      .sendBookingConfirmationEmail(payment.reservation.customer.email, {
        customerName: payment.reservation.customer.name,
        spaceName: payment.reservation.space?.name || 'Coworking Space',
        startTime: payment.reservation.startTime,
        endTime: payment.reservation.endTime,
        totalPrice: payment.reservation.totalPrice,
        reservationId: payment.reservation.id,
      })
      .catch((err) => logger.warn(`Failed to send booking confirmation email: ${err.message}`));
  }

  return {
    payment: settled.payment,
    reservation: settled.reservation,
    idempotentReplay: false,
  };
};

const handleWebhook = async (payload, signature, idempotencyKey, req = null) => {
  if (!verifyWebhookSignature(payload, signature)) {
    await auditService.record({
      actorId: null,
      action: 'PAYMENT_WEBHOOK_INVALID_SIGNATURE',
      entityType: 'Payment',
      entityId: payload?.externalRef || null,
      metadata: { externalRef: payload?.externalRef },
      req,
    });
    throw new ApiError(401, 'Invalid webhook HMAC signature');
  }

  return settlePayment({
    externalRef: payload.externalRef,
    status: payload.status,
    idempotencyKey,
    source: 'WEBHOOK',
    req,
  });
};

const simulatePayment = async (paymentId, status, user, req = null) => {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      reservation: { select: { id: true, customerId: true } },
    },
  });

  if (!payment) {
    throw new ApiError(404, 'Payment not found');
  }

  const isAdmin = user.role === 'ADMIN';
  const isOwner = payment.reservation?.customerId === user.id;
  if (!isAdmin && !isOwner) {
    throw new ApiError(403, 'Forbidden: You do not own this payment');
  }

  return settlePayment({
    externalRef: payment.externalRef,
    status,
    idempotencyKey: payment.idempotencyKey,
    actorId: user.id,
    source: 'SIMULATOR',
    req,
  });
};

module.exports = {
  signWebhookPayload,
  verifyWebhookSignature,
  settlePayment,
  handleWebhook,
  simulatePayment,
};
