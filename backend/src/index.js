const config = require('./config');
const { createApp } = require('./app');

const app = createApp();

app.listen(config.port, () => {
  console.log(`[Charon] Bank listening at http://localhost:${config.port}`);
  console.log(`[Charon] Database: ${config.dbPath}`);
  if (!config.apiSecret) {
    console.warn('[Charon] WARNING: API_SECRET is not set — API authentication is disabled.');
  }
});
