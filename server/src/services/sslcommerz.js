// SSLCommerz (bKash, Nagad, cards, internet banking) — hosted checkout.
// Docs: https://developer.sslcommerz.com/doc/v4/
// We never trust the browser redirect or the IPN body on their own: every payment is
// confirmed by calling the Order Validation API from the server and checking the answer.
const config = require('../config');

const base = () => (config.sslcommerz.live ? 'https://securepay.sslcommerz.com' : 'https://sandbox.sslcommerz.com');
const isConfigured = () => Boolean(config.sslcommerz.storeId && config.sslcommerz.storePasswd);

// Our gateway names -> SSLCommerz "multi_card_name" so the checkout opens on that method.
const METHOD = { bkash: 'bkash', nagad: 'nagad', sslcommerz: undefined };

async function createSession({ payment, appointmentId, customer }) {
  const params = new URLSearchParams({
    store_id: config.sslcommerz.storeId,
    store_passwd: config.sslcommerz.storePasswd,
    total_amount: payment.amountBdt.toFixed(2),
    currency: 'BDT',
    tran_id: payment.merchantTxnId,
    success_url: `${config.apiUrl}/api/payments/sslcommerz/return/success`,
    fail_url: `${config.apiUrl}/api/payments/sslcommerz/return/fail`,
    cancel_url: `${config.apiUrl}/api/payments/sslcommerz/return/cancel`,
    ipn_url: `${config.apiUrl}/api/payments/sslcommerz/ipn`,
    product_name: 'Video consultation',
    product_category: 'Healthcare',
    product_profile: 'non-physical-goods',
    shipping_method: 'NO',
    emi_option: '0',
    cus_name: customer.name,
    cus_email: customer.email,
    cus_phone: customer.phone || '01700000000',
    cus_add1: 'Bangladesh',
    cus_city: 'Dhaka',
    cus_postcode: '1000',
    cus_country: 'Bangladesh',
    value_a: appointmentId, // echoed back by the gateway, used only to send the patient back to the right page
  });
  const method = METHOD[payment.gateway];
  if (method) params.set('multi_card_name', method);
  const res = await fetch(`${base()}/gwprocess/v4/api.php`, { method: 'POST', body: params, signal: AbortSignal.timeout(15000) });
  const data = await res.json();
  if (data.status !== 'SUCCESS' || !data.GatewayPageURL) throw new Error(`SSLCommerz session failed: ${data.failedreason || 'unknown'}`);
  return { redirectUrl: data.GatewayPageURL, sessionKey: data.sessionkey };
}

async function validate(valId) {
  const q = new URLSearchParams({ val_id: valId, store_id: config.sslcommerz.storeId, store_passwd: config.sslcommerz.storePasswd, format: 'json' });
  const res = await fetch(`${base()}/validator/api/validationserverAPI.php?${q}`, { signal: AbortSignal.timeout(15000) });
  return res.json();
}

async function refund({ bankTxnId, amountBdt, refundTxnId, remarks }) {
  const q = new URLSearchParams({
    bank_tran_id: bankTxnId,
    refund_trans_id: refundTxnId,
    refund_amount: amountBdt.toFixed(2),
    refund_remarks: remarks.slice(0, 100),
    store_id: config.sslcommerz.storeId,
    store_passwd: config.sslcommerz.storePasswd,
    format: 'json',
  });
  const res = await fetch(`${base()}/validator/api/merchantTransIDvalidationAPI.php?${q}`, { signal: AbortSignal.timeout(15000) });
  return res.json();
}

module.exports = { isConfigured, createSession, validate, refund };
