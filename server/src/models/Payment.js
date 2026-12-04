const mongoose = require('mongoose');

// Lifecycle: initiated -> held (money with the platform, escrow) -> released (paid out) | refunded
// A payment can also fail. Every transition is checked on the server.
const paymentSchema = new mongoose.Schema(
  {
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', required: true, unique: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amountBdt: { type: Number, required: true },
    currency: { type: String, enum: ['BDT'], default: 'BDT' },
    gateway: { type: String, enum: ['bkash', 'nagad', 'sslcommerz', 'test'], required: true },
    // Our own id sent to the gateway; the gateway's id is stored when it confirms.
    merchantTxnId: { type: String, required: true, unique: true },
    gatewayTxnId: { type: String, sparse: true, unique: true },
    status: {
      type: String,
      enum: ['initiated', 'held', 'released', 'refunded', 'failed'],
      default: 'initiated',
      index: true,
    },
    commissionBdt: Number,
    payoutBdt: Number,
    paidAt: Date,
    releasedAt: Date,
    refundedAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Payment', paymentSchema);
