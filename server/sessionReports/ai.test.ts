import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import express from "express";
import { minutesFixture } from "../../scripts/fixtures/sessionMinutes";
import { SessionAiRepository } from "./aiRepository";
import { GeminiSessionAi, validateSessionAudio } from "./aiProvider";
import { registerSessionAiRoutes } from "./aiRoutes";
import { MAX_SESSION_AUDIO_BYTES, reviewSessionAiSchema } from "../../shared/sessionAi";

const audioBytes=Buffer.concat([Buffer.from("ID3"),Buffer.alloc(24)]);
const output={transcript:"Transcrição auxiliar da discussão. [inaudível]",summary:"Discussão do projeto, sem resultado oficial.",model:"test-model"};
async function fixture() {
  const f=await minutesFixture();
  await f.pg.exec(await readFile("migrations/0029_session_ai.sql","utf8"));
  return {...f,repository:new SessionAiRepository(f.sql)};
}
test("audio validation rejects oversized, forged, unsupported and empty files",()=>{
  assert.equal(validateSessionAudio({originalname:"../../sessao.mp3",buffer:audioBytes}).fileName,"sessao.mp3");
  for (const [name,bytes] of [["fake.mp3",Buffer.from("not audio")],["x.pdf",audioBytes],["x.wav",Buffer.alloc(0)],["x.mp3",Buffer.alloc(MAX_SESSION_AUDIO_BYTES+1)]] as const)
    assert.throws(()=>validateSessionAudio({originalname:name,buffer:bytes}));
  assert.throws(()=>reviewSessionAiSchema.parse({expectedRevision:1,...output,reviewed:true,status:"published"}));
});
test("auxiliary drafts preserve originals, human review history and official facts",async()=>{
  const {pg,sql,repository}=await fixture();
  try {
    const official=async()=>JSON.stringify(await sql(`SELECT jsonb_build_object(
      'events',(SELECT jsonb_agg(e) FROM events e),'attendance',(SELECT jsonb_agg(a) FROM event_attendance a),
      'rounds',(SELECT jsonb_agg(r) FROM session_panel_voting_rounds r),
      'votes',(SELECT jsonb_agg(v) FROM session_panel_votes v),'runtime',(SELECT jsonb_agg(r) FROM session_panel_runtime r),
      'minutes',(SELECT jsonb_agg(m) FROM session_minutes_versions m),'documents',(SELECT jsonb_agg(d) FROM documents d)) AS result`));
    const before=await official();
    const audio=await repository.addAudio(901,"admin-test",{path:"private-r2-path",fileName:"sessao.mp3",mimeType:"audio/mpeg",bytes:audioBytes.length});
    let ws=await repository.workspace(901);
    assert.equal(ws.audio.length,1);
    assert.equal(JSON.stringify(ws).includes("private-r2-path"),false);
    assert.equal(await repository.audio(999,audio.id),null);
    const token=randomUUID();
    await repository.claim(901,audio.id,token);
    await assert.rejects(repository.claim(901,audio.id,randomUUID()),/processamento/);
    await assert.rejects(repository.generated(999,audio.id,"admin-test",token,output));
    const draft=await repository.generated(901,audio.id,"admin-test",token,output);
    assert.equal(draft.reviewedBy,null);
    assert.equal(draft.provider,"Google Gemini");
    const reviewed=await repository.review(901,draft.id,"admin-test",{expectedRevision:1,transcript:"Texto conferido por humano",summary:"Resumo conferido",reviewed:true});
    assert.equal(reviewed.revision,2);
    assert.equal(reviewed.reviewedBy,"Administrador de teste");
    assert.equal(reviewed.originalTranscript,output.transcript);
    assert.equal(reviewed.history[0].transcript,"Texto conferido por humano");
    await assert.rejects(repository.review(901,draft.id,"admin-test",{expectedRevision:1,transcript:"Edição concorrente",summary:"Outro resumo",reviewed:true}),/outra pessoa/);
    await assert.rejects(repository.review(999,draft.id,"admin-test",{expectedRevision:2,transcript:"Cruzamento de sessão",summary:"Outro resumo",reviewed:true}));
    const changed=await repository.review(901,draft.id,"admin-test",{expectedRevision:2,transcript:"Nova edição não revisada",summary:"Resumo novo",reviewed:false});
    assert.equal(changed.reviewedBy,null);
    assert.equal(changed.reviewedAt,null);
    assert.equal(changed.originalSummary,output.summary);
    assert.equal(changed.history.length,2);
    assert.equal(await official(),before);
    // New generation is a new auxiliary draft, never an overwrite.
    const nextToken=randomUUID();
    await repository.claim(901,audio.id,nextToken);
    await repository.generated(901,audio.id,"admin-test",nextToken,{...output,summary:"Outro rascunho"});
    ws=await repository.workspace(901);
    assert.equal(ws.drafts.length,2);
    assert.equal(ws.drafts.find(d=>d.id===draft.id)?.revision,3);
    assert.equal(ws.audio[0].generating,false);
    assert.equal(await official(),before);
  } finally {await pg.close();}
});
test("expired generation reservations recover and an old worker cannot overwrite a newer worker",async()=>{
  const {pg,sql,repository}=await fixture();
  try {
    const a=await repository.addAudio(901,"admin-test",{path:"r2",fileName:"audio.mp3",mimeType:"audio/mpeg",bytes:30});
    const old=randomUUID(),fresh=randomUUID();
    await repository.claim(901,a.id,old);
    await sql(`UPDATE session_audio_assets SET generation_started_at=now()-interval '11 minutes'`);
    await repository.claim(901,a.id,fresh);
    await repository.release(901,a.id,old);
    assert.equal((await repository.workspace(901)).audio[0].generating,true);
    await assert.rejects(repository.generated(901,a.id,"admin-test",old,output));
    await repository.generated(901,a.id,"admin-test",fresh,output);
    assert.equal((await repository.workspace(901)).drafts.length,1);
  } finally {await pg.close();}
});
test("Gemini fails explicitly on disabled environments, missing access, truncated and invalid output",async()=>{
  let calls=0;
  const response=(value:unknown,status=200)=>async()=>{calls++;return new Response(JSON.stringify(value),{status});};
  const ok={candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify({transcript:output.transcript,summary:output.summary})}]}}]};
  const config=()=>({enabled:true,key:"test-key"});
  const request=response(ok) as typeof fetch;
  await assert.rejects(new GeminiSessionAi(request,()=>({enabled:false,key:undefined})).generate(audioBytes,"audio/mpeg"),/desabilitado/);
  await assert.rejects(new GeminiSessionAi(request,()=>({enabled:true,key:undefined})).generate(audioBytes,"audio/mpeg"),/chave/);
  assert.equal(calls,0);
  assert.equal((await new GeminiSessionAi(request,config).generate(audioBytes,"audio/mpeg")).transcript,output.transcript);
  for (const value of [{}, {candidates:[{finishReason:"MAX_TOKENS"}]}, {candidates:[{finishReason:"STOP",content:{parts:[{text:'{"transcript":""}'}]}}]}])
    await assert.rejects(new GeminiSessionAi(response(value) as typeof fetch,config).generate(audioBytes,"audio/mpeg"),/incompleto/);
  await assert.rejects(new GeminiSessionAi(response({},403) as typeof fetch,config).generate(audioBytes,"audio/mpeg"),/recusou/);
});
test("authenticated routes enforce module access, consent, audio/session binding and safe provider failure",async()=>{
  const {pg,sql}=await fixture();
  const app=express(); app.use(express.json());
  let calls=0,fail=false;
  const objects=new Map<string,Buffer>();
  registerSessionAiRoutes(app,(req:any,res,next)=>{
    if(req.headers["x-user"]!=="admin") return res.status(401).end();
    req.userId="admin-test";next();
  },{
    sql,
    moduleAccess:(req,res,next)=>req.headers["x-module"]==="yes" ? next() : void res.status(403).end(),
    files:{save:async b=>{const path=randomUUID();objects.set(path,b);return path;},open:async p=>objects.get(p)!},
    provider:{generate:async()=>{calls++;if(fail) throw new Error("provider unavailable");return output;}},
  });
  const server=app.listen(0,"127.0.0.1");
  await new Promise<void>(resolve=>server.once("listening",resolve));
  const port=(server.address() as any).port;
  const base=`http://127.0.0.1:${port}/api/session-reports/901`;
  const headers={"x-user":"admin","x-module":"yes"};
  const post=(url:string,body:unknown)=>fetch(url,{method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(body)});
  try {
    assert.equal((await fetch(`${base}/ai`)).status,401);
    assert.equal((await fetch(`${base}/ai`,{headers:{"x-user":"admin"}})).status,403);
    const form=new FormData();form.append("file",new Blob([audioBytes]),"sessao.mp3");
    const uploaded=await fetch(`${base}/audio`,{method:"POST",headers,body:form});
    assert.equal(uploaded.status,201);const audio=await uploaded.json();
    assert.equal((await fetch(`${base}/audio/${audio.id}`,{headers})).status,200);
    const url=`${base}/audio/${audio.id}/generate`;
    assert.equal((await post(url,{consent:false})).status,400);
    assert.equal(calls,0);
    assert.equal((await post(url,{consent:true,action:"publish"})).status,400);
    const generated=await post(url,{consent:true}); assert.equal(generated.status,201);
    const d=await generated.json();assert.equal(d.reviewedBy,null);
    assert.equal(calls,1);
    const edit=await fetch(`${base}/ai/${d.id}`,{method:"PUT",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify({expectedRevision:1,transcript:"Revisão humana",summary:"Resumo humano",reviewed:true})});
    assert.equal(edit.status,200);
    fail=true;
    assert.equal((await post(url,{consent:true})).status,500);
    const ws=await (await fetch(`${base}/ai`,{headers})).json();
    assert.equal(ws.audio[0].generating,false);
    assert.equal(ws.drafts.length,1);
    assert.equal(ws.drafts[0].reviewedBy,"Administrador de teste");
    assert.equal(JSON.stringify(ws).includes("file_path"),false);
  } finally {
    await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
    await pg.close();
  }
});
