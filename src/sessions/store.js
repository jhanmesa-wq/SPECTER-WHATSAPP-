const fs = require('fs');
const path = require('path');

function getSessionPath(numero) {
  const dir = path.join(__dirname, '../../sessions', numero);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

module.exports = { getSessionPath };
