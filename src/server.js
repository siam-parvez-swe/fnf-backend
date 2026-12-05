require('dotenv').config();
const mongoose = require('mongoose'); const app = require('./app'); const { retryPending } = require('./services/mail');
mongoose.connect(process.env.MONGODB_URI).then(() => {
  app.listen(process.env.PORT || 5000, () => console.log('API up'));
  setInterval(() => retryPending().catch(console.error), 60e3); // outbox retry
}).catch((e) => { console.error(e.message); process.exit(1); });
