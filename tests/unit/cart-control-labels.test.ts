// @vitest-environment jsdom
import React from 'react';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {Cart} from '../../src/modules/cart/components/Cart';
import {CART_KEY,readCart,writeCart} from '../../src/modules/cart/browser-store';
import type {CartReview} from '../../src/modules/cart/types';

const small='11111111-1111-4111-8111-111111111111';
const large='22222222-2222-4222-8222-222222222222';
const lines=[{variantId:small,quantity:1},{variantId:large,quantity:2}];
const review:CartReview={lines:lines.map((line,index)=>({...line,productId:'33333333-3333-4333-8333-333333333333',sku:`SYN-${index}`,productName:'Moon candle',variantName:index===0?'Small':'Large',priceMinor:1000,mode:'READY_STOCK',variantVersion:1,productVersion:1})),merchandiseSubtotalMinor:3000,priceIndicative:false,changes:[]};
afterEach(()=>{cleanup();vi.restoreAllMocks();localStorage.clear();sessionStorage.clear();});

it('names both quantity and removal controls by product and variant and edits the selected line',async()=>{
 writeCart(localStorage,lines);
 vi.spyOn(globalThis,'fetch').mockResolvedValue(new Response(JSON.stringify({data:{review}}),{status:200}));
 const {container}=render(React.createElement(Cart));
 const largeQuantity=await screen.findByRole('spinbutton',{name:'Quantity for Moon candle — Large'});
 expect(screen.getByRole('spinbutton',{name:'Quantity for Moon candle — Small'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Remove Moon candle — Small'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Remove Moon candle — Large'})).toBeTruthy();
 expect(container.textContent).not.toContain(small);expect(container.textContent).not.toContain(large);
 fireEvent.change(largeQuantity,{target:{value:'3'}});
 expect(readCart(localStorage)).toEqual([{variantId:small,quantity:1},{variantId:large,quantity:3}]);
 expect(JSON.parse(localStorage.getItem(CART_KEY)!)).toEqual({version:1,lines:[{variantId:small,quantity:1},{variantId:large,quantity:3}]});
});

it('keeps distinct line-specific fallback names after review failure and removal without exposing IDs',async()=>{
 writeCart(localStorage,lines);
 vi.spyOn(globalThis,'fetch').mockRejectedValue(new Error('Synthetic offline review'));
 const {container}=render(React.createElement(Cart));
 await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('Review unavailable'));
 expect(screen.getByRole('spinbutton',{name:'Quantity for item 1 awaiting review'})).toBeTruthy();
 expect(screen.getByRole('spinbutton',{name:'Quantity for item 2 awaiting review'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Remove item 1 awaiting review'}));
 expect(screen.getByRole('spinbutton',{name:'Quantity for item 2 awaiting review'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Remove item 2 awaiting review'})).toBeTruthy();
 expect(readCart(localStorage)).toEqual([{variantId:large,quantity:2}]);
 expect(container.textContent).not.toContain(small);expect(container.textContent).not.toContain(large);
});
