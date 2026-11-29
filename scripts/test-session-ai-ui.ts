import assert from "node:assert/strict";
import path from "node:path";
import { mkdir, readFile } from "node:fs/promises";
import express from "express";
import { chromium } from "playwright-core";
import { minutesFixture } from "./fixtures/sessionMinutes";
import { registerSessionMinutesRoutes } from "../server/sessionReports/minutesRoutes";
import { registerSessionAiRoutes } from "../server/sessionReports/aiRoutes";
import { SessionAiRepository } from "../server/sessionReports/aiRepository";
import { SessionReportRepository } from "../server/sessionReports/repository";

// Entirely disposable: no application database, login bypass, R2 or AI call.
const f=await minutesFixture();
await f.pg.exec(await readFile("migrations/0029_session_ai.sql","utf8"));
const ai=new SessionAiRepository(f.sql),reports=new SessionReportRepository(f.sql);
const app=express();app.use(express.json({limit:"1mb"}));
const objects=new Map<string,Buffer>();
const files={
  save:async(bytes:Buffer)=>{const key=`r2-fixture/${crypto.randomUUID()}`;objects.set(key,bytes);return key;},
  open:async(key:string)=>{const bytes=objects.get(key);if(!bytes)throw new Error("Missing fixture audio");return bytes;},
};
const user={id:"admin-test",name:"Administrador de teste",role:"admin",isActive:true,legislatureId:1};
const auth=(req:any,_res:any,next:()=>void)=>{req.authorizedUser=user;next();};
const dependencies={sql:f.sql,files,moduleAccess:(_req:any,_res:any,next:()=>void)=>next()};
let generations=0;
app.get("/api/auth/user",(_req,res)=>res.json(user));
app.get("/api/module-access/mine",(_req,res)=>res.json({role:"admin",modules:["sessions","documents"]}));
app.get("/api/session-reports",async(_req,res)=>res.json(await reports.list()));
registerSessionMinutesRoutes(app,auth,dependencies);
registerSessionAiRoutes(app,auth,{...dependencies,provider:{generate:async()=>({
  transcript:`Transcrição de teste isolado ${++generations}. Sem presunção de fatos oficiais.`,
  summary:"Discussão auxiliar, gerada apenas pela fixture.",model:"isolated-ui-test",
})}});
app.use("/api",(_req,res)=>res.json([]));
app.use(express.static(path.resolve("dist/public")));
app.get("*",(_req,res)=>res.sendFile(path.resolve("dist/public/index.html")));
const server=app.listen(0,"127.0.0.1");
await new Promise<void>(resolve=>server.once("listening",resolve));
const base=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE??"/repl/tools/bin/chromium",headless:true,args:["--no-sandbox"]});
const page=await browser.newPage({viewport:{width:1440,height:1100}});
page.setDefaultTimeout(15000);
const errors:string[]=[];page.on("pageerror",error=>errors.push(error.message));
let acceptDialog=true;
page.on("dialog",dialog=>acceptDialog ? dialog.accept() : dialog.dismiss());
const baseline=async()=>JSON.stringify(await f.sql(`SELECT jsonb_build_object(
  'minutes',(SELECT jsonb_agg(v) FROM session_minutes_versions v),
  'events',(SELECT jsonb_agg(e) FROM events e),
  'attendance',(SELECT jsonb_agg(a) FROM event_attendance a),
  'votes',(SELECT jsonb_agg(v) FROM session_panel_votes v),
  'rounds',(SELECT jsonb_agg(v) FROM session_panel_voting_rounds v),
  'runtime',(SELECT jsonb_agg(v) FROM session_panel_runtime v),
  'documents',(SELECT jsonb_agg(d) FROM documents d)) AS result`));
try {
  const before=await baseline();
  await page.goto(`${base}/gestao-sessoes/atas-relatorios`);
  await page.getByRole("tab",{name:"Áudio e IA",exact:true}).click();
  await page.getByText("Nenhum áudio foi enviado para esta sessão.",{exact:false}).waitFor();
  await page.locator("#session-ai-audio").setInputFiles({name:"sessao.mp3",mimeType:"audio/mpeg",buffer:Buffer.concat([Buffer.from("ID3"),Buffer.alloc(24)])});
  await page.getByRole("button",{name:"Enviar áudio",exact:true}).click();
  const generate=page.getByRole("button",{name:"Gerar transcrição e resumo",exact:true});
  await generate.waitFor();
  assert.equal(await generate.isDisabled(),true);
  await page.getByLabel("Autorizo o envio deste áudio",{exact:false}).check();
  await generate.click();
  await page.getByLabel("Transcrição editável",{exact:true}).waitFor();
  assert.equal(generations,1);
  const original=await page.getByLabel("Transcrição editável",{exact:true}).inputValue();
  await page.getByLabel("Transcrição editável",{exact:true}).fill("Edição humana local para revisão.");
  // Cancelling a tab change must not discard unsaved work.
  acceptDialog=false;
  await page.getByRole("tab",{name:"Conferência dos fatos",exact:true}).click();
  assert.equal(await page.getByLabel("Transcrição editável",{exact:true}).inputValue(),"Edição humana local para revisão.");
  acceptDialog=true;
  // A different reviewer changes this draft; refreshing must not silently advance our expected revision.
  const draft=(await ai.workspace(901)).drafts[0];
  await ai.review(901,draft.id,"admin-test",{expectedRevision:1,transcript:"Revisão de outra pessoa",summary:"Resumo concorrente",reviewed:false});
  await page.getByRole("button",{name:"Atualizar",exact:true}).click();
  await page.getByRole("button",{name:"Atualizar",exact:true}).waitFor();
  assert.equal(await page.getByLabel("Transcrição editável",{exact:true}).inputValue(),"Edição humana local para revisão.");
  const putResponse=page.waitForResponse(response=>response.request().method()==="PUT" && response.url().includes("/ai/"));
  await page.getByRole("button",{name:"Salvar rascunho",exact:true}).click();
  assert.equal((await putResponse).status(),409);
  assert.equal((await ai.workspace(901)).drafts[0].transcript,"Revisão de outra pessoa");
  await page.getByRole("button",{name:/Recarregar versão do servidor/i}).click();
  await page.waitForFunction(()=>document.querySelector<HTMLTextAreaElement>('textarea[id^="session-ai-transcript-"]')?.value==="Revisão de outra pessoa");
  assert.equal(await page.getByLabel("Transcrição editável",{exact:true}).inputValue(),"Revisão de outra pessoa");
  await page.getByLabel("Transcrição editável",{exact:true}).fill("Transcrição conferida por pessoa autorizada.");
  await page.getByRole("button",{name:"Salvar e marcar como revisado",exact:true}).click();
  await page.getByText(/marcada como revisada por/).first().waitFor();
  assert.equal((await ai.workspace(901)).drafts[0].reviewedBy,user.name);
  await page.getByRole("button",{name:"Ver conteúdo original gerado",exact:true}).click();
  await page.getByText(original,{exact:true}).waitFor();
  await page.getByLabel("Transcrição editável",{exact:true}).fill("Nova alteração posterior à revisão.");
  await page.getByRole("button",{name:"Salvar rascunho",exact:true}).click();
  await page.getByText(/Rascunho.*salvo/).first().waitFor();
  assert.equal((await ai.workspace(901)).drafts[0].reviewedAt,null);
  assert.equal((await ai.workspace(901)).drafts[0].originalTranscript,original);
  assert.equal(await baseline(),before);
  await mkdir("generated-artifacts",{recursive:true});
  await page.screenshot({path:"generated-artifacts/session-ai-desktop.jpg",type:"jpeg",quality:70,fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,"Mobile must not overflow.");
  await page.screenshot({path:"generated-artifacts/session-ai-mobile.jpg",type:"jpeg",quality:70,fullPage:true});
  assert.deepEqual(errors,[]);
  console.log("PASS: audio upload, consent, generation, human review, originals/history, review reset, concurrent edit conflict, navigation protection, official facts unchanged and phone layout.");
} catch(error) {
  console.error("Fixture UI:",(await page.locator("body").innerText()).slice(-7000));
  throw error;
} finally {
  await browser.close();
  await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
  await f.pg.close();
}
