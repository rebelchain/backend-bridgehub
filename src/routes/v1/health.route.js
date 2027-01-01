const express = require('express');
const prisma = require('../../../prisma');
const config = require('../../config/config');

const router = express.Router();

router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'OK',
    data: {
      status: 'alive',
      env: config.env,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    meta: { requestId: req.id },
  });
});

router.get('/ready', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      success: true,
      message: 'Ready',
      data: {
        status: 'ready',
        database: 'connected',
        timestamp: new Date().toISOString(),
      },
      meta: { requestId: req.id },
    });
  } catch (error) {
    res.status(503).json({
      success: false,
      code: 503,
      message: 'Service unavailable: database check failed',
      requestId: req.id,
    });
  }
});

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Health
 *   description: Service liveness and database readiness probes
 */

/**
 * @swagger
 * /health:
 *   get:
 *     summary: Liveness probe
 *     tags: [Health]
 *     responses:
 *       "200":
 *         description: API process is alive
 */

/**
 * @swagger
 * /health/ready:
 *   get:
 *     summary: Readiness probe (verifies PostgreSQL connectivity)
 *     tags: [Health]
 *     responses:
 *       "200":
 *         description: Service and database are ready
 *       "503":
 *         description: Database connection failed
 */
