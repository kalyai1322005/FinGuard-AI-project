import {createServer} from 'node:http'
import {readFileSync, mkdirSync} from 'node:fs'
import {randomBytes, createHash, scryptSync, timingSafeEqual} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {seed, simulate, updateCase, customers} from './public/engine.mjs'

const assets=new Map([['/','index.html'],['/app.mjs','app.mjs'],['/engine.mjs','engine.mjs'],['/style.css','style.css']])
const mime={html:'text/html',mjs:'text/javascript',css:'text/css'}
const token=()=>randomBytes(32).toString('hex')
const hash=text=>createHash('sha256').update(text).digest('hex')
// The browser never contacts the Python service or receives a provider key.
async function requestInvestigation(evidence){
  const response=await fetch('http://127.0.0.1:8000/investigate',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(evidence),
    signal:AbortSignal.timeout(30000),redirect:'error'
  })
  if(!response.ok)throw Error('Agent unavailable')
  return response.json()
}
function safeReport(result){
  const short=(v,max)=>typeof v==='string'&&v.length>0&&v.length<=max
  if(!result||result.human_review!==true||!['extractive','extractive_fallback','groq_draft','abstain'].includes(result.mode)||
     !short(result.report,12000)||!Array.isArray(result.signals)||result.signals.length>8||
     !result.signals.every(v=>short(v,100))||!Array.isArray(result.sources)||result.sources.length>5||
     !result.sources.every(p=>p&&/^FG-0[1-5]$/.test(p.id)&&short(p.text,1000))||
     !Array.isArray(result.trace)||result.trace.length>5||
     !result.trace.every(v=>['analyze','retrieve','evidence','report','abstain'].includes(v)))
    throw Error('Invalid agent response')
  return {mode:result.mode,report:result.report,signals:result.signals,
    sources:result.sources.map(({id,text})=>({id,text})),trace:result.trace,human_review:true}
}
export function service(file,now=Date.now,investigate=requestInvestigation){
  const db=new DatabaseSync(file)
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, data TEXT NOT NULL, digest TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS demo_users(username TEXT PRIMARY KEY, role TEXT NOT NULL, salt TEXT NOT NULL, digest TEXT NOT NULL, failures INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0);
    CREATE TRIGGER IF NOT EXISTS no_edit BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'append only'); END;
    CREATE TRIGGER IF NOT EXISTS no_remove BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'append only'); END;`)
  const all=()=>db.prepare('SELECT data FROM payments ORDER BY id DESC').all().map(r=>JSON.parse(r.data))
  const audit=()=>db.prepare('SELECT * FROM audit ORDER BY id').all()
  function record(actor,action,ref=null){
    const prev=db.prepare('SELECT digest FROM audit ORDER BY id DESC LIMIT 1').get()?.digest||''
    const data=JSON.stringify({actor,action,ref,time:now()})
    db.prepare('INSERT INTO audit(data,digest) VALUES(?,?)').run(data,hash(prev+data))
  }
  function atomic(fn){
    db.exec('BEGIN IMMEDIATE')
    try{const result=fn();db.exec('COMMIT');return result}
    catch(e){db.exec('ROLLBACK');throw e}
  }
  const add=db.prepare('INSERT INTO payments VALUES(?,?)')
  if(!db.prepare('SELECT 1 FROM payments LIMIT 1').get())atomic(()=>{
    for(const row of seed(now()))add.run(row.id,JSON.stringify(row))
    record('System','Created synthetic dataset')
  })
  // Fictional local accounts. Passwords are never saved as plaintext.
  const passwordDigest=(password,salt)=>scryptSync(password,salt,64)
  const findUser=db.prepare('SELECT * FROM demo_users WHERE username=?')
  const updateFailures=db.prepare('UPDATE demo_users SET failures=?,locked_until=? WHERE username=?')
  const clearFailures=db.prepare('UPDATE demo_users SET failures=0,locked_until=0 WHERE username=?')
  function provisionDemoAccount(username,role,password){
    if(!/^[a-z][a-z0-9.]{2,31}$/.test(username)||!['Analyst','Reviewer'].includes(role)
      ||typeof password!=='string'||password.length<14||password.length>128)
      throw Error('Invalid fictional account details.')
    const salt=randomBytes(16).toString('hex')
    db.prepare('INSERT INTO demo_users(username,role,salt,digest) VALUES(?,?,?,?)')
      .run(username,role,salt,passwordDigest(password,salt).toString('hex'))
  }
  function createDemoUsers(){
    if(db.prepare('SELECT COUNT(*) AS count FROM demo_users').get().count) return []
    const created=[]
    for(const [username,role] of [['analyst.demo','Analyst'],['reviewer.demo','Reviewer']]){
      const password=randomBytes(18).toString('base64url')
      provisionDemoAccount(username,role,password)
      created.push({username,role,password})
    }
    return created
  }
  // For the local fictional lab only: recover lost demo passwords without deleting cases.
  function resetDemoPasswords(){
    const updated=[]
    for(const {username,role} of db.prepare('SELECT username,role FROM demo_users').all()){
      const password=randomBytes(18).toString('base64url')
      const salt=randomBytes(16).toString('hex')
      db.prepare('UPDATE demo_users SET salt=?,digest=?,failures=0,locked_until=0 WHERE username=?')
        .run(salt,passwordDigest(password,salt).toString('hex'),username)
      updated.push({username,role,password})
    }
    sessions.clear()
    record('System','Reset fictional account passwords')
    return updated
  }
  const invites=new Map(),sessions=new Map(), attempts=[]
  let activeInvestigations=0
  function issue(role){
    if(!['Analyst','Reviewer'].includes(role))throw Error('Unknown role')
    const code=token()
    invites.set(code,{role,expires:now()+300000})
    return code
  }
  const srv=createServer(async(req,res)=>{
    const host='127.0.0.1:'+srv.address().port
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; object-src 'none'")
    const send=(status,data)=>{
      res.writeHead(status,{'Content-Type':'application/json'})
      res.end(JSON.stringify(data))
    }
    try{
      if(req.headers.host!==host || (req.headers.origin && req.headers.origin!=='http://'+host))
        return send(403,{error:'Local origin required.'})
      const path=req.url
      if(req.method==='GET' && assets.has(path)){
        const filename=assets.get(path)
        const data=readFileSync(new URL('./public/'+filename,import.meta.url))
        res.writeHead(200,{'Content-Type':mime[filename.split('.').pop()]+'; charset=utf-8'})
        return res.end(data)
      }
      if(req.method!=='POST'||req.headers['content-type']!=='application/json')return send(404,{error:'Unknown route.'})
      let raw=''
      req.setEncoding('utf8')
      for await(const chunk of req){raw+=chunk;if(raw.length>4096)return send(413,{error:'Input too long.'})}
      let body
      try{body=JSON.parse(raw)}catch{return send(400,{error:'Invalid JSON.'})}
      if(!body||typeof body!=='object'||Array.isArray(body))return send(400,{error:'Object required.'})
      const stamp=now()
      for(const cache of [invites,sessions])for(const [k,v] of cache)if(v.expires<=stamp)cache.delete(k)
      if(path==='/api/account-login'){
        // Rate limit globally and per fictional account. No password or hash is logged.
        while(attempts.length&&attempts[0]<stamp-60000)attempts.shift()
        if(attempts.length>=15)return send(429,{error:'Too many login attempts. Try later.'})
        const username=typeof body.username==='string'?body.username.trim().toLowerCase():''
        const password=typeof body.password==='string'?body.password:''
        if(username.length>32||password.length>128)return send(401,{error:'Invalid username or password.'})
        const user=findUser.get(username)
        if(user?.locked_until>stamp)return send(429,{error:'Account temporarily locked. Try later.'})
        const salt=user?.salt||'00000000000000000000000000000000'
        const expected=user?Buffer.from(user.digest,'hex'):Buffer.alloc(64)
        const actual=passwordDigest(password,salt)
        const valid=user && timingSafeEqual(expected,actual)
        if(!valid){
          attempts.push(stamp)
          if(user){
            const failures=user.failures+1
            updateFailures.run(failures,failures>=5?stamp+5*60_000:0,username)
          }
          return send(401,{error:'Invalid username or password.'})
        }
        clearFailures.run(username)
        const key=token()
        sessions.set(key,{role:user.role,username,expires:stamp+1800000,hits:[]})
        record(user.role,'Account sign-in')
        return send(200,{key})
      }
      if(path==='/api/login'){
        while(attempts.length&&attempts[0]<stamp-60000)attempts.shift()
        if(attempts.length>=15)return send(429,{error:'Please wait one minute.'})
        const invite=invites.get(body.code)
        if(!invite){attempts.push(stamp);return send(401,{error:'Open a fresh link from the server console.'})}
        invites.delete(body.code)
        const key=token()
        sessions.set(key,{role:invite.role,expires:stamp+1800000,hits:[]})
        record(invite.role,'Signed in')
        return send(200,{key})
      }
      const key=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
      const s=sessions.get(key)
      if(!s)return send(401,{error:'Session expired. Open a fresh link from the console.'})
      s.hits=s.hits.filter(t=>t>stamp-60000)
      if(s.hits.length>=100)return send(429,{error:'Too many requests. Try again in one minute.'})
      s.hits.push(stamp)
      const role=s.role
      if(path==='/api/logout'){sessions.delete(key);record(role,'Signed out');return send(200,{})}
      if(path==='/api/state'){
        let prev='',intact=true
        const log=audit().map(({id,data,digest})=>{
          if(hash(prev+data)!==digest)intact=false
          prev=digest
          return {...JSON.parse(data),id,digest}
        }).reverse()
        return send(200,{role,username:s.username||null,rows:all(),log,intact})
      }
      if(path==='/api/investigate-ai'){
        // Accept only a stored transaction ID, never browser-supplied evidence or prompts.
        if(Object.keys(body).length!==1||!Number.isSafeInteger(body.id)||body.id<=0)
          return send(400,{error:'A valid transaction ID is required.'})
        const found=db.prepare('SELECT data FROM payments WHERE id=?').get(body.id)
        if(!found)return send(404,{error:'Transaction not found.'})
        const row=JSON.parse(found.data), customer=customers.find(c=>c.id===row.customer)
        s.aiHits=(s.aiHits||[]).filter(t=>t>stamp-60000)
        if(s.aiBusy||activeInvestigations>=2||s.aiHits.length>=5)
          return send(429,{error:'Please wait before running another AI investigation.'})
        s.aiHits.push(stamp)
        s.aiBusy=true
        activeInvestigations++
        try{
          // Only the synthetic numeric/boolean evidence is sent to the local agent.
          const {id,risk,amount,usual,device,payee,away,failed,velocity}=row
          const result=safeReport(await investigate({id,risk,amount,usual,device,payee,away,failed,velocity,
            kyc_due:customer.kyc==='Review due'}))
          if(sessions.get(key)!==s||s.expires<=now())return send(401,{error:'Session expired. Sign in again.'})
          return send(200,result)
        }catch{
          return send(503,{error:'AI agent unavailable. Start it with python -m agent.run in a second terminal and try again.'})
        }finally{s.aiBusy=false;activeInvestigations--}
      }
      if(path!=='/api/case'&&path!=='/api/simulate')return send(404,{error:'Unknown route.'})
      try{
        const row=atomic(()=>{
          if(path==='/api/simulate'){
            const last=db.prepare('SELECT id FROM payments ORDER BY id DESC LIMIT 1').get()
            const item=simulate([last],role,body.scenario,stamp)
            add.run(item.id,JSON.stringify(item))
            record(role,'Simulated payment',item.id)
            return item
          }
          if(!Number.isSafeInteger(body.id))throw Error('Invalid transaction.')
          const found=db.prepare('SELECT data FROM payments WHERE id=?').get(body.id)
          const next=updateCase(found&&JSON.parse(found.data),role,body,stamp)
          db.prepare('UPDATE payments SET data=? WHERE id=?').run(JSON.stringify(next),next.id)
          record(role,body.action,next.id)
          return next
        })
        send(200,{row})
      }catch(e){
        if(e.code)throw e
        send(409,{error:e.message})
      }
    }catch{send(500,{error:'Request failed. Check the local data folder.'})}
  })
  srv.on('close',()=>db.close())
  return {srv,issue,createDemoUsers,provisionDemoAccount,resetDemoPasswords}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  mkdirSync('data',{recursive:true})
  const {srv,createDemoUsers,resetDemoPasswords}=service('data/finguard.sqlite')
  const firstAccounts=createDemoUsers()
  srv.on('error',()=>{console.error('Port unavailable. Close the other FinGuard window first.');process.exitCode=1})
  srv.listen(4781,'127.0.0.1',()=>{
    console.log('FinGuard AI | Fictional training accounts | Synthetic data only')
    if(firstAccounts.length){
      console.log('FIRST-RUN DEMO CREDENTIALS — save locally and never publish:')
      for(const account of firstAccounts)console.log(account.role+': '+account.username+' | password: '+account.password)
      console.log('Credentials are saved only as salted hashes in local SQLite; plaintext passwords are shown once.')
    }
    console.log('Open http://127.0.0.1:4781/ and sign in with a fictional account.')
    console.log('Press P to reset demo account passwords, or Q to quit. No real bank data is supported.')
    const cli=createInterface({input:process.stdin,output:process.stdout})
    cli.on('line',line=>{
      const command=line.trim().toUpperCase()
      if(command==='Q'){cli.close();srv.close()}
      else if(command==='P'){
        console.log('RESET DEMO CREDENTIALS — save locally, do not publish:')
        for(const account of resetDemoPasswords())console.log(account.role+': '+account.username+' | password: '+account.password)
      }
    })
  })
}
