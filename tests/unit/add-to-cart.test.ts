// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import React from 'react';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {AddToCart} from '../../src/modules/cart/components/AddToCart';
import type {PublicVariant} from '../../src/modules/catalog/public-types';

const id='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const variant:PublicVariant={id,name:'Synthetic option',mode:'READY_STOCK',priceMinor:900,leadTime:null,availability:{requestable:true,quantity:3,label:'3 in stock'}};
const cartKey='celestial-charms-cart',reviewKey='celestial-charms-review';
beforeEach(()=>{localStorage.clear();sessionStorage.clear();});
afterEach(()=>{cleanup();vi.restoreAllMocks();localStorage.clear();sessionStorage.clear();});

it('keeps live add feedback after and outside the action row',()=>{
 render(React.createElement(AddToCart,{variant}));
 const add=screen.getByRole('button',{name:'Add to cart'});
 const link=screen.getByRole('link',{name:'View cart'});
 const status=screen.getByRole('status');
 fireEvent.click(add);
 expect(status.textContent).toBe('Added to cart.');
 const actions=add.parentElement!;
 expect(actions.contains(link)).toBe(true);
 expect(actions.contains(status)).toBe(false);
 expect(actions.nextElementSibling).toBe(status);
 expect(link.getAttribute('href')).toBe('/cart');
});

it.each([
 ['READY_STOCK','Add to cart'],
 ['MADE_TO_ORDER','Add to request cart'],
 ['SOURCED_ON_REQUEST','Add to request cart'],
] as const)('adds one %s item, merges stored quantities and invalidates its review', (mode,label)=>{
 localStorage.setItem(cartKey,JSON.stringify({version:1,lines:[{variantId:id,quantity:2},{variantId:other,quantity:1}]}));
 sessionStorage.setItem(reviewKey,'synthetic-review');
 render(React.createElement(AddToCart,{variant:{...variant,mode}}));
 fireEvent.click(screen.getByRole('button',{name:label}));
 expect(JSON.parse(localStorage.getItem(cartKey)!)).toEqual({version:1,lines:[{variantId:id,quantity:3},{variantId:other,quantity:1}]});
 expect(sessionStorage.getItem(reviewKey)).toBeNull();
 expect(screen.getByRole('status').textContent).toBe('Added to cart.');
});

it('offers no action for an unrequestable option',()=>{
 const {container}=render(React.createElement(AddToCart,{variant:{...variant,availability:{requestable:false,quantity:0,label:'Sold out'}}}));
 expect(container.childElementCount).toBe(0);
 expect(localStorage.getItem(cartKey)).toBeNull();
});

it('keeps the prior cart and review when adding would exceed the quantity limit',()=>{
 const saved=JSON.stringify({version:1,lines:[{variantId:id,quantity:99}]});
 localStorage.setItem(cartKey,saved);sessionStorage.setItem(reviewKey,'synthetic-review');
 render(React.createElement(AddToCart,{variant}));
 fireEvent.click(screen.getByRole('button',{name:'Add to cart'}));
 expect(screen.getByRole('status').textContent).toMatch(/could not be saved.*try again/i);
 expect(localStorage.getItem(cartKey)).toBe(saved);
 expect(sessionStorage.getItem(reviewKey)).toBe('synthetic-review');
});

it('reports blocked cart storage without discarding the prior cart or review',()=>{
 const saved=JSON.stringify({version:1,lines:[{variantId:id,quantity:2}]});
 localStorage.setItem(cartKey,saved);sessionStorage.setItem(reviewKey,'synthetic-review');
 vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('storage unavailable');});
 render(React.createElement(AddToCart,{variant}));
 fireEvent.click(screen.getByRole('button',{name:'Add to cart'}));
 expect(screen.getByRole('status').textContent).toMatch(/could not be saved.*try again/i);
 expect(localStorage.getItem(cartKey)).toBe(saved);
 expect(sessionStorage.getItem(reviewKey)).toBe('synthetic-review');
});

it('still reports a saved cart when session review storage is unavailable',()=>{
 vi.spyOn(Storage.prototype,'removeItem').mockImplementation(()=>{throw new Error('session storage unavailable');});
 render(React.createElement(AddToCart,{variant}));
 fireEvent.click(screen.getByRole('button',{name:'Add to cart'}));
 expect(JSON.parse(localStorage.getItem(cartKey)!)).toEqual({version:1,lines:[{variantId:id,quantity:1}]});
 expect(screen.getByRole('status').textContent).toBe('Added to cart.');
});
