'use client';

import { useState } from 'react';

export default function LogoutButton() {
  const [busy, setBusy] = useState(false);
  async function logout() {
    setBusy(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } finally {
      window.location.assign('/login');
    }
  }
  return (
    <button type="button" className="secondary small" data-testid="logout" onClick={logout} disabled={busy}>
      ออกจากระบบ
    </button>
  );
}
