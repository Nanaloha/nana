import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
export const supabase = createClient("https://sqnkxbdmvrbqtjvvpeld.supabase.co", "sb_publishable_nq6AgR11AJ-h-aXCd5Nn9A_-DbYa8B5", {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
