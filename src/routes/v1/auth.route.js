const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const { sensitiveLimiter } = require('../../middlewares/rateLimiter');
const authValidation = require('../../validations/auth.validation');
const authController = require('../../controllers/auth.controller');
const config = require('../../config/config');

const router = express.Router();

const applySensitiveLimiter = config.env === 'test' ? (req, res, next) => next() : sensitiveLimiter;

router.post('/register', validate(authValidation.register), authController.register);
router.post('/login', validate(authValidation.login), authController.login);
router.post('/refresh-tokens', validate(authValidation.refreshTokens), authController.refreshTokens);
router.post('/logout', validate(authValidation.logout), authController.logout);
router.post('/logout-all', auth(), authController.logoutAll);
router.get('/me', auth(), authController.getMe);

router.post('/forgot-password', applySensitiveLimiter, validate(authValidation.forgotPassword), authController.forgotPassword);
router.post('/reset-password', applySensitiveLimiter, validate(authValidation.resetPassword), authController.resetPassword);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Auth
 *   description: Stateful authentication, token rotation, and password recovery
 */

/**
 * @swagger
 * /auth/register:
 *   post:
 *     summary: Register as CUSTOMER or VENDOR
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, password]
 *             properties:
 *               name:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *               password:
 *                 type: string
 *                 minLength: 8
 *               role:
 *                 type: string
 *                 enum: [CUSTOMER, VENDOR]
 *                 default: CUSTOMER
 *     responses:
 *       "201":
 *         description: Created
 *       "400":
 *         description: Validation error (including blocked ADMIN role)
 *       "409":
 *         description: Email already taken
 */

/**
 * @swagger
 * /auth/login:
 *   post:
 *     summary: Login with email and password
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               password:
 *                 type: string
 *     responses:
 *       "200":
 *         description: OK
 *       "401":
 *         description: Incorrect email or password
 */

/**
 * @swagger
 * /auth/refresh-tokens:
 *   post:
 *     summary: Rotate refresh token (with reuse detection)
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [refreshToken]
 *             properties:
 *               refreshToken:
 *                 type: string
 *     responses:
 *       "200":
 *         description: New access and refresh tokens issued
 *       "401":
 *         description: Invalid, expired, or reused token (entire family revoked)
 */

/**
 * @swagger
 * /auth/logout:
 *   post:
 *     summary: Revoke current refresh token
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [refreshToken]
 *             properties:
 *               refreshToken:
 *                 type: string
 *     responses:
 *       "200":
 *         description: Logged out
 */

/**
 * @swagger
 * /auth/logout-all:
 *   post:
 *     summary: Revoke all active refresh tokens for current user
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       "200":
 *         description: All sessions revoked
 */

/**
 * @swagger
 * /auth/me:
 *   get:
 *     summary: Get current authenticated user profile
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       "200":
 *         description: Current user profile
 */

/**
 * @swagger
 * /auth/forgot-password:
 *   post:
 *     summary: Request password reset email (real SMTP, anti-enumeration)
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *     responses:
 *       "200":
 *         description: Generic success message
 */

/**
 * @swagger
 * /auth/reset-password:
 *   post:
 *     summary: Reset password using single-use DB token and revoke all sessions
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token, password]
 *             properties:
 *               token:
 *                 type: string
 *               password:
 *                 type: string
 *                 minLength: 8
 *     responses:
 *       "200":
 *         description: Password updated
 *       "401":
 *         description: Invalid or expired reset token
 */
