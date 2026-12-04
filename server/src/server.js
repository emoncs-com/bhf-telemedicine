const mongoose = require('mongoose');
const config = require('./config');
const { createApp } = require('./app');
const { startReminderLoop } = require('./services/reminders');

async function main() {
  await mongoose.connect(config.mongoUri);
  await mongoose.syncIndexes();
  const app = createApp();
  startReminderLoop();
  app.listen(config.port, () => console.log(`BHF API listening on :${config.port} (${config.env})`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
