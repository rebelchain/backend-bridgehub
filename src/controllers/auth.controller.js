const catchAsync = require('../utils/catchAsync');
const ApiError = require('../utils/ApiError');
const { sendSuccess } = require('../utils/response');
const { authService } = require('../services');

const register = catchAsync(async (req, res) => {
  const { user, tokens } = await authService.registerUser(req.body, req);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Registration successful',
    data: { user, tokens },
  });
});

const login = catchAsync(async (req, res) => {
  const { email, password } = req.body;
  const { user, tokens } = await authService.loginUserWithEmailAndPassword(email, password, req);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Login successful',
    data: { user, tokens },
  });
});

const refreshTokens = catchAsync(async (req, res) => {
  const { user, tokens } = await authService.refreshAuth(req.body.refreshToken, req);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Tokens refreshed',
    data: { user, tokens },
  });
});

const logout = catchAsync(async (req, res) => {
  await authService.logout(req.body.refreshToken);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged out successfully',
    data: null,
  });
});

const logoutAll = catchAsync(async (req, res) => {
  await authService.logoutAll(req.user.id, req);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'All sessions revoked',
    data: null,
  });
});

const getMe = catchAsync(async (req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Current user profile',
    data: req.user,
  });
});

const forgotPassword = catchAsync(async (req, res) => {
  await authService.forgotPassword(req.body.email, req);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'If the email is registered, a password reset link has been sent',
    data: null,
  });
});

const resetPassword = catchAsync(async (req, res) => {
  const rawToken = req.body.token || req.query.token;
  if (!rawToken) {
    throw new ApiError(400, 'Reset password token is required');
  }
  await authService.resetPassword(rawToken, req.body.password, req);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Password reset successful. Please log in again',
    data: null,
  });
});

module.exports = {
  register,
  login,
  refreshTokens,
  logout,
  logoutAll,
  getMe,
  forgotPassword,
  resetPassword,
};
