const express =
  require('express');

const path =
  require('path');

const crypto =
  require('crypto');

const config =
  require('../config');

const {
  completeEmbeddedSignup
} =
  require(
    '../meta/embedded-signup'
  );

const {
  findByPhoneNumberId,
  listByClientId
} =
  require(
    '../db/models/WhatsAppAccount'
  );

const {
  handleMetaMessage
} =
  require(
    '../bot/handlers'
  );

function ensureClientId(
  req,
  res
) {
  const name =
    config.security
      .cookieName;

  let value =
    req.headers.cookie
      ?.match(
        new RegExp(
          `(?:^|; )${name}=([^;]+)`
        )
      )?.[1];

  if (
    !value ||
    !/^[a-f0-9]{32}$/
      .test(value)
  ) {
    value =
      crypto
        .randomBytes(
          16
        )
        .toString(
          'hex'
        );

    res.setHeader(
      'Set-Cookie',

      `${name}=${value}; ` +
      `Path=/; ` +
      `HttpOnly; ` +
      `SameSite=Lax; ` +
      `Secure; ` +
      `Max-Age=31536000`
    );
  }

  return value;
}

function getClientId(
  req
) {
  const name =
    config.security
      .cookieName;

  return (
    req.headers.cookie
      ?.match(
        new RegExp(
          `(?:^|; )${name}=([^;]+)`
        )
      )?.[1] ||
    ''
  );
}

function startWeb() {
  const app =
    express();

  app.disable(
    'x-powered-by'
  );

  app.use(
    express.json({
      limit:
        '1mb',

      verify:
        (
          req,
          res,
          buf
        ) => {
          req.rawBody =
            Buffer.from(
              buf
            );
        }
    })
  );

  app.use(
    express.static(
      path.join(
        __dirname,
        '../../public'
      )
    )
  );

  app.get(
    '/health',
    (req, res) => {
      res.json({
        ok:
          true,

        service:
          config.botName,

        provider:
          'Meta WhatsApp Business Platform'
      });
    }
  );

  app.get(
    '/api/config',
    (req, res) => {
      res.json({
        appId:
          config.meta.appId,

        configId:
          config.meta.configId,

        apiVersion:
          config.meta.apiVersion
      });
    }
  );

  app.get(
    '/api/accounts',
    async (
      req,
      res
    ) => {
      const clientId =
        getClientId(
          req
        );

      if (!clientId) {
        const id =
          ensureClientId(
            req,
            res
          );

        return res.json({
          ok:
            true,

          clientId:
            id,

          accounts:
            []
        });
      }

      const accounts =
        await listByClientId(
          clientId
        );

      res.json({
        ok:
          true,

        clientId,

        accounts
      });
    }
  );

  app.post(
    '/api/meta/complete-signup',
    async (
      req,
      res
    ) => {
      try {
        const clientId =
          getClientId(
            req
          ) ||
          ensureClientId(
            req,
            res
          );

        const code =
          String(
            req.body?.code ||
            ''
          ).trim();

        const signupData =
          req.body?.signupData ||
          {};

        const account =
          await completeEmbeddedSignup({
            clientId,
            code,
            signupData
          });

        res.status(
          201
        ).json({
          ok:
            true,

          account: {
            id:
              account._id,

            wabaId:
              account.wabaId,

            phoneNumberId:
              account.phoneNumberId,

            phoneNumber:
              account.phoneNumber,

            verifiedName:
              account.verifiedName,

            status:
              account.status
          }
        });

      } catch (
        error
      ) {
        console.error(
          'Embedded Signup:',
          error
        );

        res.status(
          error.status ===
          400
            ? 400
            : 500
        ).json({
          ok:
            false,

          error:
            error.message
        });
      }
    }
  );

  /*
   * =============================================
   * VERIFICACIÓN DEL WEBHOOK DE META
   * =============================================
   */

  app.get(
    '/webhook',
    (
      req,
      res
    ) => {
      const mode =
        req.query[
          'hub.mode'
        ];

      const token =
        req.query[
          'hub.verify_token'
        ];

      const challenge =
        req.query[
          'hub.challenge'
        ];

      if (
        mode ===
          'subscribe' &&
        token ===
          config.meta
            .webhookVerifyToken
      ) {
        return res
          .status(200)
          .send(
            challenge
          );
      }

      return res
        .sendStatus(
          403
        );
    }
  );

  /*
   * =============================================
   * WEBHOOK POST
   * =============================================
   */

  app.post(
    '/webhook',
    async (
      req,
      res
    ) => {

      const signature =
        req.get(
          'X-Hub-Signature-256'
        );

      if (
        signature &&
        config.meta
          .appSecret &&
        req.rawBody
      ) {
        const expected =
          'sha256=' +
          crypto
            .createHmac(
              'sha256',
              config.meta
                .appSecret
            )
            .update(
              req.rawBody
            )
            .digest(
              'hex'
            );

        try {
          if (
            !crypto
              .timingSafeEqual(
                Buffer.from(
                  signature
                ),
                Buffer.from(
                  expected
                )
              )
          ) {
            return res
              .sendStatus(
                403
              );
          }

        } catch {
          return res
            .sendStatus(
              403
            );
        }
      }

      /*
       * Meta necesita recibir
       * rápidamente el 200.
       */
      res.sendStatus(
        200
      );

      try {
        for (
          const entry
          of req.body?.entry ||
          []
        ) {

          for (
            const change
            of entry?.changes ||
            []
          ) {

            const value =
              change?.value ||
              {};

            const phoneNumberId =
              value
                ?.metadata
                ?.phone_number_id;

            if (
              !phoneNumberId
            ) {
              continue;
            }

            /*
             * Buscamos en Mongo
             * qué cliente es dueño
             * de este número.
             */
            const account =
              await findByPhoneNumberId(
                phoneNumberId
              );

            if (!account) {
              console.warn(
                `Webhook recibido para phone_number_id no registrado: ${phoneNumberId}`
              );

              continue;
            }

            for (
              const message
              of value.messages ||
              []
            ) {
              await handleMetaMessage(
                account,
                message
              );
            }
          }
        }

      } catch (
        error
      ) {
        console.error(
          'Error procesando webhook:',
          error
        );
      }
    }
  );

  app.get(
    '*',
    (
      req,
      res
    ) => {
      res.sendFile(
        path.join(
          __dirname,
          '../../public/index.html'
        )
      );
    }
  );

  app.listen(
    config.port,
    '0.0.0.0',
    () => {
      console.log(
        `SPECTER BOT web escuchando en ${config.port}`
      );

      console.log(
        'Webhook: /webhook'
      );
    }
  );
}

module.exports = {
  startWeb
};
