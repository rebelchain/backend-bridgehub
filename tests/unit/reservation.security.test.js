process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/bridgehub_test';
process.env.JWT_SECRET = 'test-secret-minimum-32-characters-long-1234';
process.env.CORS_ORIGINS = 'http://localhost:5173';

jest.mock('../../prisma', () => ({
  user: {
    findUnique: jest.fn(),
  },
  space: {
    findUnique: jest.fn(),
  },
  reservation: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  },
  payment: {
    update: jest.fn(),
  },
  auditLog: {
    create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
  },
  $executeRaw: jest.fn().mockResolvedValue(1),
  $transaction: jest.fn((cb) => cb(require('../../prisma'))),
}));

const request = require('supertest');
const app = require('../../src/app');
const prisma = require('../../prisma');
const tokenService = require('../../src/services/token.service');

const SPACE_UUID = '11111111-1111-4111-8111-111111111111';
const RES_UUID = '22222222-2222-4222-8222-222222222222';
const CUST_A = '33333333-3333-4333-8333-333333333333';
const CUST_B = '44444444-4444-4444-8444-444444444444';
const VENDOR_UUID = '55555555-5555-4555-8555-555555555555';

describe('Gate 4A Reservation Security, Anti-IDOR, Advisory Lock & Cancel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('RED/GREEN: blocks IDOR when Customer B tries to read Customer A reservation by ID', async () => {
    const custBToken = tokenService.generateAccessToken({ id: CUST_B, role: 'CUSTOMER' }).token;
    prisma.user.findUnique.mockResolvedValue({
      id: CUST_B,
      name: 'Customer B',
      email: 'b@test.com',
      role: 'CUSTOMER',
    });
    prisma.reservation.findUnique.mockResolvedValue({
      id: RES_UUID,
      customerId: CUST_A,
      spaceId: SPACE_UUID,
      status: 'PENDING_PAYMENT',
      space: { id: SPACE_UUID, name: 'Suite A', vendorId: VENDOR_UUID },
      customer: { id: CUST_A, name: 'Customer A', email: 'a@test.com' },
    });

    const res = await request(app).get(`/v1/reservations/${RES_UUID}`).set('Authorization', `Bearer ${custBToken}`);
    expect(res.status).toBe(403);
  });

  test('RED/GREEN: createReservation rejects unapproved PENDING space and acquires advisory lock for APPROVED space', async () => {
    const custToken = tokenService.generateAccessToken({ id: CUST_A, role: 'CUSTOMER' }).token;
    prisma.user.findUnique.mockResolvedValue({
      id: CUST_A,
      name: 'Customer A',
      email: 'a@test.com',
      role: 'CUSTOMER',
    });

    prisma.space.findUnique.mockResolvedValueOnce({
      id: SPACE_UUID,
      approvalStatus: 'PENDING',
      pricePerHour: 100000,
      openHour: 8,
      closeHour: 22,
    });

    const unapprovedRes = await request(app)
      .post('/v1/reservations')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        spaceId: SPACE_UUID,
        startTime: '2028-07-10T10:00:00.000Z',
        endTime: '2028-07-10T12:00:00.000Z',
      });

    expect(unapprovedRes.status).toBe(404);
    expect(prisma.reservation.create).not.toHaveBeenCalled();

    prisma.space.findUnique.mockResolvedValueOnce({
      id: SPACE_UUID,
      approvalStatus: 'APPROVED',
      pricePerHour: 100000,
      openHour: 8,
      closeHour: 22,
    });
    prisma.reservation.findFirst.mockResolvedValueOnce(null);
    prisma.reservation.create.mockResolvedValueOnce({
      id: RES_UUID,
      customerId: CUST_A,
      spaceId: SPACE_UUID,
      totalPrice: 200000,
      status: 'PENDING_PAYMENT',
      payment: { id: 'pay-1', status: 'PENDING', amount: 200000, method: 'QRIS' },
    });

    const okRes = await request(app)
      .post('/v1/reservations')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        spaceId: SPACE_UUID,
        startTime: '2028-07-10T10:00:00.000Z',
        endTime: '2028-07-10T12:00:00.000Z',
        paymentMethod: 'QRIS',
      });

    expect(okRes.status).toBe(201);
    expect(okRes.body.success).toBe(true);
    expect(okRes.body.data.status).toBe('PENDING_PAYMENT');
    expect(prisma.$executeRaw).toHaveBeenCalled();
  });

  test('RED/GREEN: customer can cancel their own PENDING_PAYMENT reservation but cannot cancel CONFIRMED', async () => {
    const custToken = tokenService.generateAccessToken({ id: CUST_A, role: 'CUSTOMER' }).token;
    prisma.user.findUnique.mockResolvedValue({
      id: CUST_A,
      name: 'Customer A',
      email: 'a@test.com',
      role: 'CUSTOMER',
    });

    prisma.reservation.findUnique.mockResolvedValueOnce({
      id: RES_UUID,
      customerId: CUST_A,
      status: 'PENDING_PAYMENT',
      space: { id: SPACE_UUID, vendorId: VENDOR_UUID },
      payment: { id: 'pay-1', status: 'PENDING' },
    });
    prisma.reservation.update.mockResolvedValueOnce({
      id: RES_UUID,
      status: 'CANCELLED',
      cancelReason: 'Changed plans',
    });

    const cancelPending = await request(app)
      .post(`/v1/reservations/${RES_UUID}/cancel`)
      .set('Authorization', `Bearer ${custToken}`)
      .send({ reason: 'Changed plans' });

    expect(cancelPending.status).toBe(200);
    expect(cancelPending.body.data.status).toBe('CANCELLED');

    prisma.reservation.findUnique.mockResolvedValueOnce({
      id: RES_UUID,
      customerId: CUST_A,
      status: 'CONFIRMED',
      space: { id: SPACE_UUID, vendorId: VENDOR_UUID },
      payment: { id: 'pay-1', status: 'PAID' },
    });

    const cancelConfirmed = await request(app)
      .post(`/v1/reservations/${RES_UUID}/cancel`)
      .set('Authorization', `Bearer ${custToken}`)
      .send({ reason: 'Want refund' });

    expect(cancelConfirmed.status).toBe(403);
  });
});
