module.exports = {
  botName:
    process.env.BOT_NAME ||
    'SPECTER BOT',

  port:
    Number(
      process.env.PORT ||
      3000
    ),

  prefixes: [
    '.',
    '#',
    '!',
    '/'
  ],

  menuVideo:
    process.env.MENU_VIDEO ||
    '',

  channelLink:
    process.env.CHANNEL_LINK ||
    'https://whatsapp.com/channel/tu-canal-aqui',

  channelText:
    process.env.CHANNEL_TEXT ||
    '📢 UNIRME AL CANAL',

  meta: {
    apiVersion:
      process.env.META_API_VERSION ||
      'v27.0',

    appId:
      process.env.META_APP_ID ||
      '',

    appSecret:
      process.env.META_APP_SECRET ||
      '',

    configId:
      process.env.META_CONFIG_ID ||
      '',

    webhookVerifyToken:
      process.env.META_WEBHOOK_VERIFY_TOKEN ||
      ''
  },

  mongo: {
    uri:
      process.env.MONGODB_URI ||
      '',

    dbName:
      process.env.MONGODB_DB_NAME ||
      'specterbot'
  },

  security: {
    encryptionKey:
      process.env.TOKEN_ENCRYPTION_KEY ||
      '',

    cookieName:
      process.env.SESSION_COOKIE_NAME ||
      'specter_client'
  }
};
