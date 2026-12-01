const {
  default: makeWASocket,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  DisconnectReason,
} = require('@whiskeysockets/baileys');

const { getSessionPath } = require('../sessions/store');
const { handleMessage } = require('./handlers');
const pino = require('pino');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function startConnection(numero, callbacks = {}) {
  const onCode = typeof callbacks === 'function'
    ? callbacks
    : callbacks.onCode;

  const onStatus = typeof callbacks === 'object'
    ? callbacks.onStatus
    : undefined;

  const onSocket = typeof callbacks === 'object'
    ? callbacks.onSocket
    : undefined;

  const authPath = getSessionPath(numero);
  const { state, saveCreds } = await useMultiFileAuthState(authPath);

  // Obtiene la versión de WhatsApp Web más reciente soportada.
  // Sin esto, Baileys usa una versión fija interna que puede quedar
  // desactualizada y provocar "Connection Closed" al pedir el código.
  let waVersion;
  try {
    const { version } = await fetchLatestBaileysVersion();
    waVersion = version;
  } catch (error) {
    console.error(
      `[${numero}] No se pudo obtener la última versión de WhatsApp Web, usando la versión por defecto:`,
      error.message
    );
  }

  // Evita solicitar otro código durante una reconexión.
  let pairingCodeRequested = Boolean(state.creds.registered);
  let stopped = false;
  let reconnecting = false;
  let currentSocket = null;
  let reconnectAttempts = 0;
  let reconnectTimer = null;

  const updateStatus = (status, extra = {}) => {
    if (onStatus) {
      onStatus({ estado: status, ...extra });
    }
  };

  const createSocket = async (isReconnect = false) => {
    if (stopped || reconnecting) return currentSocket;

    reconnecting = true;

    try {
      const sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        browser: ['SPECTER BOT', 'Chrome', '1.0.0'],
        markOnlineOnConnect: false,
        syncFullHistory: false,
        ...(waVersion ? { version: waVersion } : {}),
      });

      currentSocket = sock;

      if (onSocket) onSocket(sock);

      sock.ev.on('creds.update', async () => {
        try {
          await saveCreds();

          if (state.creds.registered) {
            updateStatus('vinculado');
          }
        } catch (error) {
          console.error(
            `[${numero}] Error guardando credenciales:`,
            error.message
          );
        }
      });

      sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;

        for (const msg of messages || []) {
          if (!msg.message || msg.key?.fromMe) continue;

          try {
            await handleMessage(sock, msg);
          } catch (error) {
            console.error(
              `[${numero}] Error procesando mensaje:`,
              error.message
            );
          }
        }
      });

      sock.ev.on('connection.update', async ({
        connection,
        lastDisconnect
      }) => {

        if (connection === 'open') {
          reconnectAttempts = 0;
          updateStatus('vinculado');
          return;
        }

        if (connection !== 'close') return;

        const statusCode =
          lastDisconnect?.error?.output?.statusCode;

        const loggedOut =
          statusCode === DisconnectReason.loggedOut;

        if (loggedOut) {
          stopped = true;

          updateStatus('desvinculado', {
            error: 'La sesión fue cerrada desde WhatsApp.'
          });

          return;
        }

        if (stopped || reconnectTimer) return;

        updateStatus('reconectando');

        reconnecting = false;
        reconnectAttempts++;

        const delay = Math.min(
          15000,
          2000 * reconnectAttempts
        );

        reconnectTimer = setTimeout(async () => {
          reconnectTimer = null;

          if (!stopped) {
            try {
              await createSocket(true);
            } catch (error) {
              console.error(
                `[${numero}] Error reconectando:`,
                error.message
              );
            }
          }
        }, delay);
      });

      reconnecting = false;

      // SOLICITUD ÚNICA DE CÓDIGO.
      // Las reconexiones nunca generan otro código.
      if (
        !pairingCodeRequested &&
        !isReconnect &&
        !state.creds.registered
      ) {
        pairingCodeRequested = true;

        updateStatus('solicitando_codigo');

        await sleep(3000);

        if (!stopped && currentSocket === sock) {
          try {
            const code = await sock.requestPairingCode(numero);

            console.log(
              `Código de vinculación generado para ${numero}`
            );

            if (onCode) onCode(code);

            updateStatus('esperando_confirmacion');

          } catch (error) {
            console.error(
              `[${numero}] Error solicitando el código:`,
              error.message
            );

            updateStatus('error', {
              error: 'No se pudo solicitar el código. Comprueba la conexión e inténtalo nuevamente.'
            });
          }
        }
      }

      return sock;

    } catch (error) {
      reconnecting = false;

      updateStatus('error', {
        error: 'No se pudo iniciar la conexión de WhatsApp.'
      });

      throw error;
    }
  };

  if (state.creds.registered) {
    updateStatus('reconectando');
  }

  return createSocket(false);
}

module.exports = { startConnection };
