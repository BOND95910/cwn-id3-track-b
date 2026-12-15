/** GET /api/auth/me — {user, can:{submit,results,override,report,telemetry}} · not logged in -> 401 */
import { ACCESS, can, getRequestUser, type Feature } from '../../../../lib/auth';
import { handle, json, unauthorized } from '../../../../lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = handle(async (req: Request) => {
  const user = await getRequestUser(req);
  if (!user) throw unauthorized();
  const perms = Object.fromEntries((Object.keys(ACCESS) as Feature[]).map((f) => [f, can(user, f)]));
  return json({ user, can: perms });
});
