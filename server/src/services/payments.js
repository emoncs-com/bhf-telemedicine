const config = require('../config');
const Payment = require('../models/Payment');
const Hospital = require('../models/Hospital');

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
    { new: true }
  );
}

async function refundForAppointment(appointment) {
  // In production this is where the gateway's refund API is called before marking it refunded.
  return Payment.findOneAndUpdate(
    { appointment: appointment._id, status: 'held' },
    { $set: { status: 'refunded', refundedAt: new Date() } },
    { new: true }
  );
}

module.exports = { releaseForAppointment, refundForAppointment };
