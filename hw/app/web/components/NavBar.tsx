/** Top bar for logged-in pages (B08). Links follow the G12 matrix in lib/auth (hidden when not allowed). */
import Link from 'next/link';
import { can, type SessionUser } from '../lib/auth';
import LogoutButton from './LogoutButton';

const ROLE_LABEL = { staff: 'ผู้ส่งงาน', reviewer: 'ผู้ตรวจทาน', admin: 'ผู้ดูแลระบบ' } as const;

export default function NavBar({ user }: { user: SessionUser }) {
  return (
    <header className="nav">
      <Link href="/" className="brand">
        ReceiptRush
      </Link>
      <nav>
        {can(user, 'submit') && <Link href="/submit" data-testid="nav-submit">ส่งงาน</Link>}
        {can(user, 'results') && <Link href="/results" data-testid="nav-results">ผล</Link>}
        {can(user, 'report') && <Link href="/report" data-testid="nav-report">รายงานรายวัน</Link>}
        {can(user, 'telemetry') && <Link href="/telemetry" data-testid="nav-telemetry">สถานะระบบ</Link>}
      </nav>
      <div className="who">
        <span data-testid="nav-user" data-role={user.role}>
          {user.username} · {ROLE_LABEL[user.role]}
          {user.unit ? ` · ${user.unit}` : ' · ทุกหน่วยงาน'}
        </span>
        <LogoutButton />
      </div>
    </header>
  );
}
