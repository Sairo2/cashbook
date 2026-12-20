import { auth } from '@/lib/auth';

const origin = 'https://cashbook-jade.vercel.app';
const redirect_uri = origin + '/api/auth/callback/google';
const gmail = 'https://www.googleapis.com/auth/gmail.readonly';
const reply = (body: object, status = 200) =>
    Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const deny = () => reply({ error: 'Reconnect Gmail using your Cashbook account.' }, 403);

// The iPhone holds the PKCE verifier and stores the refresh token in Keychain.
// Cashbook only brokers the OAuth exchange. Gmail content goes directly to iOS.
export async function POST(request: Request) {
    if (request.headers.get('origin') !== origin ||
        request.headers.get('content-type')?.split(';')[0] !== 'application/json') return deny();
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) return reply({}, 401);
    const client_id = process.env.GOOGLE_CLIENT_ID!;
    const client_secret = process.env.GOOGLE_CLIENT_SECRET!;
    const input = await request.json().catch(() => null);
    const valid = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{43}$/.test(v);
    if (valid(input?.state) && valid(input?.challenge)) {
        const params = new URLSearchParams({
            client_id, redirect_uri, response_type: 'code', access_type: 'offline',
            scope: 'openid email ' + gmail, prompt: 'consent', login_hint: session.user.email,
            state: 'mail.' + input.state, code_challenge: input.challenge, code_challenge_method: 'S256',
        });
        return reply({ url: 'https://accounts.google.com/o/oauth2/v2/auth?' + params });
    }
    const body = new URLSearchParams({ client_id, client_secret });
    if (valid(input?.verifier) && typeof input.code === 'string' && input.code) {
        body.set('code', input.code);
        body.set('code_verifier', input.verifier);
        body.set('redirect_uri', redirect_uri);
        body.set('grant_type', 'authorization_code');
    } else if (typeof input?.refresh === 'string' && input.refresh) {
        body.set('refresh_token', input.refresh);
        body.set('grant_type', 'refresh_token');
    } else return deny();
    try {
        const result = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST', body, cache: 'no-store', redirect: 'error',
        });
        if (!result.ok) return deny();
        const token = await result.json();
        if (!token.access_token || !token.scope?.split(' ').includes(gmail)) return deny();
        const user = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
            headers: { Authorization: 'Bearer ' + token.access_token }, cache: 'no-store', redirect: 'error',
        });
        if (!user.ok) return deny();
        const identity = await user.json();
        if (identity.email_verified !== true || identity.email?.toLowerCase() !== session.user.email.toLowerCase()) return deny();
        return reply({ access: token.access_token, refresh: token.refresh_token });
    } catch {
        return reply({}, 503);
    }
}
