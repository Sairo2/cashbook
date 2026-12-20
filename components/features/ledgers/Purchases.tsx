'use client';

import { Invoices, uploadInvoice, type Pending } from './Invoices';
import { Engraving } from './Engraving';
import { Search, X, Pencil, ArrowUpRight, ScanLine } from 'lucide-react';
import { useEffect, useState, useMemo } from 'react';
import {
    subMonths,
    addDays,
    addYears,
    format,
    parseISO,
    differenceInCalendarDays,
} from 'date-fns';
import {
    CalendarPlus,
    RotateCcw,
    ShieldCheck,
    Repeat2,
    Plus,
} from 'lucide-react';
import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { purchaseStore } from '@/lib/store';
import type { Transaction } from '@/lib/supabase';
import {
    type Purchase,
    type SavedPurchase,
    validate,
    advance,
    day,
    detect,
    deadlines,
} from '@/lib/purchases';

const sections = [
    'Return Radar',
    'Subscription Detective',
    'Invoices & warranties',
] as const;
const icons = [RotateCcw, Repeat2, ShieldCheck];
const money = (n: number) =>
    '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const pretty = (d: string) => format(parseISO(d), 'd MMM yyyy');
const input =
    'mt-1 h-10 w-full min-w-0 rounded-xl border bg-background px-2 text-base';
const empty = (): Purchase => ({
    title: '',
    amount: 0,
    bought: day(new Date()),
    returnBy: '',
    warranty: '',
    cycle: '',
    renewal: '',
    status: 'active',
    merchant: '',
    serial: '',
    receipt: '',
    notes: '',
});

function calendar(p: SavedPurchase, d: { label: string; date: string }) {
    const stamp =
        new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const title = (d.label + ' · ' + p.title)
        .replace(/[\r\n]/g, ' ')
        .replace(/([,;\\])/g, '\\$1');
    const data = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//CashBook//Purchases//EN',
        'BEGIN:VEVENT',
        'UID:' + p.id + d.label.replaceAll(' ', '') + '@cashbook',
        'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + d.date.replaceAll('-', ''),
        'SUMMARY:' + title,
        'BEGIN:VALARM',
        'TRIGGER:-P3D',
        'ACTION:DISPLAY',
        'DESCRIPTION:' + title,
        'END:VALARM',
        'END:VEVENT',
        'END:VCALENDAR',
        '',
    ].join('\r\n');
    return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(data);
}

export function Purchases({
    ledger,
    transactions,
}: {
    ledger: string;
    transactions: Transaction[];
}) {
    const store = useMemo(() => purchaseStore(ledger), [ledger]);
    const [items, setItems] = useState<SavedPurchase[] | null>(null);
    const [retry, setRetry] = useState(0);
    const [section, setSection] = useState(2);
    const [searching, setSearching] = useState(false);
    const [query, setQuery] = useState('');
    const [amountText, setAmountText] = useState('');
    const [pending,setPending] = useState<Pending[]>([]);
    const [edit, setEdit] = useState<(Purchase & { id?: string }) | null>(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [today, setToday] = useState(() => day(new Date()));
    useEffect(() => {
        let active = true;
        store
            .list()
            .then((data) => {
                if (active) setItems(data);
            })
            .catch((e) => {
                if (active) setError(e.message);
            });
        const timer = setInterval(() => setToday(day(new Date())), 60000);
        return () => {
            active = false;
            clearInterval(timer);
        };
    }, [store, retry]);
    const suggestions = useMemo(
        () => detect(transactions, items ?? []),
        [transactions, items],
    );
    const expenses = useMemo(
        () => transactions.filter((t) => t.type === 'cash_out'),
        [transactions],
    );
    const Icon = icons[section];
    const subscription = section === 1;
    const dateKey = (['returnBy', 'renewal', 'warranty'] as const)[section];
    function open(item: Partial<SavedPurchase> = {}) {
        setError('');
        setPending([]);
        setAmountText(item.amount ? String(item.amount) : '');
        setEdit({ ...empty(), cycle: subscription ? 'monthly' : '', ...item });
    }
    async function save(remove = false) {
        if (!edit || busy) return;
        if (!remove) {
            const problem = validate(edit);
            if (problem) {
                setError(problem);
                return;
            }
        } else if (
            !confirm(
                'Delete this tracker, including all invoices and its receipt link? Your ledger stays unchanged.',
            )
        )
            return;
        setBusy(true);
        try {
            if (remove && edit.id) {
                await store.remove(edit.id);
                setItems((old) => old!.filter((p) => p.id !== edit.id));
            } else {
                const result = await store.save(edit, edit.id);
                if (result)
                    setItems((old) => [
                        result,
                        ...old!.filter((p) => p.id !== result.id),
                    ]);
                if(result && pending.length){
                    setEdit(result);
                    for(const attachment of pending){
                        try{ await uploadInvoice(result.id, attachment) }
                        catch(e){setError('Tracker saved. '+(e as Error).message+' Save again to retry.');return}
                        setPending(old=>old.filter(v=>v.id!==attachment.id));
                    }
                }
                if (section === 0 && !edit.returnBy) setSection(2);
            }
            setQuery('');
            setEdit(null);
        } catch (e) {
            setError((e as Error).message);
        } finally {
            setBusy(false);
        }
    }
    if (!items)
        return error ? (
            <p role="alert">
                {error}{' '}
                <Button
                    variant="outline"
                    onClick={() => {
                        setError('');
                        setRetry(retry + 1);
                    }}
                >
                    Retry
                </Button>
            </p>
        ) : (
            <p>Loading purchases…</p>
        );
    const rows = items.filter((p) => section === 2 ? !p.cycle : p[dateKey]);
    const active = (p: Purchase) =>
        deadlines(p).some(
            (d) =>
                d.date === p[dateKey] &&
                (section !== 0 || p.status === 'active'),
        ) &&
        (subscription || p[dateKey] >= today);
    const visible = rows
        .filter((p) =>
            [p.title, p.merchant, p.serial, p.notes, p.invoiceNumber]
                .join(' ')
                .toLowerCase()
                .includes(query.trim().toLowerCase()),
        )
        .sort(
            (a, b) =>
                section === 2 ? b.bought.localeCompare(a.bought) : Number(active(b)) - Number(active(a)) ||
                a[dateKey].localeCompare(b[dateKey]),
        );
    const current = rows.filter(active);
    const monthly = current.reduce(
        (sum, p) => sum + p.amount / (p.cycle === 'annual' ? 12 : 1),
        0,
    );
    const overdue = subscription
        ? current.filter((p) => p.renewal < today).length
        : 0;
    const soon = current.filter(
        (p) =>
            p[dateKey] >= today &&
            differenceInCalendarDays(parseISO(p[dateKey]), parseISO(today)) <=
                7,
    ).length;
    function shortcuts(key: 'returnBy' | 'warranty' | 'renewal') {
        if (!edit?.bought || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(edit.bought))
            return null;
        const origin = parseISO(edit.bought);
        const options =
            key === 'returnBy'
                ? [7, 14, 30].map((n) => [n + ' days', day(addDays(origin, n))])
                : key === 'warranty'
                  ? [1, 2, 3].map((n) => [n + ' yr', day(addYears(origin, n))])
                  : [
                        [
                            'Next ' +
                                (edit.cycle === 'annual' ? 'year' : 'month'),
                            advance(edit.bought, edit.cycle, edit.bought),
                        ],
                    ];
        return (
            <span className="mt-1.5 flex flex-wrap gap-1">
                {options.map(([label, value]) => (
                    <button
                        key={label}
                        type="button"
                        aria-pressed={edit[key] === value}
                        className="rounded-full bg-muted px-2.5 py-2 text-xs font-medium text-muted-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                        onClick={() => setEdit({ ...edit, [key]: value })}
                    >
                        {label}
                    </button>
                ))}
            </span>
        );
    }
    function field(
        key:
            | 'title'
            | 'merchant'
            | 'serial'
            | 'invoiceNumber'
            | 'bought'
            | 'renewal'
            | 'returnBy'
            | 'warranty'
            | 'receipt'
            | 'notes',
        label: string,
        type = 'text',
        required = false,
    ) {
        return (
            <div className="min-w-0">
                <label className="block min-w-0">
                    {label}
                    <Input
                        className={input}
                        type={type}
                        required={required}
                        maxLength={key === 'title' ? 150 : 1000}
                        value={edit![key] ?? ''}
                        onChange={(e) =>
                            setEdit({ ...edit!, [key]: e.target.value })
                        }
                    />
                </label>
                {(key === 'returnBy' ||
                    key === 'warranty' ||
                    key === 'renewal') &&
                    shortcuts(key)}
            </div>
        );
    }
    return (
        <section className="folio text-sm" data-kind={section}>
            <div className="folio-hero" key={section}>
                <Engraving kind={section} />
                <small>
                    <Icon size={14} />
                    {sections[section]}
                </small>
                <h2
                    style={
                        subscription && monthly >= 100000
                            ? { fontSize: '7cqw' }
                            : undefined
                    }
                >
                    {subscription
                        ? money(monthly)
                        : section === 0
                          ? current.length + ' returnable'
                          : rows.length + (rows.length === 1 ? ' purchase' : ' purchases')}
                </h2>
                <p>
                    {subscription
                        ? 'Per month · ' + money(monthly * 12) + ' a year'
                        : section === 0
                          ? 'Open return windows'
                          : current.length + ' under warranty'}
                </p>
                <footer>
                    <span>
                        {overdue
                            ? overdue + ' overdue'
                            : soon
                              ? soon +
                                (section === 0
                                    ? ' closing within 7 days'
                                    : section === 1
                                      ? ' renewing within 7 days'
                                      : ' expiring within 7 days')
                              : current.length
                                ? 'Nothing due in 7 days'
                                : 'No active deadlines'}
                    </span>
                    <button onClick={() => open()}>
                        <Plus size={16} />
                        {subscription ? 'Add plan' : 'Add item'}
                    </button>
                </footer>
            </div>
            <div
                className="folio-switch"
                role="group"
                aria-label="Purchase trackers"
            >
                {['Returns', 'Subscriptions', 'Invoices'].map((s, i) => {
                    const Symbol = icons[i];
                    return (
                        <button
                            key={s}
                            aria-pressed={section === i}
                            onClick={() => {
                                setSection(i);
                                setQuery('');
                                setSearching(false);
                            }}
                        >
                            <Symbol size={21} strokeWidth={1.7} />
                            {s}
                        </button>
                    );
                })}
            </div>
            {subscription && suggestions.length > 0 && (
                <aside className="mb-6 rounded-[20px] bg-[#e3ebf5] px-4 py-4 text-[#213853]">
                    <h3 className="flex items-center gap-2 text-sm font-bold">
                        <ScanLine size={18} />
                        Possible subscriptions
                    </h3>
                    <p className="mt-1 text-xs">
                        These charges repeat in your ledger.
                    </p>
                    {suggestions.map((s) => (
                        <button
                            key={s.title + s.amount}
                            onClick={() => open(s)}
                            className="mt-3 flex w-full items-center justify-between gap-2 border-t border-current/10 pt-3 text-left"
                        >
                            <span className="min-w-0 break-words">
                                <b>
                                    {s.title} · {money(s.amount)}
                                </b>
                                <span className="mt-1 block text-[11px]">
                                    {pretty(s.previous)} & {pretty(s.bought)}
                                </span>
                            </span>
                            <span className="shrink-0 rounded-full bg-white/80 px-3 py-2 text-xs font-bold">
                                Review
                            </span>
                        </button>
                    ))}
                </aside>
            )}
            {rows.length > 0 && (
                <>
                    <div className="folio-heading">
                        <h3>
                            {
                                [
                                    'Return windows',
                                    'Your plans',
                                    'Purchase history',
                                ][section]
                            }
                        </h3>
                        <button
                            aria-label={
                                searching ? 'Close search' : 'Search purchases'
                            }
                            onClick={() => {
                                setQuery('');
                                setSearching(!searching);
                            }}
                        >
                            {searching ? <X size={17} /> : <Search size={17} />}
                        </button>
                    </div>
                    {searching && (
                        <Input
                            className="mb-4 h-11 rounded-full bg-white"
                            autoFocus
                            type="search"
                            aria-label="Search purchases"
                            placeholder="Item, store, serial or invoice number"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                        />
                    )}
                </>
            )}
            {!visible.length && (
                <div className="folio-empty">
                    <h3>
                        {rows.length
                            ? 'No matches'
                            : [
                                  'Keep your options open',
                                  'Know your monthly spend',
                                  'Keep proof of purchase',
                              ][section]}
                    </h3>
                    <p>
                        {rows.length
                            ? 'Try another name, store or serial number.'
                            : [
                                  'Pick an expense or enter a purchase to see how long you have to return it.',
                                  'Add a recurring payment to see the full yearly cost and the next renewal date.',
                                  'File an invoice now and add warranty or return dates whenever you have them.',
                              ][section]}
                    </p>
                    {!rows.length && (
                        <button
                            className="folio-link mx-auto"
                            onClick={() => open()}
                        >
                            <Plus size={16} />
                            {
                                [
                                    'Track a return',
                                    'Add subscription',
                                    'Add invoice',
                                ][section]
                            }
                        </button>
                    )}
                </div>
            )}
            {visible.map((p) => {
                const date = p[dateKey] || p.bought;
                const days = differenceInCalendarDays(
                    parseISO(date),
                    parseISO(today),
                );
                const event = deadlines(p).find(
                    (d) =>
                        d.label ===
                        ['Return by', 'Renews', 'Covered until'][section],
                );
                const label = section === 2 && !p.warranty && p.status !== 'returned' ? 'No warranty recorded' : !event
                    ? p.status
                    : days < 0
                      ? subscription
                          ? 'Overdue'
                          : 'Expired'
                      : days === 0
                        ? 'Today'
                        : days === 1
                          ? 'Tomorrow'
                          : days + ' days left';
                const start = subscription
                    ? subMonths(parseISO(date), p.cycle === 'annual' ? 12 : 1)
                    : parseISO(p.bought);
                const duration = Math.max(
                    1,
                    differenceInCalendarDays(parseISO(date), start),
                );
                return (
                    <article key={p.id} className="folio-item">
                        <button className="folio-row" onClick={() => open(p)}>
                            <span aria-hidden="true" className="folio-tile">
                                {Array.from(p.title)[0]?.toUpperCase()}
                            </span>
                            <span className="min-w-0 flex-1">
                                <strong className="block truncate text-[15px]">
                                    {p.title}
                                </strong>
                                <span className="mt-0.5 block truncate text-xs text-[#626c66]">
                                    {[
                                        p.merchant,
                                        p.cycle,
                                        section === 2 && p.invoiceNumber,
                                        section === 2 && p.serial,
                                    ]
                                        .filter(Boolean)
                                        .join(' · ') ||
                                        'Bought ' + pretty(p.bought)}
                                </span>
                            </span>
                            <b className="max-w-[45%] break-all text-right tabular-nums">
                                {money(p.amount)}
                            </b>
                        </button>
                        {active(p) && (
                            <div className="folio-meter" aria-hidden="true">
                                <span
                                    style={{
                                        width:
                                            Math.min(
                                                100,
                                                Math.max(
                                                    0,
                                                    (days / duration) * 100,
                                                ),
                                            ) + '%',
                                        background:
                                            days <= 7 ? '#c5773e' : undefined,
                                    }}
                                />
                            </div>
                        )}
                        <div
                            className={
                                'flex flex-wrap items-center justify-between gap-1 pb-3 text-xs ' +
                                (!active(p) ? 'pt-4' : '')
                            }
                        >
                            <span className="text-[#626c66]">
                                {event ? event.label + ' ' : !p[dateKey] ? 'Purchased ' : ''}
                                {pretty(date)}
                            </span>
                            <strong
                                className={
                                    active(p) && days <= 7
                                        ? 'text-[#a54c1b]'
                                        : 'text-[var(--ink)]'
                                }
                            >
                                {label.charAt(0).toUpperCase() + label.slice(1)}
                            </strong>
                        </div>
                        <div className="flex flex-wrap gap-x-4 border-t border-[#eeeae2] pt-1">
                            <button
                                className="folio-link"
                                onClick={() => open(p)}
                            >
                                <Pencil size={13} />
                                Edit
                            </button>
                            {p.receipt && (
                                <a
                                    className="folio-link"
                                    href={p.receipt}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    Receipt
                                    <ArrowUpRight size={14} />
                                </a>
                            )}
                            {event && days >= 0 && (
                                <a
                                    className="folio-link ml-auto"
                                    download="cashbook.ics"
                                    href={calendar(p, event)}
                                >
                                    <CalendarPlus size={15} />
                                    Add to calendar
                                </a>
                            )}
                        </div>
                    </article>
                );
            })}
            <Dialog
                open={!!edit}
                onOpenChange={(v) => {
                    if (!v && !busy) {
                        setEdit(null);
                        setError('');
                    }
                }}
            >
                {edit && (
                    <DialogContent className="folio-sheet max-h-[90dvh] overflow-y-auto rounded-2xl p-5">
                        <div className="flex items-center gap-2 text-xs font-bold text-primary">
                            <Icon size={16} />
                            {sections[section]}
                        </div>
                        <DialogTitle>
                            {edit.id ? 'Edit' : 'Add'}{' '}
                            {subscription ? 'subscription' : 'purchase'}
                        </DialogTitle>
                        <DialogDescription>
                            Tracking only. Your balance won’t change.
                        </DialogDescription>
                        <form
                            className="grid min-w-0 grid-cols-1 gap-3 text-xs font-medium"
                            onSubmit={(e) => {
                                e.preventDefault();
                                void save();
                            }}
                        >
                            {!edit.id && expenses.length > 0 && (
                                <label>
                                    Start from an expense
                                    <select
                                        className={input}
                                        value=""
                                        onChange={(e) => {
                                            const t = expenses.find(
                                                (t) => t.id === e.target.value,
                                            );
                                            if (!t) return;
                                            setAmountText(String(t.amount));
                                            setEdit({
                                                ...edit,
                                                title: t.title,
                                                amount: t.amount,
                                                bought: day(
                                                    parseISO(t.created_at),
                                                ),
                                            });
                                        }}
                                    >
                                        <option value="">
                                            Choose expense (optional)
                                        </option>
                                        {expenses.map((t) => (
                                            <option key={t.id} value={t.id}>
                                                {t.title} · {money(t.amount)} ·{' '}
                                                {pretty(
                                                    day(parseISO(t.created_at)),
                                                )}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                            )}
                            {field(
                                'title',
                                subscription ? 'Service' : 'Item',
                                'text',
                                true,
                            )}
                            <div className="grid grid-cols-1 min-[410px]:grid-cols-2 gap-2">
                                <label>
                                    Amount (₹)
                                    <Input
                                        required
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        className={input}
                                        value={amountText}
                                        onChange={(e) => {
                                            setAmountText(e.target.value);
                                            setEdit({
                                                ...edit,
                                                amount: Number(e.target.value),
                                            });
                                        }}
                                    />
                                </label>
                                {field(
                                    'bought',
                                    subscription ? 'Last payment' : 'Purchased',
                                    'date',
                                    true,
                                )}
                            </div>
                            {subscription ? (
                                <>
                                    <label>
                                        Billing cycle
                                        <select
                                            className={input}
                                            value={edit.cycle}
                                            onChange={(e) =>
                                                setEdit({
                                                    ...edit,
                                                    cycle: e.target
                                                        .value as Purchase['cycle'],
                                                })
                                            }
                                        >
                                            <option value="monthly">
                                                Monthly
                                            </option>
                                            <option value="annual">
                                                Annual
                                            </option>
                                        </select>
                                    </label>
                                    {field(
                                        'renewal',
                                        'Next renewal',
                                        'date',
                                        true,
                                    )}
                                    {edit.id && edit.renewal && edit.bought && (
                                        <button
                                            type="button"
                                            className="text-left text-primary"
                                            onClick={() =>
                                                setEdit({
                                                    ...edit,
                                                    renewal: advance(
                                                        edit.renewal,
                                                        edit.cycle,
                                                        edit.bought,
                                                    ),
                                                })
                                            }
                                        >
                                            Advance one billing cycle
                                        </button>
                                    )}
                                </>
                            ) : (
                                <>
                                    <p>
                                        Both dates are optional. Shortcuts
                                        count from the purchase date.
                                    </p>
                                    <div className="grid grid-cols-1 min-[410px]:grid-cols-2 gap-2">
                                        {field('returnBy', 'Return by', 'date')}
                                        {field(
                                            'warranty',
                                            'Warranty ends',
                                            'date',
                                        )}
                                    </div>
                                </>
                            )}
                            {field('invoiceNumber', 'Invoice number')}
                            <Invoices purchase={edit.id} pending={pending} onChange={setPending}/>
                            <details open={!!edit.id}>
                                <summary>
                                    Receipt,{' '}
                                    {subscription
                                        ? 'provider'
                                        : 'serial number'}{' '}
                                    & notes
                                </summary>
                                <div className="grid gap-3 pt-2">
                                    {!subscription &&
                                        field('serial', 'Serial number')}
                                    {field('merchant', 'Store or provider')}
                                    {field(
                                        'receipt',
                                        'Receipt link (HTTPS)',
                                        'url',
                                    )}
                                    {field('notes', 'Notes or order number')}
                                </div>
                            </details>
                            <label>
                                Status
                                <select
                                    className={input}
                                    value={edit.status}
                                    onChange={(e) =>
                                        setEdit({
                                            ...edit,
                                            status: e.target
                                                .value as Purchase['status'],
                                        })
                                    }
                                >
                                    {(subscription
                                        ? ['active', 'cancelled']
                                        : ['active', 'kept', 'returned']
                                    ).map((s) => (
                                        <option key={s} value={s}>
                                            {s[0].toUpperCase() + s.slice(1)}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <div className="save-bar">
                                {error && (
                                    <p
                                        role="alert"
                                        className="text-destructive"
                                    >
                                        {error}
                                    </p>
                                )}
                                <Button
                                    disabled={busy}
                                    className="h-12 w-full rounded-2xl bg-[#103f37]"
                                >
                                    {busy
                                        ? 'Saving…'
                                        : edit.id
                                          ? 'Save changes'
                                          : subscription
                                            ? 'Track subscription'
                                            : 'Track purchase'}
                                </Button>
                            </div>
                            {edit.id && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    className="text-destructive"
                                    disabled={busy}
                                    onClick={() => save(true)}
                                >
                                    Delete tracker
                                </Button>
                            )}
                        </form>
                    </DialogContent>
                )}
            </Dialog>
        </section>
    );
}
