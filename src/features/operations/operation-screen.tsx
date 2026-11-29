"use client";
import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useApiWorkspace } from "@/features/api-workspace/api-workspace-shell";
import { operationAllowed, type OperationArea } from "./permissions";
import { WaterScreen } from "./water-screen";
import { PurchaseRequestsScreen } from "./new-module-screens";
import { CustomerPaymentsScreen } from "@/features/customer-payments/payments-screen";
import { SalesInvoiceListScreen } from "@/features/sales-invoice-list/invoice-list-screen";
import { ClaimReportScreen } from "@/features/quality-claims/claim-report-screen";
import { ClaimsRedirect } from "@/features/quality-claims/claims-redirect";
import { ReturnsRedirect } from "@/features/sales-returns/returns-redirect";
import { PayrollScreen } from "@/features/payroll/payroll-screen";
import { LaborCostsScreen } from "@/features/labor-costs/labor-costs-screen";
import { SalesPerformanceScreen } from "@/features/sales-reports/sales-performance-screen";
import { CustomerReportScreen } from "@/features/sales-reports/customer-report-screen";
import { EndOfDayReportScreen } from "@/features/sales-reports/end-of-day-report-screen";
import { ProductReportScreen } from "@/features/sales-reports/product-report-screen";
import { SupplierReportScreen } from "@/features/sales-reports/supplier-report-screen";
import { FinancialReportScreen } from "@/features/sales-reports/financial-report-screen";
import { PriceTrendScreen } from "@/features/sales-reports/price-trend-screen";
import { AfterSalesIssuesScreen } from "@/features/sales-reports/after-sales-issues-screen";
import { LotTracingScreen } from "@/features/lot-tracing/lot-tracing-screen";
import { HarvestYieldScreen } from "@/features/harvest-yield/yield-screen";
import { SalesInvoiceScreen } from "@/features/sales-invoices/invoice-screen";
import { ProductsScreen } from "@/features/sales-api/products-screen";
import { WorkforceScreen } from "./workforce-screen";
import { MyWorkScreen } from "./my-work-screen";
import { CyclesRedirect } from "@/features/cycles-api/cycles-redirect";
import { CultivationRecordsScreen } from "@/features/cultivation-api/records-screen";
import { JobTypesScreen } from "@/features/labor-api/job-types-screen";
import { PaymentsV2Screen } from "@/features/purchasing-v2/screens";
import { LegacyReceiptsRedirect } from "@/features/purchase-documents/legacy-redirects";
import { SEED_LOTS_PATH } from "@/features/input-items/stock-kind";
function ScreenRedirect({ to }: { to: string }) {
  const router = useRouter();
  useEffect(() => { router.replace(to); }, [router, to]);
  return null;
}
export function OperationScreen({ area }: { area: OperationArea }) {
  const context = useApiWorkspace();
  if (!operationAllowed(area, context.identity, context.permissions.functionPermissions)) return <p role="alert">Bạn không có quyền xem chức năng này.</p>;
  // The receipts are split into Nhập giống and Nhập vật tư; the old address moves to the screen of the receipt's kind.
  if (area === "purchase-receipts") return <Suspense><LegacyReceiptsRedirect /></Suspense>;
  if (area === "seed-lots") return <ScreenRedirect to={SEED_LOTS_PATH} />;
  if (area === "supplier-payments") return <PaymentsV2Screen />;
  if (area === "job-types") return <JobTypesScreen />;
  if (area === "cultivation-cycles") return <Suspense><CyclesRedirect /></Suspense>;
  if (area === "seeding" || area === "material-usages" || area === "harvest") return <CultivationRecordsScreen area={area} />;
  // Only a trader reads the plain list here; the catalogue for everyone else is /sales/products.
  if (area === "sales-products") return context.identity.subjectType === "Trader" ? <ProductsScreen /> : <ScreenRedirect to="/sales/products" />;
  if (area === "sales-invoices") return <SalesInvoiceScreen />;
  if (area === "customer-payments") return <CustomerPaymentsScreen />;
  if (area === "harvest-yield") return <HarvestYieldScreen />;
  if (area === "lot-tracing") return <Suspense><LotTracingScreen /></Suspense>;
  if (area === "sales-invoice-list") return <SalesInvoiceListScreen />;
  if (area === "claim-reports") return <ClaimReportScreen />;
  // The claims of the staff are the dialog of the invoice list and the returns are made on the invoice: the old addresses lead there.
  if (area === "quality-claims") return <Suspense><ClaimsRedirect /></Suspense>;
  if (area === "sales-returns") return <Suspense><ReturnsRedirect /></Suspense>;
  if (area === "payroll") return <Suspense><PayrollScreen /></Suspense>;
  // Wages are paid from the sheet, the payslip or the employee's debt tab; the old address opens the sheets.
  if (area === "payroll-payments") return <ScreenRedirect to="/operations/payroll" />;
  if (area === "labor-costs") return <LaborCostsScreen />;
  if (area === "sales-report") return <SalesPerformanceScreen />;
  if (area === "customer-report") return <CustomerReportScreen />;
  if (area === "end-of-day-report") return <EndOfDayReportScreen />;
  if (area === "product-report") return <ProductReportScreen />;
  if (area === "supplier-report") return <SupplierReportScreen />;
  if (area === "financial-report") return <FinancialReportScreen />;
  if (area === "price-trend-report") return <PriceTrendScreen />;
  if (area === "after-sales-report") return <AfterSalesIssuesScreen />;
  if (area === "purchase-requests") return <PurchaseRequestsScreen />;
  if (area === "workforce") return <WorkforceScreen />;
  if (area === "my-work") return <MyWorkScreen />;
  return <WaterScreen />;
}
