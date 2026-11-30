import { createAuth, type Env } from './_betterAuth';

export type { Env };

/**
 * Who is calling? Reads the Better Auth session cookie and looks the session up in D1.
 * Fails closed: no valid session, no data.
 */

export class AuthError extends Error {}

export interface CurrentUser {
  id: string;
  email: string;
  /** True once the email was proven by a sign-in code, which is the only way in. */
  emailVerified: boolean;
}

export async function currentUser(request: Request, env: Env): Promise<CurrentUser> {
  const session = await createAuth(env, request).api.getSession({ headers: request.headers });
  if (!session?.user) throw new AuthError('Not signed in');
  return {
    id: session.user.id,
    email: session.user.email.toLowerCase(),
    emailVerified: session.user.emailVerified === true,
  };
}
