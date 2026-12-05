const { ProposalResponse } = require('../models');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const T = {
  yes: ['She answered YES — From Nothing to Forever', 'YES', 'A positive response has been received.'],
  no: ['Proposal Response — NO', 'NO', ''],
  need_time: ['Proposal Response — Needs More Time', 'NEED TIME', ''],
};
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
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'Proposal Site', email: process.env.MAIL_FROM },
        to: [{ email: process.env.OWNER_EMAIL }],
        subject,
        textContent: `Response: ${label}\nSubmitted: ${when} (Asia/Dhaka)\nInvitation reference: ${ref}\n${note}`,
        htmlContent: `<p><b>Response:</b> ${esc(label)}</p><p><b>Submitted:</b> ${esc(when)} (Asia/Dhaka)</p><p><b>Invitation reference:</b> ${esc(ref)}</p><p>${esc(note)}</p>`,
      }),
    });
    if (!r.ok) throw new Error('brevo status ' + r.status);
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