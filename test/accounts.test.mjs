import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {service} from '../server.mjs'

test('fictional accounts use salted hashes, enforce roles, survive restart and reject invalid logins',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'finguard-accounts-'))
  const database=join(folder,'accounts.sqlite')
  let instance, base
  let clock=Date.now()
  async function start(){
    instance=service(database,()=>clock)
    instance.srv.listen(0,'127.0.0.1')
    await once(instance.srv,'listening')
    base='http://127.0.0.1:'+instance.srv.address().port
  }
  const close=()=>new Promise(resolve=>instance.srv.close(resolve))
  t.after(async()=>{
    if(instance?.srv.listening)await close()
    rmSync(folder,{recursive:true,force:true})
  })
  await start()
  const accounts=instance.createDemoUsers()
  assert.equal(accounts.length,2)
  assert.equal(instance.createDemoUsers().length,0)
  assert.deepEqual(accounts.map(a=>a.role),['Analyst','Reviewer'])
  assert.notEqual(accounts[0].password,accounts[1].password)
  const post=async (path,body,key)=>{
    const res=await fetch(base+'/api/'+path,{
      method:'POST',
      headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},
      body:JSON.stringify(body)
    })
    return {status:res.status,data:await res.json()}
  }
  const bad=await post('account-login',{username:accounts[0].username,password:'not-the-password'})
  assert.equal(bad.status,401)
  assert.equal(JSON.stringify(bad.data).includes(accounts[0].password),false)
  const analyst=await post('account-login',{username:accounts[0].username,password:accounts[0].password})
  assert.equal(analyst.status,200)
  assert.match(analyst.data.key,/^[a-f0-9]{64}$/)
  const reviewer=await post('account-login',{username:accounts[1].username,password:accounts[1].password})
  assert.equal(reviewer.status,200)
  const analystState=await post('state',{},analyst.data.key)
  assert.equal(analystState.data.role,'Analyst')
  assert.equal(analystState.data.username,accounts[0].username)
  assert.equal((await post('simulate',{scenario:'Routine payment'},reviewer.data.key)).status,409)
  assert.equal((await post('simulate',{scenario:'Routine payment'},analyst.data.key)).status,200)
  await close()
  await start()
  assert.equal(instance.createDemoUsers().length,0)
  assert.equal((await post('account-login',{username:accounts[1].username,password:accounts[1].password})).status,200)
})

test('fictional account password failures trigger temporary lockout',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'finguard-lockout-'))
  let clock=Date.now()
  const {srv,createDemoUsers}=service(join(folder,'lockout.sqlite'),()=>clock)
  srv.listen(0,'127.0.0.1')
  await once(srv,'listening')
  t.after(async()=>{
    await new Promise(resolve=>srv.close(resolve))
    rmSync(folder,{recursive:true,force:true})
  })
  const acc=createDemoUsers()[0]
  const url='http://127.0.0.1:'+srv.address().port+'/api/account-login'
  const login=async password=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:acc.username,password})})
  for(let n=0;n<5;n++)assert.equal((await login('incorrect-password')).status,401)
  assert.equal((await login(acc.password)).status,429)
  clock+=5*60_000+1
  assert.equal((await login(acc.password)).status,200)
})
