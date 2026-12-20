import { auth } from '@/lib/auth';

// Reuse the registered Google redirect URI. Only Gmail's PKCE flow goes
// back to the app. Normal web and iPhone sign-ins stay with Better Auth.
export async function GET(request: Request) {
    const query = new URL(request.url).searchParams;
    const state = query.get('state') ?? '';
    if (!/^mail\.[\w-]{43}$/.test(state)) return auth.handler(request);
    const target = new URL('com.sairo.cashbook://gmail');
    target.searchParams.set('state', state.slice(5));
    target.searchParams.set('code', query.get('code') ?? '');
    return new Response(null, {
        status: 302,
        headers: {
            Location: target.href,
            'Cache-Control': 'no-store',
            'Referrer-Policy': 'no-referrer',
        },
    });
}

export const POST = (request: Request) => auth.handler(request);
