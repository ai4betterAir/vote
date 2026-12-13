// Pure sandbox-only Stripe adapter. Not an HTTP endpoint; no credentials or network calls.
const id=(v,p)=>typeof v==='string'&&new RegExp('^'+p+'_[A-Za-z0-9]{1,100}$').test(v);
const tiers=new Set(['plus','team']),intervals=new Set(['month','year']);
const statuses=new Set(['incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused']);
export function sandboxKey(key){if(typeof key!=='string'||!/^sk_test_[A-Za-z0-9]+$/.test(key))throw Error('Test key required');return key;}
function priceFor(catalog,plan,interval){if(!tiers.has(plan)||!intervals.has(interval))throw Error('Unknown tier');const p=catalog?.[plan]?.[interval];if(!id(p,'price'))throw Error('Unconfigured price');return p;}
export function checkoutFields({customer,plan,interval,catalog}){
 if(!id(customer,'cus'))throw Error('Unknown bound customer');
 return new URLSearchParams({mode:'subscription',customer,'line_items[0][price]':priceFor(catalog,plan,interval),'line_items[0][quantity]':'1',success_url:'https://kypyn.fyi/billing.html?result=returned',cancel_url:'https://kypyn.fyi/billing.html?result=cancelled'});
}
export function portalFields(customer){if(!id(customer,'cus'))throw Error('Unknown bound customer');return new URLSearchParams({customer,return_url:'https://kypyn.fyi/billing.html'});}
const bytes=new TextEncoder();
const hex=a=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join('');
const constantEqual=(a,b)=>{if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;};
export async function verifySandboxEvent(raw,header,secret,now=Math.floor(Date.now()/1000)){
 if(typeof raw!=='string'||bytes.encode(raw).length>1048576||typeof header!=='string'||header.length>4096||typeof secret!=='string'||!secret.startsWith('whsec_')||secret.length<16)throw Error('Invalid event input');
 const fields=header.split(',').map(x=>x.trim().split('=')),ts=fields.filter(x=>x[0]==='t');
 if(ts.length!==1||!/^\d{1,12}$/.test(ts[0][1]||'')||Math.abs(now-Number(ts[0][1]))>300)throw Error('Expired or invalid timestamp');
 const signatures=fields.filter(x=>x[0]==='v1'&&/^[a-f0-9]{64}$/.test(x[1]||''));
 const key=await crypto.subtle.importKey('raw',bytes.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const digest=hex(await crypto.subtle.sign('HMAC',key,bytes.encode(ts[0][1]+'.'+raw)));
 if(!signatures.some(x=>constantEqual(x[1],digest)))throw Error('Invalid signature');
 const e=JSON.parse(raw);
 if(e?.livemode!==false||!id(e.id,'evt')||e.account||e.context||!['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted'].includes(e.type)||!id(e.data?.object?.id,'sub'))throw Error('Unsupported sandbox event');
 return {event:e.id,subscription:e.data.object.id};
}
// Caller MUST retrieve the current subscription from Stripe using a test secret,
// never use webhook snapshot state or browser data as authoritative state.
export function reconcileFields({event,subscription,customer,catalog,observedAt}){
 if(!id(event?.event,'evt')||!id(event?.subscription,'sub')||subscription?.id!==event.subscription||subscription.livemode!==false||subscription.customer!==customer||!id(customer,'cus')||!statuses.has(subscription.status)||typeof subscription.cancel_at_period_end!=='boolean')throw Error('Subscription mismatch');
 const items=subscription.items;
 if(items?.has_more!==false||items.data?.length!==1||items.data[0].quantity!==1)throw Error('Unsupported subscription items');
 const item=items.data[0],matches=[];
 for(const plan of tiers)for(const interval of intervals){if(catalog?.[plan]?.[interval]===item.price?.id)matches.push({plan,interval});}
 if(!id(item.price?.id,'price')||matches.length!==1||item.price?.livemode!==false||item.price.recurring?.interval!==matches[0].interval||item.price.recurring?.interval_count!==1)throw Error('Price not allowlisted');
 const end=item.current_period_end??subscription.current_period_end;
 if(!Number.isSafeInteger(end)||end<=0||!(observedAt instanceof Date)||!Number.isFinite(+observedAt))throw Error('Invalid observation');
 return {p_event:event.event,p_customer:customer,p_subscription:subscription.id,p_plan:matches[0].plan,p_interval:matches[0].interval,p_status:subscription.status,p_period_end:new Date(end*1000).toISOString(),p_cancel:subscription.cancel_at_period_end,p_observed:observedAt.toISOString(),p_livemode:false};
}
