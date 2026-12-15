/**
 * Root layout (B08): nav bar for logged-in users + exactly one build-stamp at the foot of every page
 * (FR-13). Pages must NOT render their own build-stamp (duplicate test ids break strict locators).
 */
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import BuildStamp from '../components/BuildStamp';
import NavBar from '../components/NavBar';
import { pageUser } from '../components/page-auth';
import './globals.css';

export const metadata: Metadata = {
  title: 'ReceiptRush',
  description: 'อ่านใบเสร็จค่าใช้จ่ายของพนักงานเป็นชุด ด้วย VLM (Qwen3-VL-2B + LoRA)',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await pageUser();
  return (
    <html lang="th">
      <body>
        {user ? <NavBar user={user} /> : null}
        <main className="main">{children}</main>
        <BuildStamp />
      </body>
    </html>
  );
}
