import { AdminPageHeader } from "@/components/admin-page-header";
import { getAllMessageTemplates } from "@/lib/message-templates";
import { TemplateEditor } from "./template-editor";
import Link from "next/link";
import { History } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AdminTemplatesPage() {
  const templates = await getAllMessageTemplates();

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <AdminPageHeader
        title="ข้อความแจ้งเตือน LINE"
        description="ข้อความอัตโนมัติที่ส่งหาลูกค้าและแอดมิน"
        action={
          <Link
            href="/admin/notifications"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#ddd4c8] bg-white px-3.5 text-sm font-medium text-[#3d3229] transition-colors hover:bg-[#f7f4ef]"
          >
            <History className="h-4 w-4" aria-hidden="true" /> ประวัติการส่ง
          </Link>
        }
      />

      <TemplateEditor initialTemplates={templates} />
    </div>
  );
}
