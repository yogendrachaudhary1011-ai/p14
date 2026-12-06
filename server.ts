import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { z } from 'zod';

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const UPLOADS_DIR = path.resolve(ROOT_DIR, 'public', 'uploads');
const ADMIN_AUTH_FILE = path.resolve(DATA_DIR, 'admin-auth.json');
const PORTFOLIO_STATE_FILE = path.resolve(DATA_DIR, 'portfolio-state.json');
const VISITOR_LOGS_FILE = path.resolve(DATA_DIR, 'visitor-logs.json');
const LEGACY_SESSION_SECRET_FILE = path.resolve(DATA_DIR, '.session-secret');
const SEED_SNAPSHOT_FILE = path.resolve(ROOT_DIR, 'src', 'data', 'migratedSnapshot.json');

const SESSION_COOKIE_NAME = 'yc_studio_session';
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 6;

const DEFAULT_ADMIN_EMAILS = new Set([
  'yogendrachaudhary1011@gmail.com',
  'zanewick123@gmail.com'
]);

// Keep session signing key in memory (or process.env.SESSION_SECRET) and remove any legacy disk key file
function resolveSessionSecret(): string {
  try {
    if (fs.existsSync(LEGACY_SESSION_SECRET_FILE)) {
      fs.unlinkSync(LEGACY_SESSION_SECRET_FILE);
    }
  } catch {
    // Ignore cleanup errors
  }
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 32) return fromEnv;
  return crypto.randomBytes(32).toString('hex');
}

const sessionSecret = resolveSessionSecret();
// Precomputed dummy bcrypt hash used to keep failed login timing uniform and prevent email enumeration
const DUMMY_BCRYPT_HASH = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 12);

interface StoredAdminAuth {
  email: string;
  passwordHash: string;
  claimedAt: string;
  updatedAt?: string;
}

interface PortfolioData {
  settings: Record<string, unknown>;
  projects: Array<Record<string, unknown>>;
  experience: Array<Record<string, unknown>>;
  education: Array<Record<string, unknown>>;
  media: Array<Record<string, unknown>>;
  updatedAt: string;
}

interface AuthenticatedRequest extends Request {
  adminEmail?: string;
}

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function getAllowedEmails(): Set<string> {
  const allowed = new Set(DEFAULT_ADMIN_EMAILS);
  const envEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (envEmail) {
    for (const part of envEmail.split(',')) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned) allowed.add(cleaned);
    }
  }
  return allowed;
}

function isAllowedAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return getAllowedEmails().has(normalized);
}

function getEnvAdminPassword(): string {
  return process.env.ADMIN_PASSWORD?.trim() || '';
}

function readStoredAdminAuth(): StoredAdminAuth | null {
  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    const raw = fs.readFileSync(ADMIN_AUTH_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminAuth>;
    if (
      typeof parsed.email === 'string' &&
      typeof parsed.passwordHash === 'string' &&
      parsed.passwordHash.startsWith('$2')
    ) {
      return {
        email: parsed.email.trim().toLowerCase(),
        passwordHash: parsed.passwordHash,
        claimedAt: typeof parsed.claimedAt === 'string' ? parsed.claimedAt : new Date().toISOString(),
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeJsonAtomic(filePath: string, payload: unknown): void {
  ensureDir(path.dirname(filePath));
  const tempPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(payload, null, 2), { mode: 0o600 });
  fs.renameSync(tempPath, filePath);
}

function timingSafeSecretCompare(a: string, b: string): boolean {
  const digestA = crypto.createHmac('sha256', sessionSecret).update(a).digest();
  const digestB = crypto.createHmac('sha256', sessionSecret).update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function signAdminToken(email: string): string {
  const payload = {
    email: email.trim().toLowerCase(),
    role: 'admin',
    exp: Date.now() + TOKEN_TTL_MS
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', sessionSecret)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

function verifyAdminToken(token: string | undefined | null): { email: string } | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', sessionSecret)
    .update(encodedPayload)
    .digest('base64url');

  const sigBufA = Buffer.from(providedSig, 'utf-8');
  const sigBufB = Buffer.from(expectedSig, 'utf-8');
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf-8')) as {
      email?: string;
      role?: string;
      exp?: number;
    };
    if (
      parsed.role !== 'admin' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp ||
      !isAllowedAdminEmail(parsed.email)
    ) {
      return null;
    }
    return { email: parsed.email };
  } catch {
    return null;
  }
}

function extractSessionToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && typeof header === 'string' && header.startsWith('Bearer ')) {
    const bearer = header.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = (req as Request & { cookies?: Record<string, unknown> }).cookies;
  const fromCookie = cookies?.[SESSION_COOKIE_NAME];
  if (typeof fromCookie === 'string' && fromCookie.trim()) {
    return fromCookie.trim();
  }
  return null;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0]?.trim().toLowerCase() === 'https';
  }
  return false;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const https = isHttpsRequest(req);
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: https ? 'none' : 'lax',
    secure: https,
    partitioned: https,
    maxAge: TOKEN_TTL_MS,
    path: '/'
  });
}

function clearSessionCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: https ? 'none' : 'lax',
    secure: https,
    partitioned: https,
    path: '/'
  });
}

function getExpectedHost(req: Request): string {
  const forwardedHost = req.headers['x-forwarded-host'];
  if (typeof forwardedHost === 'string' && forwardedHost.trim()) {
    return forwardedHost.split(',')[0].trim().toLowerCase();
  }
  return (req.headers.host || '').trim().toLowerCase();
}

function isSameHostHeaderUrl(rawUrl: string | undefined, expectedHost: string): boolean {
  if (!rawUrl || !expectedHost) return false;
  try {
    return new URL(rawUrl).host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

function requireSameOriginMutation(req: Request, res: Response, next: NextFunction): void {
  const expectedHost = getExpectedHost(req);
  const origin = req.headers.origin;
  const referer = req.headers.referer;

  if (typeof origin === 'string' && !isSameHostHeaderUrl(origin, expectedHost)) {
    res.status(403).json({ error: 'Forbidden cross-origin request.' });
    return;
  }
  if (!origin && typeof referer === 'string' && !isSameHostHeaderUrl(referer, expectedHost)) {
    res.status(403).json({ error: 'Forbidden cross-origin request.' });
    return;
  }

  const hasBearer = Boolean(
    typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')
  );
  if (!hasBearer && req.headers['x-requested-with'] !== 'XMLHttpRequest') {
    res.status(403).json({ error: 'Missing required request header.' });
    return;
  }

  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractSessionToken(req);
  const verified = verifyAdminToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  req.adminEmail = verified.email;
  next();
}

function getClientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const firstForwarded =
    typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : undefined;
  return firstForwarded || req.ip || 'unknown';
}

function getRateLimitRemainingSeconds(clientKey: string): number {
  const record = loginAttempts.get(clientKey);
  if (!record) return 0;
  if (Date.now() > record.resetAt) {
    loginAttempts.delete(clientKey);
    return 0;
  }
  if (record.count < MAX_LOGIN_FAILURES) return 0;
  return Math.max(1, Math.ceil((record.resetAt - Date.now()) / 1000));
}

function recordFailedLogin(clientKey: string): void {
  const now = Date.now();
  const existing = loginAttempts.get(clientKey);
  if (!existing || now > existing.resetAt) {
    loginAttempts.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

function clearFailedLogins(clientKey: string): void {
  loginAttempts.delete(clientKey);
}

function loadInitialSeedSnapshot(): PortfolioData {
  try {
    if (fs.existsSync(SEED_SNAPSHOT_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SEED_SNAPSHOT_FILE, 'utf-8')) as Partial<PortfolioData>;
      return {
        settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {},
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        experience: Array.isArray(parsed.experience) ? parsed.experience : [],
        education: Array.isArray(parsed.education) ? parsed.education : [],
        media: Array.isArray(parsed.media) ? parsed.media : [],
        updatedAt: new Date().toISOString()
      };
    }
  } catch {
    // Fallback to empty snapshot
  }
  return {
    settings: {},
    projects: [],
    experience: [],
    education: [],
    media: [],
    updatedAt: new Date().toISOString()
  };
}

function readPortfolioState(): PortfolioData {
  try {
    if (fs.existsSync(PORTFOLIO_STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PORTFOLIO_STATE_FILE, 'utf-8')) as Partial<PortfolioData>;
      if (parsed && typeof parsed === 'object' && parsed.settings && Array.isArray(parsed.projects)) {
        return {
          settings: parsed.settings,
          projects: parsed.projects,
          experience: Array.isArray(parsed.experience) ? parsed.experience : [],
          education: Array.isArray(parsed.education) ? parsed.education : [],
          media: Array.isArray(parsed.media) ? parsed.media : [],
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString()
        };
      }
    }
  } catch {
    // Seed from snapshot below
  }
  return loadInitialSeedSnapshot();
}

function readVisitorLogs(): Array<Record<string, unknown>> {
  try {
    if (!fs.existsSync(VISITOR_LOGS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(VISITOR_LOGS_FILE, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const claimOrLoginSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(1).max(128)
});

const claimSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(8).max(128)
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128)
});

const portfolioUpdateSchema = z.object({
  settings: z.record(z.string(), z.unknown()),
  projects: z.array(z.record(z.string(), z.unknown())).max(200),
  experience: z.array(z.record(z.string(), z.unknown())).max(100),
  education: z.array(z.record(z.string(), z.unknown())).max(100),
  media: z.array(z.record(z.string(), z.unknown())).max(1000)
});

const deleteUploadSchema = z.object({
  urls: z.array(z.string().max(500)).max(200)
});

const visitorPayloadSchema = z.object({
  id: z.string().max(128),
  sessionId: z.string().min(1).max(128),
  ipAddress: z.string().max(100),
  browserName: z.string().max(120),
  osName: z.string().max(120),
  deviceType: z.string().max(60),
  pagePath: z.string().min(1).max(300),
  pagesVisited: z.array(z.record(z.string(), z.unknown())).max(50),
  activities: z.array(z.record(z.string(), z.unknown())).max(100),
  timezone: z.string().max(120),
  referrer: z.string().max(500),
  visitedAt: z.string().max(64),
  lastActiveAt: z.string().max(64)
});

const ALLOWED_UPLOAD_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'application/pdf': 'pdf'
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }
});

async function startServer(): Promise<void> {
  ensureDir(DATA_DIR);
  ensureDir(UPLOADS_DIR);

  const app = express();
  app.disable('x-powered-by');
  app.use(cookieParser());
  app.use(express.json({ limit: '15mb' }));
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use('/api/admin', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    next();
  });

  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '365d' }));

  // ==========================================
  // Admin Auth Routes
  // ==========================================
  app.get('/api/admin/auth/status', (_req: Request, res: Response) => {
    const envPassword = getEnvAdminPassword();
    if (envPassword) {
      res.json({ mode: 'env', configured: true });
      return;
    }
    const stored = readStoredAdminAuth();
    if (stored) {
      res.json({ mode: 'claimed', configured: true });
      return;
    }
    res.json({ mode: 'claim_required', configured: false });
  });

  app.post('/api/admin/auth/claim', requireSameOriginMutation, async (req: Request, res: Response) => {
    if (getEnvAdminPassword() || readStoredAdminAuth()) {
      res.status(409).json({
        error: 'Admin password is already configured. Sign in using your email and password.'
      });
      return;
    }

    const parsed = claimSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Enter a valid admin email and a password of at least 8 characters.'
      });
      return;
    }

    const email = parsed.data.email.trim().toLowerCase();
    if (!isAllowedAdminEmail(email)) {
      res.status(403).json({
        error: 'This email is not in the authorized portfolio administrator list.'
      });
      return;
    }

    try {
      const passwordHash = await bcrypt.hash(parsed.data.password, 12);
      const record: StoredAdminAuth = {
        email,
        passwordHash,
        claimedAt: new Date().toISOString()
      };
      ensureDir(DATA_DIR);
      fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(record, null, 2), {
        flag: 'wx',
        mode: 0o600
      });
      const token = signAdminToken(email);
      setSessionCookie(req, res, token);
      res.status(201).json({ success: true, token, email });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'EEXIST') {
        res.status(409).json({ error: 'Admin password was already set. Please sign in.' });
        return;
      }
      res.status(500).json({ error: 'Unable to initialize admin credentials.' });
    }
  });

  app.post('/api/admin/auth/login', requireSameOriginMutation, async (req: Request, res: Response) => {
    const clientKey = getClientKey(req);
    const retryAfterSec = getRateLimitRemainingSeconds(clientKey);
    if (retryAfterSec > 0) {
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many failed sign-in attempts. Wait before trying again.'
      });
      return;
    }

    const parsed = claimOrLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter both your email address and password.' });
      return;
    }

    const email = parsed.data.email.trim().toLowerCase();
    const password = parsed.data.password;
    const envPassword = getEnvAdminPassword();

    if (envPassword) {
      const emailAllowed = isAllowedAdminEmail(email);
      const passwordOk = timingSafeSecretCompare(password, envPassword);
      if (!emailAllowed || !passwordOk) {
        recordFailedLogin(clientKey);
        res.status(401).json({ error: 'Invalid credentials.' });
        return;
      }
      clearFailedLogins(clientKey);
      const token = signAdminToken(email);
      setSessionCookie(req, res, token);
      res.json({ success: true, token, email });
      return;
    }

    const stored = readStoredAdminAuth();
    if (!stored) {
      res.status(409).json({
        code: 'CLAIM_REQUIRED',
        error: 'Studio password has not been configured yet.'
      });
      return;
    }

    const emailMatch = email === stored.email;
    const passwordMatch = await bcrypt.compare(
      password,
      emailMatch ? stored.passwordHash : DUMMY_BCRYPT_HASH
    );
    if (!emailMatch || !passwordMatch) {
      recordFailedLogin(clientKey);
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    clearFailedLogins(clientKey);
    const token = signAdminToken(stored.email);
    setSessionCookie(req, res, token);
    res.json({ success: true, token, email: stored.email });
  });

  app.post('/api/admin/auth/logout', requireSameOriginMutation, (req: Request, res: Response) => {
    clearSessionCookie(req, res);
    res.json({ success: true });
  });

  app.get('/api/admin/auth/session', (req: Request, res: Response) => {
    const token = extractSessionToken(req);
    const verified = verifyAdminToken(token);
    if (!verified || !token) {
      res.json({ authenticated: false });
      return;
    }
    res.json({ authenticated: true, email: verified.email, token });
  });

  app.post(
    '/api/admin/auth/change-password',
    requireSameOriginMutation,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      if (getEnvAdminPassword()) {
        res.status(400).json({
          error: 'Password is managed by environment secrets (ADMIN_PASSWORD).'
        });
        return;
      }

      const parsed = changePasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Provide your current password and a new password of at least 8 characters.'
        });
        return;
      }

      const stored = readStoredAdminAuth();
      if (!stored) {
        res.status(404).json({ error: 'Admin credential record not found.' });
        return;
      }

      const currentMatch = await bcrypt.compare(parsed.data.currentPassword, stored.passwordHash);
      if (!currentMatch) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      const nextHash = await bcrypt.hash(parsed.data.newPassword, 12);
      writeJsonAtomic(ADMIN_AUTH_FILE, {
        ...stored,
        passwordHash: nextHash,
        updatedAt: new Date().toISOString()
      });
      res.json({ success: true });
    }
  );

  // ==========================================
  // Portfolio State & Media Upload Routes
  // ==========================================
  app.get('/api/portfolio', (req: Request, res: Response) => {
    const admin = verifyAdminToken(extractSessionToken(req));
    const state = readPortfolioState();
    const persisted = fs.existsSync(PORTFOLIO_STATE_FILE);

    if (admin) {
      res.setHeader('Cache-Control', 'no-store, private');
      res.json({ ...state, persisted });
      return;
    }

    res.json({
      settings: state.settings,
      projects: state.projects.filter((p) => p.status !== 'draft'),
      experience: state.experience.filter((item) => item.visible !== false),
      education: state.education.filter((item) => item.visible !== false),
      updatedAt: state.updatedAt,
      persisted
    });
  });

  app.put('/api/portfolio', requireSameOriginMutation, requireAdmin, (req: Request, res: Response) => {
    const parsed = portfolioUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid portfolio payload structure.' });
      return;
    }

    const updatedAt = new Date().toISOString();
    const nextState: PortfolioData = {
      settings: parsed.data.settings,
      projects: parsed.data.projects,
      experience: parsed.data.experience,
      education: parsed.data.education,
      media: parsed.data.media,
      updatedAt
    };
    writeJsonAtomic(PORTFOLIO_STATE_FILE, nextState);
    res.json({ success: true, updatedAt });
  });

  app.post(
    '/api/admin/upload',
    requireSameOriginMutation,
    requireAdmin,
    upload.single('file'),
    (req: Request, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No file provided.' });
        return;
      }
      const ext = ALLOWED_UPLOAD_MIME_EXT[file.mimetype];
      if (!ext) {
        res.status(400).json({
          error: 'Choose a JPG, PNG, WebP, GIF, AVIF, MP4, WebM, or PDF file.'
        });
        return;
      }

      const filename = `${crypto.randomUUID()}.${ext}`;
      const destination = path.resolve(UPLOADS_DIR, filename);
      if (!destination.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload path.' });
        return;
      }

      ensureDir(UPLOADS_DIR);
      fs.writeFileSync(destination, file.buffer);
      res.status(201).json({ url: `/uploads/${filename}` });
    }
  );

  app.delete('/api/admin/upload', requireSameOriginMutation, requireAdmin, (req: Request, res: Response) => {
    const parsed = deleteUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid delete media payload.' });
      return;
    }

    const deleted: string[] = [];
    for (const url of parsed.data.urls) {
      if (typeof url !== 'string' || !url.startsWith('/uploads/')) continue;
      const rawName = url.slice('/uploads/'.length).split('?')[0];
      const safeName = path.basename(rawName);
      if (!safeName || safeName !== rawName) continue;
      const resolved = path.resolve(UPLOADS_DIR, safeName);
      if (!resolved.startsWith(UPLOADS_DIR + path.sep)) continue;
      if (fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
        deleted.push(url);
      }
    }

    res.json({ deleted });
  });

  // ==========================================
  // Visitor Logs Routes
  // ==========================================
  app.post('/api/visitors', (req: Request, res: Response) => {
    const parsed = visitorPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid visitor payload.' });
      return;
    }

    const entry = parsed.data;
    const logs = readVisitorLogs();
    const filtered = logs.filter(
      (item) => item.sessionId !== entry.sessionId && item.id !== entry.id
    );
    const updated = [entry, ...filtered].slice(0, 250);
    writeJsonAtomic(VISITOR_LOGS_FILE, updated);
    res.json({ success: true });
  });

  app.get('/api/visitors', requireAdmin, (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, private');
    res.json({ logs: readVisitorLogs() });
  });

  app.delete('/api/visitors', requireSameOriginMutation, requireAdmin, (_req: Request, res: Response) => {
    writeJsonAtomic(VISITOR_LOGS_FILE, []);
    res.json({ success: true });
  });

  // ==========================================
  // Frontend Serving (Vite Dev / Built Dist)
  // ==========================================
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Portfolio server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
