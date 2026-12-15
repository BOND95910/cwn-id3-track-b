/**
 * Sessions and G12 access control (B07).
 * - Cookie `rr_session` (HttpOnly, SameSite=Lax; Secure only when COOKIE_SECURE=1 because
 *   the mock stack runs on http://127.0.0.1:3430).
 * - sessions.token stores SHA-256(token), never the raw token.
 * - Unit of a staff user always comes from the session (never from a request body).
 *
 * Pages (server components) use getCurrentUser(); route handlers use requireUser(req, roles).
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { query } from './db';
import { verifyPassword } from '../db/seed';
import { ApiError, forbidden, unauthorized } from './http';

export type Role = 'staff' | 'reviewer' | 'admin';
export type Unit = 'U1' | 'U2';

export interface SessionUser {
  id: string;
  username: string;
  role: Role;
  unit: Unit | null;
}

export const SESSION_COOKIE = 'rr_session';
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

/** G12 matrix: which roles may use which feature (API and pages share it). */
export const ACCESS = {
  submit: ['staff'],
  results: ['staff', 'reviewer'],
  override: ['reviewer'],
  report: ['reviewer'],
  telemetry: ['admin'],
} as const satisfies Record<string, readonly Role[]>;
export type Feature = keyof typeof ACCESS;

export function can(user: SessionUser | null, feature: Feature): boolean {
  return !!user && (ACCESS[feature] as readonly Role[]).includes(user.role);
}

/** Home page of each role after login. */
export function homeFor(role: Role): string {
  return role === 'staff' ? '/submit' : role === 'reviewer' ? '/results' : '/telemetry';
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

const DUMMY_HASH = `scrypt$${'00'.repeat(16)}$${'00'.repeat(32)}`;

/** Username + password -> user, or null (same answer for unknown user and wrong password). */
export async function authenticate(username: unknown, password: unknown): Promise<SessionUser | null> {
  if (typeof username !== 'string' || typeof password !== 'string') return null;
  if (username.length > 64 || password.length === 0 || password.length > 256) return null;
  const rows = await query<SessionUser & { password_hash: string }>(
    'SELECT id, username, role, unit, password_hash FROM users WHERE username = $1',
    [username.trim()],
  );
  const row = rows[0];
  const ok = verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !ok) return null;
  return { id: row.id, username: row.username, role: row.role, unit: row.unit };
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await query('DELETE FROM sessions WHERE expires_at < now()');
  await query(
    `INSERT INTO sessions (token, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(secs => $3))`,
    [hashToken(token), userId, SESSION_TTL_SECONDS],
  );
  return token;
}

export async function destroySession(token: string | null | undefined): Promise<void> {
  if (token) await query('DELETE FROM sessions WHERE token = $1', [hashToken(token)]);
}

export async function userFromToken(token: string | null | undefined): Promise<SessionUser | null> {
  if (!token || token.length < 20 || token.length > 128) return null;
  const rows = await query<SessionUser>(
    `SELECT u.id, u.username, u.role, u.unit
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

/** Read one cookie from a Request header (works in every route handler). */
export function readCookie(req: Request, name = SESSION_COOKIE): string | null {
  const header = req.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

export function getRequestUser(req: Request): Promise<SessionUser | null> {
  return userFromToken(readCookie(req));
}

/** 401 when not logged in · 403 when the role is not allowed (G12). */
export async function requireUser(req: Request, feature: Feature): Promise<SessionUser> {
  const user = await getRequestUser(req);
  if (!user) throw unauthorized();
  if (!can(user, feature)) throw forbidden();
  return user;
}

/** For server components / pages: user of the current request (next/headers). */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const { cookies } = await import('next/headers');
  const jar = await cookies();
  return userFromToken(jar.get(SESSION_COOKIE)?.value);
}

export function sessionCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.COOKIE_SECURE === '1',
    path: '/',
    maxAge,
  };
}

/** Staff see only their own unit; reviewer sees every unit. Returns null = all units. */
export function unitScope(user: SessionUser): Unit | null {
  return user.role === 'staff' ? user.unit : null;
}

/** Test API gate: ENABLE_TEST_API=1 and X-Test-Key = TEST_KEY, otherwise 403. */
export function requireTestKey(req: Request): void {
  const expected = process.env.TEST_KEY;
  const given = req.headers.get('x-test-key');
  if (process.env.ENABLE_TEST_API !== '1' || !expected || !given) throw forbidden();
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw forbidden();
}

export { ApiError };
