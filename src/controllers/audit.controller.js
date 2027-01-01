const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/response');
const auditService = require('../services/audit.service');

const getAuditLogs = catchAsync(async (req, res) => {
  const { items, meta } = await auditService.queryAuditLogs({
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 20,
    action: req.query.action,
    entityType: req.query.entityType,
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Audit logs retrieved',
    data: items,
    meta,
  });
});

module.exports = {
  getAuditLogs,
};
