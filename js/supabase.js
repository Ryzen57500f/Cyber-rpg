/* ===== Supabase клиент (Этап 6: мультиплеер) ===== */
// Замените placeholder-значения на реальные из Supabase Dashboard → Settings → API
const SUPABASE_URL = 'https://vluaywujmmgusirlptoa.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_kZBLfEtrZsxElefXSadZCA_xxZAGMNm';

let sbClient = null;

function initSupabase(){
  if(!window.supabase){
    console.warn('Supabase клиент не загружен. Проверьте script-тег в index.html.');
    return null;
  }
  if(!sbClient){
    sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return sbClient;
}

function getSupabase(){
  if(!sbClient) sbClient = initSupabase();
  return sbClient;
}

/* Получить текущую сессию (access_token для авторизации на сервере) */
async function getSession(){
  const sb = getSupabase();
  if(!sb) return null;
  const { data: { session }, error } = await sb.auth.getSession();
  if(error || !session) return null;
  return session;
}
