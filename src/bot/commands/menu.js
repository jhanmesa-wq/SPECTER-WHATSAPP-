const config =
  require('../../config');

async function run(
  sock,
  jid
) {
  const texto = `👻 *${config.botName}* 👻

*Comandos públicos:*
> .menu - Ver este menú
> .freefire <uid> - Info Free Fire
> .webcam <url> - Detectar si web es IA
> .yt <link> - Descargar YouTube

*Ejemplo:*
> .yt https://www.youtube.com/watch?v=XXXX

*Prefijos:* .  #  !  /`;

  if (
    config.menuVideo
  ) {
    await sock.sendMessage(
      jid,
      {
        video: {
          url:
            config.menuVideo
        },

        caption:
          texto,

        footer:
          'SPECTER PERÚ 🇵🇪',

        buttons: [
          {
            buttonId:
              'canal',

            buttonText: {
              displayText:
                config.channelText
            }
          }
        ]
      }
    );

  } else {

    await sock.sendMessage(
      jid,
      {
        text:
          texto
      }
    );

    await sock.sendMessage(
      jid,
      {
        buttons: [
          {
            buttonId:
              'canal',

            buttonText: {
              displayText:
                config.channelText
            }
          }
        ],

        caption:
          'Selecciona una opción:',

        footer:
          'SPECTER BOT'
      }
    );
  }
}

module.exports = {
  run,
  ownerOnly:
    false
};
