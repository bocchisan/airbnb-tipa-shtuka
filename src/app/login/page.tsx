"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { BackBar } from "@/components/BackBar";
import { PhoneAuth } from "@/components/PhoneAuth";
import { safeNext } from "@/lib/format";

function Login() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  return (
    <main className="screen">
      <BackBar href="/" />
      <PhoneAuth onDone={() => { router.replace(next); router.refresh(); }} />
    </main>
  );
}

export default function LoginPage() {
  return <Suspense><Login /></Suspense>;
}
