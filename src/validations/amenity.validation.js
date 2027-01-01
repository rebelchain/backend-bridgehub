const Joi = require('joi');
const { objectId } = require('./custom.validation');

const createAmenity = {
  body: Joi.object().keys({
    name: Joi.string().required().trim().min(2).max(80),
    icon: Joi.string().trim().max(60).allow('', null),
  }),
};

const getAmenities = {
  query: Joi.object().keys({
    name: Joi.string().trim(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(50),
  }),
};

const getAmenity = {
  params: Joi.object().keys({
    amenityId: Joi.string().required().custom(objectId),
  }),
};

const updateAmenity = {
  params: Joi.object().keys({
    amenityId: Joi.string().required().custom(objectId),
  }),
  body: Joi.object()
    .keys({
      name: Joi.string().trim().min(2).max(80),
      icon: Joi.string().trim().max(60).allow('', null),
    })
    .min(1),
};

const deleteAmenity = {
  params: Joi.object().keys({
    amenityId: Joi.string().required().custom(objectId),
  }),
};

module.exports = {
  createAmenity,
  getAmenities,
  getAmenity,
  updateAmenity,
  deleteAmenity,
};
