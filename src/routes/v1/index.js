const express = require('express');
const authRoute = require('./auth.route');
const userRoute = require('./user.route');
const docsRoute = require('./docs.route');
const amenityRoute = require('./amenity.route');
const spaceRoute = require('./space.route');
const reservationRoute = require('./reservation.route');
const paymentRoute = require('./payment.route');
const dashboardRoute = require('./dashboard.route');
const auditRoute = require('./audit.route');
const healthRoute = require('./health.route');
const config = require('../../config/config');

const router = express.Router();

const defaultRoutes = [
  {
    path: '/health',
    route: healthRoute,
  },
  {
    path: '/auth',
    route: authRoute,
  },
  {
    path: '/users',
    route: userRoute,
  },
  {
    path: '/amenities',
    route: amenityRoute,
  },
  {
    path: '/spaces',
    route: spaceRoute,
  },
  {
    path: '/reservations',
    route: reservationRoute,
  },
  {
    path: '/payments',
    route: paymentRoute,
  },
  {
    path: '/dashboard',
    route: dashboardRoute,
  },
  {
    path: '/audit-logs',
    route: auditRoute,
  },
];

defaultRoutes.forEach((route) => {
  router.use(route.path, route.route);
});

if (config.enableSwaggerDocs) {
  router.use('/docs', docsRoute);
}

module.exports = router;
