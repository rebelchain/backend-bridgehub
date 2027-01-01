const Joi = require('joi');
const { objectId } = require('./custom.validation');

const createReservation = {
  body: Joi.object().keys({
    spaceId: Joi.string().required().custom(objectId),
    startTime: Joi.date().iso().required().greater('now'),
    endTime: Joi.date().iso().required().greater(Joi.ref('startTime')),
    paymentMethod: Joi.string().valid('QRIS', 'VIRTUAL_ACCOUNT', 'EWALLET').default('QRIS'),
  }),
};

const getReservations = {
  query: Joi.object().keys({
    status: Joi.string().valid('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'EXPIRED'),
    spaceId: Joi.string().custom(objectId),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
  }),
};

const getReservation = {
  params: Joi.object().keys({
    reservationId: Joi.string().required().custom(objectId),
  }),
};

const cancelReservation = {
  params: Joi.object().keys({
    reservationId: Joi.string().required().custom(objectId),
  }),
  body: Joi.object().keys({
    reason: Joi.string().trim().max(500).allow('', null),
  }),
};

module.exports = {
  createReservation,
  getReservations,
  getReservation,
  cancelReservation,
};
