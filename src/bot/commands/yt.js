// .yt <link youtube>
// .yt , #yt , !yt , /yt

const BASE_URL = 'https://p.savenow.to';
const API_KEY = 'dfcb6d76f2f6a9894gjkege8a4ab232222';
const REFERER = 'https://en.loader.to/';

const FORMATS = ['mp3','m4a','144','240','360','480','720','1080','1440','4k'];

const HEADERS = {
  accept: '*/*',
  'accept-language': 'es-ES,es;q=0.9',
  'cache-control': 'no-cache',
  pragma: 'no-cache',
  referer: REFERER
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function request(url) {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30000) });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { throw new Error(`Respuesta API no válida (HTTP ${res.status})`); }
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function getDownload(url, format = '720') {
  if (!isYouTubeUrl(url)) throw new Error('URL de YouTube no válida');
  format = String(format).toLowerCase();
  if (!FORMATS.includes(format)) throw new Error(`Formato no válido. Opciones: ${FORMATS.join(', ')}`);

  const params = new URLSearchParams({ format, url, apikey: API_KEY, add_info: '1' });
  const data = await request(`${BASE_URL}/api/v2/download?${params}`);
  if (!data.success) throw new Error(data.error || 'No se pudo iniciar la descarga');
  if (data.url || data.download_url) return createResult(data, data, format);
  if (!data.id) throw new Error('ID de descarga no encontrado');
  return pollDownload(data, format);
}

async function pollDownload(initial, format) {
  for (let i = 1; i <= 60; i++) {
    const params = new URLSearchParams({ id: initial.id, _: Date.now().toString() });
    const data = await request(`${BASE_URL}/api/progress?${params}`);
    if (data.download_url || data.url) return createResult(initial, data, format);
    if (data.error || /fail|error/i.test(data.text || '')) throw new Error(data.text || data.error || 'Descarga falló');
    await sleep(1500);
  }
  throw new Error('Timeout, intenta de nuevo');
}

function createResult(initial, data, format) {
  return {
    title: initial.info?.title || 'Video YouTube',
    thumbnail: initial.info?.image || null,
    format,
    url: data.download_url || data.url || initial.download_url || initial.url
  };
}

function isYouTubeUrl(url) {
  try {
    const p = new URL(url);
    return ['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be','www.youtu.be'].includes(p.hostname.toLowerCase());
  } catch { return false; }
}

// PASO 1: Usuario manda .yt <link> -> muestra botones
async function run(sock, jid, msg, args) {
  const url = args[0];
  if (!url) {
    return sock.sendMessage(jid, { text: '❌ Manda el link\n\n*Ejemplo:*\n.yt https://www.youtube.com/watch?v=XXXX' });
  }
  if (!isYouTubeUrl(url)) {
    return sock.sendMessage(jid, { text: '❌ Ese no es un link de YouTube válido' });
  }

  await sock.sendMessage(jid, { text: '🔍 Buscando video, espera...' });

  // Sacamos el título con formato 360 para que sea rápido
  let titulo = 'Video YouTube';
  let thumb = null;
  try {
    const info = await getDownload(url, '360');
    titulo = info.title;
    thumb = info.thumbnail;
  } catch {}

  const texto = `🎬 *YOUTUBE DOWNLOADER* 🎬\n\n*Titulo:* ${titulo}\n*Link:* ${url}\n\n👇 *Elige la calidad:*`;

  // Guardamos el link en el buttonId: yt|formato|link
  const botones = [
    { buttonId: `yt|mp3|${url}`, buttonText: { displayText: '🎵 MP3 Audio' }, type: 1 },
    { buttonId: `yt|360|${url}`, buttonText: { displayText: '📱 360p' }, type: 1 },
    { buttonId: `yt|720|${url}`, buttonText: { displayText: '🎥 720p HD' }, type: 1 },
    { buttonId: `yt|1080|${url}`, buttonText: { displayText: '🔥 1080p Full HD' }, type: 1 },
    { buttonId: `yt|4k|${url}`, buttonText: { displayText: '💎 4K Ultra' }, type: 1 },
  ];

  await sock.sendMessage(jid, {
    image: thumb ? { url: thumb } : undefined,
    caption: texto,
    footer: 'SPECTER PERÚ 🇵🇪 - Toca un botón',
    buttons: botones,
    headerType: thumb ? 4 : 1
  });
}

// PASO 2: Usuario toca un botón -> descarga en esa calidad
async function handleButton(sock, jid, buttonId) {
  // buttonId viene como "yt|720|https://..."
  const partes = buttonId.split('|');
  const format = partes[1];
  const url = partes.slice(2).join('|');

  await sock.sendMessage(jid, { text: `⏳ Descargando en *${format.toUpperCase()}*...\nEsto puede tardar 30 seg - 1 min` });

  try {
    const res = await getDownload(url, format);
    const esAudio = ['mp3','m4a'].includes(format.toLowerCase());

    const texto = `✅ *LISTO - ${format.toUpperCase()}*\n\n*Titulo:* ${res.title}\n*Formato:* ${format}\n\n👇 *Link de descarga:*\n${res.url}\n\n> El link expira en unos minutos, descárgalo rápido`;

    await sock.sendMessage(jid, { text: texto });

    // Si es video, también intenta mandarlo directo
    if (!esAudio) {
      try {
        await sock.sendMessage(jid, { video: { url: res.url }, caption: `${res.title} - ${format}` });
      } catch {}
    } else {
      try {
        await sock.sendMessage(jid, { audio: { url: res.url }, mimetype: 'audio/mp4', fileName: `${res.title}.mp3` });
      } catch {}
    }

  } catch (e) {
    await sock.sendMessage(jid, { text: `❌ Error descargando en ${format}\n${e.message}` });
  }
}

module.exports = { run, handleButton, ownerOnly: false };
