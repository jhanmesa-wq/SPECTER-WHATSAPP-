const {
  sendMessage
} = require('./client');

function getToken(
  account
) {
  if (
    !account?.accessToken
  ) {
    throw new Error(
      'La cuenta de WhatsApp no tiene access token.'
    );
  }

  if (
    !account?.phoneNumberId
  ) {
    throw new Error(
      'La cuenta de WhatsApp no tiene phone_number_id.'
    );
  }

  return account.accessToken;
}

function createMetaClient(
  account
) {
  const token =
    getToken(
      account
    );

  const phoneNumberId =
    account.phoneNumberId;

  return {
    async sendMessage(
      to,
      content
    ) {
      if (!content) {
        return null;
      }

      if (
        typeof content.text ===
        'string'
      ) {
        return sendMessage(
          phoneNumberId,
          token,
          {
            to,

            type:
              'text',

            text: {
              preview_url:
                true,

              body:
                content.text
            }
          }
        );
      }

      if (
        content.image?.url
      ) {
        return sendMessage(
          phoneNumberId,
          token,
          {
            to,

            type:
              'image',

            image: {
              link:
                content.image.url,

              ...(content.caption
                ? {
                    caption:
                      content.caption
                  }
                : {})
            }
          }
        );
      }

      if (
        content.video?.url
      ) {
        return sendMessage(
          phoneNumberId,
          token,
          {
            to,

            type:
              'video',

            video: {
              link:
                content.video.url,

              ...(content.caption
                ? {
                    caption:
                      content.caption
                  }
                : {})
            }
          }
        );
      }

      if (
        content.audio?.url
      ) {
        return sendMessage(
          phoneNumberId,
          token,
          {
            to,

            type:
              'audio',

            audio: {
              link:
                content.audio.url
            }
          }
        );
      }

      if (
        content.document?.url
      ) {
        return sendMessage(
          phoneNumberId,
          token,
          {
            to,

            type:
              'document',

            document: {
              link:
                content.document.url,

              ...(content.document.fileName
                ? {
                    filename:
                      content.document.fileName
                  }
                : {})
            }
          }
        );
      }

      if (
        Array.isArray(
          content.buttons
        )
      ) {
        const buttons =
          content.buttons
            .slice(0, 3)
            .map(
              button => ({
                type:
                  'reply',

                reply: {
                  id:
                    String(
                      button.buttonId ||
                      button.id
                    ),

                  title:
                    String(
                      button.buttonText
                        ?.displayText ||
                      button.title ||
                      button.id
                    ).slice(
                      0,
                      20
                    )
                }
              })
            );

        return sendMessage(
          phoneNumberId,
          token,
          {
            to,

            type:
              'interactive',

            interactive: {
              type:
                'button',

              body: {
                text:
                  String(
                    content.caption ||
                    content.text ||
                    'Selecciona una opción'
                  ).slice(
                    0,
                    1024
                  )
              },

              ...(content.footer
                ? {
                    footer: {
                      text:
                        String(
                          content.footer
                        ).slice(
                          0,
                          60
                        )
                    }
                  }
                : {}),

              action: {
                buttons
              }
            }
          }
        );
      }

      if (
        Array.isArray(
          content.listRows
        )
      ) {
        const rows =
          content.listRows
            .slice(0, 10)
            .map(
              row => ({
                id:
                  String(
                    row.id
                  ),

                title:
                  String(
                    row.title
                  ).slice(
                    0,
                    24
                  ),

                ...(row.description
                  ? {
                      description:
                        String(
                          row.description
                        ).slice(
                          0,
                          72
                        )
                    }
                  : {})
              })
            );

        return sendMessage(
          phoneNumberId,
          token,
          {
            to,

            type:
              'interactive',

            interactive: {
              type:
                'list',

              body: {
                text:
                  String(
                    content.caption ||
                    content.text ||
                    'Selecciona una opción'
                  ).slice(
                    0,
                    1024
                  )
              },

              ...(content.footer
                ? {
                    footer: {
                      text:
                        String(
                          content.footer
                        ).slice(
                          0,
                          60
                        )
                    }
                  }
                : {}),

              action: {
                button:
                  String(
                    content.listButton ||
                    'Ver opciones'
                  ).slice(
                    0,
                    20
                  ),

                sections: [
                  {
                    title:
                      String(
                        content.listTitle ||
                        'Opciones'
                      ).slice(
                        0,
                        24
                      ),

                    rows
                  }
                ]
              }
            }
          }
        );
      }

      throw new Error(
        'Tipo de mensaje no soportado por Meta.'
      );
    }
  };
}

module.exports = {
  createMetaClient
};
