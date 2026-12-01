const config =
  require('../config');

function graphUrl(pathname) {
  const path =
    String(pathname)
      .replace(
        /^\//,
        ''
      );

  return (
    `https://graph.facebook.com/` +
    `${config.meta.apiVersion}/` +
    `${path}`
  );
}

async function graphRequest(
  pathname,
  options = {},
  accessToken = ''
) {
  const headers =
    new Headers(
      options.headers ||
        {}
    );

  headers.set(
    'Accept',
    'application/json'
  );

  if (
    options.body &&
    !headers.has(
      'Content-Type'
    )
  ) {
    headers.set(
      'Content-Type',
      'application/json'
    );
  }

  if (accessToken) {
    headers.set(
      'Authorization',
      `Bearer ${accessToken}`
    );
  }

  const response =
    await fetch(
      graphUrl(
        pathname
      ),
      {
        ...options,
        headers,

        signal:
          options.signal ||
          AbortSignal.timeout(
            30000
          )
      }
    );

  const raw =
    await response.text();

  let data;

  try {
    data =
      raw
        ? JSON.parse(raw)
        : {};
  } catch {
    data = {
      raw
    };
  }

  if (!response.ok) {
    const message =
      data?.error?.message ||
      data?.error?.error_user_msg ||
      data?.raw ||
      `HTTP ${response.status}`;

    const error =
      new Error(
        `Meta Graph API: ${message}`
      );

    error.status =
      response.status;

    error.meta =
      data;

    throw error;
  }

  return data;
}

async function exchangeSignupCode(
  code
) {
  if (
    !config.meta.appId ||
    !config.meta.appSecret
  ) {
    throw new Error(
      'META_APP_ID y META_APP_SECRET son obligatorios.'
    );
  }

  const params =
    new URLSearchParams({
      client_id:
        config.meta.appId,

      client_secret:
        config.meta.appSecret,

      code
    });

  return graphRequest(
    `oauth/access_token?${params.toString()}`
  );
}

async function debugToken(
  accessToken
) {
  const appAccessToken =
    `${config.meta.appId}|` +
    `${config.meta.appSecret}`;

  const params =
    new URLSearchParams({
      input_token:
        accessToken,

      access_token:
        appAccessToken
    });

  return graphRequest(
    `debug_token?${params.toString()}`
  );
}

async function getWaba(
  wabaId,
  accessToken
) {
  return graphRequest(
    `${wabaId}?fields=id,name`,
    {},
    accessToken
  );
}

async function getPhoneNumber(
  phoneNumberId,
  accessToken
) {
  return graphRequest(
    `${phoneNumberId}?fields=id,display_phone_number,verified_name,quality_rating,status`,
    {},
    accessToken
  );
}

async function subscribeWaba(
  wabaId,
  accessToken
) {
  return graphRequest(
    `${wabaId}/subscribed_apps`,
    {
      method:
        'POST',

      body:
        JSON.stringify({})
    },
    accessToken
  );
}

async function registerPhoneNumber(
  phoneNumberId,
  pin,
  accessToken
) {
  return graphRequest(
    `${phoneNumberId}/register`,
    {
      method:
        'POST',

      body:
        JSON.stringify({
          messaging_product:
            'whatsapp',

          pin:
            String(pin)
        })
    },
    accessToken
  );
}

async function sendMessage(
  phoneNumberId,
  accessToken,
  payload
) {
  return graphRequest(
    `${phoneNumberId}/messages`,
    {
      method:
        'POST',

      body:
        JSON.stringify({
          messaging_product:
            'whatsapp',

          ...payload
        })
    },
    accessToken
  );
}

module.exports = {
  graphRequest,
  exchangeSignupCode,
  debugToken,
  getWaba,
  getPhoneNumber,
  subscribeWaba,
  registerPhoneNumber,
  sendMessage
};
