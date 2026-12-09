'use strict';

require('dotenv').config();

const config  = require('./config');
const migrate = require('./db/migrate');
const poller  = require('./poller');
const app     = require('./app'); // also configures VAPID for push

async function main() {
  // 1. Run DB migrations
  await migrate();

  // 2. Start polling loop (seeds diff engine from DB, then polls immediately)
  await poller.start();

  // 3. Start HTTP server
  app.listen(config.port, () => {
    console.log(`Cloud Status Dashboard → http://localhost:${config.port}`);
  });
}

main().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
