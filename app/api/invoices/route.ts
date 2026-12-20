import { auth } from '@/lib/auth';
import { postgres } from '@/lib/server/postgres';

const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
};
const fail = (error: string, status: number) =>
    Response.json({ error }, { status, headers });
const scope = `SELECT p.id FROM public.purchases p JOIN public.ledgers l ON l.id=p.ledger_id
               WHERE p.id=$1 AND l.user_id=$2`;
const metadata = 'id,name,mime,octet_length(content) AS size';

async function handle(req: Request) {
    const user = (await auth.api.getSession({ headers: req.headers }))?.user.id;
    if (!user) return fail('Please sign in.', 401);
    const params = new URL(req.url).searchParams;
    const purchase = params.get('purchase') ?? '';
    const id = params.get('id');
    const method = req.method;
    if (
        !uuid.test(purchase) ||
        ((id !== null || method !== 'GET') && !uuid.test(id ?? ''))
    )
        return fail('Invalid identifier.', 400);
    const filter = `purchase_id IN (${scope}) AND id=$3`;
    const args = [purchase, user, id];
    try {
        if (method === 'GET' && id === null) {
            const { rows } = await postgres.query(
                `SELECT ${metadata} FROM purchase_invoices WHERE purchase_id IN (${scope}) ORDER BY created_at`,
                [purchase, user],
            );
            return Response.json(rows, { headers });
        }
        if (method === 'GET') {
            const {
                rows: [file],
            } = await postgres.query(
                `SELECT mime,content,name FROM purchase_invoices WHERE ${filter}`,
                args,
            );
            if (!file) return fail('Invoice unavailable.', 404);
            const ext =
                file.mime === 'application/pdf'
                    ? 'pdf'
                    : file.mime === 'image/png'
                      ? 'png'
                      : 'jpg';
            return new Response(new Uint8Array(file.content), {
                headers: {
                    ...headers,
                    'Content-Type': file.mime,
                    'Content-Security-Policy': "default-src 'none'; sandbox",
                    'Content-Disposition':
                        "inline; filename*=UTF-8''" +
                        encodeURIComponent(file.name + '.' + ext),
                },
            });
        }
        if (req.headers.get('x-cashbook') !== 'invoice')
            return fail('Missing request header.', 403);
        if (method === 'DELETE') {
            const result = await postgres.query(
                `DELETE FROM purchase_invoices WHERE ${filter}`,
                args,
            );
            return result.rowCount
                ? Response.json({ id }, { headers })
                : fail('Invoice unavailable.', 404);
        }
        const name = params.get('name')?.trim();
        if (
            !name ||
            name.length > 120 ||
            /[\\/]/.test(name) ||
            /\p{Cc}/u.test(name)
        )
            return fail('Enter a valid invoice name.', 400);
        if (method === 'PATCH') {
            const {
                rows: [file],
            } = await postgres.query(
                `UPDATE purchase_invoices SET name=$4 WHERE ${filter} RETURNING ${metadata}`,
                [...args, name],
            );
            return file
                ? Response.json(file, { headers })
                : fail('Invoice unavailable.', 404);
        }
        const mime = req.headers.get('content-type') ?? '';
        const magic = new Map([
            ['application/pdf', '255044462d'],
            ['image/jpeg', 'ffd8ff'],
            ['image/png', '89504e470d0a1a0a'],
        ]).get(mime);
        if (!magic) return fail('Choose a PDF, JPEG or PNG.', 415);
        if (Number(req.headers.get('content-length')) > 4000000)
            return fail('Maximum file size is 4 MB.', 413);
        const data = Buffer.from(await req.arrayBuffer());
        if (data.length > 4000000)
            return fail('Maximum file size is 4 MB.', 413);
        if (
            !data
                .subarray(0, magic.length / 2)
                .equals(Buffer.from(magic, 'hex'))
        )
            return fail('File type does not match the invoice.', 415);
        const {
            rows: [file],
        } = await postgres.query(
            `INSERT INTO purchase_invoices AS original (purchase_id,id,name,mime,content)
             SELECT owned.id,$3,$4,$5,$6 FROM (${scope}) owned
             ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name
             WHERE original.purchase_id=EXCLUDED.purchase_id AND original.content=EXCLUDED.content
             RETURNING ${metadata}`,
            [...args, name, mime, data],
        );
        return file
            ? Response.json(file, { headers })
            : fail('Purchase unavailable.', 404);
    } catch {
        return fail('Could not access invoices. Please retry.', 503);
    }
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
