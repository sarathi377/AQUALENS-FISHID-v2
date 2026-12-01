import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('your-project')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseKey!)
  : null;

export interface SyncedUserProfile {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
}

/**
 * Ensures a Supabase Auth user has a row in `public.profiles` and returns their
 * authoritative role & profile info without overwriting an existing admin role.
 */
export async function syncSupabaseProfile(authUser: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, any>;
}): Promise<SyncedUserProfile> {
  const email = authUser.email || '';
  const fallbackName =
    (authUser.user_metadata?.name as string) || (email ? email.split('@')[0] : 'User');

  if (!supabase || !authUser.id) {
    return { id: authUser.id, name: fallbackName, email, role: 'user' };
  }

  try {
    const { data: existing, error: fetchError } = await supabase
      .from('profiles')
      .select('id, name, email, role')
      .eq('id', authUser.id)
      .maybeSingle();

    if (!fetchError && existing) {
      return {
        id: existing.id,
        name: existing.name || fallbackName,
        email: existing.email || email,
        role: existing.role === 'admin' ? 'admin' : 'user',
      };
    }

    // Create profile row if it doesn't exist yet (e.g. if trigger wasn't installed)
    const { data: inserted } = await supabase
      .from('profiles')
      .upsert(
        {
          id: authUser.id,
          name: fallbackName,
          email,
          role: 'user',
        },
        { onConflict: 'id', ignoreDuplicates: true }
      )
      .select('id, name, email, role')
      .maybeSingle();

    if (inserted) {
      return {
        id: inserted.id,
        name: inserted.name || fallbackName,
        email: inserted.email || email,
        role: inserted.role === 'admin' ? 'admin' : 'user',
      };
    }
  } catch {
    // Fall back gracefully if profiles table isn't created yet
  }

  return { id: authUser.id, name: fallbackName, email, role: 'user' };
}
