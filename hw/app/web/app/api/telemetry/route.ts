/** GET /api/telemetry — admin1 only (G12): {pending, dispatcher_paused, upstreams:[{upstream,state,count,…}]}. No receipt data. */
import { requireUser } from '../../../lib/auth';
import { handle, json } from '../../../lib/http';
import { telemetry } from '../../../lib/telemetry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = handle(async (req: Request) => {
  await requireUser(req, 'telemetry');
  return json(await telemetry());
});
