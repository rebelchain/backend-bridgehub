process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/bridgehub_test';
process.env.JWT_SECRET = 'test-secret-minimum-32-characters-long-1234';
process.env.PAYMENT_WEBHOOK_SECRET = 'test-webhook-hmac-secret-key-123456';
process.env.CORS_ORIGINS = 'http://localhost:5173';

jest.mock('../../prisma', () => ({
  user: {
    findUnique: jest.fn(),
  },
  payment: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  reservation: {
    update: jest.fn(),
  },
  auditLog: {
    create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
  },
  $transaction: jest.fn((cb) => cb(require('../../prisma'))),
}));

const crypto = require('crypto');
const request = require('supertest');
const app = require('../../src/app');
const prisma = require('../../prisma');
const tokenService = require('../../src/services/token.service');

const PAY_UUID = '11111111-1111-4111-8111-111111111111';
const RES_UUID = '22222222-2222-4222-8222-222222222222';
const CUST_A = '33333333-3333-4333-8333-333333333333';
const CUST_B = '44444444-4444-4444-8444-444444444444';

const sign = (body) =>
  crypto.createHmac('sha256', process.env.PAYMENT_WEBHOOK_SECRET).update(JSON.stringify(body)).digest('hex');

describe('Gate 4B Payment Webhook HMAC, Idempotency & Auto-Confirm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('RED/GREEN: rejects payment webhook with forged or missing HMAC signature (401)', async () => {
    const payload = { externalRef: 'BH-TEST-001', status: 'PAID' };

    const res = await request(app)
      .post('/v1/payments/webhook')
      .set('X-Webhook-Signature', '0000000000000000000000000000000000000000000000000000000000000000')
      .set('X-Idempotency-Key', 'idem-1')
      .send(payload);

    expect(res.status).toBe(401);
    expect(prisma.payment.update).not.toHaveBeenCalled();
  });

  test('RED/GREEN: valid HMAC webhook settles payment as PAID and auto-confirms reservation', async () => {
    const payload = { externalRef: 'BH-TEST-002', status: 'PAID' };
    const signature = sign(payload);

    prisma.payment.findUnique.mockResolvedValue({
      id: PAY_UUID,
      reservationId: RES_UUID,
      externalRef: 'BH-TEST-002',
      idempotencyKey: 'idem-2',
      amount: 200000,
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      reservation: {
        id: RES_UUID,
        customerId: CUST_A,
        startTime: new Date('2028-09-01T10:00:00.000Z'),
        endTime: new Date('2028-09-01T12:00:00.000Z'),
        totalPrice: 200000,
        status: 'PENDING_PAYMENT',
        space: { name: 'Executive Suite' },
        customer: { name: 'Alex', email: 'alex@test.com' },
      },
    });
    prisma.payment.update.mockResolvedValue({ id: PAY_UUID, status: 'PAID', paidAt: new Date() });
    prisma.reservation.update.mockResolvedValue({ id: RES_UUID, status: 'CONFIRMED' });

    const res = await request(app)
      .post('/v1/payments/webhook')
      .set('X-Webhook-Signature', signature)
      .set('X-Idempotency-Key', 'idem-2')
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.payment.status).toBe('PAID');
    expect(res.body.data.reservation.status).toBe('CONFIRMED');
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'PAYMENT_WEBHOOK_VERIFIED' }),
      }),
    );
  });

  test('RED/GREEN: duplicate PAID webhook is idempotent (200 no-op without double DB update)', async () => {
    const payload = { externalRef: 'BH-TEST-003', status: 'PAID' };
    const signature = sign(payload);

    prisma.payment.findUnique.mockResolvedValue({
      id: PAY_UUID,
      reservationId: RES_UUID,
      externalRef: 'BH-TEST-003',
      idempotencyKey: 'idem-3',
      amount: 200000,
      status: 'PAID',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      reservation: { id: RES_UUID, status: 'CONFIRMED' },
    });

    const res = await request(app)
      .post('/v1/payments/webhook')
      .set('X-Webhook-Signature', signature)
      .set('X-Idempotency-Key', 'idem-3')
      .send(payload);

    expect(res.status).toBe(200);
    expect(res.body.data.idempotentReplay).toBe(true);
    expect(prisma.payment.update).not.toHaveBeenCalled();
    expect(prisma.reservation.update).not.toHaveBeenCalled();
  });

  test('RED/GREEN: simulate endpoint blocks another customer (403 anti-IDOR)', async () => {
    const custBToken = tokenService.generateAccessToken({ id: CUST_B, role: 'CUSTOMER' }).token;
    prisma.user.findUnique.mockResolvedValue({
      id: CUST_B,
      name: 'Customer B',
      email: 'b@test.com',
      role: 'CUSTOMER',
    });
    prisma.payment.findUnique.mockResolvedValue({
      id: PAY_UUID,
      externalRef: 'BH-TEST-004',
      status: 'PENDING',
      reservation: { id: RES_UUID, customerId: CUST_A },
    });

    const res = await request(app)
      .post(`/v1/payments/${PAY_UUID}/simulate`)
      .set('Authorization', `Bearer ${custBToken}`)
      .send({ status: 'PAID' });

    expect(res.status).toBe(403);
  });
});
