import {accountReview,customers,signals,threshold,evaluate,weights,labels,seed,scenarios,simulate,permissions,updateCase,brief,day,dayIndex} from './engine.mjs'
const demo=false
const $=id=>document.getElementById(id), panel=$('panel')
const iconPaths={
 shield:'M12 2 3 5v6c0 5 4 9 9 11 5-2 9-6 9-11V5Z M7 12l3 3 7-7',
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 swap:'M3 7h18l-4-4M21 17H3l4 4',alert:'M12 3 1.8 20h20.4Z M12 9v4m0 3v.4',
 people:'M3 20v-2q0-4 5-4h3q5 0 5 4v2M10 3a4 4 0 1 0 .01 8A4 4 0 0 0 10 3M17 4q6 4 0 7m1 3q4 0 4 6',
 pulse:'M2 12h5l3-9 4 18 3-9h5',clock:'M12 3a9 9 0 1 1-8 5M3 3v6h5M12 7v6l3 2',
 help:'M12 2a10 10 0 1 0 .01 20A10 10 0 0 0 12 2M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17v.2',
 calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16',down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',
 plus:'M5 12h14M12 5v14',money:'M6 4h12M6 9h12M8 4q11 5 0 10H6l9 7',
 x:'m6 6 12 12M6 18 18 6',arrow:'M4 12h16m-6-6 6 6-6 6',check:'m4 12 5 5L20 6',
 search:'M10 3a7 7 0 1 0 .01 14A7 7 0 0 0 10 3m5 12 6 6',menu:'M3 6h18M3 12h18M3 18h18',
 print:'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6z',refresh:'M21 4v6h-6M3 20v-6h6M20 9a8 8 0 0 0-15-1M4 15a8 8 0 0 0 15 1',
 spark:'M12 3q0 9 9 9-9 0-9 9 0-9-9-9 9 0 9-9M19 2v5m-2-2h5',exit:'M10 4H4v16h6M8 12h13l-4-4m4 4-4 4',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',play:'m5 3 15 9-15 9Z'
}
const ico=(name,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${iconPaths[name]}"/></svg>`
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const fmt=n=>n.toLocaleString('en-IN'),money=n=>'₹'+fmt(n)
const compact=n=>n>=1e7?'₹'+(n/1e7).toFixed(2)+'Cr':n>=1e5?'₹'+(n/1e5).toFixed(2)+'L':money(n)
const date=(n,opt={day:'numeric',month:'short'})=>new Date(n).toLocaleString('en-IN',{...opt,timeZone:'Asia/Kolkata'})
const time=n=>date(n,{hour:'2-digit',minute:'2-digit',hour12:false})
const stamp=n=>date(n)+' · '+time(n)
const pick=id=>customers.find(c=>c.id===id)
const high=t=>t.risk>=80,active=t=>['Open','Returned','Pending review'].includes(t.status)
const band=n=>n>=80?'High':n>=threshold?'Medium':'Low'
const sum=a=>a.reduce((s,t)=>s+t.amount,0)
let state=demo?{role:'Analyst',rows:seed(),log:[{actor:'System',time:Date.now(),action:'Created synthetic dataset',id:1}]}:null
let tab=0,days=7,query='',filter='',page=0,stream,notice,key='',chosen=null
const tabs=['Overview','Transactions','Alerts & cases','Customers','Model performance','Audit trail']
const titles=['Risk overview','Transactions','Alerts & cases','Customers','Model performance','Audit trail']
const info=['Monitor payment activity and prioritise investigations.','Review all simulated payments and their risk signals.','Investigate payments that scored 40 or higher.','Review fictional customer profiles and KYC status.','See how the model performs on unseen synthetic payments.','Review activity in this workspace. All times are in IST.']
const icons=['grid','swap','alert','people','pulse','clock']
async function api(path,body={}){
  if(demo){
    if(path==='state')return state
    const {rows,role,log}=state
    const row=path==='simulate'?simulate(rows,role,body.scenario):updateCase(rows.find(t=>t.id===body.id),role,body)
    if(path==='simulate')rows.unshift(row)
    else rows[rows.findIndex(t=>t.id===row.id)]=row
    log.unshift({time:Date.now(),id:log.length+1,actor:role,ref:row.id,action:body.action||'Simulated payment'})
    return {row}
  }
  const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(body)})
  const data=await res.json()
  if(res.status===401){signedOut();throw Error(data.error)}
  if(!res.ok)throw Error(data.error)
  return data
}
function signedOut(message=''){
  stop();panel.close();key='';state=null;sessionStorage.removeItem('fg')
  $('root').innerHTML=`<div class="welcome card">${ico('shield',42)}<h1>FinGuard AI</h1>
    <p>Fictional training accounts only. No real banking information.</p>
    <form id="account-login" autocomplete="off">
      <label for="demo-username">Demo username</label>
      <input id="demo-username" name="username" type="text" minlength="3" maxlength="32" required autocomplete="username" placeholder="analyst.demo">
      <label for="demo-password">Demo password</label>
      <input id="demo-password" name="password" type="password" minlength="14" maxlength="128" required autocomplete="current-password" placeholder="Password shown once in local console">
      <button class="primary" type="submit">Sign in to training lab</button>
    </form>
    <p id="login-feedback" role="alert">${esc(message)}</p>
    <p><small>On first run, use the fictional credentials printed in the server terminal. Never share passwords.</small></p></div>`
}

function toast(s){clearTimeout(notice);$('toast').textContent=s;$('toast').className='show';notice=setTimeout(()=>$('toast').className='',4100)}
function button(action,body,cls='',title=''){return `<button class="${cls}" data-go="${action}" ${title?'title="'+title+'" aria-label="'+title+'"':''}>${body}</button>`}
function select(id,opts,val){return `<select aria-label="${id}" id="${id}">${opts.map(o=>`<option ${o===val?'selected':''}>${o}</option>`).join('')}</select>`}
function badge(s){return `<span class="pill ${s.split(' ')[0].toLowerCase()}">${s}</span>`}
function person(c){return `<div class="person"><b class="avatar av${c.id%5}">${c.name.split(' ').map(s=>s[0]).join('')}</b><div>${c.name}<small>CUS-${c.id}</small></div></div>`}
function risk(n){return `<span class="risk ${band(n).toLowerCase()}"><b>${n}</b>${band(n)}</span>`}
const logo=`<div class="brand"><svg viewBox="0 0 36 40" width="31" height="35"><path d="M18 2 33 8v11q0 12-15 19Q3 31 3 19V8Z" fill="#68e0c3"/><path d="M11 25V13h15l-3 4h-7v3h6l-3 4h-3v5z" fill="#121c32"/></svg>FinGuard <span>AI</span></div>`
function render(){
  if(!state)return
  document.title=titles[tab]+' · FinGuard AI'
  const analyst=state.role==='Analyst',open=state.rows.filter(active).length
  $('root').innerHTML=`<aside>${logo}<label>WORKSPACE</label>${tabs.map((t,i)=>(i===4?'<label>INTELLIGENCE</label>':'')+button('tab'+i,ico(icons[i],19)+t+(i===2?'<em>'+open+'</em>':''),tab===i?'nav current':'nav')).join('')}
  <div class="spacer"></div>${button('guide',ico('help')+'Demo guide','nav')}
  <div class="identity"><b class="avatar">${analyst?'AN':'RV'}</b><div>${state.role}<small>${demo?'Preview role':'Local session'}</small></div>${button(demo?'switch':'logout',ico(demo?'swap':'exit'),'icon',demo?'Switch role':'Sign out')}</div></aside>
  <main><header>${button('menu',ico('menu'),'mobile icon','Open navigation')}<span class="crumb">Workspace ${ico('right',14)} <b>${tabs[tab]}</b></span>
  <div class="tools"><span class="safe"><i></i>Synthetic data</span>${demo?button('switch',ico('swap',15)+'Switch to '+(analyst?'reviewer':'analyst'),'switch'):button('refresh',ico('refresh'),'icon','Refresh data')}
  ${button('guide',ico('help',20),'icon','Demo guide')}</div></header>
  <section><div class="headline"><div><h1>${titles[tab]}</h1><p>${info[tab]}</p></div>
  <div class="tools">${tab===0?`<div class="range">${ico('calendar',16)}${select('period',['Last 7 days','Last 14 days'],'Last '+days+' days')}</div>`:''}
  ${tab<=2&&analyst?button(stream?'stop':'sim',ico(stream?'x':'plus',17)+(stream?'Stop stream':'Simulate'),'primary'):''}</div></div>
  <div id="content">${tab===0?overview():tab===4?model():listing()}</div>
  <footer>${demo?'Browser demo · Roles are simulated and changes reset on reload.':'Local SQLite · '+state.role+' session'} &nbsp; / &nbsp; Fictional records only · IST</footer></section></main>`
}
function splitDays(n){
  const today=dayIndex(Date.now()),bins=Array.from({length:n},()=>[])
  for(const t of state.rows){const i=dayIndex(t.time)-today+n-1;if(bins[i])bins[i].push(t)}
  return bins
}
function points(values,w,h,pad=2,ceiling=Math.max(...values,1)){
  return values.map((v,i)=>[i*w/(values.length-1),pad+(h-pad*2)*(1-v/ceiling)])
}
function pathD(pts){
  let d='M'+pts[0]
  for(let i=1;i<pts.length;i++){
    const [x,y]=pts[i-1],[a,b]=pts[i],mid=(a+x)/2
    d+=' C'+mid+','+y+' '+mid+','+b+' '+a+','+b
  }
  return d
}
function lineGraph(values,col,id,w,h,cap){
  const pts=points(values,w,h,3,cap),d=pathD(pts)
  return `<svg class="graph" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="grad${id}" x2="0" y2="1"><stop stop-color="${col}" stop-opacity=".26"/><stop offset="1" stop-color="${col}" stop-opacity=".01"/></linearGradient></defs><path d="${d} L${w} ${h} L0 ${h}Z" fill="url(#grad${id})"/><path d="${d}" stroke="${col}" fill="none" stroke-width="${id===8?2.7:1.8}" vector-effect="non-scaling-stroke"/></svg>`
}
function overview(){
  const bins=splitDays(days),rows=bins.flat(),alerts=rows.filter(t=>t.risk>=threshold)
  const cards=[['Transactions','swap','#6157dc',a=>a.length],['Payment volume','money','#079c87',sum],['Alerts raised','alert','#da7d23',a=>a.filter(t=>t.risk>=threshold).length],['High risk','shield','#de4b61',a=>a.filter(high).length]]
  const series=bins.map(a=>a.length),cap=Math.max(40,40*Math.ceil(Math.max(...series)/40))
  const counts=[rows.length-alerts.length,alerts.length-alerts.filter(high).length,alerts.filter(high).length]
  const priorities=state.rows.filter(active).sort((a,b)=>b.risk-a.risk||b.time-a.time).slice(0,5)
  const colors=['#18ac91','#f6ac45','#ee6170']
  let offset=0
  return `<div class="stats">${cards.map(([title,icon,col,calc],i)=>`<article class="card metric" style="--accent:${col}"><div><span class="tint">${ico(icon,17)}</span>${title}</div><strong title="${i===1?money(calc(rows)):fmt(calc(rows))}">${i===1?compact(calc(rows)):fmt(calc(rows))}</strong>${lineGraph(bins.map(calc),col,i,80,34)}</article>`).join('')}</div>
  <div class="plots"><article class="card plot"><div class="bar"><h2>Transaction activity</h2><span class="legend"><i></i>Payments</span></div>
  <div class="chart"><div class="axis">${[4,3,2,1,0].map(n=>'<span>'+n*cap/4+'</span>').join('')}</div>
  <div class="plotarea">${lineGraph(series,'#6255df',8,620,164,cap)}
  ${series.map((v,i)=>`<div class="spot" style="left:${100*i/(days-1)}%;top:${100*(3+158*(1-v/cap))/164}%"><span>${date(Date.now()-(days-1-i)*day)} · ${v} payments</span></div>`).join('')}
  <div class="xaxis">${series.map((_,i)=>`<span>${date(Date.now()-(days-1-i)*day)}</span>`).join('')}</div></div></div></article>
  <article class="card plot"><div class="bar"><h2>Risk distribution</h2>${button('tab4',ico('help',17),'icon','View model')}</div>
  <div class="distribution"><div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="#eceff4" stroke-width="13"/>
  ${counts.map((n,i)=>{const arc=n/Math.max(1,rows.length)*100,start=offset;offset+=arc;return `<circle cx="60" cy="60" r="50" fill="none" stroke="${colors[i]}" stroke-width="13" pathLength="100" transform="rotate(-90 60 60)" stroke-dasharray="${Math.max(0,arc-.55)} 100" stroke-dashoffset="-${start}"/>`}).join('')}</svg><div><strong>${fmt(rows.length)}</strong><small>Payments</small></div></div>
  <div class="key">${counts.map((n,i)=>`<div><i style="background:${colors[i]}"></i>${['Low','Medium','High'][i]}<b>${fmt(n)}</b><small>${(100*n/Math.max(1,rows.length)).toFixed(1)}%</small></div>`).join('')}</div></div></article></div>
  <article class="card"><div class="bar"><h2>Priority alerts <small>All open cases</small></h2>${button('tab2','View all '+ico('arrow',16),'link')}</div>${table(priorities,true)}</article>`
}

const empty='<p class="empty">No matching records. Try a different filter.</p>'
function grid(head,body){
  return body?`<div class="scroll"><table><thead><tr>${head.split('|').map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${body}</tbody></table></div>`:empty
}
function table(rows,priority=false){
  return grid('Customer|Transaction|Amount|Risk score|'+(priority?'Top signal':'Time (IST)')+'|Status|',rows.map(t=>`<tr data-go="case${t.id}"><td>${person(pick(t.customer))}</td><td>TX-${t.id}<small>${t.channel}</small></td><td><b>${money(t.amount)}</b></td><td>${risk(t.risk)}</td><td>${priority?signals(t)[0]||'Combined signals':stamp(t.time)}</td><td>${badge(t.status)}</td><td>${button('case'+t.id,ico('right',16),'icon','Inspect TX-'+t.id)}</td></tr>`).join(''))
}
function listing(){
  const opts=tab===1?['All risks','High','Medium','Low']:tab===2?['All statuses','Active','Open','Pending review','Returned','Escalated','Closed']:tab===3?['All profiles','Pattern flagged','Review due','Verified']:['All roles','Analyst','Reviewer','System']
  return `${tab===3?'<p class="note"><b>AML pattern check</b> · Select Pattern flagged to find customers with at least 3 payments totalling 25× their usual payment or more in 24 hours. Looks back 14 days. This is an illustrative review rule.</p>':''}${tab===5?`<p class="note">${demo?'Preview log for this tab only.':state.intact?'SHA-256 chain verified for stored audit entries.':'Audit integrity check failed. Investigate the local database.'}</p>`:''}
  <article class="card"><div class="bar filters"><div class="find">${ico('search',17)}<input id="query" aria-label="Search" placeholder="Search ${tab===5?'actions or IDs':tab===3?'names or cities':'names or IDs'}" value="${esc(query)}"></div>${select('filter',opts,filter)}</div><div id="results">${results()}</div></article>`
}
function results(){
  const {rows,log}=state,q=query.toLowerCase().trim(),any=!filter||filter.startsWith('All')
  let set
  if(tab===5)set=log.filter(e=>(any||e.actor===filter)&&[e.actor,e.action,'TX-'+e.ref].join(' ').toLowerCase().includes(q))
  else if(tab===3)set=customers.filter(c=>(any||c.kyc===filter||(filter==='Pattern flagged'&&accountReview(rows,c).flagged))&&(c.name+' CUS-'+c.id+' '+c.city).toLowerCase().includes(q))
  else set=rows.filter(t=>(tab!==2||t.risk>=threshold)&&(any||filter===band(t.risk)||filter===t.status||(filter==='Active'&&active(t)))&&(pick(t.customer).name+' TX-'+t.id+' CUS-'+t.customer+' '+t.channel).toLowerCase().includes(q))
  const last=Math.max(0,Math.ceil(set.length/10)-1)
  page=Math.min(page,last)
  const part=set.slice(page*10,page*10+10)
  let body
  if(tab===5)body=grid('Time (IST)|Role|Action|Transaction|Digest',part.map(e=>`<tr><td>${stamp(e.time)}</td><td>${e.actor}</td><td>${esc(e.action)}</td><td>${e.ref?button('case'+e.ref,'TX-'+e.ref,'link'):'—'}</td><td>${e.digest?.slice(0,12)||'Preview'}</td></tr>`).join(''))
  else if(tab===3)body=grid('Customer|Home city|KYC|Usual payment|AML pattern|Active alerts|',part.map(c=>`<tr data-go="customer${c.id}"><td>${person(c)}</td><td>${c.city}</td><td>${badge(c.kyc)}</td><td>${money(c.usual)}</td><td>${accountReview(rows,c).flagged?badge("Review"):"—"}</td><td>${rows.filter(t=>active(t)&&t.customer===c.id).length}</td><td>${button('customer'+c.id,ico('right'),'icon','View '+c.name)}</td></tr>`).join(''))
  else body=table(part)
  return body+`<div class="bar pages"><span>${fmt(set.length)} records</span><div>${page?button('prev','Previous','sub'):''} Page ${page+1} of ${last+1} ${page<last?button('next','Next','sub'):''}</div></div>`
}
function metrics(n){
  const m=evaluate(n)
  return `<div class="measure">${[['Precision',(100*m.precision).toFixed(1)+'%'],['Recall',(100*m.recall).toFixed(1)+'%'],['Correct alerts',m.tp],['False alarms',m.fp],['Missed events',m.fn],['Correctly unflagged',m.tn]].map(([k,v])=>`<div><small>${k}</small><strong>${v}</strong></div>`).join('')}</div>`
}
function model(){
  return `<article class="card pad"><h2>Logistic regression · v1</h2><p>Trained locally on 5,000 generated payments. Tested on 1,500 separate simulated payments. These results only describe the generator.</p><h3>Alert threshold <span id="cut">40</span> / 100</h3><input type="range" id="threshold" min="5" max="95" value="40" aria-label="Try another threshold"><p>Explore the trade-off. This slider only affects the test set. The workspace flags scores of 40 or above and marks 80 or above as high risk.</p><div id="metrics">${metrics(40)}</div><p>Precision measures how often an alert is correct. Recall measures how many simulated suspicious payments were detected.</p></article>
  <article class="card pad"><h2>Learned weights</h2><p>Each input changes the log odds of a payment being flagged as unusual. KYC status, names and home cities are excluded.</p>
  ${labels.map((name,i)=>`<div class="pair">${name}<b>${weights[i].toFixed(3)}</b></div>`).join('')}</article>`
}
function modal(title,body,wide=false){
  panel.className=wide?'wide':''
  panel.innerHTML=`<div class="bar"><h2>${title}</h2>${button('dismiss',ico('x',21),'icon','Close dialog')}</div><div class="inside">${body}</div>`
  panel.setAttribute('aria-label',title)
  if(!panel.open)panel.showModal()
  panel.scrollTop=0
}
function inspect(id){
  if(stream){stop();render()}
  const t=state.rows.find(r=>r.id===id),c=pick(t.customer),analysis=brief(t)
  chosen=t
  const actions=permissions[state.role][t.status]||[]
  const history=t.history.map(e=>`<div class="event"><b>${e.actor} · ${e.action}</b><small>${stamp(e.time)} ${e.kycChecked?'· KYC snapshot reviewed':''}</small><p>${esc(e.note)}</p></div>`).join('')
  modal('Transaction TX-'+id,`<div class="bar flat">${person(c)}${badge(t.status)}</div>
    <div class="pair"><strong>${money(t.amount)}</strong>${risk(t.risk)}</div><p>${t.channel} · ${stamp(t.time)} IST · Synthetic payment</p>
    <div class="brief"><h3>${ico('spark')} Investigation assistant</h3><p>${analysis.text}</p><ul>${analysis.steps.map(s=>'<li>'+s+'</li>').join('')}</ul><small>Local model + predefined investigation prompts</small></div>
    ${demo?'':`<section class="brief ai-investigation" aria-labelledby="ai-title">
      <h3 id="ai-title">${ico('spark')} AI Investigation Assistant</h3>
      <p>Analyze this fictional transaction with LangGraph and retrieve relevant training policies. Optional Groq drafts require human review.</p>
      ${button('investigate-ai','Run AI investigation','primary')}
      <div id="ai-output" aria-live="polite"></div>
    </section>`}
    <h3>Evidence and KYC snapshot</h3>
    ${[['Customer ID','CUS-'+c.id],['Identity check',c.kyc],['Usual payment',money(c.usual)],['Device',t.device?'New':'Recognised'],['Recipient',t.payee?'New':'Known'],['Previous payments in 1h',t.velocity],['Failed sign-ins',t.failed],['Location',t.away?'Unusual':'Usual']].map(([a,b])=>`<div class="pair">${a}<b>${b}</b></div>`).join('')}
    ${button('customer'+c.id,'View customer history '+ico('arrow',15),'link')}
    ${history?'<h3>Case timeline</h3>'+history:''}
    ${actions.length?`<div class="decision"><h3>${state.role} decision</h3>
    ${state.role==='Analyst'?'<label><input type="checkbox" id="kyc"> I reviewed the KYC status and payment details.</label>':''}
    <textarea id="note" aria-label="Investigation note" maxlength="600" placeholder="Give a reason in 8–600 characters. Use fictional data only."></textarea>
    <div class="tools">${actions.map((a,i)=>button('decide'+i,a,i?'sub':'primary')).join('')}</div></div>`:
    `<p class="note">${t.status==='Pending review'?'Waiting for a reviewer. '+(demo?'Switch to reviewer in the top bar.':'Sign in with the fictional reviewer account in a separate tab.'):['Open','Returned'].includes(t.status)?'An analyst must submit this case first.':'No further action for this payment.'}</p>`}
    ${button('print',ico('print',16)+'Print / Save PDF','sub print')}`)
}
async function runInvestigation(trigger){
  if(demo||!chosen||!panel.open)return
  const output=$('ai-output')
  if(!output||trigger.disabled)return
  const id=chosen.id
  trigger.disabled=true
  output.textContent='Analyzing transaction and retrieving policies…'
  try{
    const result=await api('investigate-ai',{id})
    if(!output.isConnected||!panel.open||chosen.id!==id)return
    const modes={extractive:'Local policy report (no LLM)',extractive_fallback:'Local policy report (Groq draft unavailable)',groq_draft:'Groq-assisted draft · unverified',abstain:'Abstained · no relevant policy'}
    output.innerHTML=`<p class="ai-mode"><b>${esc(modes[result.mode])}</b></p>
      <p><b>Workflow:</b> ${result.trace.map(esc).join(' → ')}</p>
      <p><b>Observed signals:</b> ${result.signals.map(esc).join(' · ')}</p>
      <h4>Investigation report</h4><p class="ai-report">${esc(result.report)}</p>
      <h4>Retrieved fictional policies</h4>${result.sources.length?'<ul>'+result.sources.map(p=>'<li><b>'+esc(p.id)+'</b> — '+esc(p.text)+'</li>').join('')+'</ul>':'<p>No relevant policy found.</p>'}
      <small>Human review required. This report does not approve, block or close a transaction.</small>`
  }catch(error){
    if(output.isConnected&&panel.open)output.textContent=error.message
  }finally{trigger.disabled=false}
}
function profile(id){
  const c=pick(id),tx=state.rows.filter(t=>t.customer===id)
  const review=accountReview(tx,c)
  modal('Customer profile',`<div class="bar flat">${person(c)}${badge(c.kyc)}</div><p>${c.city} · Usual payment ${money(c.usual)} · Synthetic KYC snapshot</p>
    <p>${tx.length} payments · ${tx.filter(active).length} active alerts · Highest observed risk ${Math.max(...tx.map(t=>t.risk),0)}/100</p><h3>AML pattern check · 14 days</h3><p class="note">${review.flagged?'Review suggested. ':'Rule not triggered. '}${review.items.length?'The largest 24-hour total with at least three payments was '+money(review.total)+' across '+review.items.length+' payments.':'No group of three payments within 24 hours.'} The demo threshold is ${money(c.usual*25)}. A pattern alone does not prove wrongdoing.</p>
  ${review.flagged?'<h3>Payments in the flagged window</h3>'+table(review.items):''}<h3>All payments</h3>${table(tx)}`,true)
}
function guide(){
  modal('Try an investigation',`<p>FinGuard is an offline training lab. Every person and payment is fictional. No payment can be blocked or sent.</p>
    <ol><li>As Analyst, select <b>Simulate → Unusual transfer</b>.</li><li>Read the evidence and check the KYC box. Add a note, for example “New device and recipient. Please verify the transfer.”</li><li>Submit for review and remember the TX number.</li><li>${demo?'Use Switch to reviewer.':'Use the fictional reviewer login in a separate tab.'} Go to <b>Alerts & cases → Pending review</b> and open that transaction.</li><li>Add your reason and choose Escalate, Close or Return. See the audit trail or print the case.</li></ol>
    <p>${demo?'This browser preview resets on reload. Role switching is for demonstration only.':'Each tab holds a time-limited local session. Refresh to see another reviewer’s changes.'}</p>
    ${button('dismiss','Got it','primary')}`)
}
function stop(){clearInterval(stream);stream=null}
async function refresh(){state=await api('state');render()}
function go(n){stop();panel.close();tab=n;query='';filter='';page=0;render();window.scrollTo(0,0)}
async function addPayment(scenario,show=true){
  const {row}=await api('simulate',{scenario})
  await refresh()
  if(show)inspect(row.id)
}
let busy=false
async function handle(action){
  if(action.startsWith('tab'))return go(+action.slice(3))
  if(action.startsWith('case'))return inspect(+action.slice(4))
  if(action.startsWith('customer'))return profile(+action.slice(8))
  if(action.startsWith('decide')){
    const t=chosen
    const choice=permissions[state.role][t.status][+action.slice(6)]
    const {row}=await api('case',{id:t.id,action:choice,version:t.version,note:$('note').value,checked:!!$('kyc')?.checked})
    panel.close();await refresh();toast('TX-'+row.id+' · '+row.status);return
  }
  if(action.startsWith('new'))return addPayment(scenarios[+action.slice(3)])
  switch(action){
    case 'menu':document.querySelector('aside').classList.toggle('visible');break
    case 'guide':guide();break
    case 'dismiss':panel.close();break
    case 'refresh':await refresh();toast('Workspace refreshed');break
    case 'next':case 'prev':page+=action==='next'?1:-1;$('results').innerHTML=results();break
    case 'switch':if(demo){state.role=state.role==='Analyst'?'Reviewer':'Analyst';go(2);toast('Now viewing as '+state.role)}break
    case 'logout':await api('logout');signedOut();break
    case 'print':window.print();break
    case 'sim':modal('Simulate payments',`<p>Choose a fictional payment to inspect or start a stream to see the dashboard update.</p>${scenarios.map((s,i)=>button('new'+i,s+ico('arrow',17),'choice')).join('')}${button('stream',ico('play',16)+'Start stream · every 3s','primary')}<p>Stops after 20 payments, when you leave this page or when you inspect a case.</p>`);break
    case 'stop':stop();render();break
    case 'stream':{
      panel.close();go(0);let left=20
      stream=setInterval(async()=>{
        if(busy||panel.open)return
        busy=true
        try{await addPayment(scenarios[0],false);if(!--left){stop();render()}}
        catch(e){stop();render();toast(e.message)}
        finally{busy=false}
      },3000)
      render();break
    }
  }
}
document.addEventListener('click',async event=>{
  const trigger=event.target.closest('[data-go]'),a=trigger?.dataset.go
  if(!a||busy)return
  if(a==='investigate-ai')return runInvestigation(trigger)
  busy=true
  try{await handle(a)}catch(e){toast(e.message);if(panel.open){
    let warn=$('error')
    if(!warn){warn=document.createElement('p');warn.id='error';warn.setAttribute('role','alert');panel.querySelector('.inside').append(warn)}
    warn.textContent=e.message;warn.scrollIntoView({block:'nearest'})
  }}finally{busy=false}
})
document.addEventListener('input',({target:t})=>{
  if(t.id==='query'||t.id==='filter'){
    if(t.id==='query')query=t.value
    else filter=t.value
    page=0;$('results').innerHTML=results()
  }
  if(t.id==='period'){days=t.value.includes('14')?14:7;render()}
  if(t.id==='threshold'){$('cut').textContent=t.value;$('metrics').innerHTML=metrics(+t.value)}
})
document.addEventListener('submit',async event=>{
  if(event.target.id!=='account-login')return
  event.preventDefault()
  const form=event.target, submit=form.querySelector('button[type="submit"]')
  const username=form.elements.username.value, password=form.elements.password.value
  submit.disabled=true
  form.elements.password.value=''
  try{
    key=(await api('account-login',{username,password})).key
    sessionStorage.setItem('fg',key)
    await refresh()
  }catch(error){
    signedOut('Login failed. Check the fictional account details or try later.')
  }finally{submit.disabled=false}
})
async function boot(){
  if(!demo){
    const code=location.hash.slice(1)
    history.replaceState(null,'','/')
    key=code?(await api('login',{code})).key:sessionStorage.getItem('fg')||''
    if(!key)return signedOut()
    sessionStorage.setItem('fg',key)
  }
  await refresh()
}
boot().catch(e=>{if(!demo)signedOut();toast(e.message)})
