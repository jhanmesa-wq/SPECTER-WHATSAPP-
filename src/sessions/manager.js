const { startConnection } = require('../bot/connection');
const sessions = new Map(); // numero -> sock

async function crearSesion(numero, onCode) {
  if (sessions.has(numero)) return sessions.get(numero);
  const sock = await startConnection(numero, onCode);
  sessions.set(numero, sock);
  return sock;
}

function listarSesiones() {
  return [...sessions.keys()];
}

function getSesion(numero) {
  return sessions.get(numero);
}

module.exports = { crearSesion, listarSesiones, getSesion, sessions };
