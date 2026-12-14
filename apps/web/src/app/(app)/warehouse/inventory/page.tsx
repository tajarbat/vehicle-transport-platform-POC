'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowDown, ArrowUp, ChevronsUpDown, PackagePlus, SlidersHorizontal } from 'lucide-react';
import { VEHICLE_STATUSES, VEHICLE_STATUS_LABELS } from '@vtp/shared';
import { InspectionStateBadge, VehicleStatusBadge } from '@/components/status';
import { Button, ButtonLink, Card, EmptyState, ErrorState, LoadingBlock, Mono, PageHeader, Pagination, SearchInput, Select, Table, Td, Th } from '@/components/ui';
import { qs, type Paginated } from '@/lib/api';
import { cx, dateTime } from '@/lib/format';
import { useApi, useDebounced } from '@/lib/hooks';
import type { VehicleRow, WarehouseRef } from '@/lib/types';

type SortKey = 'stockNumber' | 'arrivedAt' | 'status' | 'make' | 'year' | 'updatedAt';

function SortHeader({ label, k, sort, onSort, align }: { label: string; k: SortKey; sort: { by: SortKey; order: 'asc' | 'desc' }; onSort: (k: SortKey) => void; align?: 'right' }) {
  const active = sort.by === k;
  const Icon = !active ? ChevronsUpDown : sort.order === 'asc' ? ArrowUp : ArrowDown;
  return (
    <Th align={align}>
      <button type="button" onClick={() => onSort(k)} className={cx('inline-flex items-center gap-1 uppercase hover:text-slate-800', active && 'text-slate-800')}>
        {label}
        <Icon className="size-3" aria-hidden />
      </button>
    </Th>
  );
}

function InventoryContent() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const [search, setSearch] = useState(params.get('search') ?? '');
  const [status, setStatus] = useState(params.get('status') ?? '');
  const [warehouseId, setWarehouseId] = useState(params.get('warehouseId') ?? '');
  const [inspection, setInspection] = useState(params.get('inspection') ?? '');
  const [inYard, setInYard] = useState(params.get('inYard') === 'true');
  const [page, setPage] = useState(Number(params.get('page') ?? 1));
  const [sort, setSort] = useState<{ by: SortKey; order: 'asc' | 'desc' }>({ by: (params.get('sortBy') as SortKey) ?? 'arrivedAt', order: (params.get('sortOrder') as 'asc' | 'desc') ?? 'desc' });
  const debouncedSearch = useDebounced(search);

  const query = useMemo(
    () => ({ search: debouncedSearch, status, warehouseId, inspection, inYard: inYard || undefined, page, pageSize: 20, sortBy: sort.by, sortOrder: sort.order }),
    [debouncedSearch, status, warehouseId, inspection, inYard, page, sort],
  );

  // Keep the URL in sync with the filters, and pick up searches submitted from the
  // top-bar global search (a URL change this component did not write itself).
  const lastWrittenSearch = useRef(params.get('search') ?? '');
  useEffect(() => {
    lastWrittenSearch.current = query.search;
    router.replace(`${pathname}${qs(query)}`, { scroll: false });
  }, [query, pathname, router]);
  useEffect(() => {
    const external = params.get('search') ?? '';
    if (external !== lastWrittenSearch.current) {
      lastWrittenSearch.current = external;
      setSearch(external);
    }
  }, [params]);
  useEffect(() => setPage(1), [debouncedSearch, status, warehouseId, inspection, inYard]);

  const { data: warehouses } = useApi<WarehouseRef[]>('/warehouses');
  const { data, error, loading, reload } = useApi<Paginated<VehicleRow>>(`/vehicles${qs(query)}`);
  const onSort = (k: SortKey) => setSort((s) => ({ by: k, order: s.by === k && s.order === 'desc' ? 'asc' : 'desc' }));
  const filtered = !!(search || status || warehouseId || inspection || inYard);

  return (
    <>
      <PageHeader
        title="Vehicle inventory"
        description="Every vehicle across terminals — search, filter and open a record to update status."
        actions={
          <ButtonLink href="/warehouse/intake" variant="primary" icon={<PackagePlus className="size-4" />}>
            Register vehicle
          </ButtonLink>
        }
      />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <SearchInput value={search} onChange={setSearch} placeholder="VIN, stock #, make, model, order or customer" className="min-w-[260px] flex-1" />
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-52" aria-label="Status">
            <option value="">All statuses</option>
            {VEHICLE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {VEHICLE_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
          <Select value={inspection} onChange={(e) => setInspection(e.target.value)} className="w-44" aria-label="Inspection">
            <option value="">Any inspection</option>
            <option value="PENDING">Inspection pending</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="COMPLETED">Passed</option>
          </Select>
          <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="w-48" aria-label="Terminal">
            <option value="">All terminals</option>
            {warehouses?.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
          <label className="inline-flex items-center gap-2 text-[13px] text-slate-600">
            <input type="checkbox" checked={inYard} onChange={(e) => setInYard(e.target.checked)} className="size-4 rounded border-slate-300 text-brand-600" />
            On the lot only
          </label>
          {filtered && (
            <Button
              variant="ghost"
              size="sm"
              icon={<SlidersHorizontal className="size-3.5" />}
              onClick={() => {
                setSearch('');
                setStatus('');
                setWarehouseId('');
                setInspection('');
                setInYard(false);
              }}
            >
              Clear filters
            </Button>
          )}
        </div>

        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : loading && !data ? (
          <LoadingBlock rows={8} />
        ) : data && data.data.length === 0 ? (
          <EmptyState title="No vehicles match" description={filtered ? 'Try removing a filter or searching by VIN.' : 'Register the first vehicle to get started.'} />
        ) : (
          data && (
            <div className={cx(loading && 'opacity-60 transition-opacity')}>
              <Table>
                <thead>
                  <tr>
                    <SortHeader label="Vehicle" k="stockNumber" sort={sort} onSort={onSort} />
                    <Th>VIN</Th>
                    <Th>Order / customer</Th>
                    <Th>Location</Th>
                    <SortHeader label="Arrived" k="arrivedAt" sort={sort} onSort={onSort} />
                    <Th>Inspection</Th>
                    <SortHeader label="Status" k="status" sort={sort} onSort={onSort} />
                  </tr>
                </thead>
                <tbody>
                  {data.data.map((v) => (
                    <tr key={v.id} className="group cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/warehouse/inventory/${v.id}`)}>
                      <Td>
                        <Link href={`/warehouse/inventory/${v.id}`} className="block" onClick={(e) => e.stopPropagation()}>
                          <span className="block font-medium text-slate-900 group-hover:text-brand-700">
                            {v.year} {v.make} {v.model}
                          </span>
                          <span className="text-[12px] text-slate-500">
                            <Mono>{v.stockNumber}</Mono> · {v.color}
                          </span>
                        </Link>
                      </Td>
                      <Td>
                        <Mono className="text-slate-600">{v.vin}</Mono>
                      </Td>
                      <Td>
                        <span className="block text-slate-800">{v.transportOrder.orderNumber}</span>
                        <span className="text-[12px] text-slate-500">{v.transportOrder.customer.name}</span>
                      </Td>
                      <Td>
                        {v.warehouse ? (
                          <>
                            <span className="block text-slate-800">{v.warehouse.name}</span>
                            <span className="text-[12px] text-slate-500">Slot {v.location?.code ?? '—'}</span>
                          </>
                        ) : (
                          <span className="text-[12.5px] text-slate-500">{v.status === 'EXPECTED' ? 'Inbound' : v.status === 'DELIVERED' ? `Delivered · ${v.transportOrder.deliveryCity}` : 'On carrier'}</span>
                        )}
                      </Td>
                      <Td className="whitespace-nowrap tabular">{v.arrivedAt ? dateTime(v.arrivedAt) : <span className="text-slate-400">Exp. {dateTime(v.expectedAt)}</span>}</Td>
                      <Td>
                        <InspectionStateBadge state={v.inspectionStatus} />
                      </Td>
                      <Td>
                        <VehicleStatusBadge status={v.status} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Pagination page={data.meta.page} totalPages={data.meta.totalPages} total={data.meta.total} pageSize={data.meta.pageSize} onPage={setPage} />
            </div>
          )
        )}
      </Card>
    </>
  );
}

export default function InventoryPage() {
  return (
    <Suspense fallback={<LoadingBlock rows={8} />}>
      <InventoryContent />
    </Suspense>
  );
}
