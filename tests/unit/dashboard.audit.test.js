process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/bridgehub_test';
process.env.JWT_SECRET = 'test-secret-minimum-32-characters-long-1234';
process.env.CORS_ORIGINS = 'http://localhost:5173';

jest.mock('../../prisma', () => ({
  user: {
    findUnique: jest.fn(),
    count: jest.fn(),
  },
  space: {
    count: jest.fn(),
  },
  reservation: {
    count: jest.fn(),
  },
  payment: {
    aggregate: jest.fn(),
  },
  auditLog: {
    findMany: jest.fn(),
    count: jest.fn(),
  },
}));

const request = require('supertest');
const app = require('../../src/app');
const prisma = require('../../prisma');
const tokenService = require('../../src/services/token.service');

const ADMIN_UUID = '11111111-1111-4111-8111-111111111111';
const VENDOR_UUID = '22222222-2222-4222-8222-222222222222';
const CUST_UUID = '33333333-3333-4333-8333-333333333333';

describe('Gate 5 Dashboard Analytics & Audit Logs RBAC', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('RED/GREEN: GET /v1/dashboard/admin blocks VENDOR (403) and returns global stats for ADMIN (200)', async () => {
    const vendorToken = tokenService.generateAccessToken({ id: VENDOR_UUID, role: 'VENDOR' }).token;
    prisma.user.findUnique.mockResolvedValueOnce({ id: VENDOR_UUID, role: 'VENDOR', email: 'v@test.com', name: 'V' });

    const forbidden = await request(app).get('/v1/dashboard/admin').set('Authorization', `Bearer ${vendorToken}`);
    expect(forbidden.status).toBe(403);

    const adminToken = tokenService.generateAccessToken({ id: ADMIN_UUID, role: 'ADMIN' }).token;
    prisma.user.findUnique.mockResolvedValueOnce({ id: ADMIN_UUID, role: 'ADMIN', email: 'a@test.com', name: 'A' });
    prisma.user.count.mockResolvedValueOnce(10).mockResolvedValueOnce(3);
    prisma.space.count.mockResolvedValueOnce(6).mockResolvedValueOnce(4).mockResolvedValueOnce(1).mockResolvedValueOnce(1);
    prisma.reservation.count.mockResolvedValueOnce(15).mockResolvedValueOnce(10);
    prisma.payment.aggregate.mockResolvedValueOnce({ _sum: { amount: 2500000 } });

    const ok = await request(app).get('/v1/dashboard/admin').set('Authorization', `Bearer ${adminToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body.success).toBe(true);
    expect(ok.body.data.totalUsers).toBe(10);
    expect(ok.body.data.totalRevenue).toBe(2500000);
    expect(ok.body.data.pendingSpaces).toBe(1);
  });

  test('RED/GREEN: GET /v1/dashboard/vendor blocks CUSTOMER (403) and scopes stats to vendorId (200)', async () => {
    const custToken = tokenService.generateAccessToken({ id: CUST_UUID, role: 'CUSTOMER' }).token;
    prisma.user.findUnique.mockResolvedValueOnce({ id: CUST_UUID, role: 'CUSTOMER', email: 'c@test.com', name: 'C' });

    const forbidden = await request(app).get('/v1/dashboard/vendor').set('Authorization', `Bearer ${custToken}`);
    expect(forbidden.status).toBe(403);

    const vendorToken = tokenService.generateAccessToken({ id: VENDOR_UUID, role: 'VENDOR' }).token;
    prisma.user.findUnique.mockResolvedValueOnce({ id: VENDOR_UUID, role: 'VENDOR', email: 'v@test.com', name: 'V' });
    prisma.space.count.mockResolvedValueOnce(3).mockResolvedValueOnce(2).mockResolvedValueOnce(1);
    prisma.reservation.count.mockResolvedValueOnce(8).mockResolvedValueOnce(5);
    prisma.payment.aggregate.mockResolvedValueOnce({ _sum: { amount: 900000 } });

    const ok = await request(app).get('/v1/dashboard/vendor').set('Authorization', `Bearer ${vendorToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body.data.totalSpaces).toBe(3);
    expect(ok.body.data.totalRevenue).toBe(900000);
    expect(prisma.space.count).toHaveBeenCalledWith({ where: { vendorId: VENDOR_UUID } });
  });

  test('RED/GREEN: GET /v1/audit-logs blocks VENDOR (403) and returns paginated logs for ADMIN (200)', async () => {
    const vendorToken = tokenService.generateAccessToken({ id: VENDOR_UUID, role: 'VENDOR' }).token;
    prisma.user.findUnique.mockResolvedValueOnce({ id: VENDOR_UUID, role: 'VENDOR', email: 'v@test.com', name: 'V' });

    const forbidden = await request(app).get('/v1/audit-logs').set('Authorization', `Bearer ${vendorToken}`);
    expect(forbidden.status).toBe(403);

    const adminToken = tokenService.generateAccessToken({ id: ADMIN_UUID, role: 'ADMIN' }).token;
    prisma.user.findUnique.mockResolvedValueOnce({ id: ADMIN_UUID, role: 'ADMIN', email: 'a@test.com', name: 'A' });
    prisma.auditLog.findMany.mockResolvedValueOnce([
      { id: 'log-1', action: 'TOKEN_REUSE_DETECTED', entityType: 'Token', createdAt: new Date() },
    ]);
    prisma.auditLog.count.mockResolvedValueOnce(1);

    const ok = await request(app)
      .get('/v1/audit-logs?action=TOKEN_REUSE_DETECTED&page=1&limit=10')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(ok.status).toBe(200);
    expect(ok.body.success).toBe(true);
    expect(ok.body.data).toHaveLength(1);
    expect(ok.body.meta.totalItems).toBe(1);
  });
});
