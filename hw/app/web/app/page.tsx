/** "/" -> home page of the role (staff /submit · reviewer /results · admin /telemetry) or /login. */
import { redirect } from 'next/navigation';
import { homeFor } from '../lib/auth';
import { pageUser } from '../components/page-auth';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const user = await pageUser();
  redirect(user ? homeFor(user.role) : '/login');
}
