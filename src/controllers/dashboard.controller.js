const catchAsync = require('../utils/catchAsync');
const { sendSuccess } = require('../utils/response');
const dashboardService = require('../services/dashboard.service');

const getAdminStats = catchAsync(async (req, res) => {
  const stats = await dashboardService.getAdminStats();
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Admin dashboard statistics retrieved',
    data: stats,
  });
});

const getVendorStats = catchAsync(async (req, res) => {
  const stats = await dashboardService.getVendorStats(req.user.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Vendor dashboard statistics retrieved',
    data: stats,
  });
});

module.exports = {
  getAdminStats,
  getVendorStats,
};
