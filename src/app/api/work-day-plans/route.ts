import { connection } from "next/server";
import { handleWorkDayPlans } from "@/server/work-day-plans/work-day-plans-http";
export async function GET(request: Request) { await connection(); return handleWorkDayPlans(request); }
export const POST = (request: Request) => handleWorkDayPlans(request);
