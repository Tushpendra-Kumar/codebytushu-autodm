/**
 * Google Drive OAuth 2.0 + Auto-Upload & Shareable Link Generator
 * Zero external npm dependencies (uses Node 22 built-in fetch + storage.js).
 */

const path = require('path');
const storage = require('./storage');

const DRIVE_TOKEN_PATH = path.join(__dirname, 'data', 'drive-tokens.json');
const DRIVE_CONFIG_PATH = path.join(__dirname, 'data', 'drive-config.json');

async function getDriveOAuthConfig(origin = '') {
  const saved = await storage.getJson('drive_config', DRIVE_CONFIG_PATH, {});
  const clientId = String(process.env.GOOGLE_CLIENT_ID || saved.clientId || '').trim();
  const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || saved.clientSecret || '').trim();
  const defaultRedirect = origin ? `${origin}/api/drive/callback` : 'http://localhost:3000/api/drive/callback';
  const redirectUri = String(process.env.GOOGLE_REDIRECT_URI || saved.redirectUri || defaultRedirect).trim();

  return {
    clientId,
    clientSecret,
    redirectUri,
    configured: Boolean(clientId && clientSecret)
  };
}

async function saveDriveOAuthConfig({ clientId, clientSecret, redirectUri }) {
  const existing = await storage.getJson('drive_config', DRIVE_CONFIG_PATH, {});
  const next = {
    clientId: clientId && !String(clientId).includes('••••') ? String(clientId).trim() : (existing.clientId || ''),
    clientSecret: clientSecret && !String(clientSecret).includes('••••') ? String(clientSecret).trim() : (existing.clientSecret || ''),
    redirectUri: redirectUri ? String(redirectUri).trim() : (existing.redirectUri || '')
  };
  await storage.setJson('drive_config', next, DRIVE_CONFIG_PATH);
  return {
    configured: Boolean(next.clientId && next.clientSecret),
    hasClientId: Boolean(next.clientId),
    hasClientSecret: Boolean(next.clientSecret),
    redirectUri: next.redirectUri
  };
}

async function getDriveStatus(origin = '') {
  const cfg = await getDriveOAuthConfig(origin);
  const tokens = await storage.getJson('drive_tokens', DRIVE_TOKEN_PATH, null);
  const connected = Boolean(tokens && (tokens.refresh_token || tokens.access_token));
  return {
    oauthConfigured: cfg.configured,
    connected,
    redirectUri: cfg.redirectUri,
    updatedAt: tokens ? tokens.updatedAt : null
  };
}

async function getDriveAuthUrl(origin = '') {
  const cfg = await getDriveOAuthConfig(origin);
  if (!cfg.configured) {
    throw new Error('Google Drive Client ID & Secret not configured yet.');
  }
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/drive.file',
    access_type: 'offline',
    prompt: 'consent'
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

async function handleDriveCallback(code, origin = '') {
  const cfg = await getDriveOAuthConfig(origin);
  if (!cfg.configured) {
    throw new Error('Google Drive OAuth credentials missing.');
  }
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: String(code || ''),
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: cfg.redirectUri,
      grant_type: 'authorization_code'
    })
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(data.error_description || data.error || 'Google OAuth token exchange failed');
  }

  const existing = await storage.getJson('drive_tokens', DRIVE_TOKEN_PATH, {});
  const stored = {
    access_token: data.access_token,
    refresh_token: data.refresh_token || existing.refresh_token || '',
    expires_at: Date.now() + (Number(data.expires_in || 3600) - 60) * 1000,
    updatedAt: new Date().toISOString()
  };
  await storage.setJson('drive_tokens', stored, DRIVE_TOKEN_PATH);
  return { ok: true };
}

async function getValidAccessToken() {
  const tokens = await storage.getJson('drive_tokens', DRIVE_TOKEN_PATH, null);
  if (!tokens || (!tokens.access_token && !tokens.refresh_token)) {
    throw new Error('Google Drive is not connected yet. Click "Connect Google Drive" first.');
  }
  if (tokens.access_token && tokens.expires_at && Date.now() < tokens.expires_at) {
    return tokens.access_token;
  }
  if (!tokens.refresh_token) {
    throw new Error('Google Drive refresh token missing. Please reconnect Google Drive.');
  }

  const cfg = await getDriveOAuthConfig();
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: tokens.refresh_token,
      grant_type: 'refresh_token'
    })
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(data.error_description || data.error || 'Failed to refresh Google Drive token');
  }

  const updated = {
    ...tokens,
    access_token: data.access_token,
    expires_at: Date.now() + (Number(data.expires_in || 3600) - 60) * 1000,
    updatedAt: new Date().toISOString()
  };
  await storage.setJson('drive_tokens', updated, DRIVE_TOKEN_PATH);
  return updated.access_token;
}

/**
 * Upload PDF to Google Drive, make it publicly viewable ("anyone with link"),
 * and return the shareable Google Drive link.
 */
async function uploadPdfToDrive({ filename, base64Data, mimeType = 'application/pdf' }) {
  const accessToken = await getValidAccessToken();
  const safeName = String(filename || `codebytushu_${Date.now()}.pdf`).replace(/[^\w.\- ]+/g, '_');
  const cleanB64 = String(base64Data || '').replace(/^data:[^;]+;base64,/, '');
  const fileBuffer = Buffer.from(cleanB64, 'base64');
  if (!fileBuffer.length) {
    throw new Error('Empty PDF file payload');
  }

  const boundary = `cbt_drive_${Date.now().toString(36)}`;
  const metadata = JSON.stringify({
    name: safeName,
    mimeType
  });

  const head = Buffer.from(
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n`,
    'utf8'
  );
  const tail = Buffer.from(`\r\n--${boundary}--`, 'utf8');
  const body = Buffer.concat([head, fileBuffer, tail]);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,webContentLink',
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body
    }
  );
  const fileData = await uploadRes.json();
  if (!uploadRes.ok || fileData.error) {
    throw new Error(fileData.error ? fileData.error.message : `Drive upload HTTP ${uploadRes.status}`);
  }

  // Set "Anyone with the link can view" permission
  await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileData.id)}/permissions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      role: 'reader',
      type: 'anyone'
    })
  });

  return {
    ok: true,
    fileId: fileData.id,
    name: fileData.name || safeName,
    webViewLink: fileData.webViewLink || `https://drive.google.com/file/d/${fileData.id}/view?usp=drivesdk`,
    webContentLink: fileData.webContentLink || ''
  };
}

async function listDrivePdfs(limit = 15) {
  const accessToken = await getValidAccessToken();
  const q = encodeURIComponent("mimeType='application/pdf' and trashed=false");
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=${limit}&orderBy=createdTime%20desc&fields=files(id,name,webViewLink,createdTime,size)`;
  const res = await fetch(url, {
    headers: { 'Authorization': `Bearer ${accessToken}` }
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(data.error ? data.error.message : `Drive list HTTP ${res.status}`);
  }
  return Array.isArray(data.files) ? data.files : [];
}

module.exports = {
  getDriveOAuthConfig,
  saveDriveOAuthConfig,
  getDriveStatus,
  getDriveAuthUrl,
  handleDriveCallback,
  uploadPdfToDrive,
  listDrivePdfs
};
