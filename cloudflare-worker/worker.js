/**
 * Cloudflare Worker：安全代理刪除 Cloudinary 圖檔
 * 需於 Cloudflare Worker Secrets 設定：
 * - CLOUDINARY_API_KEY
 * - CLOUDINARY_API_SECRET
 * - FIREBASE_WEB_API_KEY（用於驗證 Firebase ID Token）
 */

function corsHeaders(origin) {
  const allowed =
    !origin ||
    origin === 'https://orienteering-clive.web.app' ||
    origin === 'https://orienteering-clive.firebaseapp.com' ||
    origin.startsWith('http://localhost:') ||
    origin.startsWith('http://127.0.0.1:');

  return {
    'Access-Control-Allow-Origin': allowed && origin ? origin : 'https://orienteering-clive.web.app',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

async function sha1Hex(input) {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-1', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function verifyFirebaseToken(idToken, firebaseApiKey) {
  if (!idToken || !firebaseApiKey) return false;
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!res.ok) return false;
  const data = await res.json();
  return Array.isArray(data.users) && data.users.length > 0;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const headers = corsHeaders(origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    try {
      const authHeader = request.headers.get('Authorization') || '';
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const isValidUser = await verifyFirebaseToken(idToken, env.FIREBASE_WEB_API_KEY);
      if (!isValidUser) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...headers, 'Content-Type': 'application/json' },
        });
      }

      const body = await request.json();
      const publicIds = Array.isArray(body.publicIds)
        ? body.publicIds.filter((id) => typeof id === 'string' && id.startsWith('orienteering/'))
        : [];

      if (publicIds.length === 0) {
        return new Response(JSON.stringify({ deleted: [] }), {
          status: 200,
          headers: { ...headers, 'Content-Type': 'application/json' },
        });
      }

      const cloudName = env.CLOUDINARY_CLOUD_NAME;
      const apiKey = env.CLOUDINARY_API_KEY;
      const apiSecret = env.CLOUDINARY_API_SECRET;
      if (!cloudName || !apiKey || !apiSecret) {
        return new Response(JSON.stringify({ error: 'Worker Cloudinary secrets not configured' }), {
          status: 500,
          headers: { ...headers, 'Content-Type': 'application/json' },
        });
      }

      const results = [];
      for (const publicId of publicIds) {
        const timestamp = Math.floor(Date.now() / 1000).toString();
        const sigPayload = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
        const signature = await sha1Hex(sigPayload);

        const formData = new FormData();
        formData.append('public_id', publicId);
        formData.append('timestamp', timestamp);
        formData.append('api_key', apiKey);
        formData.append('signature', signature);

        const destroyRes = await fetch(
          `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`,
          { method: 'POST', body: formData }
        );
        const destroyJson = await destroyRes.json();
        results.push({ publicId, result: destroyJson.result || 'unknown' });
      }

      return new Response(JSON.stringify({ deleted: results }), {
        status: 200,
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    } catch (err) {
      return new Response(
        JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
        { status: 500, headers: { ...headers, 'Content-Type': 'application/json' } }
      );
    }
  },
};
