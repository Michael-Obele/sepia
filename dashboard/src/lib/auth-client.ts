import { createAuthClient } from 'better-auth/svelte';

/**
 * Better Auth client for the dashboard, used by the password-reset flows.
 * It talks to the Fly auth server's /api/auth/* endpoints.
 *
 * Defaults to the deployed server (it has CORS for localhost:5173). For
 * local-server dev, set VITE_AUTH_URL=http://localhost:8484 explicitly.
 */
export const authClient = createAuthClient({
	baseURL: import.meta.env.VITE_AUTH_URL
});
