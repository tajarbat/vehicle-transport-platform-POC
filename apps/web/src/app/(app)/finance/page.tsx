'use client';

import { useState } from 'react';
import { AlertTriangle, Banknote, FileClock, FileText } from 'lucide-react';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS, type PaymentMethod } from '@vtp/shared';
import { BarList, ColumnChart } from '@/components/charts';
import { InvoiceStatusBadge } from '@/components/status';
import { useToast } from '@/components/toast';
import { Alert, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, Modal, Mono, PageHeader, PageLoading, Segmented, Select, StatCard, Table, Td, Th } from '@/components/ui';
import { ApiError, api, type Paginated } from '@/lib/api';
import { date, money, moneyCompact } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import type { InvoiceDetail, InvoiceRow } from '@/lib/types';

interface Summary {
  outstandingCents: number;
  overdueCents: number;
  collectedLast30Cents: number;
  openInvoices: number;
  uninvoicedOrders: number;
  aging: { current: number; d1_30: number; d31_60: number; d61_90: number; d90plus: number };
  monthly: Array<{ month: string; invoicedCents: number; collectedCents: number }>;
}

const FILTERS = { all: '', unpaid: 'unpaid=true', paid: 'status=PAID', overdue: 'status=OVERDUE' } as const;
type Filter = keyof typeof FILTERS;

export default function FinancePage() {
  const summary = useApi<Summary>('/invoices/summary', { refreshMs: 30_000 });
  const [filter, setFilter] = useState<Filter>('all');
  const list = useApi<Paginated<InvoiceRow>>(`/invoices?pageSize=50&${FILTERS[filter]}`, { refreshMs: 30_000 });
  const [openId, setOpenId] = useState<string | null>(null);

  if (summary.error && !summary.data) return <ErrorState error={summary.error} onRetry={summary.reload} />;
  if (!summary.data) return <PageLoading />;
  const s = summary.data;

  return (
    <>
      <PageHeader title="Billing overview" description="Receivables, invoices and payment status (CAD, taxes by province)" />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Outstanding" value={moneyCompact(s.outstandingCents)} icon={<FileText className="size-4" />} tone="brand" hint={`${s.openInvoices} open invoices`} />
        <StatCard label="Overdue" value={moneyCompact(s.overdueCents)} icon={<AlertTriangle className="size-4" />} tone="danger" hint="Past due date" />
        <StatCard label="Collected (30 days)" value={moneyCompact(s.collectedLast30Cents)} icon={<Banknote className="size-4" />} tone="success" />
        <StatCard label="Orders not invoiced" value={s.uninvoicedOrders} icon={<FileClock className="size-4" />} tone="warning" hint="Invoices are generated on dispatch" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Invoiced vs collected" description="Last 6 months, by issue month" />
          <div className="p-5">
            <ColumnChart
              ariaLabel="Invoiced and collected amounts per month"
              data={s.monthly}
              xKey="month"
              series={[
                { key: 'invoicedCents', label: 'Invoiced' },
                { key: 'collectedCents', label: 'Collected' },
              ]}
              formatX={(m) => new Date(`${String(m)}-15T12:00:00`).toLocaleDateString('en-CA', { month: 'short' })}
              formatY={moneyCompact}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Receivables aging" description="Open balances by days past due" />
          <div className="p-5">
            <BarList
              formatValue={moneyCompact}
              items={[
                { key: 'current', label: 'Current', value: s.aging.current },
                { key: '1-30', label: '1–30 days', value: s.aging.d1_30 },
                { key: '31-60', label: '31–60 days', value: s.aging.d31_60 },
                { key: '61-90', label: '61–90 days', value: s.aging.d61_90 },
                { key: '90+', label: '90+ days', value: s.aging.d90plus },
              ]}
            />
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Invoices"
          description="Select an invoice to preview it or record a payment"
          action={<Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'unpaid', label: 'Unpaid' }, { value: 'overdue', label: 'Overdue' }, { value: 'paid', label: 'Paid' }]} />}
        />
        {!list.data ? (
          <PageLoading />
        ) : list.data.data.length === 0 ? (
          <EmptyState title="No invoices" description="Nothing matches this filter." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Invoice</Th>
                <Th>Customer</Th>
                <Th>Order</Th>
                <Th>Issued</Th>
                <Th>Due</Th>
                <Th align="right">Total</Th>
                <Th align="right">Balance</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {list.data.data.map((inv) => (
                <tr key={inv.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpenId(inv.id)}>
                  <Td><Mono>{inv.invoiceNumber}</Mono></Td>
                  <Td>{inv.customer.name}</Td>
                  <Td><Mono className="text-slate-500">{inv.transportOrder.orderNumber}</Mono></Td>
                  <Td>{date(inv.issueDate)}</Td>
                  <Td>{date(inv.dueDate)}</Td>
                  <Td align="right">{money(inv.totalCents)}</Td>
                  <Td align="right" className="font-medium">{money(inv.balanceCents)}</Td>
                  <Td><InvoiceStatusBadge status={inv.status} /></Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {openId && (
        <InvoiceModal
          id={openId}
          onClose={() => setOpenId(null)}
          onChanged={() => {
            list.reload();
            summary.reload();
          }}
        />
      )}
    </>
  );
}

function InvoiceModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { data, error, reload } = useApi<InvoiceDetail>(`/invoices/${id}`);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('EFT');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function recordPayment() {
    const cents = Math.round(Number(amount) * 100);
    if (!cents || cents <= 0) return setFormError('Enter a positive amount');
    if (reference.trim().length < 2) return setFormError('Enter a payment reference');
    setBusy(true);
    setFormError(null);
    try {
      await api(`/invoices/${id}/payments`, { method: 'POST', body: { amountCents: cents, method, reference: reference.trim() } });
      toast.success('Payment recorded');
      setAmount('');
      setReference('');
      reload();
      onChanged();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not record payment');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} size="lg" title={data ? `Invoice ${data.invoiceNumber}` : 'Invoice'} description={data ? `${data.customer.name} · order ${data.transportOrder.orderNumber}` : undefined}>
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data ? (
        <PageLoading />
      ) : (
        <div className="space-y-5">
          <div className="flex items-center justify-between text-[13px] text-slate-600">
            <span>
              Issued {date(data.issueDate)} · Due {date(data.dueDate)} ({data.customer.paymentTermsDays} days)
            </span>
            <InvoiceStatusBadge status={data.status} />
          </div>
          <Table>
            <thead>
              <tr>
                <Th>Description</Th>
                <Th align="right">Qty</Th>
                <Th align="right">Unit</Th>
                <Th align="right">Amount</Th>
              </tr>
            </thead>
            <tbody>
              {data.lineItems.map((li, i) => (
                <tr key={i}>
                  <Td>{li.description}</Td>
                  <Td align="right">{li.quantity}</Td>
                  <Td align="right">{money(li.unitCents)}</Td>
                  <Td align="right">{money(li.amountCents)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <dl className="ml-auto w-72 space-y-1.5 text-[13px]">
            <TotalRow label="Subtotal" value={money(data.subtotalCents)} />
            <TotalRow label="Fuel surcharge" value={money(data.fuelSurchargeCents)} />
            <TotalRow label={data.taxLabel} value={money(data.taxCents)} />
            <TotalRow label="Total" value={money(data.totalCents)} strong />
            <TotalRow label="Paid" value={money(data.paidCents)} />
            <TotalRow label="Balance due" value={money(data.balanceCents)} strong />
          </dl>
          {data.payments.length > 0 && (
            <div>
              <p className="mb-2 text-[13px] font-semibold text-slate-900">Payments</p>
              <ul className="divide-y divide-slate-100 rounded-lg text-[13px] ring-1 ring-slate-200">
                {data.payments.map((p) => (
                  <li key={p.id} className="flex justify-between px-3 py-2">
                    <span>
                      {date(p.receivedAt)} · {PAYMENT_METHOD_LABELS[p.method]} · <Mono>{p.reference}</Mono>
                    </span>
                    <span className="font-medium tabular">{money(p.amountCents)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {data.balanceCents > 0 && data.status !== 'VOID' && (
            <div className="rounded-lg bg-slate-50 p-4 ring-1 ring-slate-200">
              <p className="mb-3 text-[13px] font-semibold text-slate-900">Record payment</p>
              <div className="grid gap-3 sm:grid-cols-[8rem_9rem_1fr_auto] sm:items-end">
                <Field label="Amount (CAD)">
                  <Input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={(data.balanceCents / 100).toFixed(2)} />
                </Field>
                <Field label="Method">
                  <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {PAYMENT_METHOD_LABELS[m]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Reference">
                  <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="EFT trace / cheque #" maxLength={80} />
                </Field>
                <Button variant="primary" loading={busy} onClick={recordPayment}>
                  Record
                </Button>
              </div>
              {formError && <div className="mt-3"><Alert tone="danger">{formError}</Alert></div>}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? 'border-t border-slate-200 pt-1.5 font-semibold text-slate-900' : 'text-slate-600'}`}>
      <dt>{label}</dt>
      <dd className="tabular">{value}</dd>
    </div>
  );
}
