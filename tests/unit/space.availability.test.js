process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/bridgehub_test';
process.env.JWT_SECRET = 'test-secret-minimum-32-characters-long-1234';
process.env.CORS_ORIGINS = 'http://localhost:5173';

jest.mock('../../prisma', () => ({
  user: {
    findUnique: jest.fn(),
  },
  space: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn(),
  },
  amenity: {
    count: jest.fn(),
  },
  spaceAmenity: {
    deleteMany: jest.fn(),
  },
  reservation: {
    findMany: jest.fn(),
  },
  auditLog: {
    create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
  },
  $transaction: jest.fn((cb) => cb(require('../../prisma'))),
}));

const request = require('supertest');
const app = require('../../src/app');
const prisma = require('../../prisma');
const tokenService = require('../../src/services/token.service');

const SPACE_UUID = '11111111-1111-4111-8111-111111111111';
const ADMIN_UUID = '22222222-2222-4222-8222-222222222222';
const VENDOR_UUID = '33333333-3333-4333-8333-333333333333';

describe('Gate 3 Space Approval & Availability Slots Engine', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('RED/GREEN: public GET /v1/spaces only queries APPROVED spaces with pagination envelope', async () => {
    prisma.space.findMany.mockResolvedValue([
      { id: SPACE_UUID, name: 'Approved Suite', approvalStatus: 'APPROVED', pricePerHour: 100000 },
    ]);
    prisma.space.count.mockResolvedValue(1);

    const res = await request(app).get('/v1/spaces?page=1&limit=10');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.meta.totalItems).toBe(1);
    expect(prisma.space.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ approvalStatus: 'APPROVED' }),
      }),
    );
  });

  test('RED/GREEN: PATCH /v1/spaces/:id/approval blocks VENDOR (403) and allows ADMIN (200) with AuditLog', async () => {
    const vendorToken = tokenService.generateAccessToken({ id: VENDOR_UUID, role: 'VENDOR' }).token;
    prisma.user.findUnique.mockResolvedValueOnce({
      id: VENDOR_UUID,
      name: 'Vendor',
      email: 'v@test.com',
      role: 'VENDOR',
    });

    const forbiddenRes = await request(app)
      .patch(`/v1/spaces/${SPACE_UUID}/approval`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ approvalStatus: 'APPROVED' });

    expect(forbiddenRes.status).toBe(403);

    const adminToken = tokenService.generateAccessToken({ id: ADMIN_UUID, role: 'ADMIN' }).token;
    prisma.user.findUnique.mockResolvedValueOnce({
      id: ADMIN_UUID,
      name: 'Admin',
      email: 'a@test.com',
      role: 'ADMIN',
    });
    prisma.space.findUnique.mockResolvedValue({
      id: SPACE_UUID,
      name: 'Pending Room',
      vendorId: VENDOR_UUID,
      approvalStatus: 'PENDING',
      vendor: { id: VENDOR_UUID, name: 'Vendor', email: 'v@test.com' },
    });
    prisma.space.update.mockResolvedValue({
      id: SPACE_UUID,
      name: 'Pending Room',
      approvalStatus: 'APPROVED',
      approvedById: ADMIN_UUID,
      vendor: { id: VENDOR_UUID, name: 'Vendor', email: 'v@test.com' },
    });

    const okRes = await request(app)
      .patch(`/v1/spaces/${SPACE_UUID}/approval`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approvalStatus: 'APPROVED' });

    expect(okRes.status).toBe(200);
    expect(okRes.body.data.approvalStatus).toBe('APPROVED');
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'SPACE_APPROVED',
          entityId: SPACE_UUID,
        }),
      }),
    );
  });

  test('RED/GREEN: GET /v1/spaces/:id/availability computes AVAILABLE and BOOKED hourly slots accurately', async () => {
    const futureDate = '2028-06-15';
    prisma.space.findUnique.mockResolvedValue({
      id: SPACE_UUID,
      name: 'Suite A',
      approvalStatus: 'APPROVED',
      openHour: 9,
      closeHour: 13,
    });
    prisma.reservation.findMany.mockResolvedValue([
      {
        id: 'res-confirmed',
        startTime: new Date(`${futureDate}T10:00:00.000Z`),
        endTime: new Date(`${futureDate}T12:00:00.000Z`),
        status: 'CONFIRMED',
        expiresAt: null,
      },
      {
        id: 'res-expired-hold',
        startTime: new Date(`${futureDate}T12:00:00.000Z`),
        endTime: new Date(`${futureDate}T13:00:00.000Z`),
        status: 'PENDING_PAYMENT',
        expiresAt: new Date(Date.now() - 60 * 1000),
      },
    ]);

    const res = await request(app).get(`/v1/spaces/${SPACE_UUID}/availability?date=${futureDate}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const { slots } = res.body.data;
    expect(slots).toHaveLength(4); // 09-10, 10-11, 11-12, 12-13
    expect(slots.map((s) => s.status)).toEqual(['AVAILABLE', 'BOOKED', 'BOOKED', 'AVAILABLE']);
  });

  test('PATCH /v1/spaces/:id rejects non-owner vendor with 403', async () => {
    const otherVendorId = '66666666-6666-4666-8666-666666666666';
    const otherToken = tokenService.generateAccessToken({ id: otherVendorId, role: 'VENDOR' }).token;

    prisma.user.findUnique.mockResolvedValue({
      id: otherVendorId,
      name: 'Other Vendor',
      email: 'other@test.com',
      role: 'VENDOR',
    });
    prisma.space.findUnique.mockResolvedValue({
      id: SPACE_UUID,
      vendorId: VENDOR_UUID,
      openHour: 8,
      closeHour: 22,
      approvalStatus: 'APPROVED',
    });

    const res = await request(app)
      .patch(`/v1/spaces/${SPACE_UUID}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ name: 'Hijacked Space Name' });

    expect(res.status).toBe(403);
    expect(prisma.space.update).not.toHaveBeenCalled();
  });

  test('PATCH /v1/spaces/:id resets REJECTED space back to PENDING when revised by owner vendor', async () => {
    const vendorToken = tokenService.generateAccessToken({ id: VENDOR_UUID, role: 'VENDOR' }).token;

    prisma.user.findUnique.mockResolvedValue({
      id: VENDOR_UUID,
      name: 'Owner Vendor',
      email: 'owner@test.com',
      role: 'VENDOR',
    });
    prisma.space.findUnique.mockResolvedValue({
      id: SPACE_UUID,
      vendorId: VENDOR_UUID,
      openHour: 8,
      closeHour: 22,
      approvalStatus: 'REJECTED',
      rejectionReason: 'Address incomplete',
    });
    prisma.space.update.mockResolvedValue({
      id: SPACE_UUID,
      vendorId: VENDOR_UUID,
      address: 'Jl. Tunjungan No. 100, Surabaya',
      approvalStatus: 'PENDING',
      rejectionReason: null,
    });

    const res = await request(app)
      .patch(`/v1/spaces/${SPACE_UUID}`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ address: 'Jl. Tunjungan No. 100, Surabaya' });

    expect(res.status).toBe(200);
    expect(prisma.space.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          approvalStatus: 'PENDING',
          rejectionReason: null,
        }),
      }),
    );
  });

  test('GET /v1/spaces/mine strictly scopes query to authenticated vendorId', async () => {
    const vendorToken = tokenService.generateAccessToken({ id: VENDOR_UUID, role: 'VENDOR' }).token;

    prisma.user.findUnique.mockResolvedValue({
      id: VENDOR_UUID,
      name: 'Owner Vendor',
      email: 'owner@test.com',
      role: 'VENDOR',
    });
    prisma.space.findMany.mockResolvedValue([]);
    prisma.space.count.mockResolvedValue(0);

    const res = await request(app).get('/v1/spaces/mine').set('Authorization', `Bearer ${vendorToken}`);

    expect(res.status).toBe(200);
    expect(prisma.space.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ vendorId: VENDOR_UUID }),
      }),
    );
  });

  test('public GET /v1/spaces/:id returns 404 for unapproved PENDING space', async () => {
    prisma.space.findUnique.mockResolvedValue({
      id: SPACE_UUID,
      vendorId: VENDOR_UUID,
      name: 'Hidden Pending Room',
      approvalStatus: 'PENDING',
    });

    const res = await request(app).get(`/v1/spaces/${SPACE_UUID}`);
    expect(res.status).toBe(404);
  });
});
