"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ONBOARDING_COOKIE } from "@/lib/onboarding";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string } | undefined;

async function getOrigin() {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

function readCredentials(formData: FormData) {
  return {
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  };
}

export async function authWithEmail(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  return formData.get("mode") === "signup"
    ? signUpWithEmail(formData)
    : signInWithEmail(formData);
}

async function signInWithEmail(formData: FormData): Promise<AuthState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(
    readCredentials(formData),
  );
  if (error) return { error: "אימייל או סיסמה שגויים" };
  redirect("/");
}

async function signUpWithEmail(formData: FormData): Promise<AuthState> {
  const { email, password } = readCredentials(formData);
  if (password.length < 8) return { error: "הסיסמה חייבת להכיל לפחות 8 תווים" };

  // Email confirmation is disabled in Supabase, so sign-up signs the user in directly.
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) return { error: error.message };

  if (!data.session) {
    // No session (e.g. the email already exists): fall back to a normal sign-in.
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) return { error: "החשבון כבר קיים, נסה/י להתחבר עם הסיסמה הנכונה" };
  }
  redirect("/");
}

export async function signInWithGoogle() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await getOrigin()}/auth/callback` },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).delete(ONBOARDING_COOKIE);
  redirect("/login");
}
