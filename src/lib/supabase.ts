import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Variables de entorno estándar de Vite. Se configuran en .env.local (desarrollo)
// y en Vercel → Project → Settings → Environment Variables (producción).
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anonKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null;

/** Devuelve el cliente o lanza un error claro si faltan las variables de entorno. */
export function db(): SupabaseClient {
  if (!supabase) throw new Error('Supabase no está configurado (faltan VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).');
  return supabase;
}
