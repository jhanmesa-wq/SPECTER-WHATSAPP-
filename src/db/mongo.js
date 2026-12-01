const {
  MongoClient
} = require('mongodb');

const config =
  require('../config');

let client;
let db;

async function connectMongo() {
  if (!config.mongo.uri) {
    throw new Error(
      'MONGODB_URI no está configurado.'
    );
  }

  client =
    new MongoClient(
      config.mongo.uri,
      {
        maxPoolSize: 20,

        serverSelectionTimeoutMS:
          10000
      }
    );

  await client.connect();

  db =
    client.db(
      config.mongo.dbName
    );

  await db
    .collection(
      'whatsapp_accounts'
    )
    .createIndex(
      { clientId: 1 },
      { unique: true }
    );

  await db
    .collection(
      'whatsapp_accounts'
    )
    .createIndex(
      { phoneNumberId: 1 },
      {
        unique: true,
        sparse: true
      }
    );

  await db
    .collection(
      'whatsapp_accounts'
    )
    .createIndex({
      wabaId: 1
    });

  await db
    .collection(
      'whatsapp_accounts'
    )
    .createIndex({
      status: 1
    });
}

function getDb() {
  if (!db) {
    throw new Error(
      'MongoDB todavía no está conectado.'
    );
  }

  return db;
}

function getCollection(name) {
  return getDb()
    .collection(name);
}

async function closeMongo() {
  if (client) {
    await client.close();
  }
}

module.exports = {
  connectMongo,
  getDb,
  getCollection,
  closeMongo
};
