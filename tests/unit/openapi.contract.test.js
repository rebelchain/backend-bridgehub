process.env.NODE_ENV = 'test';
process.env.ENABLE_SWAGGER_DOCS = 'true';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/bridgehub_test';
process.env.JWT_SECRET = 'test-secret-minimum-32-characters-long-1234';
process.env.CORS_ORIGINS = 'http://localhost:5173';

jest.mock('../../prisma', () => ({
  $queryRaw: jest.fn(),
}));

const request = require('supertest');
const app = require('../../src/app');
const prisma = require('../../prisma');

describe('Gate 1-3 OpenAPI Contract & Health Probes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('GET /v1/docs/openapi.json serves valid OpenAPI 3.0 spec with all Gate 1-3 routes', async () => {
    const res = await request(app).get('/v1/docs/openapi.json');

    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.0');
    expect(res.body.info.title).toBe('BridgeHub Spaces API');

    const paths = Object.keys(res.body.paths || {});
    const requiredPaths = [
      '/health',
      '/health/ready',
      '/auth/register',
      '/auth/login',
      '/auth/refresh-tokens',
      '/auth/logout',
      '/auth/logout-all',
      '/auth/me',
      '/auth/forgot-password',
      '/auth/reset-password',
      '/spaces',
      '/spaces/mine',
      '/spaces/admin',
      '/spaces/{spaceId}',
      '/spaces/{spaceId}/availability',
      '/spaces/{spaceId}/approval',
      '/amenities',
      '/amenities/{amenityId}',
      '/users',
      '/users/{userId}',
      '/reservations',
      '/reservations/{reservationId}',
      '/reservations/{reservationId}/cancel',
      '/payments/webhook',
      '/payments/{paymentId}/simulate',
      '/dashboard/admin',
      '/dashboard/vendor',
      '/audit-logs',
    ];

    requiredPaths.forEach((requiredPath) => {
      expect(paths).toContain(requiredPath);
    });

    expect(res.body.components.schemas.User.properties.role.enum).toEqual(['CUSTOMER', 'VENDOR', 'ADMIN']);
    expect(res.body.components.schemas.Error.properties).toHaveProperty('requestId');
  });

  test('GET /v1/health/ready returns 200 when DB responds and 503 when DB fails', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);
    const okRes = await request(app).get('/v1/health/ready');
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.database).toBe('connected');

    prisma.$queryRaw.mockRejectedValueOnce(new Error('Connection refused'));
    const failRes = await request(app).get('/v1/health/ready');
    expect(failRes.status).toBe(503);
    expect(failRes.body.success).toBe(false);
    expect(failRes.body.requestId).toBeTruthy();
  });
});
