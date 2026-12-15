/**
 * /telemetry (B08) — admin only (G12; staff and reviewer are redirected).
 * telemetry-pending (normal QUEUED + PROCESSING) · upstream-row (data-upstream = X-Upstream value · data-state up/down · data-count)
 * Data from lib/telemetry telemetry() (same as GET /api/telemetry), refreshed every second on the client.
 */
import TelemetryView from '../../components/TelemetryView';
import { requirePage } from '../../components/page-auth';
import { telemetry } from '../../lib/telemetry';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function TelemetryPage() {
  await requirePage('telemetry', '/telemetry');
  const initial = await telemetry();
  return (
    <section className="card wide">
      <h1>สถานะระบบ</h1>
      <TelemetryView initial={JSON.parse(JSON.stringify(initial))} />
    </section>
  );
}
