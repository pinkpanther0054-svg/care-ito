
// CARE ito API proxy v1.4
exports.handler = async (event) => {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  };

  const json = (statusCode, value) => ({
    statusCode,
    headers,
    body: JSON.stringify(value)
  });

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return json(405, {
      ok: false,
      error: 'POSTでアクセスしてください。'
    });
  }

  const gasUrl = String(process.env.GAS_WEB_APP_URL || '')
    .trim()
    .replace(/^['"]|['"]$/g, '');

  if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(gasUrl)) {
    return json(500, {
      ok: false,
      error: 'GAS_WEB_APP_URLの設定を確認してください。',
      code: 'GAS_URL_INVALID'
    });
  }

  let payload;

  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body || '', 'base64').toString('utf8')
      : (event.body || '{}');

    payload = JSON.parse(raw);

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('リクエスト形式が正しくありません。');
    }
  } catch (error) {
    return json(400, {
      ok: false,
      error: '送信データを読み取れません。',
      detail: String(error.message || error),
      code: 'BAD_REQUEST'
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    // 1. GASへPOST。リダイレクトは自動追跡しない
    const postResponse = await fetch(gasUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8'
      },
      body: JSON.stringify(payload),
      redirect: 'manual',
      signal: controller.signal
    });

    let response = postResponse;
    const location = postResponse.headers.get('location');

    // 2. GASの転送先があればGETで取得
    if (
      [301, 302, 303, 307, 308].includes(postResponse.status) &&
      location
    ) {
      const redirectedUrl = new URL(location, gasUrl).toString();

      response = await fetch(redirectedUrl, {
        method: 'GET',
        headers: {
          'Accept': 'application/json,text/plain,*/*'
        },
        redirect: 'follow',
        signal: controller.signal
      });
    }

    const bodyText = await response.text();

    if (!response.ok) {
      return json(502, {
        ok: false,
        error: `Google Apps Scriptの応答先がHTTP ${response.status}を返しました。`,
        detail: bodyText.slice(0, 700),
        code: 'GAS_HTTP_ERROR',
        initialStatus: postResponse.status,
        redirected: !!location
      });
    }

    if (/<!doctype\s+html|<html[\s>]/i.test(bodyText)) {
      return json(502, {
        ok: false,
        error: 'Google Apps ScriptからHTMLが返りました。',
        detail: bodyText.slice(0, 500),
        code: 'GAS_RETURNED_HTML',
        initialStatus: postResponse.status,
        redirected: !!location
      });
    }

    let result;

    try {
      result = JSON.parse(bodyText);
    } catch (_) {
      return json(502, {
        ok: false,
        error: 'Google Apps Scriptの応答をJSONとして読み取れません。',
        detail: bodyText.slice(0, 500),
        code: 'GAS_INVALID_JSON'
      });
    }

    if (!result || typeof result !== 'object') {
      return json(502, {
        ok: false,
        error: '想定外の応答が返りました。',
        code: 'GAS_BAD_RESPONSE'
      });
    }

    return json(200, result);

  } catch (error) {
    const aborted = error && error.name === 'AbortError';

    return json(502, {
      ok: false,
      error: aborted
        ? 'Google Apps Scriptへの接続が20秒以内に完了しませんでした。'
        : 'NetlifyからGoogle Apps Scriptへ接続できませんでした。',
      detail: String(error && error.message || error).slice(0, 500),
      code: aborted ? 'GAS_TIMEOUT' : 'GAS_FETCH_FAILED'
    });

  } finally {
    clearTimeout(timer);
  }
};
