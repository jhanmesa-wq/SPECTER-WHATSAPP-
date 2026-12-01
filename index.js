
require('dotenv').config();

const { connectMongo } = require('./src/db/mongo');
const { startWeb } = require('./src/web/server');

async function main() {
  await connectMongo();

  startWeb();

  console.log(
    'SPECTER BOT - Meta WhatsApp Cloud API'
  );

  console.log(
    'MongoDB conectado.'
  );
}

main().catch((error) => {
  console.error(
    'No se pudo iniciar SPECTER BOT:',
    error
  );

  process.exit(1);
});
