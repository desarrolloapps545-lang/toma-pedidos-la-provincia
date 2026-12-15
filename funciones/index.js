import { supabase } from './coneccion.js';

const form = document.getElementById('login-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const mensaje = document.getElementById('mensaje');
const btnLogin = document.getElementById('btn-login');
const togglePassword = document.getElementById('toggle-password');
const yearEl = document.getElementById('year');

yearEl.textContent = new Date().getFullYear();

function mostrarMensaje(texto, tipo = 'info') {
  mensaje.textContent = texto;
  mensaje.className = `mensaje mensaje-${tipo} visible`;
}

function limpiarMensaje() {
  mensaje.textContent = '';
  mensaje.className = 'mensaje';
}

function setCargando(cargando) {
  btnLogin.disabled = cargando;
  btnLogin.classList.toggle('is-loading', cargando);
}

togglePassword.addEventListener('click', () => {
  const visible = passwordInput.type === 'text';
  passwordInput.type = visible ? 'password' : 'text';
  togglePassword.textContent = visible ? 'Ver' : 'Ocultar';
  togglePassword.setAttribute('aria-pressed', String(!visible));
  togglePassword.setAttribute('aria-label', visible ? 'Mostrar contraseña' : 'Ocultar contraseña');
  passwordInput.focus();
});

async function redirigirSiAutenticado() {
  const { data: { session } } = await supabase.auth.getSession();
  if (session) {
    window.location.replace('inicio.html');
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  limpiarMensaje();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    mostrarMensaje('Completa el correo y la contraseña.', 'error');
    return;
  }

  setCargando(true);

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      console.error('Supabase auth error:', error);
      const msg = traducirError(error.message);
      mostrarMensaje(msg, 'error');
      return;
    }

    if (data.session) {
      mostrarMensaje('Ingreso exitoso. Redirigiendo…', 'ok');
      window.location.replace('inicio.html');
    }
  } catch (err) {
    console.error('Error de inicio de sesión:', err);
    mostrarMensaje('No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.', 'error');
  } finally {
    setCargando(false);
  }
});

function traducirError(message) {
  const m = (message || '').toLowerCase();
  if (m.includes('invalid login credentials') || m.includes('invalid_credentials')) return 'Correo o contraseña incorrectos.';
  if (m.includes('email not confirmed')) return 'Debes confirmar tu correo antes de ingresar.';
  if (m.includes('too many requests')) return 'Demasiados intentos. Espera un momento e inténtalo de nuevo.';
  if (m.includes('network') || m.includes('fetch')) return 'Error de red. Verifica tu conexión.';
  return message ? `No se pudo iniciar sesión: ${message}` : 'No se pudo iniciar sesión. Inténtalo de nuevo.';
}

redirigirSiAutenticado();
