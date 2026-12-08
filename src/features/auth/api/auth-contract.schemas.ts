import { z } from "zod";

// Wire snapshot: omts-backend develop@48ae1e0. Not an application session.
export const apiIdSchema = z.guid();
export const apiTextSchema = z.string().regex(/\S/u);
export const subjectTypeSchema = z.enum([
  "SystemAdministrator",
  "CooperativeOwner",
  "Staff",
  "Trader",
]);

export const loginRequestSchema = z.strictObject({
  identifier: apiTextSchema.max(254),
  password: z.string().min(1).max(128),
  clientType: z.literal("Web"),
  deviceName: z.string().optional(),
  // Random id of this browser, base64url. The API only uses it to group sessions into devices.
  deviceId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/).optional(),
});

// "Đăng nhập bằng Zalo": the code Zalo sent back and the PKCE verifier this browser's flow cookie kept (RFC 7636).
export const zaloWebLoginRequestSchema = z.strictObject({
  code: z.string().min(1).max(2048),
  codeVerifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/),
  deviceId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/).optional(),
});

export const authTokensSchema = z.object({
  accessToken: apiTextSchema,
  accessTokenExpiresAt: z.iso.datetime({ offset: true }),
  refreshToken: apiTextSchema,
  refreshTokenExpiresAt: z.iso.datetime({ offset: true }),
  accountId: apiIdSchema,
  displayName: apiTextSchema,
  subjectType: subjectTypeSchema,
  mustChangePassword: z.boolean(),
  phoneVerificationRequired: z.boolean(),
  // False when the API answered a token it had just replaced: keep the refresh token you hold.
  refreshTokenRotated: z.boolean(),
});

export const refreshRequestSchema = z.strictObject({
  refreshToken: apiTextSchema.max(512),
});

export const currentIdentitySchema = z.object({
  accountId: apiIdSchema,
  sessionId: apiIdSchema,
  username: apiTextSchema,
  subjectType: subjectTypeSchema,
});

// The two steps GET /api/me reports as still owed, from the same state as the API account gate.
export const onboardingStateSchema = z.object({
  mustChangePassword: z.boolean(),
  phoneVerificationRequired: z.boolean(),
});

export type AuthTokensDto = z.infer<typeof authTokensSchema>;
export type CurrentIdentityDto = z.infer<typeof currentIdentitySchema>;
