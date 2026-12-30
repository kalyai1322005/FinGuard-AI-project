// The same deterministic model powers the standalone demo and the local API.
export function random(seed) {
  return () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296)
}
const sigmoid = z => 1/(1+Math.exp(-z))
const dot = (a,b) => a.reduce((sum,v,i)=>sum+v*b[i],0)
export const labels = ['Intercept','Amount vs usual','New device','New recipient','Recent payments','Failed sign-ins','Unusual location']
export const features = t => [1, Math.log(t.amount/t.usual), +t.device, +t.payee, Math.log(1+t.velocity), t.failed/2,+t.away]
export function signals(t) {
  const ratio=t.amount/t.usual
  return [ratio>=2 && ratio.toFixed(1)+'× usual amount',t.device && 'New device',t.payee && 'New recipient',
    t.velocity>=4 && t.velocity+' prior payments in 1h',t.failed>0 && t.failed+' failed sign-in'+(t.failed>1?'s':''),t.away && 'Unusual location'].filter(Boolean)
}
// Overlapping distributions. Labels only exist inside training and evaluation.
function sample(r,unusual,usual) {
  const chance=(a,b)=>r()<(unusual?b:a)
  const magnitude=Math.exp((r()+r()+r()-1.5)*1.85 + (unusual?1.25:0))
  return {usual,amount:Math.max(10,Math.round(usual*magnitude)),device:chance(.11,.58),
    payee:chance(.19,.69),away:chance(.10,.49),velocity:Math.floor(r()*(chance(.12,.62)?11:4)),
    failed:chance(.11,.46)?1+Math.floor(r()*4):0}
}
function dataset(seed,n){
  const r=random(seed)
  return Array.from({length:n},()=>{
    const y=+(r()<.12)
    return {x:features(sample(r,y,3500)),y}
  })
}
export function train(){
  const data=dataset(1349,5000)
  const w=labels.map(()=>0)
  for(let epoch=0;epoch<48;epoch++){
    const rate=.045/(1+epoch*.18)
    for(const {x,y} of data){
      const err=y-sigmoid(dot(w,x))
      for(let j=0;j<w.length;j++) w[j]+=rate*(err*x[j]-.00015*w[j])
    }
  }
  return w
}
export const weights=train()
export const score=t=>Math.round(100*sigmoid(dot(weights,features(t))))
export const threshold=40
export function evaluate(cutoff=threshold){
  const counts={tp:0,fp:0,tn:0,fn:0}
  for(const {x,y} of dataset(98013,1500)){
    const predicted=Math.round(100*sigmoid(dot(weights,x)))>=cutoff
    counts[predicted?(y?'tp':'fp'):(y?'fn':'tn')]++
  }
  const {tp,fp,fn}=counts
  return {...counts,precision:tp/Math.max(1,tp+fp), recall:tp/Math.max(1,tp+fn)}
}
const names='Aarav Mehta|Nisha Rao|Kabir Shah|Meera Iyer|Rohan Das|Priya Nair|Dev Malhotra|Anika Roy|Suraj Patel|Divya Sen|Farah Ali|Kiran Reddy|Tara Bose|Neha Jain|Manoj Kumar|Ishaan Verma|Ritika Kapoor|Ravi Menon|Sana Khan|Arjun Gupta|Diya Sharma|Isha Singh|Nikhil Joshi|Aditya Bhat|Kavya Prasad|Vijay Rao|Shruti Desai|Anil Paul|Leela Rao|Vihaan Das|Riya Pandey|Sara Joseph'.split('|')
export const customers=names.map((name,i)=>({id:3001+i,name,usual:1400+(i*1237)%7800,
  city:['Hyderabad','Mumbai','Chennai','Delhi','Pune','Bengaluru','Tirupati'][i%7],
  kyc:i%7===0?'Review due':'Verified'}))
export function transaction(id,time,scenario='Mixed activity',initial=false){
  const r=random(Math.imul(id,8732117)>>>0)
  const c=customers[Math.floor(r()*customers.length)]
  const t=sample(r,r()<.12,c.usual)
  if(scenario==='Unusual transfer')Object.assign(t,{device:true,payee:true,amount:c.usual*8,away:true,failed:2,velocity:6})
  if(scenario==='Routine payment')Object.assign(t,{device:false,payee:false,amount:c.usual,away:false,failed:0,velocity:0})
  const risk=score(t)
  const status=risk<threshold?'Monitored':initial && r()<.55?'Closed':initial && r()<.22?'Pending review':'Open'
  return {...t,id,time,customer:c.id,channel:['UPI','IMPS','Card','NEFT'][id%4],risk,status,version:0,
    history:status==='Closed'||status==='Pending review'?[{actor:'Fixture',time,action:status,note:'Simulated prior review for dashboard history.'}]:[]}
}
export const day=86400000
export const dayIndex=t=>Math.floor((t+19800000)/day)
// A separate illustrative AML rule. Scan each customer's strongest 24-hour
// window in the last 14 days, independent of per-payment model scores.
export function accountReview(rows,customer,now=Date.now()){
  const tx=rows.filter(t=>t.customer===customer.id && t.time>now-14*day && t.time<=now)
    .sort((a,b)=>a.time-b.time)
  let left=0,total=0,best=0,lo=0,hi=0
  for(let right=0;right<tx.length;right++){
    total+=tx[right].amount
    while(tx[right].time-tx[left].time>=day)total-=tx[left++].amount
    if(right-left>=2 && total>best){
      best=total
      lo=left
      hi=right+1
    }
  }
  return {flagged:best>=25*customer.usual,total:best,items:tx.slice(lo,hi).reverse()}
}
export function seed(now=Date.now()){
  const start=(dayIndex(now)-13)*day-19800000
  const rows=[],r=random(5301)
  for(let i=0;i<14;i++){
    const n=[84,122,110,157,102,128,131,87,121,104,143,119,169,139][i]
    const span=Math.min(day,now-(start+i*day))
    for(let j=0;j<n;j++){
      const at=start+i*day+Math.floor(span*(j+r())/n)
      rows.push(transaction(82001+rows.length,at,'Mixed activity',true))
    }
  }
  rows.push(transaction(82001+rows.length,now,'Unusual transfer'))
  return rows.reverse()
}
export const permissions={Analyst:{Open:['Submit for review'],Returned:['Submit for review']},
  Reviewer:{'Pending review':['Escalate','Close','Return']}}
const outcomes={'Submit for review':'Pending review',Escalate:'Escalated',Close:'Closed',Return:'Returned'}
export function updateCase(row,role,body,now=Date.now()){
  if(!row || !permissions[role]?.[row.status]?.includes(body.action)) throw Error('Action unavailable for this role or status.')
  if(body.version!==row.version)throw Error('Case changed. Refresh before deciding.')
  if(typeof body.note!=='string'||body.note.trim().length<8||body.note.length>600)throw Error('Enter a note of 8 to 600 characters.')
  if(role==='Analyst' && body.checked!==true)throw Error('Review the KYC snapshot first.')
  const event={actor:role,action:body.action,note:body.note.trim(),time:now,kycChecked:role==='Analyst'}
  return {...row,status:outcomes[body.action],version:row.version+1,history:[...row.history,event]}
}
export const scenarios=['Mixed activity','Routine payment','Unusual transfer']
export function simulate(rows,role,scenario,now=Date.now()){
  if(role!=='Analyst'||!scenarios.includes(scenario))throw Error('Invalid scenario or role.')
  return transaction(rows[0].id+1,now,scenario)
}
export function brief(row){
  const c=customers.find(c=>c.id===row.customer)
  const facts=signals(row)
  const steps=[c.kyc==='Review due'?'Request an updated identity review.':'Check the identity record against the account.',
    row.device||row.failed?'Review device and sign-in history.':'Compare recent account activity.',
    row.payee?'Confirm the recipient through an independent channel.':'Check the payment purpose.']
  return {text:(facts.length?facts.join(' · '):'No prominent warning signals')+'. The model scored this payment '+row.risk+'/100. This score alone cannot establish fraud.',steps}
}
