import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const base='http://127.0.0.1:8080/';
const browser=await chromium.launch();
const context=await browser.newContext();
const page=await context.newPage();
await context.route('https://**/*',r=>r.abort());
await context.route('**/assets/vendor/supabase.mjs',r=>r.fulfill({contentType:'application/javascript',body:`
export function createClient(){
 const confirmed=location.hash.includes('type=signup')&&!location.hash.includes('error');
 const user={id:'synthetic-user',email:'test@example.invalid',email_confirmed_at:'2026-12-12T00:00:00Z',is_anonymous:false,user_metadata:{full_name:'Test User'}};
 window.authCalls=[];
 return {auth:{
 getSession:async()=>({data:{session:confirmed?{user,access_token:'mock'}:null},error:null}),
 getUser:async()=>({data:{user:confirmed?user:null},error:null}),
 onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
 signUp:async payload=>{window.authCalls.push({method:'signUp',payload});return {data:{user:{id:'synthetic-unconfirmed'},session:null},error:null}},
 resend:async payload=>{window.authCalls.push({method:'resend',payload});return {data:{},error:null}},
 signInWithPassword:async()=>({data:{},error:{code:'email_not_confirmed',message:'Email not confirmed'}})
 }};
}
`}));
try{
 await page.goto(base+'kypy-signup.html');
 const submit=page.getByRole('button',{name:'Create Account',exact:true});
 await page.waitForFunction(()=>!document.querySelector('#authForm button[type=submit]').disabled);
 await page.locator('[name=first_name]').fill('Test');
 await page.locator('[name=last_name]').fill('User');
 await page.locator('#email').fill('test@example.invalid');
 await page.locator('#country').selectOption('AU');
 await page.locator('[name=mobile]').fill('0491000111');
 await page.locator('#password').fill('Synthetic-test-2026');
 await page.locator('#confirm').fill('Different-test-2026');
 await page.locator('.consent input').check();
 await submit.click();
 await page.getByText('Passwords do not match.',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>authCalls.length),0);
 await page.locator('#confirm').fill('Synthetic-test-2026');
 await submit.click();
 await page.getByRole('heading',{name:'Check your inbox'}).waitFor();
 const call=await page.evaluate(()=>authCalls[0]);
 assert.equal(call.method,'signUp');
 assert.equal(call.payload.options.emailRedirectTo,base+'kypy-signin.html');
 assert.equal(call.payload.options.data.mobile_number,'+61491000111');
 assert.equal(call.payload.options.data.full_name,'Test User');
 assert.ok(!('role' in call.payload.options.data));
 await page.getByRole('button',{name:'Resend confirmation email',exact:true}).click();
 await page.getByText('If confirmation is still required, a new email will be sent.',{exact:false}).waitFor();
 assert.equal(await page.evaluate(()=>authCalls[1].method),'resend');
 await page.goto(base+'kypy-signin.html#type=signup&access_token=synthetic');
 await page.getByText('Your email is confirmed. Continue to your workspace.',{exact:true}).waitFor();
 assert.equal(await page.locator('#accountEmail').innerText(),'test@example.invalid');
 assert.ok(!page.url().includes('access_token'));
 await page.goto(base+'kypy-signin.html');
 await page.waitForFunction(()=>!document.querySelector('#authForm button[type=submit]').disabled);
 await page.locator('#email').fill('test@example.invalid');
 await page.locator('#password').fill('Synthetic-test-2026');
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await page.getByRole('heading',{name:'Confirm your email'}).waitFor();
 await page.goto(base+'kypy-signin.html#type=signup&error_code=otp_expired');
 await page.getByRole('heading',{name:'Confirm your email'}).waitFor();
 console.log('PASS mocked registration, password mismatch, phone normalisation, resend, verified confirmation and expired confirmation handling');
}finally{await context.close();await browser.close();}
