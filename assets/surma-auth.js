
if(new URLSearchParams(location.search).has('demo')){location.replace(new URL("demo.html#profile",location.href).href);}else{
const {createClient}=await import('./vendor/supabase.mjs');

// Read callback parameters before Supabase consumes them.
const $=id=>document.getElementById(id);
const mode=document.body.dataset.authMode,params=new URLSearchParams(location.search),fragment=new URLSearchParams(location.hash.slice(1));
const callbackType=fragment.get('type')||params.get('type');
const callbackToken=fragment.get('access_token')||params.get('access_token');
const callbackError=fragment.get('error_code')||params.get('error_code')||fragment.get('error')||params.get('error')||fragment.get('error_description')||params.get('error_description');
const recovery=params.get('mode')==='recovery'||callbackType==='recovery';
const confirmation=!recovery&&(params.get('flow')==='signup'||callbackType==='signup');
let pollReturn=params.get('next')==='polls';
if(recovery){try{pollReturn=pollReturn||sessionStorage.getItem('kypy.recovery.next')==='polls';}catch{}}
const destination=new URL(pollReturn?'components/voting/':'dashboard.html',location.href).href;
const returnPage=new URL('kypy-signin.html',location.href);if(pollReturn)returnPage.searchParams.set('next','polls');
const recoveryPage=new URL('kypy-signin.html',location.href);
const confirmationPage=new URL(returnPage.href); // Preserve the existing hosted redirect allow-list.
const db=createClient('https://icdbowlocgwbksstritz.supabase.co','sb_publishable_bcu3N8yM7L1WFo5gcwTJ9A_d4frQDwX');
const form=$('authForm'),status=$('authStatus');
let busy=false,recoveryReady=false,initializing=true,recoveryEventSession=null,checkingRecovery=false;
if(mode==='signup'){const select=$('country'),dial=$('dialCode');const codes=Object.fromEntries('AU:61 BD:880 IN:91 US:1 GB:44 CA:1 NZ:64 PK:92 SA:966 AE:971 SG:65 MY:60 ID:62 DE:49 FR:33 IT:39 ES:34 JP:81 CN:86 KR:82 BR:55 ZA:27 NG:234 EG:20 TR:90 QA:974 KW:965 OM:968 BH:973 NP:977 LK:94 PH:63 TH:66 VN:84 HK:852 TW:886 MX:52 AR:54 CL:56 CO:57 KE:254 GH:233 IE:353 NL:31 BE:32 SE:46 NO:47 DK:45 FI:358 CH:41 AT:43 PT:351 PL:48 GR:30 RU:7 UA:380'.split(' ').map(x=>x.split(':')));const names=new Intl.DisplayNames(['en'],{type:'region',fallback:'none'});const list=[];for(let a=65;a<=90;a++)for(let b=65;b<=90;b++){const k=String.fromCharCode(a,b),n=names.of(k);if(n&&n!==k&&!['ZZ','XA','XB','EU','UN','QO'].includes(k))list.push([k,n]);}list.sort((a,b)=>a[1].localeCompare(b[1]));for(const [k,n] of list)select.add(new Option(n,k));select.addEventListener('change',()=>{dial.value=codes[select.value]?'+'+codes[select.value]:'';});}
form.querySelector('button[type=submit]').disabled=true;
if(params.get('next')==='polls')document.querySelectorAll('.auth-switch a').forEach(a=>{const u=new URL(a.href);u.searchParams.set('next','polls');a.href=u.href;});
function message(t,kind='info'){status.textContent=t;status.dataset.kind=kind;status.hidden=false;}
async function action(fn){if(busy)return;busy=true;form.querySelectorAll('button').forEach(b=>{b.disabled=true;});try{await fn();}catch(e){message(e instanceof TypeError || e.name==='AuthRetryableFetchError' ? 'Unable to connect. Please try again.' : (e.message||'Unable to connect. Please try again.'),'error');}finally{busy=false;form.querySelectorAll('button').forEach(b=>{b.disabled=false;});}}
function check(result){if(result.error)throw result.error;return result.data;}
const genericConfirmation='If confirmation is still required, a new email will be sent. Check your inbox and spam folder.';
function showConfirmation(email='',failed=false){recoveryReady=false;$('accountPanel').hidden=true;$('alternate').hidden=true;form.hidden=false;$('authHeading').textContent=failed?'Confirm your email':'Check your inbox';$('authSubtitle').textContent='Open the newest Kypyn confirmation email to activate your account. If needed, request another link below.';form.innerHTML='<label for="email">Email address</label><input id="email" name="email" type="email" autocomplete="email" required><button class="auth-primary" type="submit">Resend confirmation email</button><p class="auth-switch"><a id="confirmationBack">Back to sign in</a></p>';form.dataset.flow='confirm';$('email').value=email;$('confirmationBack').href=returnPage.href;message(failed?'This confirmation link could not be verified. Request a fresh link or sign in if your email is already confirmed.':'If your registration is eligible, a confirmation email will arrive shortly.','info');}
function addResend(){const alt=$('alternate');if(!alt||$('resendConfirmation'))return;const b=document.createElement('button');b.id='resendConfirmation';b.type='button';b.className='auth-link';b.textContent='Resend confirmation email';b.onclick=()=>{if(!busy)showConfirmation($('email')?.value||'')};alt.append(b);}
addResend();
function passwordFields(){return '<label for="newPassword">New password</label><div class="password-wrap"><input id="newPassword" name="password" type="password" autocomplete="new-password" minlength="12" required><button type="button" data-show="newPassword" aria-pressed="false">Show</button></div><label for="confirmNew">Confirm password</label><div class="password-wrap"><input id="confirmNew" name="confirm" type="password" autocomplete="new-password" minlength="12" required><button type="button" data-show="confirmNew" aria-pressed="false">Show</button></div>';}
function account(user){$('authHeading').textContent='You’re signed in';$('authSubtitle').textContent='Your KYPY account';form.hidden=true;$('alternate').hidden=true;$('accountPanel').hidden=false;$('accountIdentity').textContent=user.user_metadata?.full_name||user.email||'KYPY member';$('accountEmail').textContent=user.email||'';$('continueLink').href=destination;}
function showRecovery(){recoveryReady=true;delete form.dataset.flow;$('accountPanel').hidden=true;$('alternate').hidden=true;form.hidden=false;$('authHeading').textContent='Set a new password';$('authSubtitle').textContent='Choose a strong, unique password with at least 12 characters.';form.innerHTML=passwordFields()+'<button class="auth-primary" type="submit">Update password</button>';status.hidden=true;}
function showForgot(){const previousEmail=$('email')?.value||'';recoveryReady=false;$('accountPanel').hidden=true;form.hidden=false;$('authHeading').textContent='Reset your password';$('authSubtitle').textContent='Enter your account email to request a password reset link.';$('alternate').hidden=true;form.innerHTML='<label for="email">Email address</label><input id="email" name="email" type="email" autocomplete="email" required><button type="submit" class="auth-primary">Send reset link</button><a href="kypy-signin.html">Back to sign in</a>';form.dataset.flow='forgot';$('email').value=previousEmail;status.hidden=true;$('email').focus();}
document.addEventListener('click',e=>{const b=e.target.closest('[data-show]');if(b){const input=$(b.dataset.show);if(input){const reveal=input.type==='password';input.type=reveal?'text':'password';b.textContent=reveal?'Hide':'Show';b.setAttribute('aria-pressed',String(reveal));}}});
$('forgot')?.addEventListener('click',showForgot);
$('magicLink')?.addEventListener('click',()=>{const email=$('email')?.value.trim();if(!email||!$('email').checkValidity()){message('Enter your email address first.','error');$('email')?.focus();return;}action(async()=>{check(await db.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:returnPage.href}}));message('If your account is eligible, a sign-in link will arrive by email.','ok');});});
form.addEventListener('submit',e=>{e.preventDefault();if(initializing)return;action(async()=>{
 const v=Object.fromEntries(new FormData(form));
 if(recoveryReady){if(v.password!==v.confirm)throw Error('Passwords do not match.');if(String(v.password||'').length<12)throw Error('Use at least 12 characters.');check(await db.auth.updateUser({password:v.password}));form.reset();recoveryReady=false;try{sessionStorage.removeItem('kypy.recovery.next')}catch{}await db.auth.signOut({scope:'local'});history.replaceState(null,'',returnPage.href);$('authHeading').textContent='Password updated';$('authSubtitle').textContent='Your new password is ready. Sign in again to continue.';form.hidden=true;$('alternate').hidden=true;$('accountPanel').hidden=true;const link=document.createElement('a');link.href=returnPage.href;link.className='auth-primary';link.textContent='Back to sign in';status.after(link);message('Password updated successfully.','ok');return;}
 if(form.dataset.flow==='forgot'){try{sessionStorage.setItem('kypy.recovery.next',pollReturn?'polls':'workspace')}catch{}check(await db.auth.resetPasswordForEmail(v.email.trim(),{redirectTo:recoveryPage.href}));message('If your account is eligible, a password reset email will arrive shortly.','ok');return;}
 if(form.dataset.flow==='confirm'){const email=v.email.trim();try{check(await db.auth.resend({type:'signup',email,options:{emailRedirectTo:confirmationPage.href}}));}catch(e){if(!['user_not_found','email_not_confirmed','user_already_exists','email_exists','email_address_not_authorized'].includes(e?.code))throw e;}message(genericConfirmation,'ok');return;}
 if(mode==='signup'){if(String(v.password||'').length<12)throw Error('Use at least 12 characters.');if(v.password!==v.confirm)throw Error('Passwords do not match.');const first=v.first_name.trim(),last=v.last_name.trim();if(!first||!last||first.length>60||last.length>60)throw Error('Enter valid first and last names (up to 60 characters each).');if(!form.querySelector('.consent input')?.checked)throw Error('Accept the Privacy Policy and Terms of Service.');const mobile=v.dial_code+v.mobile.replace(/[\s()-]/g,'').replace(/^0+/,'');if(!/^\+[1-9]\d{6,14}$/.test(mobile))throw Error('Enter a valid international mobile number.');if(!v.country)throw Error('Select your country.');const email=v.email.trim();let result;try{result=check(await db.auth.signUp({email,password:v.password,options:{emailRedirectTo:confirmationPage.href,data:{full_name:first+' '+last,first_name:first,last_name:last,country:v.country,mobile_number:mobile}}}));}catch(e){if(!['user_already_exists','email_exists'].includes(e?.code))throw e;form.reset();showConfirmation(email);return;}form.reset();if(result.session){const user=check(await db.auth.getUser()).user;if(!user?.email_confirmed_at||user.is_anonymous){check(await db.auth.signOut({scope:'local'}));showConfirmation(email);return;}account(user);message('Account created. You are signed in.','ok');location.replace(destination);}else showConfirmation(email);return;}
 let result;try{result=check(await db.auth.signInWithPassword({email:v.email.trim(),password:v.password}));}catch(e){if(e?.code==='email_not_confirmed'){showConfirmation(v.email.trim(),true);return;}throw e;}form.reset();account(result.user);message('Signed in successfully.','ok');location.replace(destination);
 });});
$('signOut').addEventListener('click',async()=>{try{check(await db.auth.signOut({scope:'local'}));location.replace(returnPage.href);}catch(e){message(e.message,'error');}});
function failedRecovery(){showForgot();message('This reset link is invalid, expired or already used. Request a new link below and open the newest email in your browser.','error');}
async function verifyRecovery(session){
 if(!session?.access_token||checkingRecovery||recoveryReady)return false;
 checkingRecovery=true;
 try{
  const verified=check(await db.auth.getUser(session.access_token)).user;
  const active=check(await db.auth.getSession()).session;
  if(!verified||active?.user?.id!==verified.id||active.access_token!==session.access_token)throw Error('Invalid recovery session');
  showRecovery();history.replaceState(null,'',returnPage.href);return true;
 }catch{failedRecovery();return false;}finally{checkingRecovery=false;}
}
db.auth.onAuthStateChange((event,session)=>{
 if(event==='PASSWORD_RECOVERY'&&session){recoveryEventSession=session;if(!initializing&&!callbackError)setTimeout(()=>verifyRecovery(session),0);return;}
 if(event==='SIGNED_OUT'&&!busy&&!initializing&&!recovery&&!recoveryReady){location.replace(returnPage.href);}
});
try{
 const session=check(await db.auth.getSession()).session;
 if(callbackError){if(recovery)failedRecovery();else if(confirmation){showConfirmation('',true);history.replaceState(null,'',returnPage.href);}else{message('This email link is invalid, expired or already used. Sign in, resend confirmation, or request password recovery as appropriate.','error');history.replaceState(null,'',returnPage.href);}}
 else if(recoveryEventSession){await verifyRecovery(recoveryEventSession);}
 else if(recovery){
  // Never treat a query parameter or an unrelated saved session as proof of recovery.
  if(callbackToken&&session?.access_token===callbackToken&&callbackType==='recovery'){await verifyRecovery(session);}
  else failedRecovery();
 }else if(confirmation){const u=session?check(await db.auth.getUser()).user:null;if(u?.email_confirmed_at&&!u.is_anonymous){account(u);message('Your email is confirmed. Continue to your workspace.','ok');}else showConfirmation('',true);history.replaceState(null,'',returnPage.href);
 }else if(session){const u=check(await db.auth.getUser()).user;if(u)account(u);}
 else if(params.get('forgot')==='1'){showForgot();}
}catch{if(confirmation)showConfirmation('',true);else if(recovery||callbackError)failedRecovery();else message('Could not verify your account session. You can try signing in again.','error');}
finally{initializing=false;const submit=form.querySelector('button[type=submit]');if(submit)submit.disabled=false;if(recoveryEventSession&&!recoveryReady&&!callbackError)setTimeout(()=>verifyRecovery(recoveryEventSession),0);}

}
