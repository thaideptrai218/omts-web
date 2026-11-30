"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { invoiceReturnsHref } from "@/features/quality-claims/claim-links";
import { Skeleton } from "@/features/operations/ui";
import { returnRepository } from "./repository";

const LIST = "/operations/sales-invoice-list";

/**
 * The old list "Trả hàng bán" is gone: returns are made and read on the invoice (Hóa đơn bán, tab "Trả hàng & khiếu nại"). The old address leads to the invoice list; a link with the code of a return
 * (`?code=TL000001`, from a notice or another screen) finds the invoice of that return and opens it on that tab.
 */
export function ReturnsRedirect() {
  const router = useRouter(), code = useSearchParams()?.get("code")?.trim() ?? "";
  useEffect(() => {
    if (!code) { router.replace(LIST); return; }
    const controller = new AbortController();
    void returnRepository.list({ search: code, page: "1", pageSize: "10" }, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      const found = result.status === "success" ? result.data.items.find((row) => row.code.toLowerCase() === code.toLowerCase()) : undefined;
      router.replace(found ? invoiceReturnsHref(found.invoiceCode) : LIST);
    });
    return () => controller.abort();
  }, [router, code]);
  return <Skeleton />;
}
