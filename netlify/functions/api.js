exports.handler = async (event) => {
  const gasUrl = process.env.GAS_WEB_APP_URL;
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  };

  if (!gasUrl) {
    return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: 'Netlify環境変数 GAS_WEB_APP_URL が設定されていません。' }) };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ ok: false, error: 'POST only' }) };
  }

  try {
    const payload = event.isBase64Encoded
      ? Buffer.from(event.body || '', 'base64').toString('utf8')
      : (event.body || '{}');

    // Apps Script ContentServiceはJSONを別URLへリダイレクトして返す。
    // リダイレクトを手動で受け取り、LocationへGETして最終JSONを取得する。
    const first = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      redirect: 'manual'
    });

    let response = first;
    if (first.status >= 300 && first.status < 400) {
      const location = first.headers.get('location');
      if (!location) {
        return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: `Google Apps Scriptのリダイレクト先が取得できません（HTTP ${first.status}）。` }) };
      }
      response = await fetch(new URL(location, gasUrl).toString(), { method: 'GET', redirect: 'follow' });
    }

    const text = await response.text();
    if (!response.ok) {
      return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: `Google Apps ScriptがHTTP ${response.status}を返しました。`, detail: text.slice(0, 500) }) };
    }
    try {
      return { statusCode: 200, headers, body: JSON.stringify(JSON.parse(text)) };
    } catch (_) {
      return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: 'Google Apps ScriptからJSON以外の応答が返りました。', detail: text.slice(0, 500) }) };
    }
  } catch (error) {
    return { statusCode: 502, headers, body: JSON.stringify({ ok: false, error: 'Google Apps Scriptへの中継に失敗しました。', detail: String(error && error.message || error).slice(0, 500) }) };
  }
};
