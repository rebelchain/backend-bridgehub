const prisma = require('../../prisma');

const getAdminStats = async () => {
  const [
    totalUsers,
    activeVendors,
    totalSpaces,
    approvedSpaces,
    pendingSpaces,
    rejectedSpaces,
    totalReservations,
    confirmedReservations,
    revenueAgg,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'VENDOR' } }),
    prisma.space.count(),
    prisma.space.count({ where: { approvalStatus: 'APPROVED' } }),
    prisma.space.count({ where: { approvalStatus: 'PENDING' } }),
    prisma.space.count({ where: { approvalStatus: 'REJECTED' } }),
    prisma.reservation.count(),
    prisma.reservation.count({ where: { status: 'CONFIRMED' } }),
    prisma.payment.aggregate({
      where: { status: 'PAID' },
      _sum: { amount: true },
    }),
  ]);

  return {
    totalUsers,
    activeVendors,
    totalSpaces,
    approvedSpaces,
    pendingSpaces,
    rejectedSpaces,
    totalReservations,
    confirmedReservations,
    totalRevenue: revenueAgg._sum.amount || 0,
  };
};

const getVendorStats = async (vendorId) => {
  const [totalSpaces, approvedSpaces, pendingSpaces, totalReservations, confirmedReservations, revenueAgg] =
    await Promise.all([
      prisma.space.count({ where: { vendorId } }),
      prisma.space.count({ where: { vendorId, approvalStatus: 'APPROVED' } }),
      prisma.space.count({ where: { vendorId, approvalStatus: 'PENDING' } }),
      prisma.reservation.count({ where: { space: { vendorId } } }),
      prisma.reservation.count({ where: { space: { vendorId }, status: 'CONFIRMED' } }),
      prisma.payment.aggregate({
        where: { status: 'PAID', reservation: { space: { vendorId } } },
        _sum: { amount: true },
      }),
    ]);

  return {
    totalSpaces,
    approvedSpaces,
    pendingSpaces,
    totalReservations,
    confirmedReservations,
    totalRevenue: revenueAgg._sum.amount || 0,
  };
};

module.exports = {
  getAdminStats,
  getVendorStats,
};
