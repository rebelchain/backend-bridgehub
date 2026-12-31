const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const moment = require('moment');
const prisma = require('../../prisma');
const config = require('../config/config');
const { tokenTypes } = require('../config/tokens');
const ApiError = require('../utils/ApiError');
const auditService = require('./audit.service');

const PUBLIC_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  isEmailVerified: true,
  createdAt: true,
  updatedAt: true,
};

const hashToken = (rawToken) => crypto.createHash('sha256').update(rawToken).digest('hex');

const generateOpaqueToken = (bytes = 48) => crypto.randomBytes(bytes).toString('hex');

const generateAccessToken = (user) => {
  const expires = moment().add(config.jwt.accessExpirationMinutes, 'minutes');
  const payload = {
    sub: user.id,
    role: user.role,
    iat: moment().unix(),
    exp: expires.unix(),
    type: tokenTypes.ACCESS,
  };
  return {
    token: jwt.sign(payload, config.jwt.secret),
    expires: expires.toDate(),
  };
};

const saveStatefulToken = async ({
  rawToken,
  userId,
  type,
  expiresAt,
  familyId = crypto.randomUUID(),
  req = null,
  tx = prisma,
}) => {
  return tx.token.create({
    data: {
      tokenHash: hashToken(rawToken),
      familyId,
      userId,
      type,
      expiresAt,
      ipAddress: req?.ip || null,
      userAgent: req?.get ? req.get('user-agent') || null : null,
    },
  });
};

const generateAuthTokens = async (user, { req = null, familyId = crypto.randomUUID(), tx = prisma } = {}) => {
  const access = generateAccessToken(user);
  const refreshExpires = moment().add(config.jwt.refreshExpirationDays, 'days').toDate();
  const rawRefreshToken = generateOpaqueToken(48);

  const savedRefresh = await saveStatefulToken({
    rawToken: rawRefreshToken,
    userId: user.id,
    type: 'REFRESH',
    expiresAt: refreshExpires,
    familyId,
    req,
    tx,
  });

  return {
    savedRefresh,
    tokens: {
      access,
      refresh: {
        token: rawRefreshToken,
        expires: refreshExpires,
      },
    },
  };
};

const rotateRefreshToken = async (rawRefreshToken, req = null) => {
  const tokenHash = hashToken(rawRefreshToken);
  const existingToken = await prisma.token.findUnique({
    where: { tokenHash },
    include: { user: { select: PUBLIC_USER_SELECT } },
  });

  if (!existingToken || existingToken.type !== 'REFRESH') {
    throw new ApiError(401, 'Invalid refresh token');
  }

  // Reuse detection: an already-revoked token was presented again.
  // Immediately revoke the entire token family to protect the account.
  if (existingToken.revokedAt) {
    await prisma.token.updateMany({
      where: {
        familyId: existingToken.familyId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });

    await auditService.record({
      actorId: existingToken.userId,
      action: 'TOKEN_REUSE_DETECTED',
      entityType: 'Token',
      entityId: existingToken.id,
      metadata: { familyId: existingToken.familyId },
      req,
    });

    throw new ApiError(401, 'Refresh token reuse detected. All sessions in this family have been revoked');
  }

  if (existingToken.expiresAt < new Date()) {
    await prisma.token.update({
      where: { id: existingToken.id },
      data: { revokedAt: new Date() },
    });
    throw new ApiError(401, 'Refresh token has expired');
  }

  const rotated = await prisma.$transaction(async (tx) => {
    const { savedRefresh, tokens } = await generateAuthTokens(existingToken.user, {
      req,
      familyId: existingToken.familyId,
      tx,
    });

    await tx.token.update({
      where: { id: existingToken.id },
      data: {
        revokedAt: new Date(),
        replacedByTokenId: savedRefresh.id,
      },
    });

    return tokens;
  });

  return {
    user: existingToken.user,
    tokens: rotated,
  };
};

const revokeRefreshToken = async (rawRefreshToken) => {
  const tokenHash = hashToken(rawRefreshToken);
  const existingToken = await prisma.token.findUnique({
    where: { tokenHash },
  });

  if (!existingToken || existingToken.type !== 'REFRESH' || existingToken.revokedAt) {
    return false;
  }

  await prisma.token.update({
    where: { id: existingToken.id },
    data: { revokedAt: new Date() },
  });

  return true;
};

const revokeAllUserTokens = async (userId, type = 'REFRESH', tx = prisma) => {
  return tx.token.updateMany({
    where: {
      userId,
      type,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
};

const generateResetPasswordToken = async (userId, req = null) => {
  const rawToken = generateOpaqueToken(32);
  const expiresAt = moment().add(config.jwt.resetPasswordExpirationMinutes, 'minutes').toDate();

  await prisma.$transaction(async (tx) => {
    await revokeAllUserTokens(userId, 'RESET_PASSWORD', tx);
    await saveStatefulToken({
      rawToken,
      userId,
      type: 'RESET_PASSWORD',
      expiresAt,
      req,
      tx,
    });
  });

  return rawToken;
};

const verifyResetPasswordToken = async (rawToken) => {
  const tokenHash = hashToken(rawToken);
  const tokenRecord = await prisma.token.findUnique({
    where: { tokenHash },
  });

  if (!tokenRecord || tokenRecord.type !== 'RESET_PASSWORD' || tokenRecord.revokedAt || tokenRecord.expiresAt < new Date()) {
    throw new ApiError(401, 'Invalid or expired reset password token');
  }

  return tokenRecord;
};

module.exports = {
  hashToken,
  generateAccessToken,
  generateAuthTokens,
  rotateRefreshToken,
  revokeRefreshToken,
  revokeAllUserTokens,
  generateResetPasswordToken,
  verifyResetPasswordToken,
};
