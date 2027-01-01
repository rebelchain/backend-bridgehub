const bcrypt = require('bcryptjs');
const prisma = require('../../prisma');
const userService = require('./user.service');
const tokenService = require('./token.service');
const emailService = require('./email.service');
const auditService = require('./audit.service');
const ApiError = require('../utils/ApiError');

const registerUser = async (payload, req = null) => {
  const user = await userService.createUser(payload);
  const { tokens } = await tokenService.generateAuthTokens(user, { req });

  await auditService.record({
    actorId: user.id,
    action: 'USER_REGISTERED',
    entityType: 'User',
    entityId: user.id,
    metadata: { role: user.role },
    req,
  });

  return { user, tokens };
};

const loginUserWithEmailAndPassword = async (email, password, req = null) => {
  const userWithPassword = await userService.getUserWithPasswordByEmail(email);

  if (!userWithPassword || !(await bcrypt.compare(password, userWithPassword.password))) {
    await auditService.record({
      actorId: userWithPassword?.id || null,
      action: 'USER_LOGIN_FAILED',
      entityType: 'User',
      entityId: userWithPassword?.id || null,
      metadata: { email: email.toLowerCase().trim() },
      req,
    });
    throw new ApiError(401, 'Incorrect email or password');
  }

  const safeUser = { ...userWithPassword };
  delete safeUser.password;
  const { tokens } = await tokenService.generateAuthTokens(safeUser, { req });

  await auditService.record({
    actorId: safeUser.id,
    action: 'USER_LOGIN_SUCCESS',
    entityType: 'User',
    entityId: safeUser.id,
    req,
  });

  return { user: safeUser, tokens };
};

const refreshAuth = async (refreshToken, req = null) => {
  return tokenService.rotateRefreshToken(refreshToken, req);
};

const logout = async (refreshToken) => {
  await tokenService.revokeRefreshToken(refreshToken);
  return true;
};

const logoutAll = async (userId, req = null) => {
  await tokenService.revokeAllUserTokens(userId, 'REFRESH');
  await auditService.record({
    actorId: userId,
    action: 'USER_LOGOUT_ALL',
    entityType: 'User',
    entityId: userId,
    req,
  });
  return true;
};

const forgotPassword = async (email, req = null) => {
  // Prevent email enumeration: silently succeed if email does not exist.
  const user = await userService.getUserByEmail(email);
  if (!user) {
    return;
  }

  const resetToken = await tokenService.generateResetPasswordToken(user.id, req);
  await emailService.sendResetPasswordEmail(user.email, resetToken);

  await auditService.record({
    actorId: user.id,
    action: 'PASSWORD_RESET_REQUESTED',
    entityType: 'User',
    entityId: user.id,
    req,
  });
};

const resetPassword = async (rawToken, newPassword, req = null) => {
  const tokenRecord = await tokenService.verifyResetPasswordToken(rawToken);
  const hashedPassword = await bcrypt.hash(newPassword, userService.BCRYPT_ROUNDS);

  await prisma.$transaction(async (tx) => {
    await tx.token.update({
      where: { id: tokenRecord.id },
      data: { revokedAt: new Date() },
    });

    await tx.user.update({
      where: { id: tokenRecord.userId },
      data: { password: hashedPassword },
    });

    // Force re-login on all devices after password change.
    await tokenService.revokeAllUserTokens(tokenRecord.userId, 'REFRESH', tx);
  });

  await auditService.record({
    actorId: tokenRecord.userId,
    action: 'PASSWORD_RESET_COMPLETED',
    entityType: 'User',
    entityId: tokenRecord.userId,
    req,
  });
};

module.exports = {
  registerUser,
  loginUserWithEmailAndPassword,
  refreshAuth,
  logout,
  logoutAll,
  forgotPassword,
  resetPassword,
};
