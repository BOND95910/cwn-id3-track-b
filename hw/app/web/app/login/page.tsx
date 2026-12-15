/** /login (B08) — login-username · login-password · login-submit · login-error (DESIGN 4.4). */
import LoginForm from '../../components/LoginForm';
import { pageUser } from '../../components/page-auth';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function LoginPage({ searchParams }: Props) {
  const sp = await searchParams;
  const denied = typeof sp.denied === 'string' ? sp.denied : null;
  const user = await pageUser();
  return (
    <section className="card narrow">
      <h1>เข้าสู่ระบบ ReceiptRush</h1>
      {denied && (
        <p className="notice warn" data-testid="login-denied" data-path={denied}>
          {user ? `บัญชี ${user.username} ` : ''}ไม่มีสิทธิ์เปิดหน้า {denied} (403) กรุณาเข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์
        </p>
      )}
      <LoginForm />
    </section>
  );
}
