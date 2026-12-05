const crypto = require('crypto');
const secret = () => { if (!process.env.INVITATION_TOKEN_SECRET) throw new Error('INVITATION_TOKEN_SECRET missing'); return process.env.INVITATION_TOKEN_SECRET; };
exports.generateToken = () => crypto.randomBytes(32).toString('base64url');
exports.hashToken = (t) => crypto.createHmac('sha256', secret()).update(t).digest('hex');
