const mongoose = require('mongoose');
const app = require('../src/app');
let pending;
module.exports = async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    pending = pending || mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
    try { await pending; } catch (e) { pending = null; return res.status(500).json({ error: 'db_unavailable' }); }
  }
  return app(req, res);
};