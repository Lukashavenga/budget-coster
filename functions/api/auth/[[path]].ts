import { ConfigError, createAuth, type Env } from '../../_betterAuth';

/** Every /api/auth/* request (send code, sign in, session, sign out, delete account) goes to Better Auth. */
export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  try {
    return await createAuth(env, request).handler(request);
  } catch (e) {
    console.error(e);
    const status = e instanceof ConfigError ? 503 : 500;
    return new Response(JSON.stringify({ error: status === 503 ? 'not_configured' : 'server' }), {
      status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
};
