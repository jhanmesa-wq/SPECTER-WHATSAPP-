// Comando: .webcam <url>
// Tambien: #webcam , !webcam , /webcam
// Tambien: . webcam , . Webcam

const API = 'https://www.sniffslop.com/api/scan';
const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';

function isValidUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol);
  } catch {
    return false;
  }
}

async function scan(url) {
  if (!url) throw new Error('URL vacía');
  url = url.trim();
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  if (!isValidUrl(url)) throw new Error('URL no válida');

  const response = await fetch(API, {
    method: 'POST',
    headers: {
      accept: '*/*',
      'accept-language': 'es-ES,es;q=0.9',
      'content-type': 'application/json',
      origin: 'https://www.sniffslop.com',
      referer: 'https://www.sniffslop.com/',
      'user-agent': UA
    },
    body: JSON.stringify({ url }),
    signal: AbortSignal.timeout(120000)
  });

  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }

  if (!response.ok) {
    const message = typeof data === 'string' ? data.slice(0, 500) : data?.error || JSON.stringify(data);
    if (response.status === 422 && /not reachable/i.test(String(message))) {
      throw new Error('La web no se puede alcanzar.');
    }
    throw new Error(`Scan falló (HTTP ${response.status}): ${message}`);
  }

  if (!data || typeof data !== 'object' || typeof data.score === 'undefined') {
    throw new Error('Respuesta de la API no válida.');
  }

  return { status: true, result: data };
}

async function run(sock, jid, msg, args) {
  const url = args[0];

  if (!url) {
    return sock.sendMessage(jid, {
      text: '❌ Escribe una web para escanear\n\n*Ejemplo:*\n.webcam https://ejemplo.com\n.webcam google.com'
    });
  }

  await sock.sendMessage(jid, { text: `🔍 Escaneando web...\n🌐 *${url}*\n\nEsto puede tardar hasta 1 minuto, espera...` });

  try {
    const { result } = await scan(url);

    const score = result.score ?? result.ai_score ?? '?';
    const verdict = result.verdict || result.label || result.conclusion || 'Sin veredicto';
    const detalles = result.details || result.reason || result.explanation || '';
    const porcentaje = typeof score === 'number' ? Math.round(score) : score;

    // Barra de IA
    let barra = '▓▓▓▓▓▓▓▓▓▓';
    if (typeof porcentaje === 'number') {
      const llenos = Math.round(porcentaje / 10);
      barra = '▓'.repeat(llenos) + '░'.repeat(10 - llenos);
    }

    let nivel = '🟢 Probablemente humano';
    if (porcentaje >= 70) nivel = '🔴 Probablemente IA';
    else if (porcentaje >= 40) nivel = '🟡 Mezcla humano + IA';

    const texto = `🌐 *SCAN WEBCAM - DETECTOR IA* 🌐

*Web:* ${url}
*Puntaje IA:* ${porcentaje}%
${barra}
*Nivel:* ${nivel}
*Veredicto:* ${verdict}
${detalles ? `\n*Detalle:* ${detalles}` : ''}

> Escaneado con SniffSlop
> Bot: SPECTER PERÚ 🇵🇪`;

    await sock.sendMessage(jid, { text: texto });

  } catch (e) {
    await sock.sendMessage(jid, { text: `❌ No se pudo escanear\n${e.message}` });
  }
}

module.exports = { run, ownerOnly: false };
