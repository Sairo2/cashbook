import { getSessionUserId } from '@/lib/server/session';
import { postgres } from '@/lib/server/postgres';
import { validate } from '@/lib/purchases';

const fail = (error: string, status: number) =>
    Response.json({ error }, { status });
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function handle(request: Request) {
    const user = await getSessionUserId();
    if (!user) return fail('Sign in to view purchases.', 401);
    const params = new URL(request.url).searchParams;
    const ledger = params.get('ledger');
    const id = params.get('id');
    const method = request.method;
    if (
        !ledger ||
        !uuid.test(ledger) ||
        ((method === 'PUT' || method === 'DELETE') && (!id || !uuid.test(id)))
    )
        return fail('Invalid identifier.', 400);
    const scope =
        "SELECT id FROM ledgers WHERE id=$1 AND user_id=$2 AND name <> 'LENDINGS'";
    const values = [ledger, user];
    try {
        if (method === 'GET') {
            const result = await postgres.query(
                `SELECT id,details FROM purchases WHERE ledger_id IN (${scope})`,
                values,
            );
            return Response.json(
                result.rows.map((r) => ({ ...r.details, id: r.id })),
            );
        }
        let sql: string;
        if (method === 'DELETE') {
            sql = `DELETE FROM purchases WHERE ledger_id IN (${scope}) AND id=$3 RETURNING id`;
            values.push(id!);
        } else {
            if (
                !request.headers
                    .get('content-type')
                    ?.startsWith('application/json')
            )
                return fail('Expected JSON.', 415);
            const body = await request.json().catch(() => null);
            const error = validate(body);
            if (error) return fail(error, 400);
            const {
                title,
                amount,
                bought,
                returnBy,
                warranty,
                cycle,
                renewal,
                status,
                merchant,
                serial,
                invoiceNumber,
                receipt,
                notes,
            } = body;
            values.push(
                JSON.stringify({
                    title: title.trim(),
                    amount,
                    bought,
                    returnBy,
                    warranty,
                    cycle,
                    renewal,
                    status,
                    merchant,
                    serial,
                    invoiceNumber: invoiceNumber ?? '',
                    receipt,
                    notes,
                }),
            );
            if (method === 'POST')
                sql = `INSERT INTO purchases(ledger_id,details) SELECT id,$3::jsonb FROM (${scope}) owned RETURNING id,details`;
            else {
                sql = `UPDATE purchases SET details=$3 WHERE ledger_id IN (${scope}) AND id=$4 RETURNING id,details`;
                values.push(id!);
            }
        }
        const {
            rows: [row],
        } = await postgres.query(sql, values);
        return row
            ? Response.json({ ...row.details, id: row.id })
            : fail('Purchase or ledger unavailable.', 404);
    } catch {
        return fail('Purchase storage unavailable. Please retry.', 503);
    }
}
export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
