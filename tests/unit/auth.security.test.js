process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/bridgehub_test';
process.env.JWT_SECRET = 'test-secret-minimum-32-characters-long-1234';
process.env.CORS_ORIGINS = 'http://localhost:5173';

jest.mock('../../prisma', () => ({
  user: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn(),
  },
  token: {
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  auditLog: {
    create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
  },
  $transaction: jest.fn((cb) => cb(require('../../prisma'))),
}));

const request = require('supertest');
const crypto = require('crypto');
const app = require('../../src/app');
const prisma = require('../../prisma');
const tokenService = require('../../src/services/token.service');
const authService = require('../../src/services/auth.service');

describe('Gate 2 Security & Stateful Auth Controls', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('RED/GREEN: blocks public self-registration with ADMIN role (privilege escalation)', async () => {
    const res = await request(app).post('/v1/auth/register').send({
      name: 'Attacker',
      email: 'attacker@evil.com',
      password: 'Password123',
      role: 'ADMIN',
    });

    expect(res.status).toBe(400);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  test('RED/GREEN: refresh token rotation revokes old token and issues new token in same family', async () => {
    const rawOldToken = 'old-refresh-token-raw-value';
    const oldHash = crypto.createHash('sha256').update(rawOldToken).digest('hex');

    prisma.token.findUnique.mockResolvedValue({
      id: 'tok-1',
      tokenHash: oldHash,
      familyId: 'fam-1',
      userId: 'user-1',
      type: 'REFRESH',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      revokedAt: null,
      user: {
        id: 'user-1',
        name: 'Alice',
        email: 'alice@example.com',
        role: 'CUSTOMER',
        isEmailVerified: true,
      },
    });
    prisma.token.create.mockResolvedValue({ id: 'tok-2', familyId: 'fam-1' });
    prisma.token.update.mockResolvedValue({ id: 'tok-1', revokedAt: new Date() });

    const res = await request(app).post('/v1/auth/refresh-tokens').send({
      refreshToken: rawOldToken,
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.tokens.access.token).toBeTruthy();
    expect(res.body.data.tokens.refresh.token).toBeTruthy();
    expect(res.body.data.tokens.refresh.token).not.toBe(rawOldToken);
    expect(prisma.token.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'tok-1' },
        data: expect.objectContaining({ replacedByTokenId: 'tok-2' }),
      }),
    );
  });

  test('RED/GREEN: reuse of an already-revoked refresh token revokes the entire token family and writes AuditLog', async () => {
    const stolenToken = 'reused-refresh-token-raw';
    const stolenHash = crypto.createHash('sha256').update(stolenToken).digest('hex');

    prisma.token.findUnique.mockResolvedValue({
      id: 'tok-1',
      tokenHash: stolenHash,
      familyId: 'fam-compromised',
      userId: 'user-1',
      type: 'REFRESH',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      revokedAt: new Date(Date.now() - 5000),
      user: {
        id: 'user-1',
        name: 'Alice',
        email: 'alice@example.com',
        role: 'CUSTOMER',
      },
    });
    prisma.token.updateMany.mockResolvedValue({ count: 2 });

    const res = await request(app).post('/v1/auth/refresh-tokens').send({
      refreshToken: stolenToken,
    });

    expect(res.status).toBe(401);
    expect(prisma.token.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ familyId: 'fam-compromised', revokedAt: null }),
      }),
    );
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'TOKEN_REUSE_DETECTED',
          actorId: 'user-1',
        }),
      }),
    );
  });

  test('RED/GREEN: resetPassword rejects an access token and requires a valid DB RESET_PASSWORD token', async () => {
    const accessToken = tokenService.generateAccessToken
      ? tokenService.generateAccessToken({ id: 'user-1', role: 'CUSTOMER' })
      : 'fake-access-token';

    prisma.token.findUnique.mockResolvedValue(null);

    await expect(authService.resetPassword(accessToken, 'NewPass1234')).rejects.toThrow();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  test('RED/GREEN: userService.queryUsers never selects or returns password hash', async () => {
    const userService = require('../../src/services/user.service');
    prisma.user.findMany.mockResolvedValue([
      { id: 'u1', name: 'Alice', email: 'alice@example.com', role: 'CUSTOMER', isEmailVerified: true },
    ]);
    prisma.user.count.mockResolvedValue(1);

    const result = await userService.queryUsers({});
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.not.objectContaining({ password: true }),
      }),
    );
    const items = result.items || result;
    expect(items[0].password).toBeUndefined();
  });

  test('logout revokes the presented refresh token in DB', async () => {
    const rawToken = 'active-refresh-token-to-logout';
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    prisma.token.findUnique.mockResolvedValue({
      id: 'tok-logout-1',
      tokenHash,
      type: 'REFRESH',
      revokedAt: null,
    });
    prisma.token.update.mockResolvedValue({ id: 'tok-logout-1', revokedAt: new Date() });

    const res = await request(app).post('/v1/auth/logout').send({ refreshToken: rawToken });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(prisma.token.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'tok-logout-1' },
        data: expect.objectContaining({ revokedAt: expect.any(Date) }),
      }),
    );
  });

  test('logout-all revokes all active refresh tokens for the user and writes AuditLog', async () => {
    const userId = '44444444-4444-4444-8444-444444444444';
    const accessToken = tokenService.generateAccessToken({ id: userId, role: 'CUSTOMER' }).token;

    prisma.user.findUnique.mockResolvedValue({
      id: userId,
      name: 'Bob',
      email: 'bob@example.com',
      role: 'CUSTOMER',
      isEmailVerified: true,
    });
    prisma.token.updateMany.mockResolvedValue({ count: 3 });

    const res = await request(app).post('/v1/auth/logout-all').set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(prisma.token.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId, type: 'REFRESH', revokedAt: null },
      }),
    );
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'USER_LOGOUT_ALL', actorId: userId }),
      }),
    );
  });

  test('GET /v1/auth/me requires Bearer token and returns safe user profile', async () => {
    const unauth = await request(app).get('/v1/auth/me');
    expect(unauth.status).toBe(401);

    const userId = '55555555-5555-4555-8555-555555555555';
    const accessToken = tokenService.generateAccessToken({ id: userId, role: 'VENDOR' }).token;
    prisma.user.findUnique.mockResolvedValue({
      id: userId,
      name: 'Vendor One',
      email: 'vendor1@example.com',
      role: 'VENDOR',
      isEmailVerified: true,
    });

    const res = await request(app).get('/v1/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe('vendor1@example.com');
    expect(res.body.data.password).toBeUndefined();
  });

  test('forgot-password returns generic 200 for unknown email (anti-enumeration)', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    const res = await request(app).post('/v1/auth/forgot-password').send({
      email: 'nonexistent@example.com',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(prisma.token.create).not.toHaveBeenCalled();
  });
});
