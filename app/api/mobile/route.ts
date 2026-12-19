import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { auth } from '@/lib/auth';
import { postgres } from '@/lib/server/postgres';

const digest = (s: string) => createHash('sha256').update(s).digest('base64url');
const valid = (s: unknown): s is string => typeof s === 'string' && /^[\w-]{43}$/.test(s);
const headers = { 'Cache-Control': 'private, no-store' };
const deny = () => new Response(null, {status: 401, headers});

// Browser and native client are separate cookie jars. Only a short-lived code
// goes through the callback URL. The verifier stays on the originating phone.
export async function POST(request: Request) {
    if (request.headers.get('origin') !== 'https://cashbook-jade.vercel.app' ||
        request.headers.get('content-type')?.split(';')[0] !== 'application/json') return deny();
    const body = await request.json().catch(() => null);
    try {
        if (valid(body?.challenge)) {
            const session = await auth.api.getSession({headers: request.headers});
            if (!session) return deny();
            const {token} = await auth.api.generateOneTimeToken({headers:request.headers});
            const code = randomBytes(32).toString('base64url');
            await postgres.query(
                `INSERT INTO public.verification(id,identifier,value,"expiresAt","createdAt","updatedAt")
                 VALUES ($1,$2,$3,now()+interval '60 seconds',now(),now())`,
                [randomUUID(), 'iphone:' + digest(code) + ':' + body.challenge, token],
            );
            return Response.json({code}, {headers});
        }
        if (!valid(body?.code) || !valid(body?.verifier)) return deny();
        const {rows} = await postgres.query(
            `DELETE FROM public.verification WHERE identifier=$1 AND "expiresAt">now() RETURNING value`,
            ['iphone:' + digest(body.code) + ':' + digest(body.verifier)],
        );
        if (rows.length !== 1) return deny();
        const result = await auth.api.verifyOneTimeToken({
            body: {token: rows[0].value}, asResponse:true,
        });
        if (!result.ok || !result.headers.has('set-cookie')) return deny();
        const response = new Response(null, {status:204, headers});
        for (const cookie of result.headers.getSetCookie()) response.headers.append('Set-Cookie',cookie);
        return response;
    } catch {
        return deny();
    }
}
