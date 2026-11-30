const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const { getSessionPath } = require('../sessions/store');
const { handleMessage } = require('./handlers');
const pino = require('pino');

async function startConnection(numero, onCode) {
  const authPath = getSessionPath(numero);
  const { state, saveCreds } = await useMultiFileAuthState(authPath);

  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false,
    browser: ['SPECTER', 'Chrome', '1.0.0']
  });

  sock.ev.on('creds.update', saveCreds);

  // Si no está registrado, pide código de 8 dígitos
  if (!sock.authState.creds.registered) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(numero);
        console.log(`CODIGO PARA ${numero}: ${code}`);
        if (onCode) onCode(code);
      } catch (e) { console.log('Error pidiendo codigo:', e.message); }
    }, 3000);
  }

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message) return;
    await handleMessage(sock, msg);
  });

  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'close') {
      const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      if (shouldReconnect) startConnection(numero, onCode);
    }
  });

  return sock;
}

module.exports = { startConnection };
