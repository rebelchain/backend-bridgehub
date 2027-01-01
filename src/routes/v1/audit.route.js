const express = require('express');
const Joi = require('joi');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const auditController = require('../../controllers/audit.controller');

const router = express.Router();

const getAuditLogsValidation = {
  query: Joi.object().keys({
    action: Joi.string().trim(),
    entityType: Joi.string().trim(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
  }),
};

router.get('/', auth('getAuditLogs'), validate(getAuditLogsValidation), auditController.getAuditLogs);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: AuditLogs
 *   description: Security and business audit trail (Admin only)
 */

/**
 * @swagger
 * /audit-logs:
 *   get:
 *     summary: Query paginated security and business audit logs (Admin only)
 *     tags: [AuditLogs]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: action
 *         schema: { type: string, example: "TOKEN_REUSE_DETECTED" }
 *       - in: query
 *         name: entityType
 *         schema: { type: string, example: "Payment" }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20 }
 *     responses:
 *       "200":
 *         description: Paginated audit log entries
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "403":
 *         $ref: '#/components/responses/Forbidden'
 */
