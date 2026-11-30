"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Skeleton } from "@/features/operations/ui";
import { claimsHref } from "./claim-links";

/** The old screen "Khiếu nại chất lượng" of the staff is the dialog of the Hóa đơn bán screen now; the old address (with `?code=KN000012` of a notice) opens it there. */
export function ClaimsRedirect() {
  const router = useRouter(), code = useSearchParams()?.get("code")?.trim() || undefined;
  useEffect(() => { router.replace(claimsHref(code)); }, [router, code]);
  return <Skeleton />;
}
