'use client';

import { useEffect, useState, useMemo } from 'react';
import {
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
    'Warranty Wallet',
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
    const [section, setSection] = useState(0);
    const [query, setQuery] = useState('');
    const [amountText, setAmountText] = useState('');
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
                'Delete this tracker, including its receipt link? Your ledger stays unchanged.',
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
                if (!edit[dateKey]) setSection(edit.warranty ? 2 : 0);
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
    const rows = items.filter((p) => p[dateKey]);
    const active = (p: Purchase) =>
        deadlines(p).some(
            (d) =>
                d.date === p[dateKey] &&
                (section !== 0 || p.status === 'active'),
        ) &&
        (subscription || p[dateKey] >= today);
    const visible = rows
        .filter((p) =>
            [p.title, p.merchant, p.serial, p.notes]
                .join(' ')
                .toLowerCase()
                .includes(query.trim().toLowerCase()),
        )
        .sort(
            (a, b) =>
                Number(active(b)) - Number(active(a)) ||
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
                        value={edit![key]}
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
        <section className="space-y-4 text-sm">
            <div className="flex gap-1 rounded-xl bg-muted p-1">
                {['Returns', 'Subscriptions', 'Warranties'].map((s, i) => (
                    <button
                        key={s}
                        aria-pressed={section === i}
                        className="flex-1 rounded-lg py-2 text-xs font-semibold aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm"
                        onClick={() => {
                            setSection(i);
                            setQuery('');
                        }}
                    >
                        {s}
                    </button>
                ))}
            </div>
            <div className="surface-card rounded-2xl p-4">
                <div className="flex items-center justify-between gap-1">
                    <h2 className="flex items-center gap-2 font-bold">
                        <Icon size={18} className="shrink-0 text-primary" />
                        {sections[section]}
                    </h2>
                    <Button size="sm" onClick={() => open()}>
                        <Plus size={15} />
                        Add
                    </Button>
                </div>
                <p className="mt-4 text-2xl font-bold tracking-tight">
                    {subscription
                        ? money(monthly) + ' / month'
                        : current.length +
                          (section === 0 ? ' returnable' : ' covered')}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {subscription && <span>{money(monthly * 12)} / year</span>}
                    {overdue > 0 && (
                        <span className="rounded-full bg-destructive/10 px-2 py-1 font-semibold text-destructive">
                            {overdue} overdue
                        </span>
                    )}
                    <span
                        className={
                            soon
                                ? 'rounded-full bg-primary/10 px-2 py-1 font-semibold text-primary'
                                : ''
                        }
                    >
                        {soon
                            ? soon + ' due in the next 7 days'
                            : 'Nothing due in the next 7 days'}
                    </span>
                </div>
            </div>
            {subscription && suggestions.length > 0 && (
                <aside className="rounded-2xl border border-primary/25 bg-primary/5 p-4">
                    <h3 className="font-semibold">Possible subscriptions</h3>
                    <p className="text-xs text-muted-foreground">
                        Matching expenses in this ledger. Review before
                        tracking.
                    </p>
                    {suggestions.map((s) => (
                        <button
                            className="mt-3 block w-full text-left"
                            key={s.title + s.amount}
                            onClick={() => open(s)}
                        >
                            <strong>
                                {s.title} · {money(s.amount)}
                            </strong>
                            <span className="float-right text-primary">
                                Review
                            </span>
                            <br />
                            <small>
                                {pretty(s.previous)} and {pretty(s.bought)} ·{' '}
                                {s.cycle}
                            </small>
                        </button>
                    ))}
                </aside>
            )}
            {rows.length > 0 && (
                <Input
                    type="search"
                    aria-label="Search purchases"
                    placeholder="Search by name, store, serial or notes"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                />
            )}
            {!visible.length && (
                <p className="p-4 text-center text-muted-foreground">
                    {rows.length
                        ? 'No matches.'
                        : subscription
                          ? 'Add a plan manually or review suggestions when two matching monthly or annual expenses appear.'
                          : 'Add an item from your expenses or enter it manually. You can track both deadlines together.'}
                </p>
            )}
            {visible.map((p) => {
                const date = p[dateKey];
                const days = differenceInCalendarDays(
                    parseISO(date),
                    parseISO(today),
                );
                const event = deadlines(p).find(
                    (d) =>
                        d.label ===
                        ['Return by', 'Renews', 'Covered until'][section],
                );
                const label = !event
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
                return (
                    <article
                        key={p.id}
                        className="surface-card rounded-2xl p-4"
                    >
                        <button
                            className="w-full text-left"
                            onClick={() => open(p)}
                        >
                            <span className="float-right ml-2 font-semibold">
                                {money(p.amount)}
                            </span>
                            <strong className="break-words">{p.title}</strong>
                            <span className="block break-words text-xs text-muted-foreground">
                                {[
                                    p.merchant,
                                    p.cycle,
                                    section === 2 && p.serial,
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </span>
                            <span className="mt-3 flex items-center justify-between gap-1 text-xs">
                                <span>
                                    {event ? event.label + ' ' : ''}
                                    {pretty(date)}
                                </span>
                                <strong
                                    className={
                                        active(p) && days <= 7
                                            ? 'rounded-full bg-destructive/10 px-2 py-1 text-destructive'
                                            : 'rounded-full bg-muted px-2 py-1 capitalize text-muted-foreground'
                                    }
                                >
                                    {label}
                                </strong>
                            </span>
                        </button>
                        <div className="mt-3 flex gap-4 border-t pt-3 text-xs font-semibold text-primary">
                            <button onClick={() => open(p)}>Edit</button>
                            {p.receipt && (
                                <a
                                    href={p.receipt}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    Receipt
                                </a>
                            )}
                            {event && days >= 0 && (
                                <a
                                    className="ml-auto flex items-center gap-1"
                                    download="cashbook.ics"
                                    href={calendar(p, event)}
                                >
                                    <CalendarPlus size={14} />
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
                    <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl p-5">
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
                                        Choose one or both deadlines. Shortcuts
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
                                    {field('serial', 'Serial number')}
                                </>
                            )}
                            {field('merchant', 'Store or provider')}
                            {field('receipt', 'Receipt link (HTTPS)', 'url')}
                            {field('notes', 'Notes or order number')}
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
                            {error && (
                                <p role="alert" className="text-destructive">
                                    {error}
                                </p>
                            )}
                            <Button disabled={busy} className="h-11">
                                {busy
                                    ? 'Saving…'
                                    : edit.id
                                      ? 'Save changes'
                                      : subscription
                                        ? 'Track subscription'
                                        : 'Track purchase'}
                            </Button>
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
