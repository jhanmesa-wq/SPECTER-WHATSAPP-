const config = require('../config');
const commands = require('./commands/index');

function parseCommand(text) {
  if (!text) return null;
  let t = text.trim();
  const prefix = config.prefixes.find(p => t.startsWith(p));
  if (!prefix) return null;
  let sinPrefijo = t.slice(prefix.length).trim().toLowerCase();
  const partes = sinPrefijo.split(/\s+/);
  return { cmd: partes[0], args: partes.slice(1) };
}

async function handleMessage(sock, msg) {
  const jid = msg.key.remoteJid;
  const sender = msg.key.participant || jid;
  const numeroSender = sender.replace(/[^0-9]/g, '');
  const isOwner = numeroSender === config.owner;

  // 1. SI ES UN BOTON DE YT, lo mandamos a yt.js
  const btnId = msg.message?.buttonsResponseMessage?.selectedButtonId
    || msg.message?.templateButtonReplyMessage?.selectedId;

  if (btnId && btnId.startsWith('yt|')) {
    const yt = require('./commands/yt');
    return await yt.handleButton(sock, jid, btnId);
  }

  // 2. SI ES COMANDO NORMAL
  const text = msg.message?.conversation || msg.message?.extendedTextMessage?.text || '';
  const parsed = parseCommand(text);
  if (!parsed) return;

  const command = commands[parsed.cmd];
  if (!command) return;

  if (command.ownerOnly && !isOwner) {
    return sock.sendMessage(jid, { text: '❌ Este comando es solo para el owner.' });
  }

  try {
    await command.run(sock, jid, msg, parsed.args, { isOwner, sender: numeroSender });
  } catch (e) {
    await sock.sendMessage(jid, { text: '❌ Error: ' + e.message });
  }
}

module.exports = { handleMessage, parseCommand };
