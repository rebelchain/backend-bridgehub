const Joi = require('joi');
const { password } = require('./custom.validation');

const register = {
  body: Joi.object().keys({
    email: Joi.string().required().email().trim().lowercase(),
    password: Joi.string().required().custom(password),
    name: Joi.string().required().trim().min(2).max(100),
    role: Joi.string().valid('CUSTOMER', 'VENDOR').default('CUSTOMER'),
  }),
};

const login = {
  body: Joi.object().keys({
    email: Joi.string().required().email().trim().lowercase(),
    password: Joi.string().required(),
  }),
};

const logout = {
  body: Joi.object().keys({
    refreshToken: Joi.string().required(),
  }),
};

const refreshTokens = {
  body: Joi.object().keys({
    refreshToken: Joi.string().required(),
  }),
};

const forgotPassword = {
  body: Joi.object().keys({
    email: Joi.string().email().required().trim().lowercase(),
  }),
};

const resetPassword = {
  query: Joi.object().keys({
    token: Joi.string().optional(),
  }),
  body: Joi.object().keys({
    token: Joi.string().optional(),
    password: Joi.string().required().custom(password),
  }),
};

module.exports = {
  register,
  login,
  logout,
  refreshTokens,
  forgotPassword,
  resetPassword,
};
