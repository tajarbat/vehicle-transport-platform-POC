'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Camera, ClipboardCheck, Play } from 'lucide-react';
import { CONDITION_LABELS, INSPECTION_KIND_LABELS, type ConditionRating, type VehicleStatus } from '@vtp/shared';
import { VehicleStatusBadge } from '@/components/status';
import { useToast } from '@/components/toast';
import { Badge, Button, ButtonLink, Card, EmptyState, ErrorState, LoadingBlock, Mono, PageHeader, Pagination, SearchInput, Segmented, Table, Td, Th } from '@/components/ui';
import { api, qs, type Paginated } from '@/lib/api';
import { dateTime, duration, hoursSince } from '@/lib/format';
import { useApi, useDebounced } from '@/lib/hooks';
import type { VehicleRow } from '@/lib/types';

interface InspectionRow {
  id: string;
  kind: 'ARRIVAL' | 'FULL';
  status: 'IN_PROGRESS' | 'COMPLETED';
  exteriorCondition: ConditionRating | null;
  interiorCondition: ConditionRating | null;
  damages: unknown[];
  startedAt: string;
  completedAt: string | null;
  vehicle: { id: string; stockNumber: string; vin: string; make: string; model: string; year: number; color: string; status: VehicleStatus };
  inspector: { firstName: string; lastName: string } | null;
  _count: { photos: number };
}

export default function InspectionsPage() {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<'queue' | 'history'>('queue');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounced(search);
  const queue = useApi<Paginated<VehicleRow>>(`/vehicles${qs({ status: 'ARRIVED,AWAITING_INSPECTION,INSPECTION_IN_PROGRESS', search: q, sortBy: 'arrivedAt', sortOrder: 'asc', pageSize: 50 })}`, { refreshMs: 30_000 });
  const history = useApi<Paginated<InspectionRow>>(tab === 'history' ? `/inspections${qs({ search: q, page, pageSize: 20 })}` : null);
  const [starting, setStarting] = useState<string | null>(null);

  const start = async (vehicleId: string) => {
    setStarting(vehicleId);
    try {
      const inspection = await api<{ id: string }>(`/inspections/start/${vehicleId}`, { method: 'POST' });
      router.push(`/warehouse/inspections/${inspection.id}`);
    } catch (err) {
      toast.error('Could not start inspection', (err as Error).message);
      setStarting(null);
    }
  };
  const queueAndStart = async (vehicleId: string) => {
    setStarting(vehicleId);
    try {
      await api(`/vehicles/${vehicleId}/status`, { method: 'PATCH', body: { status: 'AWAITING_INSPECTION' } });
      await start(vehicleId);
    } catch (err) {
      toast.error('Could not queue vehicle', (err as Error).message);
      setStarting(null);
    }
  };

  const queueCount = queue.data?.meta.total;

  return (
    <>
      <PageHeader title="Inspections" description="Pre-dispatch inspection queue and completed inspection records." />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <Segmented
            value={tab}
            onChange={(t) => {
              setTab(t);
              setPage(1);
            }}
            options={[
              { value: 'queue', label: 'Queue', count: queueCount },
              { value: 'history', label: 'All inspections' },
            ]}
          />
          <SearchInput value={search} onChange={setSearch} placeholder="Search VIN, stock #, make or model" className="min-w-[260px] flex-1" />
        </div>

        {tab === 'queue' ? (
          queue.error ? (
            <ErrorState error={queue.error} onRetry={queue.reload} />
          ) : !queue.data ? (
            <LoadingBlock />
          ) : queue.data.data.length === 0 ? (
            <EmptyState icon={<ClipboardCheck className="size-5" />} title="Inspection queue is clear" description="Vehicles appear here when they are received at a terminal." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Vehicle</Th>
                  <Th>Terminal / slot</Th>
                  <Th>Customer</Th>
                  <Th>Waiting</Th>
                  <Th>Status</Th>
                  <Th align="right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {queue.data.data.map((v) => {
                  const waited = hoursSince(v.arrivedAt);
                  return (
                    <tr key={v.id} className="hover:bg-slate-50">
                      <Td>
                        <Link href={`/warehouse/inventory/${v.id}`} className="font-medium text-slate-900 hover:text-brand-700">
                          {v.year} {v.make} {v.model}
                        </Link>
                        <p className="text-[12px] text-slate-500">
                          <Mono>{v.stockNumber}</Mono> · <Mono>{v.vin}</Mono>
                        </p>
                      </Td>
                      <Td>
                        {v.warehouse?.code} · {v.location?.code ?? '—'}
                      </Td>
                      <Td>
                        <span className="block">{v.transportOrder.customer.name}</span>
                        <span className="text-[12px] text-slate-500">{v.transportOrder.orderNumber}</span>
                      </Td>
                      <Td>
                        <span className={waited > 24 ? 'font-semibold text-amber-700' : ''}>{duration(waited)}</span>
                      </Td>
                      <Td>
                        <VehicleStatusBadge status={v.status} />
                      </Td>
                      <Td align="right">
                        {v.status === 'INSPECTION_IN_PROGRESS' ? (
                          <ButtonLink href={`/warehouse/inventory/${v.id}`} size="sm">
                            Continue
                          </ButtonLink>
                        ) : (
                          <Button size="sm" variant="primary" icon={<Play className="size-3.5" />} loading={starting === v.id} onClick={() => void (v.status === 'ARRIVED' ? queueAndStart(v.id) : start(v.id))}>
                            Start inspection
                          </Button>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )
        ) : history.error ? (
          <ErrorState error={history.error} onRetry={history.reload} />
        ) : !history.data ? (
          <LoadingBlock />
        ) : history.data.data.length === 0 ? (
          <EmptyState title="No inspections found" />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Vehicle</Th>
                  <Th>Type</Th>
                  <Th>Exterior / interior</Th>
                  <Th>Damage</Th>
                  <Th>Photos</Th>
                  <Th>Inspector</Th>
                  <Th>Date</Th>
                  <Th>Result</Th>
                </tr>
              </thead>
              <tbody>
                {history.data.data.map((i) => (
                  <tr key={i.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(i.status === 'IN_PROGRESS' ? `/warehouse/inspections/${i.id}` : `/warehouse/inventory/${i.vehicle.id}`)}>
                    <Td>
                      <span className="block font-medium text-slate-900">
                        {i.vehicle.year} {i.vehicle.make} {i.vehicle.model}
                      </span>
                      <Mono className="text-slate-500">{i.vehicle.stockNumber}</Mono>
                    </Td>
                    <Td>{INSPECTION_KIND_LABELS[i.kind]}</Td>
                    <Td>
                      {i.exteriorCondition ? CONDITION_LABELS[i.exteriorCondition] : '—'} / {i.interiorCondition ? CONDITION_LABELS[i.interiorCondition] : '—'}
                    </Td>
                    <Td className="tabular">{i.damages.length || '—'}</Td>
                    <Td>
                      {i._count.photos ? (
                        <span className="inline-flex items-center gap-1 tabular">
                          <Camera className="size-3.5 text-slate-400" /> {i._count.photos}
                        </span>
                      ) : (
                        '—'
                      )}
                    </Td>
                    <Td>{i.inspector ? `${i.inspector.firstName} ${i.inspector.lastName}` : '—'}</Td>
                    <Td className="whitespace-nowrap">{dateTime(i.completedAt ?? i.startedAt)}</Td>
                    <Td>{i.status === 'COMPLETED' ? <Badge tone="success">Completed</Badge> : <Badge tone="progress">In progress</Badge>}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={history.data.meta.page} totalPages={history.data.meta.totalPages} total={history.data.meta.total} pageSize={history.data.meta.pageSize} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
