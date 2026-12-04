const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');
const config = require('./config');
const { HttpError } = require('./utils/errors');

// Every request body, query and param is checked by a strict zod schema before it reaches a query,
// so operator injection such as {"$gt": ""} is rejected at the edge.
mongoose.set('strictQuery', true);

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind one reverse proxy (Render / Nginx), so req.ip is the real client

  app.use(helmet());
  app.use(
    cors({
      // Only allowlisted sites get CORS headers, so other sites' scripts cannot read our responses.
      // (Requests themselves still arrive: the payment gateway posts the patient back here.)
      origin(origin, cb) {
        cb(null, !origin || config.corsOrigins.includes(origin));
      },
      credentials: true,
    })
  );
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: config.env === 'test' ? 10000 : 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
    })
  );
  // Keep the exact raw body: the payment webhook signature is checked against it.
  app.use(
    express.json({
      limit: '100kb',
      verify: (req, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/doctors', require('./routes/doctors'));
  app.use('/api/appointments', require('./routes/appointments'));
  app.use('/api/payments', require('./routes/payments'));
  app.use('/api/prescriptions', require('./routes/prescriptions'));
  app.use('/api/hospital', require('./routes/hospital'));
  app.use('/api/admin', require('./routes/admin'));
  app.use('/api/family', require('./routes/family'));
  app.use('/api/files', require('./routes/files'));
  app.use('/api/reviews', require('./routes/reviews'));
  app.use('/api/notifications', require('./routes/notifications'));

  app.use((_req, _res, next) => next(new HttpError(404, 'Not found', 'not_found')));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    let status = err.status || 500;
    let code = err.code || 'server_error';
    let message = err.message;
    if (err.type === 'entity.parse.failed') {
      status = 400;
      code = 'bad_json';
      message = 'Invalid JSON';
    } else if (err.name === 'ValidationError' || err.name === 'CastError') {
      status = 400;
      code = 'validation_error';
    } else if (status >= 500) {
      console.error(err);
      // Never leak stack traces or internals to the browser.
      message = 'Something went wrong';
    }
    res.status(status).json({ error: { message, code } });
  });

  return app;
}

module.exports = { createApp };
