import { supabase } from './coneccion.js';

const btnLogout = document.getElementById('btn-logout');

async function protegerPagina() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    window.location.replace('index.html');
    return null;
  }
  return session;
}

await protegerPagina();

if (btnLogout) {
  btnLogout.addEventListener('click', async () => {
    btnLogout.disabled = true;
    btnLogout.textContent = 'Saliendo…';
    await supabase.auth.signOut();
    window.location.replace('index.html');
  });
}

