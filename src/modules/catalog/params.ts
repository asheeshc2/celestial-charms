import type { CatalogQuery } from './public-types';

export function parseCatalogParams(params: URLSearchParams): CatalogQuery {
  const number = (key: string) => {
    const value = params.get(key);
    return value === null || value === '' ? undefined : /^(0|[1-9][0-9]*)$/.test(value) ? Number(value) : NaN;
  };
  return {
    q: params.get('q') || undefined,
    categorySlug: params.get('category') || undefined,
    collectionSlug: params.get('collection') || undefined,
    mode: params.get('mode') as CatalogQuery['mode'] || undefined,
    minPriceMinor: number('minPriceMinor'),
    maxPriceMinor: number('maxPriceMinor'),
    availability: params.get('availability') as CatalogQuery['availability'] || undefined,
    sort: params.get('sort') as CatalogQuery['sort'] || 'featured',
    page: number('page') ?? 1,
    pageSize: number('pageSize') ?? 12,
  };
}
