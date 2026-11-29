import type {AnchorHTMLAttributes} from "react";
export type PublicDomain = "OUVIDORIA" | "ESIC";
export type PublicType = { id:string; domain:PublicDomain; label:string; registrationAvailable:boolean };
export type PublicConfig = {types:PublicType[]; units:{id:string;name:string}[]};
const config:PublicConfig={types:["Denúncia","Reclamação","Solicitação","Sugestão","Elogio","Simplificação"].map<PublicType>((label,i)=>({id:String(i),domain:"OUVIDORIA",label,registrationAvailable:true})).concat([{id:"esic",domain:"ESIC",label:"Acesso à Informação",registrationAvailable:true}]),units:["Contabilidade","Licitação","Administração","Financeiro"].map((name,i)=>({id:String(i),name}))};
export const loadPublicConfig=async()=>config;
export const eligibleTypes=(data:PublicConfig|null,domain:PublicDomain)=>data?.types.filter(type=>type.domain===domain)??[];
export const domainRegistrationAvailability=(data:PublicConfig|null,domain:PublicDomain)=>data ? eligibleTypes(data,domain).some(type=>type.registrationAvailable):null;
export function Link(props:AnchorHTMLAttributes<HTMLAnchorElement>){return <a {...props} onClick={event=>{event.preventDefault();window.alert("Protótipo visual: este link leva ao fluxo existente no portal.");}}/>;}
