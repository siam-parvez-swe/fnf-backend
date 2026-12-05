process.env.INVITATION_TOKEN_SECRET = 'test-secret'; process.env.FRONTEND_URL = 'http://localhost:3000'; process.env.NODE_ENV = 'test';
const send = jest.fn().mockResolvedValue({});
jest.mock('nodemailer', () => ({ createTransport: () => ({ sendMail: (...a) => send(...a) }) }));
const mongoose = require('mongoose'); const { MongoMemoryServer } = require('mongodb-memory-server'); const request = require('supertest');
const app = require('../src/app'); const { Invitation, ProposalResponse } = require('../src/models');
const { generateToken, hashToken } = require('../src/services/token'); const { retryPending } = require('../src/services/mail');
let mongo; const mk = async () => { const t = generateToken(); await Invitation.create({ tokenHash: hashToken(t), expiresAt: new Date(Date.now() + 1e6) }); return t; };
const post = (token, response) => request(app).post('/api/proposal/respond').send({ token, response });
const flush = () => new Promise((r) => setTimeout(r, 150));
beforeAll(async () => { mongo = await MongoMemoryServer.create(); await mongoose.connect(mongo.getUri()); });
afterAll(async () => { await mongoose.disconnect(); await mongo.stop(); });
beforeEach(() => send.mockClear());

test.each(['yes', 'no', 'need_time'])('accepts %s and emails once', async (r) => {
  const t = await mk(); expect((await post(t, r)).status).toBe(200); await flush(); expect(send).toHaveBeenCalledTimes(1);
});
test('duplicate does not re-send', async () => { const t = await mk(); await post(t, 'yes'); const r = await post(t, 'yes'); expect(r.body.duplicate).toBe(true); await flush(); expect(send).toHaveBeenCalledTimes(1); });
test('need_time then final answer; final is locked', async () => {
  const t = await mk(); await post(t, 'need_time'); expect((await post(t, 'yes')).status).toBe(200); expect((await post(t, 'no')).status).toBe(409);
});
test('invalid token / body', async () => { expect((await post('x'.repeat(30), 'yes')).status).toBe(404); expect((await post('short', 'yes')).status).toBe(400); expect((await post(await mk(), 'maybe')).status).toBe(400); });
test('email failure keeps response and retries', async () => {
  send.mockRejectedValueOnce(new Error('smtp down')); const t = await mk(); expect((await post(t, 'yes')).status).toBe(200); await flush();
  let d = await ProposalResponse.findOne().sort({ submittedAt: -1 }); expect(d.notificationStatus).toBe('failed');
  await retryPending(); d = await ProposalResponse.findById(d._id); expect(d.notificationStatus).toBe('sent');
});
