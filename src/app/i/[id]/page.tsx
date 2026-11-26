import { Suspense } from "react";
import { InvoiceScreen } from "./InvoiceScreen";

export const metadata = { title: "Счёт" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense><InvoiceScreen id={id} /></Suspense>;
}
