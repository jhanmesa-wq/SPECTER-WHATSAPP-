const config = require('../../config');
async function run(sock, jid) {
  const texto = `👻 *${config.botName}* 👻

*Comandos públicos:*
> .menu - Ver este menú
> .freefire <uid> - Info Free Fire
> .webcam <url> - Detectar si web es IA
> .yt <link> - Descargar YouTube con botones

*Ejemplos:*
> .yt https://www.youtube.com/watch?v=XXXX

*Prefijos:* .  #  !  /`;

  await sock.sendMessage(jid, {
    video: { url: config.menuVideo },
    caption: texto,
    footer: 'SPECTER PERÚ 🇵🇪',
    buttons: [{ buttonId: 'canal', buttonText: { displayText: config.channelText }, type: 1 }],
    headerType: 4
  });
}
module.exports = { run, ownerOnly: false };
