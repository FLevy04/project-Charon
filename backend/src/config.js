const path = require('path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const DEFAULT_PORT = 4440;
const DEFAULT_DB_PATH = path.join(__dirname, '..', 'data', 'charon.db');

const config = {
  serviceName: 'project-charon',
  port: Number.parseInt(process.env.PORT || DEFAULT_PORT, 10),
  dbPath: process.env.DB_PATH || DEFAULT_DB_PATH,
  apiSecret: process.env.API_SECRET || '',
  // Test hook: forces a deterministic point loss when set to a positive integer.
  decayForceLose: process.env.DECAY_FORCE_LOSE || '',
};

module.exports = config;
