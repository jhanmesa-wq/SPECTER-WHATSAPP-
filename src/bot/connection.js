const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
} = require('@whiskeysockets/baileys');

const { getSessionPath } = require('../sessions/store');
const { handleMessage } = require('./handlers');
const pino = require('pino');

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));


/**
 * Inicia una conexión independiente de WhatsApp.
 *
 * Esta función está preparada para:
 * - múltiples números
 * - múltiples sesiones
 * - vinculación mediante código
 * - persistencia de credenciales
 * - reconexión automática
 * - evitar solicitar varios códigos simultáneamente
 */
async function startConnection(numero, callbacks = {}) {

  const onCode =
    typeof callbacks === 'function'
      ? callbacks
      : callbacks.onCode;

  const onStatus =
    typeof callbacks === 'object'
      ? callbacks.onStatus
      : undefined;

  const onSocket =
    typeof callbacks === 'object'
      ? callbacks.onSocket
      : undefined;


  /*
   * Cada número utiliza su propia carpeta.
   *
   * Ejemplo:
   *
   * sessions/
   *   51934085947/
   *   51987654321/
   *   51999999999/
   */
  const authPath = getSessionPath(numero);

  const {
    state,
    saveCreds
  } = await useMultiFileAuthState(authPath);


  /*
   * Variables de control de esta sesión.
   */
  let stopped = false;

  let currentSocket = null;

  let reconnectTimer = null;

  let reconnectAttempts = 0;

  let pairingCodeRequested =
    Boolean(state.creds.registered);

  let pairingCodeInProgress = false;


  /*
   * Actualiza el estado que recibe el servidor web.
   */
  const updateStatus = (status, extra = {}) => {

    if (onStatus) {

      onStatus({
        estado: status,
        ...extra
      });

    }

  };


  /*
   * Comprueba si realmente tenemos una sesión
   * autenticada y registrada.
   */
  const isRegistered = () => {

    return Boolean(
      state?.creds?.registered
    );

  };


  /*
   * Solicita el código de vinculación.
   *
   * IMPORTANTE:
   *
   * No se solicita simplemente después de 3 segundos.
   * Se espera a que Baileys indique que la conexión
   * está preparada mediante connection.update.
   */
  const requestPairingCode = async sock => {

    if (stopped) {
      return;
    }


    if (pairingCodeRequested) {
      return;
    }


    if (pairingCodeInProgress) {
      return;
    }


    if (isRegistered()) {
      pairingCodeRequested = true;
      return;
    }


    pairingCodeInProgress = true;


    try {

      updateStatus('solicitando_codigo');


      /*
       * Pequeña espera adicional para evitar pedir
       * el código durante una transición inicial del socket.
       */
      await sleep(1000);


      /*
       * Verificar nuevamente que este socket siga siendo
       * el socket activo.
       */
      if (
        stopped ||
        currentSocket !== sock
      ) {
        return;
      }


      /*
       * El número debe enviarse solamente con dígitos:
       *
       * correcto:
       * 51934085947
       *
       * incorrecto:
       * +51934085947
       * +51 934085947
       * 51-934085947
       */
      const phoneNumber =
        String(numero)
          .replace(/\D/g, '');


      if (
        !/^\d{8,15}$/.test(phoneNumber)
      ) {

        throw new Error(
          'El número de WhatsApp no tiene un formato válido.'
        );

      }


      console.log(
        `[${numero}] Solicitando código de vinculación...`
      );


      /*
       * IMPORTANTE:
       *
       * No se fuerza una versión de WhatsApp Web
       * mediante fetchLatestBaileysVersion().
       *
       * Baileys utiliza su versión compatible incorporada.
       *
       * Esto evita depender de una versión de WA Web
       * que puede estar desactualizada.
       */
      const code =
        await sock.requestPairingCode(
          phoneNumber
        );


      /*
       * Baileys devuelve normalmente un código
       * de 8 caracteres.
       */
      if (!code) {

        throw new Error(
          'WhatsApp no devolvió ningún código de vinculación.'
        );

      }


      pairingCodeRequested = true;


      console.log(
        `[${numero}] Código de vinculación generado: ${code}`
      );


      if (onCode) {
        onCode(code);
      }


      updateStatus(
        'esperando_confirmacion',
        {
          codigo: code
        }
      );


    } catch (error) {

      pairingCodeRequested = false;


      console.error(
        `[${numero}] Error solicitando código:`,
        error?.stack ||
        error?.message ||
        error
      );


      updateStatus(
        'error',
        {
          error:
            error?.message ||
            'No se pudo solicitar el código de vinculación.'
        }
      );


    } finally {

      pairingCodeInProgress = false;

    }

  };


  /*
   * Crea el socket.
   */
  const createSocket = async () => {

    if (stopped) {
      return null;
    }


    /*
     * Crear socket sin forzar una versión externa
     * de WhatsApp Web.
     */
    const sock =
      makeWASocket({

        auth: state,

        logger:
          pino({
            level: 'silent'
          }),

        /*
         * No utilizamos QR.
         */
        printQRInTerminal: false,

        /*
         * Identificación del cliente.
         */
        browser: [
          'SPECTER BOT',
          'Chrome',
          '1.0.0'
        ],

        /*
         * Evita marcar inmediatamente el teléfono
         * como conectado.
         */
        markOnlineOnConnect: false,

        /*
         * Evita sincronizar todo el historial.
         */
        syncFullHistory: false

      });


    currentSocket = sock;


    /*
     * Entregar el socket al administrador
     * de sesiones.
     */
    if (onSocket) {
      onSocket(sock);
    }


    /*
     * Guardar TODAS las modificaciones de credenciales.
     *
     * Esto es fundamental para que una sesión vinculada
     * pueda reconectarse posteriormente.
     */
    sock.ev.on(
      'creds.update',
      async () => {

        try {

          await saveCreds();


          if (isRegistered()) {

            updateStatus(
              'vinculado'
            );

          }

        } catch (error) {

          console.error(
            `[${numero}] Error guardando credenciales:`,
            error?.message ||
            error
          );

        }

      }
    );


    /*
     * Procesamiento de mensajes.
     */
    sock.ev.on(
      'messages.upsert',
      async ({ messages, type }) => {

        if (type !== 'notify') {
          return;
        }


        for (
          const msg of messages || []
        ) {

          if (
            !msg.message ||
            msg.key?.fromMe
          ) {
            continue;
          }


          try {

            await handleMessage(
              sock,
              msg
            );

          } catch (error) {

            console.error(
              `[${numero}] Error procesando mensaje:`,
              error?.message ||
              error
            );

          }

        }

      }
    );


    /*
     * Eventos principales de conexión.
     */
    sock.ev.on(
      'connection.update',
      async update => {

        const {
          connection,
          lastDisconnect,
          qr
        } = update;


        /*
         * ==================================================
         * SOCKET LISTO PARA SOLICITAR CÓDIGO
         * ==================================================
         *
         * La documentación actual de Baileys recomienda
         * utilizar el evento QR como señal de que el socket
         * ya está preparado para requestPairingCode().
         *
         * Aunque no vamos a mostrar el QR, el evento puede
         * utilizarse como disparador.
         */
        if (
          qr &&
          !isRegistered() &&
          !pairingCodeRequested
        ) {

          try {

            await requestPairingCode(
              sock
            );

          } catch (error) {

            console.error(
              `[${numero}] Error en el proceso de pairing:`,
              error?.message ||
              error
            );

          }

        }


        /*
         * También manejamos el estado connecting.
         *
         * Esto permite continuar funcionando en versiones
         * donde el evento QR pueda comportarse de forma
         * diferente.
         */
        if (
          connection === 'connecting' &&
          !isRegistered() &&
          !pairingCodeRequested
        ) {

          /*
           * No llamamos inmediatamente aquí si el evento QR
           * ya disparó la solicitud.
           *
           * La bandera pairingCodeInProgress evita
           * solicitudes duplicadas.
           */
          try {

            await requestPairingCode(
              sock
            );

          } catch (error) {

            console.error(
              `[${numero}] Error solicitando pairing durante connecting:`,
              error?.message ||
              error
            );

          }

        }


        /*
         * ==================================================
         * CONEXIÓN ABIERTA
         * ==================================================
         */
        if (
          connection === 'open'
        ) {

          reconnectAttempts = 0;

          pairingCodeRequested = true;

          pairingCodeInProgress = false;

          updateStatus(
            'vinculado'
          );


          console.log(
            `[${numero}] WhatsApp conectado correctamente.`
          );


          return;

        }


        /*
         * Si no está cerrada la conexión,
         * no necesitamos hacer nada más.
         */
        if (
          connection !== 'close'
        ) {

          return;

        }


        /*
         * ==================================================
         * CONEXIÓN CERRADA
         * ==================================================
         */
        const statusCode =
          lastDisconnect
            ?.error
            ?.output
            ?.statusCode;


        const errorMessage =
          lastDisconnect
            ?.error
            ?.message ||
          'Conexión cerrada';


        console.error(
          `[${numero}] Conexión cerrada.`,
          `Código: ${statusCode || 'desconocido'}`,
          `Mensaje: ${errorMessage}`
        );


        /*
         * 401 = sesión cerrada/revocada.
         *
         * En ese caso NO debemos entrar en un bucle
         * infinito de reconexión con las mismas credenciales.
         */
        const loggedOut =
          statusCode ===
          DisconnectReason.loggedOut;


        if (loggedOut) {

          stopped = true;

          pairingCodeRequested = false;

          pairingCodeInProgress = false;


          updateStatus(
            'desvinculado',
            {
              error:
                'La sesión fue cerrada desde WhatsApp. Debes iniciar una nueva vinculación.'
            }
          );


          console.error(
            `[${numero}] WhatsApp rechazó/cerró la sesión.`
          );


          return;

        }


        /*
         * Si ya se detuvo la sesión,
         * no reconectar.
         */
        if (stopped) {
          return;
        }


        /*
         * Evitar múltiples temporizadores
         * de reconexión.
         */
        if (reconnectTimer) {
          return;
        }


        /*
         * Para errores temporales sí se intenta
         * reconectar.
         */
        updateStatus(
          'reconectando'
        );


        reconnectAttempts++;


        /*
         * Backoff progresivo.
         *
         * 1er intento: 2 segundos
         * 2do intento: 4 segundos
         * 3er intento: 6 segundos
         * ...
         *
         * Máximo: 15 segundos.
         */
        const delay =
          Math.min(
            15000,
            2000 *
            reconnectAttempts
          );


        console.log(
          `[${numero}] Reconectando en ${delay} ms...`
        );


        /*
         * Si el socket se cerró antes de terminar
         * la vinculación, permitimos que la nueva
         * conexión vuelva a solicitar código.
         */
        if (!isRegistered()) {

          pairingCodeRequested = false;

        }


        reconnectTimer =
          setTimeout(
            async () => {

              reconnectTimer = null;


              if (stopped) {
                return;
              }


              try {

                await createSocket();


              } catch (error) {

                console.error(
                  `[${numero}] Error reconectando:`,
                  error?.message ||
                  error
                );

              }

            },
            delay
          );

      }
    );


    /*
     * Si ya existen credenciales registradas,
     * no debemos pedir otro código.
     */
    if (
      isRegistered()
    ) {

      pairingCodeRequested = true;

      updateStatus(
        'reconectando'
      );

    }


    return sock;

  };


  /*
   * Iniciar la primera conexión.
   */
  try {

    return await createSocket();

  } catch (error) {

    stopped = true;

    updateStatus(
      'error',
      {
        error:
          error?.message ||
          'No se pudo iniciar la conexión de WhatsApp.'
      }
    );


    throw error;

  }

}


module.exports = {
  startConnection
};
