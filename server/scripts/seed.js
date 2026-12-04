// Creates the first platform admin and some sample doctors for local development.
// Usage: ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-long-password' npm run seed
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const config = require('../src/config');
const User = require('../src/models/User');
const DoctorProfile = require('../src/models/DoctorProfile');

const week = [0, 1, 2, 3, 4, 6].map((day) => ({ day, start: '17:00', end: '21:00' }));
const samples = [
  ['Dr. Farhana Rahman', 'Medicine', 'MBBS, FCPS (Medicine)', 'Dhaka', 600],
  ['Dr. Mahbub Alam', 'Cardiology', 'MBBS, MD (Cardiology)', 'Chattogram', 1000],
  ['Dr. Nusrat Jahan', 'Gynecology', 'MBBS, FCPS (Gynae & Obs)', 'Sylhet', 800],
];

async function main() {
  if (config.isProd && process.env.ALLOW_SEED !== 'yes') throw new Error('Refusing to seed production');
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters)');
  }
  await mongoose.connect(config.mongoUri);
  await mongoose.syncIndexes();
  if (!(await User.exists({ email: ADMIN_EMAIL }))) {
    await User.create({ name: 'Platform Admin', email: ADMIN_EMAIL, passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12), role: 'admin' });
    console.log('admin created');
  }
  for (const [i, [name, specialty, degrees, district, feeBdt]] of samples.entries()) {
    const email = `sample.doctor${i + 1}@bhf.local`;
    if (await User.exists({ email })) continue;
    const user = await User.create({ name, email, passwordHash: await bcrypt.hash(`Sample-${Date.now()}-${i}`, 12), role: 'doctor' });
    await DoctorProfile.create({
      user: user._id,
      bmdcNumber: `A-${50000 + i}`,
      specialty,
      degrees,
      district,
      feeBdt,
      experienceYears: 8 + i * 3,
      availability: week,
      verification: { status: 'approved', reviewedAt: new Date(), note: 'sample data' },
    });
  }
  console.log('seed done');
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
