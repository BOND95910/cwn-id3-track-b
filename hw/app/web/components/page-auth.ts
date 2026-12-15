/**
 * Server-side page guard (B08) — G12 for pages.
 *  - not logged in            -> redirect /login
 *  - logged in, role not allowed -> redirect /login?denied=<path>  (DESIGN 4.4: "พากลับ /login หรือได้ 403")
 * The same ACCESS matrix as the API (lib/auth) decides, so pages and API never disagree.
 */
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { can, getCurrentUser, type Feature, type SessionUser } from '../lib/auth';
import { ensureReady } from '../lib/bootstrap';

/** User of the current request, or null. Makes sure the schema exists first (fresh stack). */
export const pageUser = cache(async (): Promise<SessionUser | null> => {
  try {
    await ensureReady();
    return await getCurrentUser();
  } catch (e) {
    console.error('[page-auth]', e instanceof Error ? e.message : e);
    return null;
  }
});

export async function requirePage(feature: Feature, path: string): Promise<SessionUser> {
  const user = await pageUser();
  if (!user) redirect('/login');
  if (!can(user, feature)) redirect(`/login?denied=${encodeURIComponent(path)}`);
  return user;
}
