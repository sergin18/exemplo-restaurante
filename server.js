'use strict';
/* Servidor sem dependências. Requer Node 20 ou mais novo. Uso: node server.js */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Core = require('./public/core.js');

if (fs.existsSync(path.join(__dirname, '.env'))) {
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}
const env = process.env;
const PORT = +env.PORT || 3000;
const PUBLIC_URL = (env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const DATA = env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DATA, 'db.json');
if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 8) {
  console.error('Defina ADMIN_PASSWORD (mínimo 8 caracteres) no arquivo .env. Veja .env.example.');
  process.exit(1);
}

fs.mkdirSync(DATA, { recursive: true });
const db = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : Core.seed();
function save() {
  // grava em arquivo temporário e troca, para não corromper se faltar energia
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(db));
  fs.renameSync(FILE + '.tmp', FILE);
  const backup = path.join(DATA, `backup-${new Date().getDay()}.json`); // últimos 7 dias
  fs.copyFileSync(FILE, backup);
}
save();

/* ---------- WhatsApp (API oficial da Meta) ---------- */
const wa = { token: env.WHATSAPP_TOKEN, phoneId: env.WHATSAPP_PHONE_ID, version: env.WHATSAPP_API_VERSION || 'v24.0' };
let sending = false;
async function flushMessages() {
  if (sending) return;
  sending = true;
  try {
    let m;
    while ((m = [...db.messages].reverse().find(x => x.status === 'pendente'))) {
      if (!wa.token || !wa.phoneId) { m.status = 'simulada'; save(); continue; }
      const to = m.to.startsWith('55') && m.to.length > 11 ? m.to : '55' + m.to;
      try {
        const res = await fetch(`https://graph.facebook.com/${wa.version}/${wa.phoneId}/messages`, {
          method: 'POST',
          signal: AbortSignal.timeout(10000),
          headers: { Authorization: `Bearer ${wa.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messaging_product: 'whatsapp', to, type: 'template',
            template: { name: m.template, language: { code: 'pt_BR' }, components: [{ type: 'body', parameters: m.params.map(text => ({ type: 'text', text })) }] }
          })
        });
        const json = await res.json().catch(() => ({}));
        m.status = res.ok ? 'enviada' : 'falhou';
        if (!res.ok) m.error = json.error?.message || `HTTP ${res.status}`;
      } catch (e) { m.status = 'falhou'; m.error = e.message; }
      if (m.status === 'falhou') console.error('WhatsApp:', m.error);
      save();
    }
  } finally { sending = false; }
}

/* ---------- sessão e limites ---------- */
const sessions = new Map();
const hits = new Map();
function limit(req, key, max, windowMs) {
  // atrás de um proxy (TRUST_PROXY=1) usa o último IP do X-Forwarded-For
  const ip = (env.TRUST_PROXY && req.headers['x-forwarded-for']?.split(',').pop().trim()) || req.socket.remoteAddress;
  const k = key + ip, now = Date.now();
  const list = (hits.get(k) || []).filter(t => now - t < windowMs);
  if (list.length >= max) { const e = new Error('Muitas tentativas. Espere alguns minutos.'); e.status = 429; throw e; }
  list.push(now); hits.set(k, list);
}
const digest = s => crypto.createHash('sha256').update(String(s)).digest();
const sid = req => /(?:^|; )sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
function isAdmin(req) {
  const id = sid(req);
  if ((sessions.get(id) || 0) <= Date.now()) return false;
  sessions.set(id, Date.now() + 12 * 3600000); // painel aberto não desloga no meio do expediente
  return true;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > 1_500_000) { reject(Object.assign(new Error('Conteúdo grande demais.'), { status: 413 })); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks)) : {}); }
      catch { reject(Object.assign(new Error('Dados inválidos.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

const STATIC = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/core.js': ['core.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (status, data, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
    res.end(JSON.stringify(data));
  };
  try {
    if (url.pathname === '/admin') { res.writeHead(302, { Location: '/#admin' }); return res.end(); }
    if (STATIC[url.pathname] && req.method === 'GET') {
      const [file, type] = STATIC[url.pathname];
      res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' });
      return res.end(fs.readFileSync(path.join(__dirname, 'public', file)));
    }
    if (!url.pathname.startsWith('/api/')) return send(404, { error: 'Não encontrado.' });
    const route = url.pathname.slice(4);
    let body = {};
    if (req.method !== 'GET') {
      // bloqueia formulários de outros sites
      if (!String(req.headers['content-type']).startsWith('application/json')) return send(415, { error: 'Formato inválido.' });
      body = await readBody(req);
    }
    if (route === '/login' && req.method === 'POST') {
      limit(req, 'login', 8, 10 * 60000);
      if (!crypto.timingSafeEqual(digest(body.password), digest(env.ADMIN_PASSWORD))) return send(401, { error: 'Senha incorreta.' });
      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(token, Date.now() + 12 * 3600000);
      const secure = PUBLIC_URL.startsWith('https') ? '; Secure' : '';
      return send(200, { ok: true }, { 'Set-Cookie': `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000${secure}` });
    }
    if (route === '/logout' && req.method === 'POST') { sessions.delete(sid(req)); return send(200, { ok: true }); }
    if (route === '/orders' && req.method === 'POST') limit(req, 'order', 10, 10 * 60000);
    if (route === '/quote') limit(req, 'quote', 200, 10 * 60000);
    const out = Core.handle(db, req.method, route, body, { admin: isAdmin(req), publicUrl: PUBLIC_URL });
    if (req.method !== 'GET' && route !== '/quote') { save(); flushMessages(); }
    if (route === '/admin/data') out.whatsappOn = !!(wa.token && wa.phoneId);
    send(200, out);
  } catch (e) {
    if (!e.status) console.error(e);
    send(e.status || 500, { error: e.status ? e.message : 'Algo deu errado. Tente de novo.' });
  }
});
server.listen(PORT, () => {
  console.log(`Site: ${PUBLIC_URL}  |  Painel: ${PUBLIC_URL}/admin`);
  console.log(wa.token ? 'WhatsApp: envio ativo' : 'WhatsApp: modo simulação (mensagens aparecem no painel)');
  flushMessages();
});
module.exports = server;
