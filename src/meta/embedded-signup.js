const {
  exchangeSignupCode,
  debugToken,
  getWaba,
  getPhoneNumber,
  subscribeWaba
} = require('./client');

const {
  upsertAccount
} = require(
  '../db/models/WhatsAppAccount'
);

function pickId(
  obj,
  keys
) {
  for (
    const key of keys
  ) {
    if (
      obj &&
      obj[key]
    ) {
      return String(
        obj[key]
      );
    }
  }

  return '';
}

function extractSignupData(
  payload
) {
  const root =
    payload ||
    {};

  const data =
    root.data ||
    root;

  const session =
    data.sessionInfo ||
    data.session_info ||
    data;

  const wabaId =
    pickId(
      session,
      [
        'waba_id',
        'wabaId',
        'whatsapp_business_account_id'
      ]
    ) ||
    pickId(
      data,
      [
        'waba_id',
        'wabaId'
      ]
    );

  const phoneNumberId =
    pickId(
      session,
      [
        'phone_number_id',
        'phoneNumberId'
      ]
    ) ||
    pickId(
      data,
      [
        'phone_number_id',
        'phoneNumberId'
      ]
    );

  const businessId =
    pickId(
      session,
      [
        'business_id',
        'businessId'
      ]
    ) ||
    pickId(
      data,
      [
        'business_id',
        'businessId'
      ]
    );

  return {
    wabaId,
    phoneNumberId,
    businessId,
    raw:
      root
  };
}

async function completeEmbeddedSignup({
  clientId,
  code,
  signupData
}) {
  if (!clientId) {
    throw new Error(
      'clientId obligatorio.'
    );
  }

  if (!code) {
    throw new Error(
      'Meta no devolvió el código de autorización.'
    );
  }

  const tokenResponse =
    await exchangeSignupCode(
      code
    );

  const accessToken =
    tokenResponse.access_token;

  if (!accessToken) {
    throw new Error(
      'Meta no devolvió access_token.'
    );
  }

  const tokenDebug =
    await debugToken(
      accessToken
    );

  const tokenData =
    tokenDebug.data ||
    {};

  const extracted =
    extractSignupData(
      signupData
    );

  if (
    !extracted.wabaId ||
    !extracted.phoneNumberId
  ) {
    throw new Error(
      'No se recibieron waba_id y phone_number_id del Embedded Signup. Revisa la Configuration ID de Meta y el evento WA_EMBEDDED_SIGNUP.'
    );
  }

  const [
    waba,
    phone
  ] =
    await Promise.all([
      getWaba(
        extracted.wabaId,
        accessToken
      ),

      getPhoneNumber(
        extracted.phoneNumberId,
        accessToken
      )
    ]);

  await subscribeWaba(
    extracted.wabaId,
    accessToken
  );

  return upsertAccount({
    clientId,

    businessId:
      extracted.businessId ||
      '',

    wabaId:
      extracted.wabaId,

    phoneNumberId:
      extracted.phoneNumberId,

    phoneNumber:
      phone.display_phone_number ||
      '',

    verifiedName:
      phone.verified_name ||
      '',

    qualityRating:
      phone.quality_rating ||
      '',

    phoneStatus:
      phone.status ||
      '',

    wabaName:
      waba.name ||
      '',

    tokenAppId:
      tokenData.app_id ||
      '',

    tokenUserId:
      tokenData.user_id ||
      '',

    accessToken,

    status:
      'connected',

    signupRaw:
      extracted.raw
  });
}

module.exports = {
  completeEmbeddedSignup,
  extractSignupData
};
