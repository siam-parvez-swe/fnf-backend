// Usage: npm run invite -- 30   (days valid, default 30)
require('dotenv').config(); const mongoose = require('mongoose');
const { Invitation } = require('../models'); const { generateToken, hashToken } = require('../services/token');
(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const token = generateToken(); const days = +process.argv[2] || 30;
  await Invitation.create({ tokenHash: hashToken(token), expiresAt: new Date(Date.now() + days * 864e5) });
  console.log(`\nPrivate link (shown once, not stored):\n${process.env.FRONTEND_URL}/#t=${token}\n`);
  await mongoose.disconnect();
})();
