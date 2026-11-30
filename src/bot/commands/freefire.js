// Funciona con: .freefire , #freefire , !freefire , /freefire
// También: . freefire , . Freefire , . FREEFIRE

async function cekFreeFire(uid) {
  try {
    if (!uid) return { status: false, message: 'UID vacío' };
    const res = await fetch(
      `https://adenpedia.my.id/update01/info.php?uid=${encodeURIComponent(uid.trim())}`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36',
          Referer: 'https://adenpedia.my.id/update01/'
        }
      }
    );
    return await res.json();
  } catch (error) {
    return { status: false, message: error.message };
  }
}

async function run(sock, jid, msg, args) {
  const uid = args[0];
  if (!uid) {
    return sock.sendMessage(jid, {
      text: '❌ Escribe el UID\n\n*Ejemplo:*\n.freefire 6660807748'
    });
  }

  await sock.sendMessage(jid, { text: `🔍 Buscando UID *${uid}*...` });

  const data = await cekFreeFire(uid);

  if (!data || data.status === false) {
    return sock.sendMessage(jid, { text: `❌ No se encontró el UID *${uid}*\n${data?.message || 'Intenta de nuevo'}` });
  }

  const info = data.data || data.result || data;
  const nick = info.nickname || info.name || info.username || 'Sin nombre';
  const nivel = info.level || info.lv || '?';
  const region = info.region || info.server || '?';
  const likes = info.likes || info.like || '?';
  const exp = info.exp || info.experience || '?';

  const texto = `🎮 *FREE FIRE - INFO DE CUENTA* 🎮

*UID:* ${uid}
*Nick:* ${nick}
*Nivel:* ${nivel}
*Región:* ${region}
*Likes:* ${likes}
*Exp:* ${exp}

> Bot: SPECTER PERÚ 🇵🇪`;

  await sock.sendMessage(jid, { text: texto });
}

module.exports = { run, ownerOnly: false };
