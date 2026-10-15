// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import React from 'react';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {ProductEditor} from '../../src/modules/catalog/components/ProductEditor';
import {TaxonomyEditor} from '../../src/modules/catalog/components/TaxonomyEditor';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('labels variant controls and announces validation errors by keyboard submission',async()=>{
 render(React.createElement(ProductEditor,{categories:[],collections:[]}));
 expect(screen.getByRole('heading',{name:'New product'})).toBeTruthy();
 expect(screen.getByLabelText('Product name')).toBeTruthy();
 expect(screen.getByLabelText('SKU 1')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Save draft'}));
 expect(await screen.findByRole('alert')).toBeTruthy();
 expect(screen.getByRole('alert').textContent).toContain('Product name');
});
it('shows honest media absence and permits second variant without inventory entry',async()=>{
 render(React.createElement(ProductEditor,{categories:[],collections:[]}));
 expect(screen.getByText(/No images attached/)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'Add variant'}));
 expect(screen.getByLabelText('SKU 2')).toBeTruthy();
 expect(screen.queryByLabelText(/stock quantity/i)).toBeNull();
});

it('preview labels image unavailability as public access until publication',()=>{
 render(React.createElement(ProductEditor,{initial:{id:'00000000-0000-4000-8000-000000000001',name:'Draft charm',slug:'draft-charm',description:'',materials:'',care:'',status:'DRAFT',categoryIds:[],collectionIds:[],mediaIds:['00000000-0000-4000-8000-000000000002'],variants:[]},initialMedia:[{id:'00000000-0000-4000-8000-000000000002',altText:'Synthetic charm',url:'/media/synthetic.webp'}],version:2,categories:[],collections:[]}));
 fireEvent.click(screen.getByRole('button',{name:'Preview'}));
 expect(screen.getByRole('region',{name:'Product preview'}).textContent).toMatch(/public image preview.*until publication/i);
});

it('taxonomy editor shows accessible error summary on invalid slug',async()=>{render(React.createElement(TaxonomyEditor,{kind:'category',entries:[]}));fireEvent.click(screen.getByRole('button',{name:'Save category'}));expect(await screen.findByRole('alert')).toBeTruthy();expect(screen.getByLabelText('Name')).toBeTruthy();});

it('successful save with failed detail reload reports saved without asking to retry mutation',async()=>{const fetchMock=vi.fn().mockResolvedValueOnce({ok:true,json:async()=>({data:{id:'00000000-0000-4000-8000-000000000001',version:1}})}).mockRejectedValueOnce(new Error('offline'));vi.stubGlobal('fetch',fetchMock);render(React.createElement(ProductEditor,{categories:[],collections:[]}));fireEvent.change(screen.getByLabelText('Product name'),{target:{value:'Synthetic candle'}});fireEvent.change(screen.getByLabelText('Slug'),{target:{value:'synthetic-candle'}});fireEvent.change(screen.getByLabelText('SKU 1'),{target:{value:'SYN-1'}});fireEvent.change(screen.getByLabelText('Price in paise 1'),{target:{value:'100'}});fireEvent.click(screen.getByRole('button',{name:'Save draft'}));expect((await screen.findByRole('status')).textContent).toContain('Saved. Reload before editing again.');expect(screen.queryByText(/Connection failed/)).toBeNull();});
it('published product labels saving as an update to the live listing',()=>{render(React.createElement(ProductEditor,{initial:{id:'00000000-0000-4000-8000-000000000001',name:'Live candle',slug:'live-candle',description:'',materials:'',care:'',status:'PUBLISHED',categoryIds:[],collectionIds:[],mediaIds:[],variants:[{id:'00000000-0000-4000-8000-000000000002',sku:'LIVE',priceMinor:200,mode:'READY_STOCK',leadTime:null,shippingWeightGrams:null}]},version:2,categories:[],collections:[]}));expect(screen.getByRole('button',{name:'Save published changes'})).toBeTruthy();expect(screen.getByText(/visible immediately/i)).toBeTruthy();});
it('archived taxonomy cannot offer an edit action',()=>{render(React.createElement(TaxonomyEditor,{kind:'category',entries:[{id:'00000000-0000-4000-8000-000000000001',name:'Old category',slug:'old-category',parentId:null,version:3,status:'ARCHIVED'}]}));expect(screen.queryByRole('button',{name:'Edit Old category'})).toBeNull();expect(screen.getByText(/Archived.*read-only/i)).toBeTruthy();});
