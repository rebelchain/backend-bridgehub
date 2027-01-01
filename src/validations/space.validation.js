const Joi = require('joi');
const { objectId } = require('./custom.validation');

const createSpace = {
  body: Joi.object().keys({
    name: Joi.string().required().trim().min(3).max(120),
    description: Joi.string().required().trim().min(10).max(2000),
    pricePerHour: Joi.number().integer().positive().required(),
    capacity: Joi.number().integer().positive().max(500).required(),
    address: Joi.string().required().trim().min(5).max(300),
    imageUrl: Joi.string().trim().max(500).allow('', null),
    openHour: Joi.number().integer().min(0).max(23).default(8),
    closeHour: Joi.number().integer().min(1).max(24).default(22),
    amenityIds: Joi.array().items(Joi.string().custom(objectId)).default([]),
  }),
};

const getSpaces = {
  query: Joi.object().keys({
    name: Joi.string().trim(),
    address: Joi.string().trim(),
    vendorId: Joi.string().custom(objectId),
    minPrice: Joi.number().min(0),
    maxPrice: Joi.number().min(0),
    minCapacity: Joi.number().integer().min(1),
    amenityId: Joi.string().custom(objectId),
    approvalStatus: Joi.string().valid('PENDING', 'APPROVED', 'REJECTED'),
    sortBy: Joi.string().trim(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(12),
  }),
};

const getSpace = {
  params: Joi.object().keys({
    spaceId: Joi.string().required().custom(objectId),
  }),
};

const getAvailability = {
  params: Joi.object().keys({
    spaceId: Joi.string().required().custom(objectId),
  }),
  query: Joi.object().keys({
    date: Joi.string()
      .required()
      .pattern(/^\d{4}-\d{2}-\d{2}$/)
      .messages({ 'string.pattern.base': 'date must be in YYYY-MM-DD format' }),
  }),
};

const updateSpace = {
  params: Joi.object().keys({
    spaceId: Joi.string().required().custom(objectId),
  }),
  body: Joi.object()
    .keys({
      name: Joi.string().trim().min(3).max(120),
      description: Joi.string().trim().min(10).max(2000),
      pricePerHour: Joi.number().integer().positive(),
      capacity: Joi.number().integer().positive().max(500),
      address: Joi.string().trim().min(5).max(300),
      imageUrl: Joi.string().trim().max(500).allow('', null),
      openHour: Joi.number().integer().min(0).max(23),
      closeHour: Joi.number().integer().min(1).max(24),
      amenityIds: Joi.array().items(Joi.string().custom(objectId)),
    })
    .min(1),
};

const reviewSpaceApproval = {
  params: Joi.object().keys({
    spaceId: Joi.string().required().custom(objectId),
  }),
  body: Joi.object().keys({
    approvalStatus: Joi.string().valid('APPROVED', 'REJECTED').required(),
    rejectionReason: Joi.string()
      .trim()
      .max(500)
      .when('approvalStatus', {
        is: 'REJECTED',
        then: Joi.required(),
        otherwise: Joi.optional().allow('', null),
      }),
  }),
};

const deleteSpace = {
  params: Joi.object().keys({
    spaceId: Joi.string().required().custom(objectId),
  }),
};

module.exports = {
  createSpace,
  getSpaces,
  getSpace,
  getAvailability,
  updateSpace,
  reviewSpaceApproval,
  deleteSpace,
};
