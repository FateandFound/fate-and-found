import { createClient } from "@supabase/supabase-js";

const rawSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

/**
 * Supabase project URLs must be an origin, not a REST/Auth endpoint.
 * Using URL.origin also safely removes accidental pasted paths, query strings,
 * fragments, and trailing slashes that otherwise produce invalid API URLs.
 */
function getSupabaseUrl(value: string | undefined): string | null {
  if (!value) return null;

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") {
      return null;
    }
    if (parsed.username || parsed.password) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export const supabaseUrl = getSupabaseUrl(rawSupabaseUrl);

export const supabaseConfigError = !rawSupabaseUrl || !supabaseKey
  ? "Supabase connection settings are missing. Check the NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY GitHub Actions secrets."
  : !supabaseUrl
    ? "The Supabase Project URL is invalid. Use the Project URL from Supabase → Project Settings → API."
    : !(
        supabaseKey.startsWith("sb_publishable_") ||
        supabaseKey.startsWith("eyJ")
      )
      ? "The Supabase key is not recognised. Use the Publishable key, never the Secret key."
      : "";

export const supabase = supabaseUrl && supabaseKey && !supabaseConfigError
  ? createClient(supabaseUrl, supabaseKey)
  : null;
