/** /submit (B08) — staff only (G12). submit-files · submit-urgent · submit-send · submit-error. */
import SubmitForm from '../../components/SubmitForm';
import { requirePage } from '../../components/page-auth';

export const dynamic = 'force-dynamic';

export default async function SubmitPage() {
  const user = await requirePage('submit', '/submit');
  return (
    <section className="card">
      <h1>ส่งใบเสร็จ · หน่วยงาน {user.unit}</h1>
      <p className="muted">
        ครั้งละ 1–30 ใบ · JPG/PNG ใบละไม่เกิน 5 MB (5,242,880 ไบต์) · ชุดด่วนไม่เกิน 5 ใบ · ถ้ามีใบใดผิด ระบบไม่รับทั้งชุด
      </p>
      <SubmitForm />
    </section>
  );
}
