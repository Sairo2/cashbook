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

// One consistent, owner-scoped snapshot, including histories longer than the
// default PostgREST row limit. Never persist this response in an HTTP cache.
export async function GET(request: Request) {
    const session = await auth.api.getSession({headers: request.headers});
    if (!session) return deny();
    const {rows} = await postgres.query(
        `SELECT l.id, l.name, l.categories, l.payment_modes,
          ARRAY(SELECT to_jsonb(t) - 'ledger_id' FROM transactions t
                WHERE t.ledger_id=l.id ORDER BY t.created_at DESC, t.id) AS entries,
          ARRAY(SELECT to_jsonb(d) FROM lendings d JOIN transactions t ON t.id=d.transaction_id
                WHERE t.ledger_id=l.id ORDER BY d.created_at DESC, d.id) AS loans,
          ARRAY(SELECT p.details || jsonb_build_object('id',p.id,'invoices',
                ARRAY(SELECT jsonb_build_object('id',i.id,'name',i.name,'mime',i.mime,'size',octet_length(i.content))
                      FROM purchase_invoices i WHERE i.purchase_id=p.id ORDER BY i.created_at)) FROM purchases p
                WHERE p.ledger_id=l.id) AS trackers
         FROM ledgers l WHERE l.user_id=$1 ORDER BY l.created_at DESC, l.id`,
        [session.user.id],
    );
    const ledgers = rows.map(({id,name,categories,payment_modes}) => ({id,name,categories,payment_modes}));
    const books = Object.fromEntries(rows.map(({id,entries,loans,trackers}) =>
        [id,{entries,loans,trackers}]));
    return Response.json({ledgers,books,owner:session.user.id}, {headers});
}
