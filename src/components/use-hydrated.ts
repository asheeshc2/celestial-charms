'use client';
import {useSyncExternalStore} from 'react';
const subscribe=()=>()=>{};
const clientSnapshot=()=>true;
const serverSnapshot=()=>false;
// Prevent early clicks on SSR controls whose only behavior is a client handler.
export function useHydrated(){return useSyncExternalStore(subscribe,clientSnapshot,serverSnapshot);}
