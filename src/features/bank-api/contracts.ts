import { z } from "zod";
export const receivingAccountSchema = z.object({ account: z.object({ cashAccountId: z.guid(), bankBin: z.string(), bankName: z.string(), accountNumber: z.string(), accountHolderName: z.string(), acceptedAt: z.iso.datetime({ offset: true }) }).nullable(), rowVersion: z.string().min(1) });
/** The receiving account is one of the cash book's bank accounts: the request only names it. */
export const saveReceivingAccountSchema = z.strictObject({ cashAccountId: z.guid(), confirmAccount: z.boolean(), rowVersion: z.string().min(1) });
export type ReceivingAccount = z.infer<typeof receivingAccountSchema>;
