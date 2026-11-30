import { createClient } from '@supabase/supabase-js'

const runtime = globalThis.__LUCKYSTEEL_CONFIG__ || {}
const env = import.meta.env || {}
const url = env.VITE_SUPABASE_URL || runtime.VITE_SUPABASE_URL || runtime.SUPABASE_URL || runtime.supabaseUrl || ''
const anonKey = env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || runtime.VITE_SUPABASE_ANON_KEY || runtime.VITE_SUPABASE_PUBLISHABLE_KEY || runtime.SUPABASE_ANON_KEY || runtime.SUPABASE_PUBLISHABLE_KEY || runtime.supabaseAnonKey || runtime.supabasePublishableKey || ''

const aiGatewayUrl = String(env.VITE_AI_GATEWAY_URL || runtime.VITE_AI_GATEWAY_URL || '').trim()

export const isSupabaseConfigured = Boolean(url && anonKey)
export { aiGatewayUrl }
export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    })
  : null
