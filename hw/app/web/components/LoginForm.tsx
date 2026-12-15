'use client';

import { useState, type FormEvent } from 'react';

export default function LoginForm() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ username, password }),
      });
      const body = (await res.json().catch(() => null)) as { redirect?: string; error?: string } | null;
      if (res.ok) {
        window.location.assign(body?.redirect || '/');
        return;
      }
      setError(body?.error || 'เข้าสู่ระบบไม่สำเร็จ');
    } catch {
      setError('เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่');
    }
    setBusy(false);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="stack">
      <label>
        <span>ชื่อผู้ใช้</span>
        <input
          data-testid="login-username"
          name="username"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
      </label>
      <label>
        <span>รหัสผ่าน</span>
        <input
          data-testid="login-password"
          type="password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </label>
      {error && (
        <p className="notice error" role="alert" data-testid="login-error">
          {error}
        </p>
      )}
      <button data-testid="login-submit" type="submit" disabled={busy}>
        {busy ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}
      </button>
    </form>
  );
}
