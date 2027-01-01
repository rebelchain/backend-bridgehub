const prisma = require('../../prisma');
const logger = require('../config/logger');

/**
 * Record an audit log entry without blocking critical request flow on logging failure.
 */
const record = async ({ actorId = null, action, entityType, entityId = null, metadata = null, req = null }) => {
  try {
    return await prisma.auditLog.create({
      data: {
        actorId,
        action,
        entityType,
        entityId,
        metadata,
        ipAddress: req?.ip || null,
        userAgent: req?.get ? req.get('user-agent') || null : null,
      },
    });
  } catch (error) {
    logger.error(`Failed to write AuditLog (${action}): ${error.message}`);
    return null;
  }
};

const queryAuditLogs = async ({ page = 1, limit = 20, action, entityType } = {}) => {
  const where = {};
  if (action) where.action = action;
  if (entityType) where.entityType = entityType;

  const skip = (page - 1) * limit;
  const [items, totalItems] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        actor: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return {
    items,
    meta: {
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit),
    },
  };
};

module.exports = {
  record,
  queryAuditLogs,
};
