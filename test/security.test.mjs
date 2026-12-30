import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {service} from '../server.mjs'

test('security headers and local-only access checks protect the HTTP lab', async t => {
  const dir=mkdtempSync(join(tmpdir(),'finguard-security-'))
  const {srv}=service(join(dir,'security.sqlite'))
  srv.listen(0,'127.0.0.1')
  await once(srv,'listening')
  const base='http://127.0.0.1:'+srv.address().port
  t.after(async()=>{
    await new Promise(resolve=>srv.close(resolve))
    rmSync(dir,{recursive:true,force:true})
  })

  const homepage=await fetch(base)
  assert.equal(homepage.status,200)
  assert.equal(homepage.headers.get('cache-control'),'no-store')
  assert.equal(homepage.headers.get('x-content-type-options'),'nosniff')
  assert.equal(homepage.headers.get('referrer-policy'),'no-referrer')
  assert.match(homepage.headers.get('content-security-policy')||'',/frame-ancestors 'none'/)

  const source=await fetch(base+'/server.mjs')
  assert.equal(source.status,404)

  const withoutSession=await fetch(base+'/api/state',{
    method:'POST',headers:{'Content-Type':'application/json'},body:'{}'
  })
  assert.equal(withoutSession.status,401)

  const wrongOrigin=await fetch(base+'/api/state',{
    method:'POST',headers:{'Content-Type':'application/json',Origin:'https://example.org'},body:'{}'
  })
  assert.equal(wrongOrigin.status,403)

  const malformed=await fetch(base+'/api/login',{
    method:'POST',headers:{'Content-Type':'application/json'},body:'{broken'
  })
  assert.equal(malformed.status,400)
})

test('login links are one-use and sessions require a valid bearer token',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'finguard-login-'))
  const {srv,issue}=service(join(dir,'security.sqlite'))
  srv.listen(0,'127.0.0.1')
  await once(srv,'listening')
  const base='http://127.0.0.1:'+srv.address().port
  t.after(async()=>{
    await new Promise(resolve=>srv.close(resolve))
    rmSync(dir,{recursive:true,force:true})
  })
  const code=issue('Analyst')
  const login=()=>fetch(base+'/api/login',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})
  })
  const first=await login()
  assert.equal(first.status,200)
  const {key}=await first.json()
  assert.match(key,/^[a-f0-9]{64}$/)
  assert.equal((await login()).status,401)

  const call=token=>fetch(base+'/api/state',{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:'{}'
  })
  assert.equal((await call(key)).status,200)
  assert.equal((await call('0'.repeat(64))).status,401)
})
