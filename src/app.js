const express = require('express'); const helmet = require('helmet'); const cors = require('cors');
const rateLimit = require('express-rate-limit'); const { z } = require('zod');
const { Invitation, ProposalResponse } = require('./models');
const { hashToken } = require('./services/token'); const { sendNotification } = require('./services/mail');

const schema = z.object({ token: z.string().min(20).max(100), response: z.enum(['yes', 'no', 'need_time']) }).strict();
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ referrerPolicy: { policy: 'no-referrer' } }));
app.use(cors({ origin: process.env.FRONTEND_URL, methods: ['POST'] }));
app.use(express.json({ limit: '2kb' }));
app.use('/api/', rateLimit({ windowMs: 15 * 60e3, limit: process.env.NODE_ENV === 'test' ? 1000 : 30, standardHeaders: true, legacyHeaders: false }));
app.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.get('/health', (_q, r) => r.json({ ok: true }));

const respond = async (req, res) => {
  const p = schema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'invalid_request' });
  const { token, response } = p.data;
  const inv = await Invitation.findOne({ tokenHash: hashToken(token) });
  if (!inv) return res.status(404).json({ error: 'invalid_invitation' });
  if (inv.expiresAt < new Date()) return res.status(410).json({ error: 'expired_invitation' });

  const last = await ProposalResponse.findOne({ invitationId: inv._id }).sort({ submittedAt: -1 });
  if (last && last.response === response) return res.json({ ok: true, duplicate: true }); // idempotent
  if (inv.status === 'answered') return res.status(409).json({ error: 'already_answered' });

  // Atomic transition: only one request can move pending/need_time -> new state.
  const next = response === 'need_time' ? 'need_time' : 'answered';
  const won = await Invitation.findOneAndUpdate({ _id: inv._id, status: { $in: ['pending', 'need_time'] } }, { status: next });
  if (!won) return res.status(409).json({ error: 'already_answered' });

  const doc = await ProposalResponse.create({ invitationId: inv._id, response }); // saved BEFORE email
  await sendNotification(doc).catch(() => {}); // serverless: finish sending before replying
  res.json({ ok: true });
};

app.post('/api/proposal/respond', (req, res, next) => respond(req, res).catch(next));
app.use((err, _req, res, _next) => { console.error(err.message); res.status(500).json({ error: 'server_error' }); });
module.exports = app;