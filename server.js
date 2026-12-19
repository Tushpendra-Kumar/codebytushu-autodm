/**
 * CodeByTushu AI Studio Local Server
 * Provides:
 *  - Static serving for templates/, topics/, output/, and ready-to-post/
 *  - POST /api/convert-mp4          -> FFmpeg WebM -> Instagram-ready H.264 MP4 converter
 *  - POST /api/ai-generate           -> Topic/Script-to-Post/Code + Dynamic CTA generator
 *  - POST /api/generate-cta          -> AI-Powered Dynamic CTA & Keyword analyzer
 *  - GET/POST/DELETE /api/cta-mappings -> Video <-> CTA <-> Keyword <-> Resource mappings
 *  - POST /api/save-ready-post       -> Save ready-to-post bundle inside ready-to-post/<slug>/
 *  - POST /api/automation/test-comment & /api/automation/webhook -> Comment trigger automation
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');
const ctaAutomation = require('./cta-automation');
const reelWorkflow = require('./reel-workflow');
const auth = require('./auth');
const gdriveClient = require('./gdrive-client');

ctaAutomation.loadEnvFile();

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;
const OUTPUT_DIR = ctaAutomation.OUTPUT_DIR;
const READY_DIR = ctaAutomation.READY_DIR;

ctaAutomation.ensureDirectories();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.pdf': 'application/pdf'
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(body);
}

function readBodyBuffer(req, maxBytes = 150 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/**
 * Convert browser-recorded WebM video into Instagram-ready H.264 MP4
 */
function handleConvertMp4(req, res) {
  readBodyBuffer(req, 150 * 1024 * 1024)
    .then(buf => {
      if (!buf.length) {
        return sendJson(res, 400, { error: 'Empty video payload' });
      }
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const inPath = path.join(os.tmpdir(), `cbt_vid_${id}.webm`);
      const outPath = path.join(os.tmpdir(), `cbt_vid_${id}.mp4`);

      fs.writeFileSync(inPath, buf);

      execFile(
        'ffmpeg',
        [
          '-y',
          '-i', inPath,
          '-c:v', 'libx264',
          '-preset', 'fast',
          '-crf', '20',
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac',
          '-b:a', '192k',
          '-movflags', '+faststart',
          '-shortest',
          outPath
        ],
        { timeout: 120000 },
        (err) => {
          try { fs.unlinkSync(inPath); } catch (_) {}

          if (err || !fs.existsSync(outPath)) {
            try { fs.unlinkSync(outPath); } catch (_) {}
            return sendJson(res, 500, {
              error: 'FFmpeg MP4 conversion failed',
              detail: err ? err.message : 'Output file missing'
            });
          }

          const mp4Buffer = fs.readFileSync(outPath);
          try { fs.unlinkSync(outPath); } catch (_) {}

          res.writeHead(200, {
            'Content-Type': 'video/mp4',
            'Content-Length': mp4Buffer.length,
            'Access-Control-Allow-Origin': '*'
          });
          res.end(mp4Buffer);
        }
      );
    })
    .catch(err => sendJson(res, 400, { error: err.message }));
}

/**
 * Save generated assets to workspace output/ folder for easy access
 */
function handleSaveAsset(req, res) {
  readBodyBuffer(req, 150 * 1024 * 1024)
    .then(buf => {
      const filenameHeader = req.headers['x-filename'] || `codebytushu_${Date.now()}.bin`;
      const safeName = path.basename(String(filenameHeader)).replace(/[^a-zA-Z0-9._-]/g, '_');
      const destPath = path.join(OUTPUT_DIR, safeName);
      fs.writeFileSync(destPath, buf);

      const readySlug = req.headers['x-ready-slug'];
      let readyPath = null;
      if (readySlug) {
        const saved = ctaAutomation.saveReadyPostBundle({
          slug: String(readySlug),
          filename: safeName,
          buffer: buf
        });
        readyPath = saved.savedFilePath;
      }

      sendJson(res, 200, { ok: true, path: destPath, readyPath, filename: safeName });
    })
    .catch(err => sendJson(res, 500, { error: err.message }));
}

/**
 * AI Topic Content Generator using Gemini API (optional apiKey) + Dynamic CTA
 */
async function handleAiGenerate(req, res) {
  try {
    const buf = await readBodyBuffer(req, 1024 * 1024);
    const body = JSON.parse(buf.toString('utf8') || '{}');
    const {
      topic,
      category = 'JavaScript',
      apiKey,
      script = '',
      transcript = '',
      discussedTopics = [],
      reelUrl = '',
      resourceLink = '',
      resourceTitle = '',
      resourceInfo = ''
    } = body;

    if (!topic) {
      return sendJson(res, 400, { error: 'Topic is required.' });
    }
    const resolvedKey = apiKey || process.env.GEMINI_API_KEY || '';
    if (!resolvedKey) {
      return sendJson(res, 400, { error: 'No Gemini API key provided; use client fallback.' });
    }

    const extraContext = [
      reelUrl ? `Reference Reel URL: ${reelUrl}` : '',
      script ? `Reference Script/Code:\n${String(script).slice(0, 1200)}` : '',
      transcript ? `Transcript/Notes:\n${String(transcript).slice(0, 1200)}` : '',
      Array.isArray(discussedTopics) && discussedTopics.length ? `Discussed Topics: ${discussedTopics.join(', ')}` : ''
    ].filter(Boolean).join('\n');

    const prompt = `You are creating an Instagram educational carousel/reel post for @codebytushu.
Topic: "${topic}"
Category: "${category}"
${extraContext ? `\nADDITIONAL CONTEXT:\n${extraContext}\n` : ''}
Return ONLY valid JSON with these exact keys:
{
  "tag": "SHORT_BADGE_LIKE_JAVASCRIPT_OR_REACT",
  "fileName": "example.js",
  "title": "Catchy clear headline under 60 chars",
  "subtitle": "Short punchy 1-line hook under 85 chars",
  "code": "Clean concise code snippet (6 to 11 lines max, <= 48 chars per line so it fits nicely)",
  "keyPoints": [
    "Point 1 concise under 65 chars",
    "Point 2 concise under 65 chars",
    "Point 3 concise under 65 chars"
  ],
  "notes": "Clear 4-5 line detailed explanation + interview tip for the downloadable PDF study notes.",
  "pdfSections": [
    {
      "heading": "1. Core Concept & Deep Mental Model",
      "body": "Detailed multi-sentence technical breakdown explaining how it works internally.",
      "bullets": ["Key insight 1", "Key insight 2", "Key insight 3"]
    },
    {
      "heading": "2. Step-by-Step Execution & Real-World Use Cases",
      "body": "Practical production patterns and exact step-by-step execution trace.",
      "bullets": ["Production pattern 1", "Production pattern 2", "Production pattern 3"]
    },
    {
      "heading": "3. Common Mistakes & Best Practices",
      "body": "What developers get wrong and how senior engineers write it cleanly.",
      "bullets": ["Pitfall to avoid", "Performance / edge-case rule", "Clean-code best practice"]
    },
    {
      "heading": "4. Interview Questions & Practice Challenge",
      "body": "Likely interview follow-ups with concise model answers and a hands-on challenge.",
      "bullets": ["Q1: Interview question + crisp answer", "Q2: Edge case question + crisp answer", "Practice Task: Build/test it yourself"]
    }
  ],
  "ctaKeyword": "ONE_SHORT_UPPERCASE_TRIGGER_WORD_SPECIFIC_TO_TOPIC",
  "ctaText": "Natural Hinglish CTA (under 140 chars) specific to this topic telling viewers what exact resource/code/links they get when they comment the ctaKeyword.",
  "promisedResource": "Short description of exact resource promised to viewer"
}`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(resolvedKey)}`;
    const apiRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    });

    const data = await apiRes.json();
    if (data.error) {
      return sendJson(res, 502, { error: data.error.message });
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);
    const dynamicCta = await ctaAutomation.analyzeAndGenerateCta({
      title: parsed.title || topic,
      subtitle: parsed.subtitle || '',
      category: parsed.tag || category,
      script: script || parsed.code || '',
      transcript: transcript || parsed.notes || '',
      discussedTopics: (Array.isArray(discussedTopics) && discussedTopics.length) ? discussedTopics : (parsed.keyPoints || []),
      reelUrl,
      resourceLink,
      resourceTitle,
      resourceInfo,
      apiKey: resolvedKey
    });

    sendJson(res, 200, {
      ok: true,
      content: {
        ...parsed,
        ctaKeyword: ctaAutomation.normalizeKeyword(parsed.ctaKeyword) || dynamicCta.ctaKeyword,
        ctaText: parsed.ctaText || dynamicCta.ctaText,
        promisedResource: parsed.promisedResource || dynamicCta.promisedResource,
        safeCtaText: dynamicCta.safeCtaText,
        activeCtaText: dynamicCta.resourceConfigured ? (parsed.ctaText || dynamicCta.ctaText) : dynamicCta.safeCtaText,
        resourceConfigured: dynamicCta.resourceConfigured,
        ctaStatus: dynamicCta.status,
        ctaNotification: dynamicCta.notification,
        ctaReasoning: dynamicCta.reasoning
      }
    });
  } catch (err) {
    sendJson(res, 500, { error: err.message });
  }
}

/**
 * Dedicated AI-Powered Dynamic CTA & Keyword Generator Endpoint
 */
async function handleGenerateCta(req, res) {
  try {
    const buf = await readBodyBuffer(req, 1024 * 1024);
    const payload = JSON.parse(buf.toString('utf8') || '{}');
    if (!payload.title && !payload.topic && !payload.script && !payload.transcript) {
      return sendJson(res, 400, { error: 'Provide at least title, topic, script, or transcript.' });
    }
    const cta = await ctaAutomation.analyzeAndGenerateCta(payload);
    sendJson(res, 200, { ok: true, cta });
  } catch (err) {
    sendJson(res, 500, { error: err.message });
  }
}

async function handleReelResearch(req, res) {
  try {
    const buf = await readBodyBuffer(req, 1024 * 1024);
    const payload = JSON.parse(buf.toString('utf8') || '{}');
    const plan = await reelWorkflow.researchAndPlanReel(payload);
    sendJson(res, 200, { ok: true, plan });
  } catch (err) {
    sendJson(res, 400, { error: err.message });
  }
}

async function handleSaveReadyPost(req, res) {
  try {
    const buf = await readBodyBuffer(req, 2 * 1024 * 1024);
    const data = JSON.parse(buf.toString('utf8') || '{}');
    const saved = ctaAutomation.saveReadyPostBundle({
      slug: data.slug || data.title || 'post',
      metadata: data.metadata || data
    });
    sendJson(res, 200, saved);
  } catch (err) {
    sendJson(res, 400, { error: err.message });
  }
}

/**
 * Pure-Node minimal PDF 1.4 builder (fallback when browser jsPDF isn't used)
 */
function buildMinimalPdfBuffer(lines) {
  const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/[^\x20-\x7E]/g, '');
  let stream = 'BT\n/F1 18 Tf\n50 780 Td\n';
  lines.forEach((line, idx) => {
    if (idx === 1) stream += '/F1 11 Tf\n';
    stream += `(${esc(line)}) Tj\n0 -18 Td\n`;
  });
  stream += 'ET';

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(stream)} >> stream\n${stream}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n'
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return Buffer.from(pdf, 'utf8');
}

/**
 * Fallback PDF endpoint using pure-Node PDF builder (zero external browser dependency)
 */
function handleExportPdf(req, res) {
  readBodyBuffer(req, 2 * 1024 * 1024)
    .then((buf) => {
      const data = JSON.parse(buf.toString('utf8') || '{}');
      const slug = String(data.slug || 'notes').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48) || 'notes';
      const filename = `codebytushu_${slug}_notes.pdf`;
      const pdfPath = path.join(OUTPUT_DIR, filename);

      const sectionLines = [];
      if (Array.isArray(data.pdfSections) && data.pdfSections.length > 0) {
        data.pdfSections.forEach((sec) => {
          sectionLines.push(`=== ${sec.heading || 'Section'} ===`);
          if (sec.body) sectionLines.push(String(sec.body).slice(0, 110));
          if (Array.isArray(sec.bullets)) {
            sec.bullets.forEach((b) => sectionLines.push(`* ${b}`));
          }
          sectionLines.push('');
        });
      }

      const lines = [
        `CodeByTushu (@codebytushu) - ${data.title || 'Complete Resource Guide'}`,
        `Category: ${data.tag || 'TECH'} | Follow @codebytushu on Instagram & YouTube`,
        '',
        ...(data.code ? String(data.code).split('\n').slice(0, 12) : []),
        ...(sectionLines.length ? sectionLines : [
          ...(Array.isArray(data.keyPoints) ? data.keyPoints.map((p) => `* ${p}`) : []),
          '',
          String(data.notes || '')
        ]),
        '',
        `Instagram: https://instagram.com/codebytushu/ | YouTube: ${data.youtubeUrl || 'https://youtube.com/@codebytushu'}`
      ];

      const pdfBuf = buildMinimalPdfBuffer(lines.slice(0, 44));
      fs.writeFileSync(pdfPath, pdfBuf);
      ctaAutomation.saveReadyPostBundle({ slug, filename, buffer: pdfBuf });

      res.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Content-Length': pdfBuf.length,
        'X-Saved-Path': pdfPath,
        'Access-Control-Allow-Origin': '*'
      });
      res.end(pdfBuf);
    })
    .catch((err) => sendJson(res, 400, { error: err.message }));
}

function getRequestOrigin(req) {
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  const proto = req.headers['x-forwarded-proto'] || (host.includes('localhost') || host.startsWith('127.') ? 'http' : 'https');
  return `${proto}://${host}`;
}

function requireAdmin(req, res) {
  const user = auth.getAuthenticatedUser(req);
  if (!user) {
    sendJson(res, 401, { ok: false, error: 'Authentication required. Please log in.' });
    return null;
  }
  return user;
}

async function handleRequest(req, res) {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Filename, X-Ready-Slug'
    });
    return res.end();
  }

  const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
  const reqPath = reqUrl.pathname;

  // Hydrate cloud storage on Vercel Serverless if Redis is configured
  if (reqPath.startsWith('/api/')) {
    await ctaAutomation.hydrateCloudStorage();
  }

  // --- AUTH ENDPOINTS ---
  if (req.method === 'GET' && reqPath === '/api/auth/me') {
    const user = auth.getAuthenticatedUser(req);
    return sendJson(res, 200, {
      ok: true,
      authenticated: Boolean(user),
      email: user ? user.email : null,
      allowedEmail: auth.getAllowedEmail()
    });
  }
  if (req.method === 'POST' && reqPath === '/api/auth/login') {
    return readBodyBuffer(req, 32 * 1024)
      .then((buf) => {
        const body = JSON.parse(buf.toString('utf8') || '{}');
        const check = auth.validateLogin(body.email, body.password);
        if (!check.ok) {
          return sendJson(res, 401, { ok: false, error: check.error });
        }
        const token = auth.createSessionToken(check.email);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Set-Cookie': auth.buildSessionCookieHeader(token, req),
          'Access-Control-Allow-Origin': '*'
        });
        res.end(JSON.stringify({ ok: true, email: check.email }));
      })
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message }));
  }
  if (req.method === 'POST' && reqPath === '/api/auth/logout') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Set-Cookie': auth.buildClearCookieHeader(),
      'Access-Control-Allow-Origin': '*'
    });
    return res.end(JSON.stringify({ ok: true }));
  }

  if (req.method === 'GET' && reqPath === '/api/health') {
    const cfg = ctaAutomation.getSafeConfigSummary();
    return sendJson(res, 200, {
      ok: true,
      uptimeSeconds: Math.round(process.uptime()),
      automationMode: cfg.mode,
      metaConfigured: cfg.configured,
      ffmpeg: true,
      readyDir: READY_DIR
    });
  }
  if (req.method === 'GET' && reqPath === '/api/automation/status') {
    return sendJson(res, 200, {
      ok: true,
      uptimeSeconds: Math.round(process.uptime()),
      webhookUrl: `${getRequestOrigin(req)}/api/automation/webhook`,
      ...ctaAutomation.getSafeConfigSummary()
    });
  }
  if (req.method === 'GET' && reqPath === '/api/automation/live-stats') {
    if (!requireAdmin(req, res)) return;
    const limit = Number(reqUrl.searchParams.get('limit') || 60);
    return sendJson(res, 200, {
      ok: true,
      ...ctaAutomation.getLiveStatsAndLogs(limit)
    });
  }
  if (req.method === 'GET' && reqPath === '/api/automation/stream') {
    if (!requireAdmin(req, res)) return;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });
    res.write(`event: snapshot\ndata: ${JSON.stringify(ctaAutomation.getLiveStatsAndLogs(50))}\n\n`);

    const onEvent = (evt) => {
      try {
        res.write(`event: automation\ndata: ${JSON.stringify(evt)}\n\n`);
      } catch (_) {}
    };
    ctaAutomation.automationEvents.on('event', onEvent);
    const keepAlive = setInterval(() => {
      try {
        res.write(`: ping ${Date.now()}\n\n`);
      } catch (_) {}
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      ctaAutomation.automationEvents.off('event', onEvent);
    });
    return;
  }
  if (req.method === 'POST' && reqPath === '/api/automation/config') {
    if (!requireAdmin(req, res)) return;
    return readBodyBuffer(req, 128 * 1024)
      .then(async (buf) => {
        const body = JSON.parse(buf.toString('utf8') || '{}');
        const summary = ctaAutomation.saveMetaConfig(body);
        await ctaAutomation.flushCloudStorage();
        sendJson(res, 200, { ok: true, config: summary });
      })
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message }));
  }
  if (req.method === 'POST' && reqPath === '/api/automation/clear-events') {
    if (!requireAdmin(req, res)) return;
    const out = ctaAutomation.clearAutomationEvents();
    await ctaAutomation.flushCloudStorage();
    return sendJson(res, 200, out);
  }
  if (req.method === 'POST' && reqPath === '/api/automation/test-connection') {
    if (!requireAdmin(req, res)) return;
    return ctaAutomation.testMetaConnection()
      .then((result) => sendJson(res, 200, result))
      .catch((err) => sendJson(res, 500, { ok: false, error: err.message }));
  }
  if (req.method === 'GET' && reqPath === '/api/automation/ig-media') {
    if (!requireAdmin(req, res)) return;
    const limit = Number(reqUrl.searchParams.get('limit') || 15);
    return ctaAutomation.fetchInstagramMedia(limit)
      .then((result) => sendJson(res, 200, result))
      .catch((err) => sendJson(res, 500, { ok: false, error: err.message }));
  }
  if (req.method === 'GET' && reqPath === '/api/ota/check') {
    if (!requireAdmin(req, res)) return;
    const repo = reqUrl.searchParams.get('repo') || '';
    return ctaAutomation.checkGithubOtaUpdate(repo)
      .then((out) => sendJson(res, 200, out))
      .catch((err) => sendJson(res, 500, { ok: false, error: err.message }));
  }
  if (req.method === 'POST' && reqPath === '/api/automation/resolve-reel') {
    if (!requireAdmin(req, res)) return;
    return readBodyBuffer(req, 32 * 1024)
      .then(async (buf) => {
        const body = JSON.parse(buf.toString('utf8') || '{}');
        const result = await ctaAutomation.resolveReelUrlToMediaId(body.reelUrl || '');
        sendJson(res, 200, result);
      })
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message }));
  }
  if (req.method === 'POST' && reqPath === '/api/automation/simulate-webhook') {
    if (!requireAdmin(req, res)) return;
    return readBodyBuffer(req, 256 * 1024)
      .then(async (buf) => {
        const body = JSON.parse(buf.toString('utf8') || '{}');
        const payload = body.entry ? body : {
          object: 'instagram',
          entry: [{
            id: 'sim_entry',
            time: Math.floor(Date.now() / 1000),
            changes: [{
              field: 'comments',
              value: {
                id: `sim_cmt_${Date.now()}`,
                text: body.commentText || '',
                media: { id: body.mediaId || '' },
                from: {
                  id: body.fromId || 'sim_user_101',
                  username: body.fromUsername || 'codebytushu_fan'
                },
                videoId: body.videoId || ''
              }
            }]
          }]
        };
        const out = await ctaAutomation.processMetaWebhookPayload(payload, {
          source: 'simulator',
          allowDuplicate: true,
          forceDryRun: body.forceDryRun !== false
        });
        await ctaAutomation.flushCloudStorage();
        sendJson(res, 200, out);
      })
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message }));
  }
  if (req.method === 'POST' && reqPath.startsWith('/api/automation/retry/')) {
    if (!requireAdmin(req, res)) return;
    const eventId = decodeURIComponent(reqPath.replace('/api/automation/retry/', ''));
    return ctaAutomation.retryAutomationEvent(eventId)
      .then(async (out) => {
        await ctaAutomation.flushCloudStorage();
        sendJson(res, 200, out);
      })
      .catch((err) => sendJson(res, err.statusCode || 500, { ok: false, error: err.message }));
  }

  // --- GOOGLE DRIVE OAUTH & AUTO-UPLOAD ENDPOINTS ---
  if (req.method === 'GET' && reqPath === '/api/drive/status') {
    if (!requireAdmin(req, res)) return;
    return gdriveClient.getDriveStatus(getRequestOrigin(req))
      .then((status) => sendJson(res, 200, { ok: true, ...status }))
      .catch((err) => sendJson(res, 500, { ok: false, error: err.message }));
  }
  if (req.method === 'POST' && reqPath === '/api/drive/config') {
    if (!requireAdmin(req, res)) return;
    return readBodyBuffer(req, 64 * 1024)
      .then(async (buf) => {
        const body = JSON.parse(buf.toString('utf8') || '{}');
        const out = await gdriveClient.saveDriveOAuthConfig(body);
        sendJson(res, 200, { ok: true, ...out });
      })
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message }));
  }
  if (req.method === 'GET' && reqPath === '/api/drive/auth-url') {
    if (!requireAdmin(req, res)) return;
    return gdriveClient.getDriveAuthUrl(getRequestOrigin(req))
      .then((url) => sendJson(res, 200, { ok: true, url }))
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message }));
  }
  if (req.method === 'GET' && reqPath === '/api/drive/callback') {
    const code = reqUrl.searchParams.get('code');
    const errParam = reqUrl.searchParams.get('error');
    if (errParam || !code) {
      res.writeHead(302, { Location: `/tracker?drive_error=${encodeURIComponent(errParam || 'missing_code')}` });
      return res.end();
    }
    return gdriveClient.handleDriveCallback(code, getRequestOrigin(req))
      .then(() => {
        res.writeHead(302, { Location: '/tracker?drive=connected' });
        res.end();
      })
      .catch((err) => {
        res.writeHead(302, { Location: `/tracker?drive_error=${encodeURIComponent(err.message)}` });
        res.end();
      });
  }
  if (req.method === 'POST' && reqPath === '/api/drive/upload') {
    if (!requireAdmin(req, res)) return;
    return readBodyBuffer(req, 25 * 1024 * 1024)
      .then(async (buf) => {
        const body = JSON.parse(buf.toString('utf8') || '{}');
        const out = await gdriveClient.uploadPdfToDrive({
          filename: body.filename,
          base64Data: body.base64Data,
          mimeType: body.mimeType || 'application/pdf'
        });
        sendJson(res, 200, out);
      })
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message }));
  }
  if (req.method === 'GET' && reqPath === '/api/drive/files') {
    if (!requireAdmin(req, res)) return;
    return gdriveClient.listDrivePdfs(20)
      .then((files) => sendJson(res, 200, { ok: true, files }))
      .catch((err) => sendJson(res, 400, { ok: false, error: err.message }));
  }
  if (req.method === 'POST' && reqPath === '/api/convert-mp4') {
    return handleConvertMp4(req, res);
  }
  if (req.method === 'POST' && reqPath === '/api/save-asset') {
    return handleSaveAsset(req, res);
  }
  if (req.method === 'POST' && reqPath === '/api/save-ready-post') {
    return handleSaveReadyPost(req, res);
  }
  if (req.method === 'POST' && reqPath === '/api/ai-generate') {
    return handleAiGenerate(req, res);
  }
  if (req.method === 'POST' && reqPath === '/api/reel-research') {
    return handleReelResearch(req, res);
  }
  if (req.method === 'POST' && reqPath === '/api/generate-cta') {
    return handleGenerateCta(req, res);
  }
  if (req.method === 'GET' && reqPath === '/api/cta-mappings') {
    if (process.env.VERCEL && !requireAdmin(req, res)) return;
    return sendJson(res, 200, { ok: true, ...ctaAutomation.listMappings() });
  }
  if (req.method === 'POST' && reqPath === '/api/cta-mappings') {
    if (process.env.VERCEL && !requireAdmin(req, res)) return;
    return readBodyBuffer(req, 512 * 1024)
      .then(async (buf) => {
        const body = JSON.parse(buf.toString('utf8') || '{}');
        const saved = ctaAutomation.upsertMapping(body);
        await ctaAutomation.flushCloudStorage();
        sendJson(res, 200, { ok: true, ...saved });
      })
      .catch((err) => sendJson(res, err.statusCode || 400, { error: err.message }));
  }
  if (req.method === 'DELETE' && reqPath.startsWith('/api/cta-mappings/')) {
    if (process.env.VERCEL && !requireAdmin(req, res)) return;
    const id = decodeURIComponent(reqPath.replace('/api/cta-mappings/', ''));
    const deleted = ctaAutomation.deleteMapping(id);
    await ctaAutomation.flushCloudStorage();
    return sendJson(res, deleted ? 200 : 404, { ok: deleted, id });
  }
  if (req.method === 'POST' && reqPath === '/api/automation/test-comment') {
    return readBodyBuffer(req, 256 * 1024)
      .then((buf) => {
        const body = JSON.parse(buf.toString('utf8') || '{}');
        const result = ctaAutomation.detectAndResolveComment({
          commentText: body.commentText,
          videoId: body.videoId || '',
          mediaId: body.mediaId || '',
          recordHit: body.recordHit !== false
        });
        sendJson(res, 200, { ok: true, ...result });
      })
      .catch((err) => sendJson(res, 400, { error: err.message }));
  }
  if (req.method === 'GET' && reqPath === '/api/automation/webhook') {
    const mode = reqUrl.searchParams.get('hub.mode');
    const token = reqUrl.searchParams.get('hub.verify_token');
    const challenge = reqUrl.searchParams.get('hub.challenge');
    const expected = ctaAutomation.getMetaConfig().verify_token;
    if (mode === 'subscribe' && token === expected) {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end(challenge || '');
    }
    res.writeHead(403);
    return res.end('Verification failed');
  }
  if (req.method === 'POST' && reqPath === '/api/automation/webhook') {
    return readBodyBuffer(req, 512 * 1024)
      .then(async (buf) => {
        const sigCheck = ctaAutomation.verifyMetaSignature(buf, req.headers['x-hub-signature-256']);
        if (!sigCheck.verified) {
          return sendJson(res, 403, { ok: false, error: `Invalid Meta webhook signature: ${sigCheck.reason}` });
        }
        const body = JSON.parse(buf.toString('utf8') || '{}');
        const out = await ctaAutomation.processMetaWebhookPayload(body, { source: 'meta_webhook' });
        await ctaAutomation.flushCloudStorage();
        sendJson(res, 200, out);
      })
      .catch((err) => sendJson(res, 400, { error: err.message }));
  }
  if (req.method === 'POST' && reqPath === '/api/export-pdf') {
    return handleExportPdf(req, res);
  }

  // Static file serving
  let relPath = reqPath === '/'
    ? 'templates/index.html'
    : (reqPath === '/tracker' || reqPath === '/admin'
      ? 'templates/tracker.html'
      : decodeURIComponent(reqPath.replace(/^\/+/, '')));
  const absPath = path.normalize(path.join(ROOT_DIR, relPath));

  // Prevent directory traversal
  if (!absPath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.stat(absPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404);
      return res.end('Not Found');
    }
    const ext = path.extname(absPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Access-Control-Allow-Origin': '*'
    });
    fs.createReadStream(absPath).pipe(res);
  });
}

if (require.main === module) {
  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
      try { sendJson(res, 500, { ok: false, error: err.message }); } catch (_) {}
    });
  });

  server.listen(PORT, () => {
    const cfg = ctaAutomation.getSafeConfigSummary();
    console.log(`\n🚀 CodeByTushu AI Studio & 24/7 AutoDM Engine running at:`);
    console.log(`   👉 Studio Dashboard: http://localhost:${PORT}/templates/index.html`);
    console.log(`   📱 Admin & Live Tracker: http://localhost:${PORT}/tracker`);
    console.log(`   🔗 Meta Webhook URL: http://localhost:${PORT}/api/automation/webhook`);
    console.log(`   ⚙️  Automation Mode: ${cfg.mode.toUpperCase()} (${cfg.configured ? 'Meta API Ready' : 'Dry-Run until IG_ACCOUNT_ID + META_ACCESS_TOKEN set'})`);
    console.log(`✅ FFmpeg H.264 MP4 Video Converter: Ready`);
    console.log(`✅ Output Assets Folder: ${OUTPUT_DIR}`);
    console.log(`✅ Ready-to-Post Reels Folder: ${READY_DIR}\n`);
  });
}

module.exports = handleRequest;
