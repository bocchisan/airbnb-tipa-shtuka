import { notFound } from "next/navigation";
import { adminId } from "./auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Админка" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await adminId())) notFound();
  return children;
}
