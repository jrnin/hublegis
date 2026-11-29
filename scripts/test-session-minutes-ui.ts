import assert from "node:assert/strict";
import path from "node:path";
import { mkdir } from "node:fs/promises";
import express from "express";
import { chromium } from "playwright-core";
import { minutesFixture } from "./fixtures/sessionMinutes";
import { registerSessionMinutesRoutes } from "../server/sessionReports/minutesRoutes";
import { SessionReportRepository } from "../server/sessionReports/repository";
import { SessionMinutesRepository } from "../server/sessionReports/minutes";

const f=await minutesFixture(), reports=new SessionReportRepository(f.sql), minutes=new SessionMinutesRepository(f.sql);
const app=express(); app.use(express.json({limit:"1mb"}));
const stored=new Map<string,Buffer>();
let failStorage=false,uploads=0;
const files={
  async save(bytes: Buffer) {
    if(failStorage) throw new Error("Falha de armazenamento simulada somente no teste isolado");
    const key=`r2/fixture/documentos/${++uploads}`; stored.set(key,bytes); return key;
  },
  async open(key: string) { const bytes=stored.get(key); if(!bytes)throw new Error("Missing fixture file");return bytes; },
};
const user={id:"admin-test",name:"Administrador de teste",role:"admin",isActive:true,legislatureId:1};
app.get("/api/auth/user",(_req,res)=>res.json(user));
app.get("/api/module-access/mine",(_req,res)=>res.json({role:"admin",modules:["sessions","documents"]}));
app.get("/api/session-reports",async(_req,res)=>res.json(await reports.list()));
registerSessionMinutesRoutes(app,(req:any,res,next)=>{
  const actor=String(req.headers["x-test-actor"]??"admin-test");
  if(!["admin-test","c1"].includes(actor))return res.status(401).json({message:"Conta necessária"});
  req.authorizedUser=actor==="admin-test" ? user : {...user,id:"c1",role:"councilor"}; next();
},{sql:f.sql,files,moduleAccess:(_req,_res,next)=>next()});
app.use("/api",(_req,res)=>res.json([]));
app.use(express.static(path.resolve("dist/public")));
app.get("*",(_req,res)=>res.sendFile(path.resolve("dist/public/index.html")));
const server=app.listen(0,"127.0.0.1"); await new Promise<void>(resolve=>server.once("listening",resolve));
const base=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE??"/repl/tools/bin/chromium",
  headless:true,args:["--no-sandbox"]});
const page=await browser.newPage({viewport:{width:1600,height:1100}});
page.setDefaultTimeout(15000);page.on("dialog",dialog=>dialog.accept());
const errors:string[]=[];page.on("pageerror",error=>errors.push(error.message));
const countDocuments=async()=>Number((await f.sql("SELECT count(*)::integer AS n FROM documents"))[0].n);
const nextAction=async(label: string) => {
  await page.getByRole("button",{name:label,exact:true}).click();
  await page.locator("#workflow-reason").fill("Conferência institucional realizada no teste");
  await page.getByRole("button",{name:"Confirmar etapa",exact:true}).click();
};
try{
  await page.goto(`${base}/gestao-sessoes/atas-relatorios`);
  await page.getByRole("tab",{name:"Minuta e fluxo",exact:true}).click();
  await page.getByRole("button",{name:/Gerar texto-base/}).click();
  await page.waitForFunction(()=>((document.querySelector("#minutes-body") as HTMLTextAreaElement)?.value.length??0)>20);
  await page.getByRole("button",{name:"Registrar minuta",exact:true}).click();
  await page.getByText("Etapa atual: Minuta.",{exact:true}).waitFor();
  assert.equal((await minutes.get(901,1))!.id,1001,"Fixture intentionally distinguishes row IDs from version numbers.");
  assert.equal(await countDocuments(),0);
  await nextAction("Enviar para revisão");
  await page.getByText("Etapa atual: Em revisão.",{exact:true}).waitFor();
  const forbidden=await fetch(`${base}/api/session-reports/901/minutes/1/action`,{
    method:"POST",headers:{"Content-Type":"application/json","x-test-actor":"c1"},
    body:JSON.stringify({action:"approve",requestId:crypto.randomUUID(),expectedRevision:2,reason:"Tentativa sem autoridade"}),
  });assert.equal(forbidden.status,403);
  await nextAction("Aprovar minuta");await page.getByText("Etapa atual: Aprovada.",{exact:true}).waitFor();
  await nextAction("Assinar internamente");await page.getByText("Etapa atual: Assinada internamente.",{exact:true}).waitFor();
  assert.equal(await countDocuments(),0);
  failStorage=true;
  await nextAction("Publicar ata");
  await page.getByRole("button",{name:"Repetir ação original",exact:true}).first().waitFor();
  assert.equal((await minutes.get(901,1))!.status,"signed");assert.equal(await countDocuments(),0);
  failStorage=false;
  await page.getByRole("button",{name:"Repetir ação original",exact:true}).first().click();
  await page.getByText("Etapa atual: Publicada.",{exact:true}).waitFor();
  assert.equal(await countDocuments(),2);
  const official=await fetch(`${base}/api/session-reports/901/minutes/1/export/pdf`);
  assert.equal(official.status,200);assert.equal(Buffer.from(await official.arrayBuffer()).subarray(0,5).toString(),"%PDF-");
  await mkdir("generated-artifacts",{recursive:true});
  await page.screenshot({path:"generated-artifacts/session-minutes-workflow.jpg",type:"jpeg",quality:75,fullPage:true});
  const old=await minutes.get(901,1);assert.ok(old);
  await page.locator("#minutes-body").fill(old.body+"\n\nRetificação de redação sem alterar fatos oficiais.");
  await page.locator("#rectification-reason").fill("Retificação institucional");
  assert.equal(await page.getByRole("button",{name:"Publicar ata",exact:true}).count(),0,"Unsaved edits must not be signed as saved content.");
  await page.getByRole("button",{name:"Criar nova versão",exact:true}).click();
  await page.getByText("Etapa atual: Minuta.",{exact:true}).waitFor();
  assert.equal((await minutes.get(901,2))!.signedBy,null);assert.equal((await minutes.get(901,1))!.status,"published");
  assert.equal(await countDocuments(),2);
  await nextAction("Enviar para revisão");await page.getByText("Etapa atual: Em revisão.",{exact:true}).waitFor();
  await page.getByRole("tab",{name:"Frequência",exact:true}).click();
  await page.getByLabel("De",{exact:true}).fill("2030-11-01");
  await page.getByLabel("Até",{exact:true}).fill("2030-12-31");
  await page.getByRole("button",{name:/Consultar/}).click();
  await page.getByText("Vereadora de teste",{exact:true}).waitFor();
  const csv=await fetch(`${base}/api/session-reports/frequency/export/csv?from=2030-11-01&to=2030-12-31`);
  assert.equal(csv.status,200);assert.ok((await csv.text()).includes("Vereadora de teste"));
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,"Phone layout must not overflow.");
  assert.deepEqual(errors,[]);
  console.log("PASS: draft → review → authorized approval → internal signature → failed publication recovery → two official PDFs; rectification resets approval, row IDs differ from versions, frequency and mobile verified.");
}catch(error){
  console.log("Fixture browser text:",(await page.locator("body").innerText()).slice(0,2500));
  console.log("Fixture browser errors:",errors);
  await mkdir("generated-artifacts",{recursive:true});
  await page.screenshot({path:"generated-artifacts/session-minutes-ui-failure.jpg",type:"jpeg",quality:65});
  throw error;
}finally{
  await browser.close();await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));await f.pg.close();
}
