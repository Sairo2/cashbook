'use client';

import { Engraving } from './Engraving';
import * as React from 'react';
import { ArrowUpRight, Book, Plus, ChevronRight } from 'lucide-react';
import { Ledger } from '@/lib/supabase';
import { getLedgers, createLedger } from '@/lib/store';
import { Button } from '@/components/ui/button';
import { AddLedgerDialog } from '@/components/features/ledgers/AddLedgerDialog';
import { TelegramLinkCard } from '@/components/features/lendings/TelegramLinkCard';

const LENDINGS_LEDGER_NAME = 'LENDINGS';

interface LedgerListProps {
    onSelectLedger: (ledger: Ledger) => void;
    userId: string;
}

export function LedgerList({ onSelectLedger, userId }: LedgerListProps) {
    const [ledgers, setLedgers] = React.useState<Ledger[]>([]);
    const [isDialogOpen, setIsDialogOpen] = React.useState(false);
    const [loading, setLoading] = React.useState(true);

    const loadLedgers = React.useCallback(async () => {
        setLoading(true);
        const storedLedgers = await getLedgers(userId);
        setLedgers(storedLedgers);
        setLoading(false);
    }, [userId]);

    React.useEffect(() => {
        loadLedgers();
    }, [loadLedgers]);

    const handleAddLedger = async (name: string, categories: string[], paymentModes: string[]) => {
        const newLedger = await createLedger(name, categories, paymentModes, userId);
        if (newLedger) {
            setLedgers(prev => [newLedger, ...prev]);
        }
        setIsDialogOpen(false);
    };

    const telegramLedger = ledgers.find(ledger => ledger.name === LENDINGS_LEDGER_NAME);
    const regularLedgers = ledgers.filter(ledger => ledger.name !== LENDINGS_LEDGER_NAME);
    const activeBookCount = regularLedgers.length + (telegramLedger ? 1 : 0);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center py-32 animate-fade-in">
                <div className="relative flex items-center justify-center">
                    <div className="animate-spin rounded-full h-10 w-10 border-2 border-primary/15 border-t-primary"></div>
                </div>
                <p className="text-muted-foreground text-sm mt-4 font-medium">Opening your books...</p>
            </div>
        );
    }

    return (
        <div className="folio min-h-screen pb-36 page-enter">
            <section className="mx-4 mt-5">
                <div className="folio-hero">
                    <Engraving kind={3}/>
                    <small>CashBook</small>
                    <h2>Your books</h2>
                    <p>{activeBookCount} active {activeBookCount===1?'book':'books'}</p>
                    <footer>
                        <span>{new Date().toLocaleDateString('en-GB',{weekday:'long', day:'numeric',month:'long'})}</span>
                        <button onClick={()=>setIsDialogOpen(true)}><Plus size={16}/>New ledger</button>
                    </footer>
                </div>
            </section>
            <section className="mx-auto w-full space-y-6 px-4 pt-6">
                {telegramLedger && (
                    <button
                        type="button"
                        className="group w-full rounded-[1.15rem] border border-primary/20 bg-card px-[18px] py-[17px] text-left shadow-[0_1px_0_rgba(255,255,255,0.82)_inset,0_12px_26px_rgba(41,35,26,0.06)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-accent/25 hover:shadow-[0_1px_0_rgba(255,255,255,0.9)_inset,0_16px_32px_rgba(41,35,26,0.09)] active:translate-y-0"
                        onClick={() => onSelectLedger(telegramLedger)}
                    >
                        <div className="flex items-center justify-between gap-4">
                            <div className="flex min-w-0 items-center gap-3.5">
                                <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-accent/55 text-primary">
                                    <ArrowUpRight className="h-5 w-5 stroke-[1.7]" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground/80">
                                        Lending tracker
                                    </p>
                                    <h3 className="mt-1 truncate text-[15px] font-medium tracking-[-0.005em] text-foreground">
                                        Telegram Lendings
                                    </h3>
                                    <p className="mt-1 text-[11px] text-muted-foreground/80">
                                        Synced entries from Telegram
                                    </p>
                                </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-2 text-primary">
                                <span className="text-[10px] font-semibold uppercase tracking-[0.16em]">
                                    Open
                                </span>
                                <ChevronRight className="h-[15px] w-[15px] text-muted-foreground/50 transition-transform group-hover:translate-x-0.5" />
                            </div>
                        </div>
                    </button>
                )}

                <div className="space-y-3">
                    <h2 className="text-2xl font-medium tracking-tight">Ledgers</h2>
                    {regularLedgers.length === 0 ? (
                        <div className="surface-card rounded-[1.15rem] px-5 py-14 text-center">
                            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-primary/10 bg-accent">
                                <Book className="h-7 w-7 text-primary" />
                            </div>
                            <h3 className="text-lg font-extrabold tracking-tight mb-1">Start with one ledger</h3>
                            <p className="text-muted-foreground text-xs leading-5 max-w-[280px] mx-auto mb-6">
                                Create a separate ledger for expenses, income, projects, or shared books.
                            </p>
                            <Button
                                onClick={() => setIsDialogOpen(true)}
                                variant="outline"
                                className="rounded-xl border-primary/20 bg-card/80 px-5 py-2.5 font-bold text-primary transition-all hover:bg-accent/70 active:scale-95"
                            >
                                <Plus className="mr-2 h-4 w-4" />
                                Create Your First Ledger
                            </Button>
                        </div>
                    ) : (
                        <div className="folio-books divide-y divide-border/60 rounded-[22px] bg-[#fffefa] px-3 shadow-sm">
                            {regularLedgers.map((ledger, index) => {
                                const initial = ledger.name.trim().charAt(0).toUpperCase() || 'L';

                                return (
                                    <button
                                        type="button"
                                        key={ledger.id}
                                        className="group flex w-full items-center gap-3.5 rounded-[0.65rem] px-1.5 py-[15px] text-left transition-colors duration-200 hover:bg-muted/45 active:bg-muted/60 animate-slide-up"
                                        style={{ animationDelay: `${index * 25}ms` }}
                                        onClick={() => onSelectLedger(ledger)}
                                    >
                                        <div className="flex min-w-0 flex-1 items-center gap-3.5">
                                            <div className="folio-tile">
                                                {initial}
                                            </div>
                                            <div className="min-w-0">
                                                <h3 className="truncate text-[15px] font-medium leading-tight tracking-[-0.005em] text-foreground">
                                                    {ledger.name}
                                                </h3>
                                                <p className="mt-1 truncate text-xs text-[#616b65]">
                                                    {`${ledger.categories?.length || 0} categories · ${ledger.payment_modes?.length || 0} payment modes`}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-3">
                                            <ChevronRight className="h-[15px] w-[15px] text-muted-foreground/45 transition-transform group-hover:translate-x-0.5" />
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Telegram Link Section */}
                <div className="pb-4 pt-1">
                    <TelegramLinkCard onLinked={loadLedgers} />
                </div>
            </section>

            <AddLedgerDialog
                isOpen={isDialogOpen}
                onClose={() => setIsDialogOpen(false)}
                onAdd={handleAddLedger}
            />
        </div>
    );
}
