/**
 * Cloudflare Pages Function: reencaminha /api/* para o backend, mantendo tudo no MESMO domínio
 * (os cookies de sessão HttpOnly/SameSite=Strict continuam a funcionar).
 * Defina API_ORIGIN (ex.: https://relatorio-api.onrender.com) nas variáveis do projecto Pages.
 * Não foi testado em produção.
 */
interface Env { API_ORIGIN: string }

export const onRequest = async ({ request, env }: { request: Request; env: Env }): Promise<Response> => {
  const url = new URL(request.url);
  const target = new URL(url.pathname + url.search, env.API_ORIGIN);
  const upstream = new Request(target.toString(), request);
  upstream.headers.set('X-Forwarded-Proto', 'https');
  return fetch(upstream);
};
