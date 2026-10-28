// @vitest-environment jsdom
import React from 'react';
import {cleanup,render,screen} from '@testing-library/react';
import {afterEach,expect,it} from 'vitest';
import {FilterPanel} from '../../src/modules/catalog/components/FilterPanel';

afterEach(cleanup);
const base={sort:'featured' as const,page:1,pageSize:12};

it.each([
 {categorySlug:'crystals',label:'Category: crystals',field:'category',slug:'crystals'},
 {collectionSlug:'moon',label:'Collection: moon',field:'collection',slug:'moon'},
])('shows taxonomy-only shop refinement $label and a catalog-wide clear action',({label,field,slug,...taxonomy})=>{
 render(React.createElement(FilterPanel,{query:{...base,...taxonomy}}));
 expect(screen.getByText(new RegExp(`Active filters: ${label}`))).toBeTruthy();
 expect(screen.getByRole('link',{name:'Clear filters'}).getAttribute('href')).toBe('/shop');
 const form=screen.getByRole('search',{name:'Filter products'}) as HTMLFormElement;
 expect(new FormData(form).get(field)).toBe(slug);
});

it.each([
 {kind:'category' as const,slug:'crystals',action:'/categories/crystals',visible:'Collection: moon',hidden:'Category: crystals'},
 {kind:'collection' as const,slug:'moon',action:'/collections/moon',visible:'Category: crystals',hidden:'Collection: moon'},
])('shows only the additional taxonomy on a $kind route and clears to that route',({kind,slug,action,visible,hidden})=>{
 render(React.createElement(FilterPanel,{query:{...base,categorySlug:'crystals',collectionSlug:'moon'},action,routeScope:{kind,slug}}));
 const summary=screen.getByText(/Active filters:/);
 expect(summary.textContent).toContain(visible);
 expect(summary.textContent).not.toContain(hidden);
 expect(screen.getByRole('link',{name:'Clear filters'}).getAttribute('href')).toBe(action);
 const form=screen.getByRole('search',{name:'Filter products'}) as HTMLFormElement;
 expect(new FormData(form).get('category')).toBe('crystals');
 expect(new FormData(form).get('collection')).toBe('moon');
});

it.each([
 {kind:'category' as const,slug:'crystals',categorySlug:'crystals',action:'/categories/crystals'},
 {kind:'collection' as const,slug:'moon',collectionSlug:'moon',action:'/collections/moon'},
])('does not duplicate a route-only $kind scope as an active refinement',({kind,slug,action,...taxonomy})=>{
 render(React.createElement(FilterPanel,{query:{...base,...taxonomy},action,routeScope:{kind,slug}}));
 expect(screen.queryByText(/Active filters:/)).toBeNull();
 expect(screen.queryByRole('link',{name:'Clear filters'})).toBeNull();
});

it('does not suppress a taxonomy that differs from the represented route scope',()=>{
 render(React.createElement(FilterPanel,{query:{...base,categorySlug:'herbs'},action:'/categories/crystals',routeScope:{kind:'category',slug:'crystals'}}));
 expect(screen.getByText(/Active filters: Category: herbs/)).toBeTruthy();
});
