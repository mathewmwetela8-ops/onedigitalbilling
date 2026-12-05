import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// A password-reset email link lands here with "type=recovery". Note it before the client reads the
// link, so the app asks for a new password straight after two-step sign-in.
if (typeof location !== 'undefined' && /type=recovery/.test(location.hash)) sessionStorage.setItem('od-set-password', '1');

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;
export const cloudEnabled = !!supabase;
