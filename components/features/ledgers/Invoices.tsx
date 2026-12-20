'use client';
import { useEffect, useState } from 'react';
import { Paperclip, FileText, Pencil, Trash2 } from 'lucide-react';

type Invoice = { id: string; name: string; mime: string; size: number };
export type Pending = { id: string; file: File };
const url = (purchase: string, id?: string, name?: string) =>
    '/api/invoices?' +
    new URLSearchParams({
        purchase,
        ...(id ? { id } : {}),
        ...(name ? { name } : {}),
    });
async function api(path: string, method = 'GET', file?: File) {
    const res = await fetch(path, {
        method,
        body: file,
        headers: {
            'X-Cashbook': 'invoice',
            ...(file ? { 'Content-Type': file.type } : {}),
        },
    });
    if (!res.ok)
        throw new Error(
            (await res.json().catch(() => null))?.error ||
                'Invoice request failed. Try again.',
        );
    return res.json();
}
export function uploadInvoice(purchase: string, p: Pending) {
    return api(
        url(
            purchase,
            p.id,
            p.file.name.replace(/\.[^.]+$/, '').slice(0, 120) || 'Invoice',
        ),
        'POST',
        p.file,
    );
}
export function Invoices({
    purchase,
    pending,
    onChange,
}: {
    purchase?: string;
    pending: Pending[];
    onChange: (items: Pending[]) => void;
}) {
    const [rows, setRows] = useState<Invoice[]>([]);
    const [error, setError] = useState('');
    const [working, setWorking] = useState(false);
    useEffect(() => {
        if (!purchase) return;
        let active = true;
        api(url(purchase))
            .then((data) => {
                if (active) setRows(data);
            })
            .catch((e) => {
                if (active) setError(e.message);
            });
        return () => {
            active = false;
        };
    }, [purchase]);
    async function change(f: Invoice, remove: boolean) {
        if (!purchase || working) return;
        if (remove && !confirm('Permanently remove this invoice?')) return;
        const name = remove
            ? undefined
            : prompt('Invoice name', f.name)?.trim();
        if (!remove && !name) return;
        setWorking(true);
        setError('');
        try {
            await api(url(purchase, f.id, name), remove ? 'DELETE' : 'PATCH');
            setRows((list) =>
                remove
                    ? list.filter((v) => v.id !== f.id)
                    : list.map((v) =>
                          v.id === f.id ? { ...v, name: name! } : v,
                      ),
            );
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setWorking(false);
        }
    }
    return (
        <section className="grid min-w-0 gap-2 rounded-2xl border p-3">
            <strong className="flex items-center gap-2">
                <Paperclip size={14} />
                Invoices
            </strong>
            {rows.map((f) => (
                <div key={f.id} className="flex min-w-0 items-center gap-2">
                    <a
                        className="flex min-w-0 flex-1 gap-1 text-primary"
                        target="_blank"
                        rel="noreferrer"
                        href={url(purchase!, f.id)}
                    >
                        <FileText size={15} />
                        <span className="truncate">{f.name}</span>
                    </a>
                    <button
                        type="button"
                        className="p-2"
                        disabled={working}
                        aria-label={'Rename ' + f.name}
                        onClick={() => change(f, false)}
                    >
                        <Pencil size={14} />
                    </button>
                    <button
                        type="button"
                        className="p-2"
                        disabled={working}
                        aria-label={'Delete ' + f.name}
                        onClick={() => change(f, true)}
                    >
                        <Trash2 size={14} />
                    </button>
                </div>
            ))}
            {pending.map((f) => (
                <div key={f.id} className="flex gap-2">
                    <span className="min-w-0 flex-1 truncate">
                        {f.file.name}
                    </span>
                    <button
                        type="button"
                        onClick={() =>
                            onChange(pending.filter((x) => x.id !== f.id))
                        }
                    >
                        Remove
                    </button>
                </div>
            ))}
            <label className="cursor-pointer rounded-xl bg-muted p-3 text-center">
                Attach PDF or photo
                <input
                    type="file"
                    multiple
                    className="sr-only"
                    accept="application/pdf,image/jpeg,image/png"
                    onChange={(e) => {
                        const files = Array.from(e.target.files ?? []);
                        e.target.value = '';
                        if (
                            files.some(
                                (f) =>
                                    f.size > 4000000 ||
                                    ![
                                        'image/jpeg',
                                        'image/png',
                                        'application/pdf',
                                    ].includes(f.type),
                            )
                        ) {
                            setError(
                                'Choose PDFs, JPEGs or PNGs up to 4 MB each.',
                            );
                            return;
                        }
                        setError('');
                        onChange([
                            ...pending,
                            ...files.map((file) => ({
                                id: crypto.randomUUID(),
                                file,
                            })),
                        ]);
                    }}
                />
            </label>
            <small>
                4 MB per file. Save the tracker to upload. Renames and deletions
                apply immediately.
            </small>
            {error && (
                <p role="alert" className="text-destructive">
                    {error}
                </p>
            )}
        </section>
    );
}
