/** POST /api/auth/logout — delete the session row and clear the cookie (always 200). */
import { NextResponse } from 'next/server';
import { destroySession, readCookie, SESSION_COOKIE, sessionCookieOptions } from '../../../../lib/auth';
import { handle } from '../../../../lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = handle(async (req: Request) => {
  await destroySession(readCookie(req));
  const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  res.cookies.set(SESSION_COOKIE, '', sessionCookieOptions(0));
  return res;
});
