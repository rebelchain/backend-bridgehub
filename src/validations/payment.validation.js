const Joi = require('joi');
const { objectId } = require('./custom.validation');

const paymentWebhook = {
  body: Joi.object().keys({
    externalRef: Joi.string().required().trim(),
    status: Joi.string().valid('PAID', 'FAILED').required(),
  }),
};

const simulatePayment = {
  params: Joi.object().keys({
    paymentId: Joi.string().required().custom(objectId),
  }),
  body: Joi.object().keys({
    status: Joi.string().valid('PAID', 'FAILED').default('PAID'),
  }),
};

module.exports = {
  paymentWebhook,
  simulatePayment,
};
