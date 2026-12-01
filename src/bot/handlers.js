const config =
  require('../config');

const commands =
  require('./commands');

const {
  createMetaClient
} = require('../meta/messages');

function parseCommand(
  text
) {
  if (!text) {
    return null;
  }

  const t =
    String(text)
      .trim();

  const prefix =
    config.prefixes.find(
      p =>
        t.startsWith(p)
    );

  if (!prefix) {
    return null;
  }

  const body =
    t.slice(
      prefix.length
    ).trim();

  if (!body) {
    return null;
  }

  const parts =
    body.split(
      /\s+/
    );

  return {
    cmd:
      parts[0]
        .toLowerCase(),

    args:
      parts.slice(1)
  };
}

function getInteractiveId(
  message
) {
  return (
    message
      ?.interactive
      ?.button_reply
      ?.id ||

    message
      ?.interactive
      ?.list_reply
      ?.id ||

    null
  );
}

function getText(
  message
) {
  if (
    message?.type ===
    'text'
  ) {
    return (
      message.text?.body ||
      ''
    );
  }

  return (
    getInteractiveId(
      message
    ) ||
    ''
  );
}

function normalizeMessage(
  message
) {
  return {
    key: {
      remoteJid:
        message.from,

      fromMe:
        false,

      id:
        message.id
    },

    message: {
      conversation:
        getText(
          message
        )
    },

    originalMetaMessage:
      message
  };
}

async function handleMetaMessage(
  account,
  message
) {
  if (
    !account ||
    !message?.from
  ) {
    return;
  }

  const sock =
    createMetaClient(
      account
    );

  const jid =
    String(
      message.from
    );

  const sender =
    jid.replace(
      /\D/g,
      ''
    );

  const isOwner =
    false;

  const interactiveId =
    getInteractiveId(
      message
    );

  if (
    interactiveId &&
    interactiveId.startsWith(
      'yt|'
    )
  ) {
    const yt =
      require(
        './commands/yt'
      );

    return yt.handleButton(
      sock,
      jid,
      interactiveId
    );
  }

  const text =
    getText(
      message
    );

  const parsed =
    parseCommand(
      text
    );

  if (!parsed) {
    return;
  }

  const command =
    commands[
      parsed.cmd
    ];

  if (!command) {
    return;
  }

  if (
    command.ownerOnly &&
    !isOwner
  ) {
    return sock.sendMessage(
      jid,
      {
        text:
          '❌ Este comando es solo para el owner.'
      }
    );
  }

  try {
    await command.run(
      sock,
      jid,
      normalizeMessage(
        message
      ),
      parsed.args,
      {
        isOwner,
        sender,
        account
      }
    );

  } catch (
    error
  ) {
    console.error(
      `Error en comando ${parsed.cmd}:`,
      error
    );

    await sock.sendMessage(
      jid,
      {
        text:
          `❌ Error: ${
            error.message ||
            'Error desconocido'
          }`
      }
    );
  }
}

module.exports = {
  parseCommand,
  handleMetaMessage,
  getText,
  getInteractiveId
};
