const crypto =
  require('crypto');

const {
  getCollection
} = require('../mongo');

const config =
  require('../../config');

function getKey() {
  const raw =
    config.security
      .encryptionKey;

  if (
    !/^[0-9a-fA-F]{64}$/
      .test(raw)
  ) {
    throw new Error(
      'TOKEN_ENCRYPTION_KEY debe contener exactamente 64 caracteres hexadecimales.'
    );
  }

  return Buffer.from(
    raw,
    'hex'
  );
}

function encryptToken(token) {
  const iv =
    crypto.randomBytes(12);

  const cipher =
    crypto.createCipheriv(
      'aes-256-gcm',
      getKey(),
      iv
    );

  const encrypted =
    Buffer.concat([
      cipher.update(
        token,
        'utf8'
      ),
      cipher.final()
    ]);

  const tag =
    cipher.getAuthTag();

  return [
    iv.toString('hex'),
    tag.toString('hex'),
    encrypted.toString('hex')
  ].join('.');
}

function decryptToken(value) {
  if (!value) {
    return '';
  }

  const [
    ivHex,
    tagHex,
    dataHex
  ] =
    value.split('.');

  const decipher =
    crypto.createDecipheriv(
      'aes-256-gcm',
      getKey(),
      Buffer.from(
        ivHex,
        'hex'
      )
    );

  decipher.setAuthTag(
    Buffer.from(
      tagHex,
      'hex'
    )
  );

  return Buffer.concat([
    decipher.update(
      Buffer.from(
        dataHex,
        'hex'
      )
    ),
    decipher.final()
  ].toString('utf8'));
}

async function upsertAccount(data) {
  const collection =
    getCollection(
      'whatsapp_accounts'
    );

  const now =
    new Date();

  const setData = {
    ...data,

    accessTokenEncrypted:
      encryptToken(
        data.accessToken
      ),

    updatedAt:
      now
  };

  delete setData.accessToken;

  await collection.updateOne(
    {
      clientId:
        data.clientId
    },

    {
      $set:
        setData,

      $setOnInsert: {
        createdAt:
          now
      }
    },

    {
      upsert:
        true
    }
  );

  return findByClientId(
    data.clientId
  );
}

async function findByClientId(
  clientId
) {
  const doc =
    await getCollection(
      'whatsapp_accounts'
    ).findOne({
      clientId
    });

  if (!doc) {
    return null;
  }

  if (
    doc.accessTokenEncrypted
  ) {
    doc.accessToken =
      decryptToken(
        doc.accessTokenEncrypted
      );
  }

  return doc;
}

async function findByPhoneNumberId(
  phoneNumberId
) {
  const doc =
    await getCollection(
      'whatsapp_accounts'
    ).findOne({
      phoneNumberId
    });

  if (!doc) {
    return null;
  }

  if (
    doc.accessTokenEncrypted
  ) {
    doc.accessToken =
      decryptToken(
        doc.accessTokenEncrypted
      );
  }

  return doc;
}

async function listByClientId(
  clientId
) {
  return getCollection(
    'whatsapp_accounts'
  )
    .find({
      clientId
    })
    .project({
      accessTokenEncrypted:
        0
    })
    .sort({
      updatedAt:
        -1
    })
    .toArray();
}

async function markStatus(
  phoneNumberId,
  status,
  extra = {}
) {
  await getCollection(
    'whatsapp_accounts'
  ).updateOne(
    {
      phoneNumberId
    },

    {
      $set: {
        status,
        ...extra,
        updatedAt:
          new Date()
      }
    }
  );
}

module.exports = {
  upsertAccount,
  findByClientId,
  findByPhoneNumberId,
  listByClientId,
  markStatus,
  encryptToken,
  decryptToken
};
