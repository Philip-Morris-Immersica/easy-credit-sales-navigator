"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { signIn, signOut } from "@/auth";
import db from "@/db";
import { users } from "@/db/schema";
import { normalizeName } from "@/lib/names";

export async function registerUser(email: string, password: string, name: string) {
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .then((r) => r[0]);

  if (existing) {
    return { error: "Потребител с този имейл вече съществува." };
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const itEmail = process.env.INITIAL_IT_EMAIL?.toLowerCase();
  const role = itEmail && email.toLowerCase() === itEmail ? "it" : "user";

  const cleanName = normalizeName(name);

  await db.insert(users).values({
    email: email.toLowerCase(),
    name: cleanName,
    passwordHash,
    role,
  });

  return { success: true };
}

export async function loginWithCredentials(email: string, password: string, callbackUrl?: string) {
  try {
    await signIn("credentials", {
      email,
      password,
      redirectTo: callbackUrl ?? "/",
    });
    return { success: true };
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("CredentialsSignin") || msg.includes("credentials")) {
      return { error: "Невалиден имейл или парола." };
    }
    // signIn throws NEXT_REDIRECT on success — rethrow it
    throw e;
  }
}

export async function logoutUser() {
  await signOut({ redirectTo: "/login" });
}

export type LoginFailureReason =
  | "no-user"
  | "bad-password"
  | "oauth-only"
  | "deactivated"
  | "unknown";

/**
 * Verifies credentials server-side and returns a specific reason on failure, so
 * the UI can tell the user exactly what went wrong instead of relying on the
 * (opaque) Auth.js error result. Note: distinguishing "no user" from "wrong
 * password" allows email enumeration — acceptable here for an internal tool.
 */
export async function diagnoseLoginFailure(
  email: string,
  password: string
): Promise<{ reason: LoginFailureReason }> {
  const user = await db
    .select({ passwordHash: users.passwordHash, active: users.active })
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .then((r) => r[0]);

  if (!user) return { reason: "no-user" };
  if (!user.passwordHash) return { reason: "oauth-only" };

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) return { reason: "bad-password" };
  if (!user.active) return { reason: "deactivated" };

  return { reason: "unknown" };
}

/**
 * Reports which OAuth providers are actually configured (env vars present), so
 * the login UI only renders buttons that can succeed.
 */
export async function getEnabledOAuthProviders(): Promise<{
  google: boolean;
  microsoft: boolean;
}> {
  return {
    google: Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET),
    microsoft: Boolean(
      process.env.AUTH_MICROSOFT_ENTRA_ID_ID &&
        process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET
    ),
  };
}
