// Endereço e chave pública (anon) do Supabase. A chave anon é feita para ficar no navegador;
// a proteção dos dados vem das regras de acesso (RLS) do script supabase/schema.sql.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://rzuupkhctgpqbadmpwan.supabase.co";
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "sb_publishable_e64tK4VKZvUjQHXXO1rQsA_rT4vg4-5";
