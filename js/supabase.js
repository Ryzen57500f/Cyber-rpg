/* ===== Supabase клиент (Этап 6: мультиплеер) ===== */
// Замените placeholder-значения на реальные из Supabase Dashboard → Settings → API
const SUPABASE_URL = 'https://vluaywujmmgusirlptoa.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_kZBLfEtrZsxElefXSadZCA_xxZAGMNm';

let supabase = null;

function initSupabase(){
  if(!window.supabase){
    console.warn('Supabase клиент не загружен. Проверьте script-тег в index.html.');
    return null;
  }
  if(!supabase){
    supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return supabase;
}

function getSupabase(){
  if(!supabase) supabase = initSupabase();
  return supabase;
}
