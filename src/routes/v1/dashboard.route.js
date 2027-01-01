const express = require('express');
const auth = require('../../middlewares/auth');
const dashboardController = require('../../controllers/dashboard.controller');

const router = express.Router();

router.get('/', auth('getAdminDashboard'), dashboardController.getAdminStats);
router.get('/admin', auth('getAdminDashboard'), dashboardController.getAdminStats);
router.get('/vendor', auth('getVendorDashboard'), dashboardController.getVendorStats);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Dashboard
 *   description: Aggregated platform and vendor analytics
 */

/**
 * @swagger
 * /dashboard/admin:
 *   get:
 *     summary: Get global platform statistics (Admin only)
 *     tags: [Dashboard]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       "200":
 *         description: Global counts and paid revenue retrieved
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "403":
 *         $ref: '#/components/responses/Forbidden'
 */

/**
 * @swagger
 * /dashboard/vendor:
 *   get:
 *     summary: Get statistics scoped to the authenticated vendor's spaces
 *     tags: [Dashboard]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       "200":
 *         description: Vendor space counts, bookings, and paid revenue retrieved
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "403":
 *         $ref: '#/components/responses/Forbidden'
 */
