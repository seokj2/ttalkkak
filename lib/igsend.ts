// 인스타 DM 보내기 (웹훅과 MCP가 같이 씀)
const GRAPH = 'https://graph.instagram.com/v24.0';

export async function send(to: string, text: string | object, me?: string): Promise<string | null> {
  const token = process.env.IG_ACCESS_TOKEN;
  if (!token) return 'no token';
  const body = JSON.stringify({ recipient: { id: to }, message: typeof text === 'string' ? { text } : text });
  const id = me || process.env.IG_ACCOUNT_ID || 'me';
  const hosts = [`https://graph.facebook.com/v24.0/${id}/messages`, `${GRAPH}/${id}/messages`];
  let err = '';
  for (const url of hosts) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body });
      if (r.ok) return null;
      err += `${new URL(url).host} ${r.status} ${(await r.text()).slice(0, 300)} | `;
    } catch (e) {
      err += `${new URL(url).host} ${String(e).slice(0, 100)} | `;
    }
  }
  console.error('ig send failed', err);
  return err || 'unknown';
}
