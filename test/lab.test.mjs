import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {service} from '../server.mjs'
import {train,weights,evaluate,seed,transaction,updateCase,dayIndex,accountReview,day} from '../public/engine.mjs'
test('account rule separates customers and excludes events exactly 24 hours apart',()=>{
  const c={id:1,usual:100}
  const tx=(time,customer=1)=>({time,customer,amount:834})
  assert.equal(accountReview([tx(0),tx(500),tx(day)],c,day).flagged,false)
  assert.equal(accountReview([tx(0),tx(500,2),tx(888)],c,day).flagged,false)
  assert.equal(accountReview([tx(888),tx(500),tx(0)],c,day).flagged,true)
  assert.equal(accountReview([tx(888),tx(500),tx(0)],c,16*day).flagged,false)
})
test('training and separate evaluation are repeatable',()=>{
  assert.deepEqual(train(),weights)
  const {tp,fp,fn,tn}=evaluate()
  assert.equal(tp+fp+fn+tn,1500)
  assert.ok(evaluate(80).fp<=fp && evaluate(80).fn>=fn)
  assert.ok(tp>0&&fp>0&&fn>0)
})
test('records have unique identifiers, stable scenarios and 14 IST days',()=>{
  const rows=seed()
  assert.equal(new Set(rows.map(t=>t.id)).size,rows.length)
  assert.equal(new Set(rows.map(t=>dayIndex(t.time))).size,14)
  assert.equal(rows[0].status,'Open')
  assert.equal(transaction(700,0,'Routine payment').status,'Monitored')
})
test('cannot skip KYC, close an open case or overwrite a stale case',()=>{
  const row=transaction(700,0,'Unusual transfer')
  const body={note:'Checking now',version:0,action:'Submit for review'}
  assert.throws(()=>updateCase(row,'Analyst',body))
  assert.throws(()=>updateCase(row,'Reviewer',{...body,action:'Close'}))
  assert.throws(()=>updateCase(row,'Analyst',{...body,checked:true,version:2}))
  const pending=updateCase(row,'Analyst',{...body,checked:true})
  assert.throws(()=>updateCase(pending,'Analyst',{...body,action:'Close',version:1}))
  const returned=updateCase(pending,'Reviewer',{action:'Return',note:'Review first',version:1})
  const ready=updateCase(returned,'Analyst',{...body,checked:true,version:2})
  assert.equal(updateCase(ready,'Reviewer',{action:'Escalate',note:'Needs follow-up',version:3}).status,'Escalated')
})
test('HTTP service validates sessions, roles, state, origin and persistence',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'finguard-test-'))
  let instance,url,clock=Date.now()
  async function start(){
    instance=service(join(dir,'test.sqlite'),()=>clock)
    instance.srv.listen(0,'127.0.0.1')
    await once(instance.srv,'listening')
    url='http://127.0.0.1:'+instance.srv.address().port
  }
  const close=()=>new Promise(resolve=>instance.srv.close(resolve))
  t.after(async()=>{if(instance?.srv.listening)await close();rmSync(dir,{recursive:true,force:true})})
  await start()
  // Run the same request handler directly on machines with a loopback firewall.
  // CI and ordinary laptops also run the full TCP path by default.
  const request=process.env.FG_IN_PROCESS ? async (target,opt={})=>{
    const route=new URL(target)
    const req={
      method:opt.method||'GET',url:route.pathname,setEncoding(){},
      headers:{host:route.host,...Object.fromEntries(Object.entries(opt.headers||{}).map(([k,v])=>[k.toLowerCase(),v]))},
      async *[Symbol.asyncIterator](){if(opt.body)yield opt.body}
    }
    let status,data
    const res={setHeader(){},writeHead(n){status=n},end(v){data=v}}
    await instance.srv.listeners('request')[0](req,res)
    return {status,json:async()=>JSON.parse(data)}
  }:fetch
  async function call(path,key='',body={},expected=200,origin=url){
    const res=await request(url+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,Authorization:'Bearer '+key},body:JSON.stringify(body)})
    const data=await res.json()
    assert.equal(res.status,expected,path+' '+(data.error||''))
    return data
  }
  for(const path of ['/','/app.mjs','/style.css','/engine.mjs'])assert.equal((await request(url+path)).status,200)
  assert.equal((await request(url+'/server.mjs')).status,404)
  await call('state','',{},401)
  const code=instance.issue('Analyst')
  const a=(await call('login','',{code})).key
  await call('login','',{code},401)
  const r=(await call('login','',{code:instance.issue('Reviewer')})).key
  await call('state',a,{},403,'https://example.com')
  await call('simulate',r,{scenario:'Mixed activity',role:'Analyst'},409)
  await call('simulate',a,{scenario:'unsupported'},409)
  const {row}=await call('simulate',a,{scenario:'Unusual transfer'})
  const body={id:row.id,action:'Submit for review',checked:true,note:'Confirm identity',version:0}
  await call('case',a,{...body,note:'short'},409)
  await call('case',a,body)
  await call('case',a,{...body,role:'Reviewer',version:1,action:'Close'},409)
  await call('case',r,{...body,version:0,action:'Close'},409)
  await call('case',r,{...body,version:1,action:'Close',note:'Confirmed by phone'})
  await call('logout',a)
  await call('state',a,{},401)
  clock+=1800001
  await call('state',r,{},401)
  await close()
  await start()
  const newKey=(await call('login','',{code:instance.issue('Reviewer')})).key
  const saved=await call('state',newKey)
  assert.equal(saved.rows[0].status,'Closed')
  assert.equal(saved.rows[0].history.length,2)
  assert.ok(saved.intact&&saved.log.some(e=>e.action==='Close'))
})
