// @vitest-environment jsdom
import {afterEach,expect,it} from 'vitest';
import React from 'react';
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react';
import {Header} from '../../src/components/Header';
import {FilterPanel} from '../../src/modules/catalog/components/FilterPanel';

afterEach(cleanup);
it('names the mobile toggle for its state and Escape closes navigation and restores focus',()=>{
 render(React.createElement(Header));
 const toggle=screen.getByRole('button',{name:'Open navigation'});
 expect(toggle.getAttribute('aria-expanded')).toBe('false');
 fireEvent.click(toggle);
 expect(screen.getByRole('button',{name:'Close navigation'})).toBe(toggle);
 const nav=screen.getByRole('navigation',{name:'Mobile navigation'});
 expect(toggle.getAttribute('aria-controls')).toBe(nav.id);
 const link=within(nav).getByRole('link',{name:'Cart'});link.focus();
 fireEvent.keyDown(link,{key:'Escape'});
 expect(toggle.getAttribute('aria-expanded')).toBe('false');
 expect(document.activeElement).toBe(toggle);
 expect(screen.queryByRole('navigation',{name:'Mobile navigation'})).toBeNull();
});

it('collapses navigation after following a mobile link',()=>{
 render(React.createElement(Header));
 const toggle=screen.getByRole('button',{name:'Open navigation'});fireEvent.click(toggle);
 const link=within(screen.getByRole('navigation',{name:'Mobile navigation'})).getByRole('link',{name:'Shop'});
 link.addEventListener('click',event=>event.preventDefault());
 fireEvent.click(link);
 expect(toggle.getAttribute('aria-expanded')).toBe('false');
});

it('discloses one filter form without losing active query or GET price conversion',()=>{
 render(React.createElement(FilterPanel,{action:'/collections/moon',query:{q:'Moon',categorySlug:'ritual',collectionSlug:'moon',mode:'READY_STOCK',availability:'available',minPriceMinor:1250,maxPriceMinor:99900,sort:'price_asc',page:2,pageSize:12}}));
 const toggle=screen.getByRole('button',{name:/show filters/i});
 expect(toggle.getAttribute('aria-expanded')).toBe('false');
 expect(screen.getByText(/active filters:/i).textContent).toMatch(/Moon.*Ready stock.*Available to request/);
 fireEvent.click(toggle);
 expect(screen.getByRole('button',{name:/hide filters/i})).toBe(toggle);
 expect(toggle.getAttribute('aria-expanded')).toBe('true');
 const form=screen.getByRole('search',{name:'Filter products'}) as HTMLFormElement;
 expect(toggle.getAttribute('aria-controls')).toBe(form.id);
 expect(document.querySelectorAll('form')).toHaveLength(1);
 const search=within(form).getByRole('searchbox',{name:'Search pieces'}) as HTMLInputElement;
 fireEvent.change(search,{target:{value:'Moon stone'}});
 const minimum=within(form).getByLabelText('Minimum price (₹)');
 fireEvent.change(minimum,{target:{value:'13.25'}});
 fireEvent.click(toggle);fireEvent.click(toggle);
 expect(search.value).toBe('Moon stone');
 fireEvent.submit(form);
 expect(form.method).toBe('get');expect(new URL(form.action).pathname).toBe('/collections/moon');
 const values=new FormData(form);
 expect(Object.fromEntries(values)).toEqual({category:'ritual',collection:'moon',q:'Moon stone',mode:'READY_STOCK',availability:'available',minPriceMinor:'1325',maxPriceMinor:'99900',sort:'price_asc'});
 const ids=Array.from(document.querySelectorAll('[id]'),element=>element.id);
 expect(new Set(ids).size).toBe(ids.length);
});
