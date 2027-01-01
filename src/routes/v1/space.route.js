const express = require('express');
const auth = require('../../middlewares/auth');
const validate = require('../../middlewares/validate');
const spaceValidation = require('../../validations/space.validation');
const spaceController = require('../../controllers/space.controller');

const router = express.Router();

router.get('/mine', auth('manageSpaces'), validate(spaceValidation.getSpaces), spaceController.getMySpaces);
router.get('/admin', auth('approveSpaces'), validate(spaceValidation.getSpaces), spaceController.getAdminSpaces);

router
  .route('/')
  .post(auth('manageSpaces'), validate(spaceValidation.createSpace), spaceController.createSpace)
  .get(validate(spaceValidation.getSpaces), spaceController.getSpaces);

router.get('/:spaceId/availability', validate(spaceValidation.getAvailability), spaceController.getAvailability);

router.patch(
  '/:spaceId/approval',
  auth('approveSpaces'),
  validate(spaceValidation.reviewSpaceApproval),
  spaceController.reviewSpaceApproval,
);

router
  .route('/:spaceId')
  .get(validate(spaceValidation.getSpace), spaceController.getSpace)
  .patch(auth('manageSpaces'), validate(spaceValidation.updateSpace), spaceController.updateSpace)
  .delete(auth('manageSpaces'), validate(spaceValidation.deleteSpace), spaceController.deleteSpace);

module.exports = router;

/**
 * @swagger
 * tags:
 *   name: Spaces
 *   description: Coworking space catalog, admin approval workflow, and availability slots
 */

/**
 * @swagger
 * /spaces:
 *   post:
 *     summary: Create a coworking space (starts as PENDING)
 *     tags: [Spaces]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, description, pricePerHour, address, capacity]
 *             properties:
 *               name: { type: string }
 *               description: { type: string }
 *               pricePerHour: { type: integer }
 *               address: { type: string }
 *               capacity: { type: integer }
 *               imageUrl: { type: string }
 *               openHour: { type: integer, default: 8 }
 *               closeHour: { type: integer, default: 22 }
 *               amenityIds:
 *                 type: array
 *                 items: { type: string, format: uuid }
 *     responses:
 *       "201": { description: Space created with PENDING approvalStatus }
 *   get:
 *     summary: Browse APPROVED coworking spaces with filtering, sorting, and pagination
 *     tags: [Spaces]
 *     parameters:
 *       - in: query
 *         name: name
 *         schema: { type: string }
 *       - in: query
 *         name: minPrice
 *         schema: { type: integer }
 *       - in: query
 *         name: maxPrice
 *         schema: { type: integer }
 *       - in: query
 *         name: minCapacity
 *         schema: { type: integer }
 *       - in: query
 *         name: amenityId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: sortBy
 *         schema: { type: string, example: "pricePerHour:asc" }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 12 }
 *     responses:
 *       "200": { description: Paginated list of APPROVED spaces }
 */

/**
 * @swagger
 * /spaces/mine:
 *   get:
 *     summary: List spaces owned by the authenticated vendor (all approval statuses)
 *     tags: [Spaces]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       "200": { description: Paginated list of vendor spaces }
 */

/**
 * @swagger
 * /spaces/admin:
 *   get:
 *     summary: List all spaces across all approval statuses for admin moderation
 *     tags: [Spaces]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: approvalStatus
 *         schema: { type: string, enum: [PENDING, APPROVED, REJECTED] }
 *     responses:
 *       "200": { description: Paginated moderation list }
 */

/**
 * @swagger
 * /spaces/{spaceId}/availability:
 *   get:
 *     summary: Get hourly availability slots (AVAILABLE, BOOKED, PAST) for a given date
 *     tags: [Spaces]
 *     parameters:
 *       - in: path
 *         name: spaceId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: date
 *         required: true
 *         schema: { type: string, example: "2028-06-15" }
 *     responses:
 *       "200": { description: Hourly slots for the requested date }
 *       "404": { description: Approved space not found }
 */

/**
 * @swagger
 * /spaces/{spaceId}/approval:
 *   patch:
 *     summary: Approve or reject a space submission (Admin only)
 *     tags: [Spaces]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: spaceId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [approvalStatus]
 *             properties:
 *               approvalStatus: { type: string, enum: [APPROVED, REJECTED] }
 *               rejectionReason: { type: string }
 *     responses:
 *       "200": { description: Space approval status updated }
 */

/**
 * @swagger
 * /spaces/{spaceId}:
 *   get:
 *     summary: Get detail of an approved coworking space
 *     tags: [Spaces]
 *     parameters:
 *       - in: path
 *         name: spaceId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       "200":
 *         description: Space detail retrieved
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 *   patch:
 *     summary: Update a coworking space (owner Vendor or Admin)
 *     tags: [Spaces]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: spaceId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string }
 *               description: { type: string }
 *               pricePerHour: { type: integer }
 *               capacity: { type: integer }
 *               address: { type: string }
 *               imageUrl: { type: string }
 *               openHour: { type: integer }
 *               closeHour: { type: integer }
 *               amenityIds:
 *                 type: array
 *                 items: { type: string, format: uuid }
 *     responses:
 *       "200":
 *         description: Space updated transactionally
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "403":
 *         $ref: '#/components/responses/Forbidden'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 *   delete:
 *     summary: Delete or take down a coworking space (owner Vendor or Admin)
 *     tags: [Spaces]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: spaceId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       "200":
 *         description: Space deleted
 *       "401":
 *         $ref: '#/components/responses/Unauthorized'
 *       "403":
 *         $ref: '#/components/responses/Forbidden'
 *       "404":
 *         $ref: '#/components/responses/NotFound'
 */
