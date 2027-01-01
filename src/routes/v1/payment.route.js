const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const paymentValidation = require('../../validations/payment.validation');
const paymentController = require('../../controllers/payment.controller');

const router = express.Router();

router.post('/webhook', validate(paymentValidation.paymentWebhook), paymentController.handleWebhook);
router.post(
  '/:paymentId/simulate',
  auth(),
  validate(paymentValidation.simulatePayment),
  paymentController.simulatePayment,
);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Payments
 *   description: Simulated payment checkout and HMAC-SHA256 verified webhook settlement
 */

/**
 * @swagger
 * /payments/webhook:
 *   post:
 *     summary: Payment gateway webhook (HMAC-SHA256 verified, idempotent, auto-confirms reservation on PAID)
 *     tags: [Payments]
 *     parameters:
 *       - in: header
 *         name: X-Webhook-Signature
 *         required: true
 *         schema: { type: string }
 *         description: Hex HMAC-SHA256 signature of the raw JSON body signed with PAYMENT_WEBHOOK_SECRET
 *       - in: header
 *         name: X-Idempotency-Key
 *         required: false
 *         schema: { type: string }
 *         description: Unique key to guarantee idempotent webhook replay handling
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [externalRef, status]
 *             properties:
 *               externalRef: { type: string, example: "BH-1700000000000-A1B2C3D4" }
 *               status: { type: string, enum: [PAID, FAILED] }
 *     responses:
 *       "200": { description: Payment settled (or idempotent replay) and reservation auto-CONFIRMED }
 *       "401": { description: Invalid or missing HMAC signature }
 *       "404": { $ref: '#/components/responses/NotFound' }
 *       "409": { $ref: '#/components/responses/Conflict' }
 */

/**
 * @swagger
 * /payments/{paymentId}/simulate:
 *   post:
 *     summary: Simulate payment checkout for demo/testing (owner Customer or Admin only)
 *     tags: [Payments]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: paymentId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               status: { type: string, enum: [PAID, FAILED], default: PAID }
 *     responses:
 *       "200": { description: Simulated payment settled and reservation auto-CONFIRMED }
 *       "403": { $ref: '#/components/responses/Forbidden' }
 *       "404": { $ref: '#/components/responses/NotFound' }
 *       "409": { $ref: '#/components/responses/Conflict' }
 */
