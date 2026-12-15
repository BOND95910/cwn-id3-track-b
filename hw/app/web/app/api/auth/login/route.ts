/**
 * POST /api/auth/login — body JSON or form: {username, password}
 * 200 {user, redirect} + cookie rr_session · wrong username/password -> 401 {"error"} (login-error)
 */
import { NextResponse } from 'next/server';
import { authenticate, createSession, homeFor, SESSION_COOKIE, SESSION_TTL_SECONDS, sessionCookieOptions } from '../../../../lib/auth';
import { ensureReady } from '../../../../lib/bootstrap';
import { ApiError, handle, readBody } from '../../../../lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = handle(async (req: Request) => {
  await ensureReady();
  const body = await readBody(req);
  const user = await authenticate(body.username, body.password);
  if (!user) throw new ApiError(401, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
  const token = await createSession(user.id);
  const res = NextResponse.json(
    { user, redirect: homeFor(user.role) },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(SESSION_TTL_SECONDS));
  return res;
});
