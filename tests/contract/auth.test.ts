import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../server/src/app.js';
import { connectDb, disconnectDb } from '../../server/src/db.js';
import { loginRateLimit } from '../../server/src/middleware/rateLimit.js';
import { UserModel } from '../../server/src/models.js';

const app = createApp();
const runId = Date.now();
const fanEmail = `fan_${runId}@example.com`;
const fanPassword = 'Password123!';

describe('Phase 1: Health and Auth (M1)', () => {
  beforeAll(async () => {
    loginRateLimit.limiter.reset();
    await connectDb();
  });

  afterAll(async () => {
    await UserModel.deleteMany({
      email: { $in: [fanEmail.toLowerCase(), `dup_${runId}@example.com`] }
    });
    await disconnectDb();
  });

  it('GET /api/health returns {"status":"ok"}', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('POST /api/auth/signup lowercases email and ignores client-supplied role', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        email: fanEmail.toUpperCase(),
        password: fanPassword,
        name: 'Test Fan',
        role: 'admin'
      });

    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user.email).toBe(fanEmail.toLowerCase());
    expect(res.body.user.role).toBe('fan');
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('POST /api/auth/signup returns 409 on duplicate email (case-insensitive)', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        email: fanEmail.toLowerCase(),
        password: fanPassword,
        name: 'Duplicate Fan'
      });
    expect(res.status).toBe(409);
  });

  it('POST /api/auth/signup returns 400 on invalid input', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ email: 'not-an-email', password: '123', name: '' });
    expect(res.status).toBe(400);
  });

  it('POST /api/auth/login succeeds with valid credentials and fails with wrong password', async () => {
    const bad = await request(app)
      .post('/api/auth/login')
      .send({ email: fanEmail, password: 'WrongPassword!' });
    expect(bad.status).toBe(401);

    const good = await request(app)
      .post('/api/auth/login')
      .send({ email: fanEmail.toUpperCase(), password: fanPassword });
    expect(good.status).toBe(200);
    expect(typeof good.body.token).toBe('string');
    expect(good.body.user.role).toBe('fan');
    expect(good.body.user.email).toBe(fanEmail.toLowerCase());
  });

  it('POST /api/auth/login rate limits repeated attempts with 429', async () => {
    loginRateLimit.limiter.reset();
    let lastStatus = 0;
    for (let i = 0; i < 11; i++) {
      const res = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '203.0.113.99')
        .send({ email: 'nobody@example.com', password: 'wrong' });
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
    loginRateLimit.limiter.reset();
  });
});
