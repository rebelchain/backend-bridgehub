const allRoles = {
  CUSTOMER: ['getSpaces', 'createReservation', 'getReservations', 'cancelOwnReservation', 'createPayment'],
  VENDOR: ['getSpaces', 'manageSpaces', 'getReservations', 'manageReservations', 'getVendorDashboard'],
  ADMIN: [
    'getUsers',
    'manageUsers',
    'getSpaces',
    'manageSpaces',
    'approveSpaces',
    'createReservation',
    'getReservations',
    'manageReservations',
    'manageAmenities',
    'getAdminDashboard',
    'getAuditLogs',
  ],
};

const roles = Object.keys(allRoles);
const roleRights = new Map(Object.entries(allRoles));

module.exports = {
  roles,
  roleRights,
};
