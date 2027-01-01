const Joi = require('joi');
const { password, objectId } = require('./custom.validation');

const createUser = {
  body: Joi.object().keys({
    email: Joi.string().required().email().trim().lowercase(),
    password: Joi.string().required().custom(password),
    name: Joi.string().required().trim().min(2).max(100),
    role: Joi.string().required().valid('ADMIN', 'VENDOR', 'CUSTOMER'),
  }),
};

const getUsers = {
  query: Joi.object().keys({
    name: Joi.string().trim(),
    role: Joi.string().valid('ADMIN', 'VENDOR', 'CUSTOMER'),
    limit: Joi.number().integer().min(1).max(100).default(20),
    page: Joi.number().integer().min(1).default(1),
  }),
};

const getUser = {
  params: Joi.object().keys({
    userId: Joi.string().required().custom(objectId),
  }),
};

const updateUser = {
  params: Joi.object().keys({
    userId: Joi.string().required().custom(objectId),
  }),
  body: Joi.object()
    .keys({
      email: Joi.string().email().trim().lowercase(),
      password: Joi.string().custom(password),
      name: Joi.string().trim().min(2).max(100),
    })
    .min(1),
};

const deleteUser = {
  params: Joi.object().keys({
    userId: Joi.string().required().custom(objectId),
  }),
};

module.exports = {
  createUser,
  getUsers,
  getUser,
  updateUser,
  deleteUser,
};
