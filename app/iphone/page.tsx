'use client';

import { useEffect, useRef, useState } from 'react';
import { signIn } from '@/lib/auth-client';

export default function PhoneLogin() {
    const started = useRef(false);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        if (started.current) return;
        started.current = true;
        async function connect() {
            const url = new URL(location.href);
            const state = url.searchParams.get('state');
            const challenge = url.searchParams.get('challenge');
            if (!state || !challenge || ![state, challenge].every(s => /^[\w-]{43}$/.test(s))) {
                throw new Error('Invalid request');
            }
            if (!url.searchParams.has('complete')) {
                const callback = new URL('/iphone', location.origin);
                callback.search = new URLSearchParams({state, challenge, complete:'1'}).toString();
                const result = await signIn.social({
                    provider: 'google', callbackURL: callback.href, disableRedirect: true,
                });
                if (!result.data?.url) throw new Error('Sign in failed');
                location.replace(result.data.url);
                return;
            }
            const response = await fetch('/api/mobile', {
                method: 'POST', headers: {'Content-Type':'application/json'},
                body: JSON.stringify({challenge}),
            });
            if (!response.ok) throw new Error('Session unavailable');
            const {code} = await response.json();
            location.replace('com.sairo.cashbook://signin?' + new URLSearchParams({state, code}));
        }
        connect().catch(() => setFailed(true));
    }, []);
    return <main className="grid min-h-dvh place-content-center bg-white px-8 text-center text-neutral-900">
        <h1 className="text-3xl">Cashbook</h1>
        <p role="status" className="mt-3 text-sm text-neutral-600">
            {failed ? 'Close this window and try again from your iPhone.' : 'Connecting your Google account…'}
        </p>
    </main>;
}
