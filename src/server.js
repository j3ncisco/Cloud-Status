'use strict';

require('dotenv').config();

const config  = require('./config');
const migrate = require('./db/migrate');
const { configureWebPush } = require('./config/vapid');
const poller  = require('./poller');
const app     = require('./app');

async function main() {
  // 1. Run DB migrations
  await migrate();

  // 2. Configure VAPID for push notifications (warn if not set)
  configureWebPush();

  // 3. Start polling loop (seeds diff engine from DB, then polls immediately)
  await poller.start();

  // 4. Start HTTP server
  app.listen(config.port, () => {
    console.log(`Cloud Status Dashboard → http://localhost:${config.port}`);
  });
}

main().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
