/**
 * Hybrid Storage Adapter:
 *  - Local / Node.js: reads & writes JSON files in data/ and config.json
 *  - Vercel Serverless: uses Upstash Redis REST API when UPSTASH_REDIS_REST_URL
 *    and UPSTASH_REDIS_REST_TOKEN are configured (zero npm dependencies).
 */

const fs = require('fs');
const path = require('path');

const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, 'data');

function isRedisConfigured() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

async function redisCommand(commandArgs) {
  const url = process.env.UPSTASH_REDIS_REST_URL.replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commandArgs)
  });
  if (!res.ok) {
    throw new Error(`Upstash Redis HTTP ${res.status}`);
  }
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

async function getJson(key, fallbackFilePath, defaultValue) {
  if (isRedisConfigured()) {
    try {
      const raw = await redisCommand(['GET', `cbt:${key}`]);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
  }

  if (fallbackFilePath && fs.existsSync(fallbackFilePath)) {
    try {
      return JSON.parse(fs.readFileSync(fallbackFilePath, 'utf8'));
    } catch (_) {}
  }
  return typeof defaultValue === 'function' ? defaultValue() : defaultValue;
}

async function setJson(key, value, fallbackFilePath) {
  const serialized = JSON.stringify(value, null, 2);

  if (isRedisConfigured()) {
    await redisCommand(['SET', `cbt:${key}`, serialized]);
  }

  // Write local file when filesystem is writable (local dev / Render)
  if (fallbackFilePath) {
    try {
      const dir = path.dirname(fallbackFilePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(fallbackFilePath, serialized, 'utf8');
    } catch (_) {
      // Vercel /tmp or read-only FS: ignore local write error when Redis succeeded
      if (!isRedisConfigured()) throw _;
    }
  }
  return value;
}

module.exports = {
  isRedisConfigured,
  getJson,
  setJson
};
