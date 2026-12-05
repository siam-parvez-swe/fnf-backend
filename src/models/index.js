const { Schema, model } = require('mongoose');
const Invitation = model('Invitation', new Schema({
  tokenHash: { type: String, required: true, unique: true, index: true },
  status: { type: String, enum: ['pending', 'need_time', 'answered'], default: 'pending' },
  createdAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
}));
const ProposalResponse = model('ProposalResponse', new Schema({
  invitationId: { type: Schema.Types.ObjectId, ref: 'Invitation', required: true, index: true },
  response: { type: String, enum: ['yes', 'no', 'need_time'], required: true },
  submittedAt: { type: Date, default: Date.now },
  notificationStatus: { type: String, enum: ['pending', 'sending', 'sent', 'failed'], default: 'pending', index: true },
  notificationAttempts: { type: Number, default: 0 },
  notifiedAt: Date,
}));
module.exports = { Invitation, ProposalResponse };
