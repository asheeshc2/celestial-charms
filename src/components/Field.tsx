import type {InputHTMLAttributes} from 'react';
export function Field({label,id,...props}:InputHTMLAttributes<HTMLInputElement>&{label:string;id:string}){return <label htmlFor={id}>{label}<input id={id} name={id} {...props}/></label>}
