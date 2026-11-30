// Comunicación con la puerta (Api.gs). Todas las pantallas usan Api.llamar(accion, datos).
window.Api = (function () {
  const CLAVE = 'taller_sesion';

  function sesion() {
    try { return JSON.parse(localStorage.getItem(CLAVE) || 'null'); } catch (e) { return null; }
  }
  function guardarSesion(s) { localStorage.setItem(CLAVE, JSON.stringify(s)); }
  function borrarSesion() { localStorage.removeItem(CLAVE); }

  async function llamar(accion, datos) {
    const s = sesion();
    const cuerpo = Object.assign({ accion: accion, token: s ? s.token : undefined }, datos || {});
    let r;
    try {
      // text/plain evita la verificación previa del navegador (CORS) con Google
      const resp = await fetch(window.TALLER_CONFIG.API_URL, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(cuerpo)
      });
      r = await resp.json();
    } catch (e) {
      throw new Error('Sin conexión con el sistema. Revisa tu internet e intenta de nuevo.');
    }
    if (r.sesion === false) { borrarSesion(); window.dispatchEvent(new Event('sesion-vencida')); }
    if (!r.ok) throw new Error(r.error || 'Ocurrió un error.');
    return r;
  }

  return { llamar: llamar, sesion: sesion, guardarSesion: guardarSesion, borrarSesion: borrarSesion };
})();
