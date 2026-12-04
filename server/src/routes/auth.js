const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const config = require('../config');
const User = require('../models/User');
const DoctorProfile = require('../models/DoctorProfile');
const { validate } = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { sha256, randomToken } = require('../utils/security');
const { badRequest, unauthorized, conflict } = require('../utils/errors');
const { audit } = require('../utils/audit');
const { sendMail } = require('../services/mailer');
const { notify } = require('../services/notify');

const router = express.Router();
const COOKIE = 'bhf_rt';
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

// Slows down password guessing and mass sign-ups from one address.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.env === 'test' ? 1000 : 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { message: 'Too many attempts, try again later', code: 'rate_limited' } },
});

const password = z
  .string()
  .min(8, 'must be at least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'must contain a letter')
  .regex(/\d/, 'must contain a number');

const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.email().max(254),
    phone: z.string().regex(/^01[3-9]\d{8}$/, 'must be a Bangladeshi mobile number').optional(),
    password,
    // Only these two roles can sign themselves up. Admin and hospital accounts are created by admins.
    role: z.enum(['patient', 'doctor']),
    consent: z.literal(true, { message: 'you must accept the terms and privacy policy' }),
    doctor: z
      .object({
        bmdcNumber: z.string().trim().regex(/^[A-Za-z]?-?\d{3,7}$/, 'invalid BMDC number'),
        specialty: z.string().trim().min(2).max(60),
        degrees: z.string().trim().max(200).optional(),
        district: z.string().trim().max(40).optional(),
        feeBdt: z.number().int().min(100).max(20000),
      })
      .strict()
      .optional(),
  })
  .strict();

const loginSchema = z.object({ email: z.email(), password: z.string().min(1).max(128) }).strict();

const VERIFY_HOURS = 24;
const RESET_MINUTES = 30;

// Creates a single-use link token. Only its SHA-256 hash is saved.
function makeToken(minutes) {
  const token = randomToken(32);
  return { token, record: { tokenHash: sha256(token), expiresAt: new Date(Date.now() + minutes * 60000) } };
}

async function sendVerification(user) {
  const { token, record } = makeToken(VERIFY_HOURS * 60);
  await User.updateOne({ _id: user._id }, { $set: { emailVerify: record } });
  await sendMail({
    to: user.email,
    subject: 'Confirm your email for BHF',
    text: `Hello ${user.name},\n\nPlease confirm your email address:\n${config.appUrl}/#/verify-email?token=${token}\n\nThis link works for ${VERIFY_HOURS} hours. If you did not create a BHF account, ignore this email.`,
  });
}

function signAccess(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.accessTokenTtl,
    issuer: 'bhf',
  });
}

function cookieOptions() {
  return {
    httpOnly: true, // JavaScript in the page can never read it
    secure: config.isProd,
    sameSite: config.isProd ? 'none' : 'lax',
    path: '/api/auth',
    maxAge: config.refreshTokenDays * 24 * 3600 * 1000,
  };
}

async function startSession(res, user, userAgent) {
  const refresh = randomToken();
  const doc = await User.findById(user._id).select('+sessions');
  const now = Date.now();
  doc.sessions = doc.sessions.filter((s) => s.expiresAt.getTime() > now).slice(-4);
  doc.sessions.push({
    tokenHash: sha256(refresh),
    expiresAt: new Date(now + config.refreshTokenDays * 24 * 3600 * 1000),
    userAgent: (userAgent || '').slice(0, 200),
  });
  await doc.save();
  res.cookie(COOKIE, refresh, cookieOptions());
  return signAccess(user);
}

router.post('/register', authLimiter, validate(registerSchema), async (req, res) => {
  const body = req.valid.body;
  if (body.role === 'doctor' && !body.doctor) throw badRequest('doctor details are required');
  if (await User.exists({ email: body.email })) throw conflict('An account with this email already exists');
  if (body.doctor && (await DoctorProfile.exists({ bmdcNumber: body.doctor.bmdcNumber }))) {
    throw conflict('This BMDC number is already registered');
  }

  const user = await User.create({
    name: body.name,
    email: body.email,
    phone: body.phone,
    passwordHash: await bcrypt.hash(body.password, 12),
    role: body.role,
    consentAt: new Date(),
  });
  if (body.role === 'doctor') {
    // New doctors stay hidden from patients until an admin checks their BMDC registration.
    await DoctorProfile.create({ user: user._id, ...body.doctor });
  }
  req.user = { id: user._id.toString(), role: user.role };
  await audit(req, 'auth.register', 'User', user._id, { role: user.role });
  await sendVerification(user);

  const accessToken = await startSession(res, user, req.get('user-agent'));
  res.status(201).json({ user: user.toSafeJSON(), accessToken });
});

router.post('/login', authLimiter, validate(loginSchema), async (req, res) => {
  const { email, password: pw } = req.valid.body;
  const user = await User.findOne({ email }).select('+passwordHash +failedLogins +lockedUntil');
  // Same message for unknown email and wrong password, so emails cannot be discovered.
  const fail = unauthorized('Email or password is incorrect', 'bad_credentials');
  if (!user) {
    // Spend the same time as a real check, so response time does not reveal which emails exist.
    await bcrypt.compare(pw, DUMMY_HASH);
    throw fail;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw unauthorized('Too many failed attempts. Try again in a few minutes.', 'locked');
  }
  const ok = await bcrypt.compare(pw, user.passwordHash);
  if (!ok) {
    user.failedLogins += 1;
    if (user.failedLogins >= config.maxFailedLogins) {
      user.lockedUntil = new Date(Date.now() + config.lockMinutes * 60000);
      user.failedLogins = 0;
    }
    await user.save();
    req.user = { id: user._id.toString(), role: user.role };
    await audit(req, 'auth.login_failed', 'User', user._id);
    throw fail;
  }
  if (user.status !== 'active') throw unauthorized('This account is suspended', 'inactive');
  user.failedLogins = 0;
  user.lockedUntil = undefined;
  await user.save();
  const accessToken = await startSession(res, user, req.get('user-agent'));
  res.json({ user: user.toSafeJSON(), accessToken });
});

// Rotates the refresh token: the old one stops working the moment it is used.
router.post('/refresh', async (req, res) => {
  if (req.get('x-requested-with') !== 'bhf') throw unauthorized();
  const token = req.cookies?.[COOKIE];
  if (!token) throw unauthorized();
  const hash = sha256(token);
  const user = await User.findOne({ 'sessions.tokenHash': hash }).select('+sessions');
  if (!user || user.status !== 'active') throw unauthorized();
  const session = user.sessions.find((s) => s.tokenHash === hash);
  user.sessions = user.sessions.filter((s) => s.tokenHash !== hash);
  await user.save();
  if (!session || session.expiresAt < new Date()) throw unauthorized('Session expired', 'token_invalid');
  const accessToken = await startSession(res, user, req.get('user-agent'));
  res.json({ user: user.toSafeJSON(), accessToken });
});

router.post('/logout', async (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (token) {
    await User.updateOne({ 'sessions.tokenHash': sha256(token) }, { $pull: { sessions: { tokenHash: sha256(token) } } });
  }
  res.clearCookie(COOKIE, { ...cookieOptions(), maxAge: undefined });
  res.json({ ok: true });
});

const tokenBody = z.object({ token: z.string().min(20).max(100) }).strict();

router.post('/verify-email', authLimiter, validate(tokenBody), async (req, res) => {
  const hash = sha256(req.valid.body.token);
  const user = await User.findOneAndUpdate(
    { 'emailVerify.tokenHash': hash, 'emailVerify.expiresAt': { $gt: new Date() } },
    { $set: { emailVerifiedAt: new Date() }, $unset: { emailVerify: 1 } },
    { returnDocument: 'after' }
  );
  if (!user) throw badRequest('This link is invalid or has expired', 'token_invalid');
  res.json({ ok: true, user: user.toSafeJSON() });
});

router.post('/resend-verification', authLimiter, requireAuth, async (req, res) => {
  if (req.user.doc.emailVerifiedAt) return res.json({ ok: true, alreadyVerified: true });
  await sendVerification(req.user.doc);
  return res.json({ ok: true });
});

// Always answers the same way, so the form cannot be used to find out who has an account.
router.post('/forgot-password', authLimiter, validate(z.object({ email: z.email() }).strict()), async (req, res) => {
  const user = await User.findOne({ email: req.valid.body.email, status: 'active' });
  if (user) {
    const { token, record } = makeToken(RESET_MINUTES);
    await User.updateOne({ _id: user._id }, { $set: { passwordReset: record } });
    await sendMail({
      to: user.email,
      subject: 'Reset your BHF password',
      text: `Hello ${user.name},\n\nUse this link to choose a new password:\n${config.appUrl}/#/reset-password?token=${token}\n\nIt works once, for ${RESET_MINUTES} minutes. If you did not ask for this, ignore this email; your password stays the same.`,
    });
  }
  res.json({ ok: true });
});

router.post('/reset-password', authLimiter, validate(z.object({ token: z.string().min(20).max(100), password }).strict()), async (req, res) => {
  const hash = sha256(req.valid.body.token);
  // One atomic update: the token is consumed, all sessions end, and any lock is lifted.
  const user = await User.findOneAndUpdate(
    { 'passwordReset.tokenHash': hash, 'passwordReset.expiresAt': { $gt: new Date() } },
    {
      $set: { passwordHash: await bcrypt.hash(req.valid.body.password, 12), sessions: [], failedLogins: 0, emailVerifiedAt: new Date() },
      $unset: { passwordReset: 1, lockedUntil: 1 },
    },
    { returnDocument: 'after' }
  );
  if (!user) throw badRequest('This link is invalid or has expired', 'token_invalid');
  req.user = { id: user._id.toString(), role: user.role };
  await audit(req, 'auth.password_reset', 'User', user._id);
  await notify(user._id, { type: 'security', title: 'Your password was changed', body: 'If this was not you, contact BHF support right away.', email: true });
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.doc.toSafeJSON() });
});

module.exports = router;
