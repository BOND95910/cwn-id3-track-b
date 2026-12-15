'use client';

import { useEffect, useState } from 'react';

/** Server UTC time, ticking every second from the server's clock (offset kept, not the browser clock). */
export default function UtcClock({ serverIso }: { serverIso: string }) {
  const [now, setNow] = useState(serverIso);
  useEffect(() => {
    const offset = Date.parse(serverIso) - Date.now();
    const t = setInterval(() => setNow(new Date(Date.now() + offset).toISOString()), 1000);
    return () => clearInterval(t);
  }, [serverIso]);
  return (
    <b data-testid="build-stamp-utc" suppressHydrationWarning>
      {now.replace('T', ' ').slice(0, 19)}Z
    </b>
  );
}
