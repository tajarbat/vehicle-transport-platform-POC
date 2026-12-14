import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 20;

  /** Free-text search */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsString()
  sortBy?: string;

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder: 'asc' | 'desc' = 'desc';
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export function paginated<T>(data: T[], total: number, query: Pick<PaginationQueryDto, 'page' | 'pageSize'>): Paginated<T> {
  return {
    data,
    meta: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.max(1, Math.ceil(total / query.pageSize)) },
  };
}

export function pageArgs(query: Pick<PaginationQueryDto, 'page' | 'pageSize'>) {
  return { skip: (query.page - 1) * query.pageSize, take: query.pageSize };
}

/** Restricts client-provided sort keys to an allow-list. */
export function sortArg<K extends string>(sortBy: string | undefined, allowed: readonly K[], fallback: K): K {
  return (allowed as readonly string[]).includes(sortBy ?? '') ? (sortBy as K) : fallback;
}

/** Parses comma-separated enum filters such as ?status=ARRIVED,AWAITING_INSPECTION */
export function csvEnum<T extends string>(value: string | undefined, allowed: readonly T[]): T[] | undefined {
  if (!value) return undefined;
  const parts = value.split(',').map((v) => v.trim()).filter((v): v is T => (allowed as readonly string[]).includes(v));
  return parts.length ? parts : undefined;
}
