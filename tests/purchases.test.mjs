import assert from 'node:assert/strict';
import test from 'node:test';
import { advance, deadlines, detect, validate } from '../lib/purchases.ts';

const item = {
    title: 'Headphones',
    amount: 1200.25,
    bought: '2026-12-20',
    returnBy: '2026-12-31',
    warranty: '2027-12-20',
    status: 'active',
    cycle: '',
    renewal: '',
    receipt: 'https://example.com/order',
    serial: '',
    notes: '',
    merchant: '',
};

test('keeping an item preserves coverage and returning it ends both reminders', () => {
    assert.equal(validate(item), null);
    assert.deepEqual(
        deadlines(item).map((d) => d.date),
        [item.returnBy, item.warranty],
    );
    assert.deepEqual(
        deadlines({ ...item, status: 'kept' }).map((d) => d.date),
        [item.warranty],
    );
    assert.deepEqual(deadlines({ ...item, status: 'returned' }), []);
});

test('rejects invalid money, unsafe links, impossible dates and inconsistent states', () => {
    for (const patch of [
        { amount: 0 },
        { amount: 0.001 },
        { receipt: 'javascript:void(0)' },
        { returnBy: '2026-12-19' },
        { warranty: '2027-02-29' },
        { invoiceNumber: 3 },
        { status: 'cancelled' },
        { cycle: 'monthly', renewal: '2027-01-01' },
    ]) {
        assert.ok(validate({ ...item, ...patch }));
    }
});

test('recurring suggestions use matching expenses, exclude income and suppress tracked plans', () => {
    const charge = (created_at, title = 'Music', amount = 120) => ({
        created_at,
        title,
        amount,
        type: 'cash_out',
    });
    const pair = [charge('2026-11-10'), charge('2026-12-10', ' MUSIC ')];
    const [plan] = detect(pair, []);
    assert.equal(plan.renewal, '2027-01-10');
    const saved = {
        ...item,
        ...plan,
        returnBy: '',
        warranty: '',
        status: 'cancelled',
    };
    assert.equal(validate(saved), null);
    assert.deepEqual(deadlines(saved), []);
    assert.deepEqual(detect(pair, [saved]), []);
    for (const other of [
        charge('2026-11-11'),
        charge('2026-12-10', 'Music', 130),
        { ...pair[1], type: 'cash_in' },
    ])
        assert.deepEqual(detect([pair[0], other], []), []);
    assert.equal(
        detect([pair[0], charge('2025-11-10')], [])[0].cycle,
        'annual',
    );
});

test('month-end renewals clamp and recover the billing day', () => {
    const feb = advance('2027-01-31', 'monthly', '2027-01-31');
    assert.equal(feb, '2027-02-28');
    assert.equal(advance(feb, 'monthly', '2027-01-31'), '2027-03-31');
    assert.equal(advance('2028-02-29', 'annual', '2028-02-29'), '2029-02-28');
});

test('invoices can be filed without deadlines and subscriptions still require a renewal', () => {
    const invoice = {...item, invoiceNumber:'INV-043', returnBy:'', warranty:''};
    assert.equal(validate(invoice), null);
    assert.deepEqual(deadlines(invoice), []);
    assert.ok(validate({...invoice, cycle:'annual'}));
});
