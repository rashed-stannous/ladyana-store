import React from 'react';
import {Mail,MessageCircle} from 'lucide-react';
import './ContactLink.css';

export function ContactLink({href,children,variant='whatsapp',floating=false,ariaLabel}:{href:string;children:React.ReactNode;variant?:'whatsapp'|'email';floating?:boolean;ariaLabel?:string}){
 const Icon=variant==='email'?Mail:MessageCircle;
 return <a className={floating?'contact-action whatsapp-float':'primary contact-action'} href={href} target={variant==='email'?undefined:'_blank'} rel={variant==='email'?undefined:'noreferrer'} aria-label={ariaLabel}><Icon size={19} aria-hidden="true"/><span>{children}</span></a>;
}
