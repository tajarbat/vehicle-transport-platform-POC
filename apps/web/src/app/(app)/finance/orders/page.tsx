'use client';

import { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { CUSTOMER_TYPE_LABELS, SERVICE_TYPE_LABELS, type CustomerType, type InvoiceLineItem, type InvoiceStatus, type OrderStatus, type ServiceType } from '@vtp/shared';
import { InvoiceStatusBadge, OrderStatusBadge } from '@/components/status';
import { useToast } from '@/components/toast';
import { Alert, Button, Card, CardHeader, DescriptionList, EmptyState, ErrorState, Mono, PageHeader, PageLoading, SearchInput, Segmented, Table, Td, Th } from '@/components/ui';
import { ApiError, api, type Paginated } from '@/lib/api';
import { cx, date, km, money } from '@/lib/format';
import { useApi, useDebounced } from '@/lib/hooks';
import type { Customer } from '@/lib/types';

interface OrderRow {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  serviceType: ServiceType;
  pickupCity: string;
  pickupProvince: string;
  deliveryCity: string;
  deliveryProvince: string;
  createdAt: string;
  customer: { id: string; name: string; code: string; type: CustomerType };
  invoice: { id: string; invoiceNumber: string; status: InvoiceStatus; totalCents: number; paidCents: number } | null;
  vehicleCount: number;
  deliveredCount: number;
  estimatedValueCents: number;
}

interface Preview {
  order: { id: string; orderNumber: string; serviceType: ServiceType; route: string; distanceKm: number; customerReference: string | null };
  customer: Customer;
  existingInvoice: { id: string; invoiceNumber: string } | null;
  issueDate: string;
  dueDate: string;
  lineItems: InvoiceLineItem[];
  subtotalCents: number;
  fuelSurchargeCents: number;
  taxLabel: string;
  taxCents: number;
  totalCents: number;
}

type Filter = 'all' | 'uninvoiced' | 'invoiced';

export default function OrderBillingPage() {
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const q = useDebounced(search);
  const list = useApi<Paginated<OrderRow>>(`/orders?pageSize=50${filter === 'uninvoiced' ? '&uninvoiced=true' : ''}${q ? `&search=${encodeURIComponent(q)}` : ''}`, { refreshMs: 30_000 });
  const rows = (list.data?.data ?? []).filter((o) => filter !== 'invoiced' || o.invoice);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedId && rows[0]) setSelectedId(rows[0].id);
  }, [rows, selectedId]);

  if (list.error && !list.data) return <ErrorState error={list.error} onRetry={list.reload} />;

  return (
    <>
      <PageHeader title="Order billing" description="Billing status per transport order, customer billing details and invoice generation preview" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <Card>
          <CardHeader
            title="Transport orders"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <SearchInput value={search} onChange={setSearch} placeholder="Order, customer, city…" className="w-56" />
                <Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'uninvoiced', label: 'Not invoiced' }, { value: 'invoiced', label: 'Invoiced' }]} />
              </div>
            }
          />
          {!list.data ? (
            <PageLoading />
          ) : rows.length === 0 ? (
            <EmptyState title="No orders" description="Nothing matches this filter." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Order</Th>
                  <Th>Customer / route</Th>
                  <Th align="right">Delivered</Th>
                  <Th>Order</Th>
                  <Th>Invoice</Th>
                  <Th align="right">Balance</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id} onClick={() => setSelectedId(o.id)} className={cx('cursor-pointer', o.id === selectedId ? 'bg-brand-50' : 'hover:bg-slate-50')}>
                    <Td className="whitespace-nowrap"><Mono>{o.orderNumber}</Mono></Td>
                    <Td>
                      <span className="block font-medium text-slate-900">{o.customer.name}</span>
                      <span className="block text-[12px] text-slate-500">
                        {o.pickupCity} → {o.deliveryCity}
                      </span>
                    </Td>
                    <Td align="right">
                      {o.deliveredCount}/{o.vehicleCount}
                    </Td>
                    <Td><OrderStatusBadge status={o.status} /></Td>
                    <Td className="whitespace-nowrap">{o.invoice ? <InvoiceStatusBadge status={o.invoice.status} /> : <span className="text-[12.5px] text-slate-400">Not invoiced</span>}</Td>
                    <Td align="right" className="font-medium">{o.invoice ? money(o.invoice.totalCents - o.invoice.paidCents) : '—'}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
        <div className="xl:sticky xl:top-20 xl:self-start">{selectedId ? <BillingPanel key={selectedId} orderId={selectedId} onGenerated={list.reload} /> : null}</div>
      </div>
    </>
  );
}

function BillingPanel({ orderId, onGenerated }: { orderId: string; onGenerated: () => void }) {
  const toast = useToast();
  const { data, error, reload } = useApi<Preview>(`/invoices/preview/${orderId}`);
  const [generating, setGenerating] = useState(false);

  async function generate() {
    setGenerating(true);
    try {
      await api('/invoices/generate', { method: 'POST', body: { transportOrderId: orderId } });
      // Generation runs in the background worker; poll until the invoice exists.
      for (let i = 0; i < 15; i++) {
        await new Promise((r) => setTimeout(r, 1000));
        const p = await api<Preview>(`/invoices/preview/${orderId}`);
        if (p.existingInvoice) {
          toast.success(`Invoice ${p.existingInvoice.invoiceNumber} generated`);
          break;
        }
      }
      reload();
      onGenerated();
    } catch (err) {
      toast.error('Could not generate invoice', err instanceof ApiError ? err.message : undefined);
    } finally {
      setGenerating(false);
    }
  }

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data) return <Card className="p-6"><PageLoading /></Card>;
  const c = data.customer;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Customer billing" description={`${c.name} · ${CUSTOMER_TYPE_LABELS[c.type as CustomerType] ?? c.type}`} />
        <div className="p-5">
          <DescriptionList
            items={[
              { label: 'Billing contact', value: `${c.contactName} · ${c.email}` },
              { label: 'Phone', value: c.phone },
              { label: 'Billing address', value: `${c.billingAddress}, ${c.city}, ${c.province} ${c.postalCode}` },
              { label: 'GST/HST number', value: c.gstNumber ?? '—' },
              { label: 'Payment terms', value: `Net ${c.paymentTermsDays} days` },
              { label: 'Customer code', value: c.code },
            ]}
          />
        </div>
      </Card>
      <Card>
        <CardHeader
          title={data.existingInvoice ? `Invoice ${data.existingInvoice.invoiceNumber}` : 'Invoice preview'}
          description={`${data.order.orderNumber} · ${data.order.route} · ${km(data.order.distanceKm)} · ${SERVICE_TYPE_LABELS[data.order.serviceType]}`}
        />
        <div className="space-y-4 p-5">
          {data.existingInvoice ? (
            <Alert tone="success" title="Already invoiced">Open the Invoices page to view payments or record a payment against {data.existingInvoice.invoiceNumber}.</Alert>
          ) : (
            <Alert tone="info" title="Preview only">Nothing is saved until you generate. Invoices are also generated automatically when the order is first dispatched.</Alert>
          )}
          {data.lineItems.length === 0 ? (
            <p className="text-sm text-slate-500">This order has no vehicles yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-[13px]">
              {data.lineItems.map((li, i) => (
                <li key={i} className="flex justify-between gap-3 py-1.5">
                  <span className="text-slate-700">{li.description}</span>
                  <span className="shrink-0 tabular">{money(li.amountCents)}</span>
                </li>
              ))}
            </ul>
          )}
          <dl className="space-y-1 border-t border-slate-200 pt-3 text-[13px]">
            <Line label="Subtotal" value={money(data.subtotalCents)} />
            <Line label="Fuel surcharge (9%)" value={money(data.fuelSurchargeCents)} />
            <Line label={data.taxLabel} value={money(data.taxCents)} />
            <Line label="Total (CAD)" value={money(data.totalCents)} strong />
          </dl>
          {!data.existingInvoice && (
            <>
              <p className="text-[12px] text-slate-500">
                Issue {date(data.issueDate)} · due {date(data.dueDate)}
              </p>
              <Button variant="primary" className="w-full" icon={<FileText className="size-4" />} loading={generating} disabled={data.lineItems.length === 0} onClick={generate}>
                Generate invoice
              </Button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cx('flex justify-between', strong ? 'pt-1 font-semibold text-slate-900' : 'text-slate-600')}>
      <dt>{label}</dt>
      <dd className="tabular">{value}</dd>
    </div>
  );
}
