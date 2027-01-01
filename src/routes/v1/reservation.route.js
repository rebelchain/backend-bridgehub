const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const reservationValidation = require('../../validations/reservation.validation');
const reservationController = require('../../controllers/reservation.controller');

const router = express.Router();

router
  .route('/')
  .post(
    auth('createReservation'),
    validate(reservationValidation.createReservation),
    reservationController.createReservation,
  )
  .get(auth('getReservations'), validate(reservationValidation.getReservations), reservationController.getReservations);

router
  .route('/:reservationId')
  .get(auth('getReservations'), validate(reservationValidation.getReservation), reservationController.getReservation);

router
  .route('/:reservationId/cancel')
  .post(auth('getReservations'), validate(reservationValidation.cancelReservation), reservationController.cancelReservation);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Reservations
 *   description: Concurrency-safe booking with PostgreSQL advisory lock, anti-IDOR guards, and cancellation
 */

/**
 * @swagger
 * /reservations:
 *   post:
 *     summary: Create a reservation with 15-minute payment hold (anti double-booking lock)
 *     tags: [Reservations]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [spaceId, startTime, endTime]
 *             properties:
 *               spaceId: { type: string, format: uuid }
 *               startTime: { type: string, format: date-time }
 *               endTime: { type: string, format: date-time }
 *               paymentMethod: { type: string, enum: [QRIS, VIRTUAL_ACCOUNT, EWALLET], default: QRIS }
 *     responses:
 *       "201": { description: Reservation and pending Payment created }
 *       "400": { $ref: '#/components/responses/BadRequest' }
 *       "404": { $ref: '#/components/responses/NotFound' }
 *       "409": { $ref: '#/components/responses/Conflict' }
 *   get:
 *     summary: List reservations scoped by role (Customer own, Vendor spaces, Admin all)
 *     tags: [Reservations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [PENDING_PAYMENT, CONFIRMED, CANCELLED, EXPIRED] }
 *       - in: query
 *         name: spaceId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20 }
 *     responses:
 *       "200": { description: Paginated reservations }
 */

/**
 * @swagger
 * /reservations/{reservationId}:
 *   get:
 *     summary: Get reservation detail (owner Customer, owning Vendor, or Admin only)
 *     tags: [Reservations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reservationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       "200": { description: Reservation detail with payment status }
 *       "403": { $ref: '#/components/responses/Forbidden' }
 *       "404": { $ref: '#/components/responses/NotFound' }
 */

/**
 * @swagger
 * /reservations/{reservationId}/cancel:
 *   post:
 *     summary: Cancel a reservation (Customer for own PENDING_PAYMENT; Vendor/Admin for PENDING_PAYMENT or CONFIRMED)
 *     tags: [Reservations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: reservationId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               reason: { type: string }
 *     responses:
 *       "200": { description: Reservation cancelled (paid payments marked REFUNDED) }
 *       "400": { $ref: '#/components/responses/BadRequest' }
 *       "403": { $ref: '#/components/responses/Forbidden' }
 *       "404": { $ref: '#/components/responses/NotFound' }
 */
