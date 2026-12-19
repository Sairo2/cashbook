import {
    addMonths,
    differenceInCalendarDays,
    format,
    isValid,
    parseISO,
} from 'date-fns';

export type Purchase = {
    title: string;
    amount: number;
    bought: string;
    returnBy: string;
    warranty: string;
    cycle: 'monthly' | 'annual' | '';
    renewal: string;
    status: 'active' | 'returned' | 'kept' | 'cancelled';
    merchant: string;
    serial: string;
    receipt: string;
    notes: string;
};
export type SavedPurchase = Purchase & { id: string };
export const day = (date: Date) => format(date, 'yyyy-MM-dd');

export function validate(p: Purchase): string | null {
    if (
        !p ||
        typeof p !== 'object' ||
        ![p.title, p.merchant, p.serial, p.receipt, p.notes].every(
            (x) => typeof x === 'string' && x.length <= 1000,
        ) ||
        !p.title.trim() ||
        p.title.length > 150 ||
        typeof p.amount !== 'number' ||
        !/^[0-9]{1,10}(\.\d{1,2})?$/.test(String(p.amount)) ||
        p.amount <= 0
    )
        return 'Enter a name and positive amount with up to two decimal places.';
    if (
        !['', 'monthly', 'annual'].includes(p.cycle) ||
        !(
            p.cycle ? ['active', 'cancelled'] : ['active', 'kept', 'returned']
        ).includes(p.status)
    )
        return 'Choose a valid tracking status.';
    if (
        !p.bought ||
        (p.cycle
            ? !p.renewal || p.returnBy || p.warranty
            : p.renewal || !(p.returnBy || p.warranty))
    )
        return 'Set a renewal date or at least one return or warranty deadline.';
    for (const d of [p.bought, p.returnBy, p.warranty, p.renewal]) {
        if (d === '') continue;
        if (
            typeof d !== 'string' ||
            !/^[1-9]\d{3}-\d\d-\d\d$/.test(d) ||
            !isValid(parseISO(d)) ||
            d < p.bought
        )
            return 'Deadlines must fall on or after the purchase date.';
    }
    if (
        p.receipt &&
        (!URL.canParse(p.receipt) || new URL(p.receipt).protocol !== 'https:')
    )
        return 'Use an HTTPS receipt link.';
    return null;
}

export function deadlines(p: Purchase) {
    if (p.status === 'returned' || p.status === 'cancelled') return [];
    return [
        { label: 'Return by', date: p.status === 'kept' ? '' : p.returnBy },
        { label: 'Covered until', date: p.warranty },
        { label: 'Renews', date: p.renewal },
    ]
        .filter((d) => d.date)
        .sort((a, b) => a.date.localeCompare(b.date));
}

export function advance(
    date: string,
    cycle: Purchase['cycle'],
    anchor: string,
) {
    const next = addMonths(parseISO(date), cycle === 'annual' ? 12 : 1);
    const last = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
    next.setDate(Math.min(last, parseISO(anchor).getDate()));
    return day(next);
}

type Charge = {
    title: string;
    amount: number;
    created_at: string;
    type: string;
};
const key = (t: Pick<Charge, 'title' | 'amount'>) =>
    t.title.trim().toLowerCase().replace(/\s+/g, ' ') + '|' + t.amount;

export function detect(charges: Charge[], tracked: Purchase[]) {
    const groups = new Map<string, Charge[]>();
    const known = new Set(tracked.filter((p) => p.cycle).map(key));
    for (const t of charges) {
        if (t.type !== 'cash_out' || known.has(key(t))) continue;
        const group = groups.get(key(t)) ?? [];
        group.push(t);
        groups.set(key(t), group);
    }
    const results = [];
    for (const group of groups.values()) {
        if (group.length < 2) continue;
        const [latest, previous] = group.sort((a, b) =>
            b.created_at.localeCompare(a.created_at),
        );
        const gap = differenceInCalendarDays(
            parseISO(latest.created_at),
            parseISO(previous.created_at),
        );
        const cycle =
            gap >= 26 && gap <= 35
                ? 'monthly'
                : gap >= 360 && gap <= 370
                  ? 'annual'
                  : '';
        if (!cycle) continue;
        const bought = day(parseISO(latest.created_at));
        results.push({
            title: latest.title,
            amount: latest.amount,
            bought,
            cycle: cycle as Purchase['cycle'],
            renewal: advance(bought, cycle, bought),
            previous: day(parseISO(previous.created_at)),
        });
    }
    return results;
}
