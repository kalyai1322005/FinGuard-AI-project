import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import {service} from '../server.mjs'
import {customers} from '../public/engine.mjs'

const draft={mode:'extractive',signals:['new device'],sources:[{id:'FG-02',text:'Review authentication history.'}],
  report:'Review authentication history. Human review required.',trace:['analyze','retrieve','evidence','report'],human_review:true}

async function start(t,investigate){
  const dir=mkdtempSync(join(tmpdir(),'finguard-ai-'))
  const {srv,issue}=service(join(dir,'db.sqlite'),Date.now,investigate)
  srv.listen(0,'127.0.0.1')
  await once(srv,'listening')
  t.after(async()=>{await new Promise(resolve=>srv.close(resolve));rmSync(dir,{recursive:true,force:true})})
  const send=(path,body={},key)=>fetch('http://127.0.0.1:'+srv.address().port+'/api/'+path,{
    method:'POST',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},
    body:JSON.stringify(body)
  })
  const login=async role=>(await (await send('login',{code:issue(role)})).json()).key
  return {send,login}
}

test('AI investigation uses authenticated stored synthetic evidence and does not change cases',async t=>{
  const inputs=[]
  const {send,login}=await start(t,async evidence=>{inputs.push(evidence);return {...draft,privateField:'not forwarded'}})
  const key=await login('Analyst'), reviewer=await login('Reviewer')
  const before=await (await send('state',{},key)).json()
  const row=before.rows.find(r=>r.risk>=80), id=row.id
  assert.equal((await send('investigate-ai',{id})).status,401)
  assert.equal((await send('investigate-ai',{id,risk:0},key)).status,400)
  assert.equal((await send('investigate-ai',{id:'bad'},key)).status,400)
  assert.equal((await send('investigate-ai',{id:1},key)).status,404)
  assert.equal(inputs.length,0)
  for(const session of [key,reviewer]){
    const result=await send('investigate-ai',{id},session)
    assert.equal(result.status,200)
    assert.deepEqual(await result.json(),draft)
  }
  const {risk,amount,usual,device,payee,away,failed,velocity}=row
  assert.deepEqual(inputs,[0,1].map(()=>({id,risk,amount,usual,device,payee,away,failed,velocity,
    kyc_due:customers.find(c=>c.id===row.customer).kyc==='Review due'})))
  const after=await (await send('state',{},key)).json()
  assert.deepEqual(after.rows,before.rows)
  assert.deepEqual(after.log,before.log)
})

test('AI failures and malformed responses are safe and recoverable',async t=>{
  let count=0
  const {send,login}=await start(t,async()=>{if(++count===1)throw Error('private provider error');return count===2?{...draft,human_review:false}:draft})
  const key=await login('Analyst')
  const {rows}=await (await send('state',{},key)).json()
  for(let i=0;i<2;i++){
    const response=await send('investigate-ai',{id:rows[0].id},key)
    assert.equal(response.status,503)
    assert.doesNotMatch(JSON.stringify(await response.json()),/private provider error/)
  }
  assert.equal((await send('investigate-ai',{id:rows[0].id},key)).status,200)
})

test('AI rate limit applies and revoked session cannot receive a pending report',async t=>{
  let release
  let ready
  const started=new Promise(resolve=>{ready=resolve})
  const {send,login}=await start(t,()=>new Promise(resolve=>{release=()=>resolve(draft);ready()}))
  const key=await login('Analyst')
  const {rows}=await (await send('state',{},key)).json()
  const id=rows[0].id
  const pending=send('investigate-ai',{id},key)
  await started
  try{
    assert.equal((await send('investigate-ai',{id},key)).status,429)
    assert.equal((await send('logout',{},key)).status,200)
  }finally{release()}
  assert.equal((await pending).status,401)
})
