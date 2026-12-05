const nodemailer = require('nodemailer');
const { ProposalResponse } = require('../models');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const T = {
  yes: ['She answered YES — From Nothing to Forever', 'YES', 'A positive response has been received.'],
  no: ['Proposal Response — NO', 'NO', ''],
  need_time: ['Proposal Response — Needs More Time', 'NEED TIME', ''],
};
let transport;
const getTransport = () => transport || (transport = nodemailer.createTransport({
  host: process.env.SMTP_HOST, port: +process.env.SMTP_PORT || 587, secure: +process.env.SMTP_PORT === 465,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
}));
async function sendNotification(doc) {
  // Atomic claim: concurrent requests/retries cannot double-send.
  const claimed = await ProposalResponse.findOneAndUpdate(
    { _id: doc._id, notificationStatus: { $in: ['pending', 'failed'] } },
    { $set: { notificationStatus: 'sending' }, $inc: { notificationAttempts: 1 } }, { new: true });
  if (!claimed) return false;
  const [subject, label, note] = T[claimed.response];
  const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeStyle: 'long', timeZone: 'Asia/Dhaka' }).format(claimed.submittedAt);
  const ref = String(claimed.invitationId).slice(-8);
  try {
    await getTransport().sendMail({
      from: process.env.MAIL_FROM, to: process.env.OWNER_EMAIL, subject,
      text: `Response: ${label}\nSubmitted: ${when} (Asia/Dhaka)\nInvitation reference: ${ref}\n${note}`,
      html: `<p><b>Response:</b> ${esc(label)}</p><p><b>Submitted:</b> ${esc(when)} (Asia/Dhaka)</p><p><b>Invitation reference:</b> ${esc(ref)}</p><p>${esc(note)}</p>`,
    });
    await ProposalResponse.updateOne({ _id: claimed._id }, { notificationStatus: 'sent', notifiedAt: new Date() });
    return true;
  } catch (e) {
    console.error('mail failed:', e.message);
    await ProposalResponse.updateOne({ _id: claimed._id }, { notificationStatus: 'failed' });
    return false;
  }
}
async function retryPending() {
  const stale = new Date(Date.now() - 5 * 60e3);
  await ProposalResponse.updateMany({ notificationStatus: 'sending', submittedAt: { $lt: stale } }, { notificationStatus: 'failed' });
  const docs = await ProposalResponse.find({ notificationStatus: { $in: ['pending', 'failed'] }, notificationAttempts: { $lt: 10 } }).limit(10);
  for (const d of docs) await sendNotification(d);
}
module.exports = { sendNotification, retryPending };
