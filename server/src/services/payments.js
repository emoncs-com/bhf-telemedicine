const config = require('../config');
const Payment = require('../models/Payment');
const Hospital = require('../models/Hospital');
const sslcz = require('./sslcommerz');
const { randomCode } = require('../utils/security');

// Money moves only through these functions. Each one changes status with a conditional update,
// so two requests arriving at once cannot both release or refund the same payment.

async function releaseForAppointment(appointment) {
  let percent = config.platformCommissionPercent;
  if (appointment.hospital) {
    const h = await Hospital.findById(appointment.hospital).select('commissionPercent');
    if (h) percent = h.commissionPercent;
  }
  const payment = await Payment.findOne({ appointment: appointment._id, status: 'held' });
  if (!payment) return null;
  const commissionBdt = Math.round((payment.amountBdt * percent) / 100);
  return Payment.findOneAndUpdate(
    { _id: payment._id, status: 'held' },
    {
      $set: {
        status: 'released',
        commissionBdt,
        payoutBdt: payment.amountBdt - commissionBdt,
        releasedAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );
}

async function refundForAppointment(appointment) {
  // Claim the payment first, so two refund requests can never both reach the gateway.
  const claimed = await Payment.findOneAndUpdate(
    { appointment: appointment._id, status: 'held' },
    { $set: { status: 'refund_pending' } },
    { returnDocument: 'after' }
  );
  if (!claimed) return null;
  if (claimed.gateway !== 'test' && claimed.bankTxnId && sslcz.isConfigured()) {
    try {
      const r = await sslcz.refund({ bankTxnId: claimed.bankTxnId, amountBdt: claimed.amountBdt, refundTxnId: `RF${randomCode(14)}`, remarks: 'Appointment cancelled' });
      if (r.status === 'success' || r.status === 'processing') {
        claimed.refundRefId = r.refund_ref_id;
        if (r.status === 'success') {
          claimed.status = 'refunded';
          claimed.refundedAt = new Date();
        }
        await claimed.save();
      } else {
        console.error('refund rejected by gateway', claimed._id.toString(), r.errorReason);
      }
    } catch (err) {
      // Stays refund_pending: an admin sees it in the payments list and retries.
      console.error('refund call failed', claimed._id.toString(), err.message);
    }
    return claimed;
  }
  claimed.status = 'refunded';
  claimed.refundedAt = new Date();
  await claimed.save();
  return claimed;
}

module.exports = { releaseForAppointment, refundForAppointment };
