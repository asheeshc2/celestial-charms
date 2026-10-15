// @vitest-environment jsdom
import React from 'react';
import {it,expect,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {ProductGallery} from '../../src/modules/catalog/components/ProductGallery';
afterEach(cleanup);
it('switches real image alt and position by keyboard without losing focus',()=>{
 render(React.createElement(ProductGallery,{name:'Synthetic piece',images:[{url:'/media/one.webp',alt:'Front view'},{url:'/media/two.webp',alt:'Back view'}]}));
 const next=screen.getByRole('button',{name:'Next image'});next.focus();fireEvent.keyDown(next,{key:'ArrowRight'});
 expect(screen.getByRole('img',{name:'Back view'})).toBeTruthy();expect(screen.getByText('2 of 2')).toBeTruthy();expect(document.activeElement).toBe(next);
});
it('shows labelled absence without bogus navigation controls',()=>{
 render(React.createElement(ProductGallery,{name:'Synthetic piece',images:[]}));expect(screen.getByRole('img',{name:'No image available for Synthetic piece'})).toBeTruthy();expect(screen.queryByRole('button',{name:'Next image'})).toBeNull();
});
