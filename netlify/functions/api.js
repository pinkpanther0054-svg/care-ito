// CARE ito API proxy for Netlify Functions
// Browser -> Netlify Function -> Google Apps Script Web App
exports.handler = async (event) => {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  };
  const json = (statusCode, value) => ({ statusCode, headers, body: JSON.stringify(value) });

  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'POSTでアクセスしてください。' });

  const gasUrl = String(process.env.GAS_WEB_APP_URL || '').trim().replace(/^['"]|['"]$/g, '');
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(gasUrl)) {
    return json(500, {
      ok: false,
      error: 'NetlifyのGAS_WEB_APP_URLが未設定、または形式が違います。Apps ScriptのウェブアプリURL（https://script.google.com/macros/s/.../exec）を登録してください。',
      code: 'GAS_URL_INVALID'
    });
  }

  let payload;
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body || '', 'base64').toString('utf8')
      : (event.body || '{}');
    payload = JSON.parse(raw);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('リクエスト形式が正しくありません。');
  } catch (error) {
    return json(400, { ok: false, error: 'アプリから送られたデータを読み取れません。', detail: String(error.message || error), code: 'BAD_REQUEST' });
  }

  try {
    // ContentService responses from Apps Script are redirected to script.googleusercontent.com.
    // Let the server-side fetch follow the redirect; for a 302, POST is correctly changed to GET.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let response;
    try {
      response = await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(payload),
        redirect: 'follow',
        signal: controller.signal
      });
    } finally {
      clearTimeout(timer);
    }

    const bodyText = await response.text();
    if (!response.ok) {
      return json(502, {
        ok: false,
        error: `Google Apps ScriptがHTTP ${response.status}を返しました。ウェブアプリの公開設定とデプロイ版を確認してください。`,
        detail: bodyText.slice(0, 700),
        code: 'GAS_HTTP_ERROR'
      });
    }
    if (/<!doctype\s+html|<html[\s>]/i.test(bodyText)) {
      return json(502, {
        ok: false,
        error: 'Google Apps ScriptからJSONではなくHTMLが返りました。ログイン画面または権限エラーの可能性があります。公開設定を「全員」にし、新しいデプロイを確認してください。',
        detail: bodyText.slice(0, 500),
        code: 'GAS_RETURNED_HTML'
      });
    }

    let result;
    try { result = JSON.parse(bodyText); }
    catch (_) {
      return json(502, {
        ok: false,
        error: 'Google Apps Scriptの応答をJSONとして読み取れません。Code.gsのdoPostとデプロイ内容を確認してください。',
        detail: bodyText.slice(0, 500),
        code: 'GAS_INVALID_JSON'
      });
    }
    if (!result || typeof result !== 'object') {
      return json(502, { ok: false, error: 'Google Apps Scriptから想定外の応答が返りました。', code: 'GAS_BAD_RESPONSE' });
    }
    return json(200, result);
  } catch (error) {
    const aborted = error && error.name === 'AbortError';
    return json(502, {
      ok: false,
      error: aborted
        ? 'Google Apps Scriptへの接続が20秒以内に完了しませんでした。通信またはApps Script側の応答を確認してください。'
        : 'NetlifyからGoogle Apps Scriptへ接続できませんでした。',
      detail: String(error && error.message || error).slice(0, 500),
      code: aborted ? 'GAS_TIMEOUT' : 'GAS_FETCH_FAILED'
    });
  }
};
