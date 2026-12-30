import {createServer} from 'node:http'
import {readFileSync, mkdirSync} from 'node:fs'
import {randomBytes, createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {seed, simulate, updateCase} from './public/engine.mjs'

const assets=new Map([['/','index.html'],['/app.mjs','app.mjs'],['/engine.mjs','engine.mjs'],['/style.css','style.css']])
const mime={html:'text/html',mjs:'text/javascript',css:'text/css'}
const token=()=>randomBytes(32).toString('hex')
const hash=text=>createHash('sha256').update(text).digest('hex')
export function service(file,now=Date.now){
  const db=new DatabaseSync(file)
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, data TEXT NOT NULL, digest TEXT NOT NULL);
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
  const invites=new Map(),sessions=new Map(), attempts=[]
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
        return send(200,{role,rows:all(),log,intact})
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
  return {srv,issue}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  mkdirSync('data',{recursive:true})
  const {srv,issue}=service('data/finguard.sqlite')
  srv.on('error',()=>{console.error('Port unavailable. Close the other FinGuard window first.');process.exitCode=1})
  srv.listen(4781,'127.0.0.1',()=>{
    const open=role=>{
      const url='http://127.0.0.1:4781/#'+issue(role)
      console.log(role+' login (single use, valid five minutes, keep private)\n'+url)
      if(process.argv.includes('--open')&&process.platform==='win32'){
        const child=spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,stdio:'ignore'})
        child.on('error',()=>console.log('Open the link above manually.'))
      }
    }
    console.log('FinGuard AI | Local training lab | Synthetic data only')
    open('Analyst')
    console.log('Enter R for a separate reviewer tab, A for another analyst tab or Q to quit.')
    const cli=createInterface({input:process.stdin,output:process.stdout})
    cli.on('line',line=>{
      const key=line.trim().toUpperCase()
      if(key==='Q'){cli.close();srv.close()}
      else if(['A','R'].includes(key))open(key==='R'?'Reviewer':'Analyst')
    })
  })
}
