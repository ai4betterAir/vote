const kypynDataStore=new URLSearchParams(location.search).has('demo')?sessionStorage:(window.kypynNativeStorage||localStorage);
'use strict';
(() => {
const get=id=>document.getElementById(id),canvas=get('board'),ctx=canvas.getContext('2d'),key='surma.whiteboard.'+(new URLSearchParams(location.search).has('demo')?'masrur':'personal');
let strokes=[],past=[],future=[],active=null,pointer=null,tool='select',zoom=100,pendingImage=null,drag=null;
const HISTORY_LIMIT=60;let locked=false,imageGeneration=0,selected=null,textEdit=null;const closedShapes=new Set(['rect','ellipse','triangle','cloud']);
const demoMode=new URLSearchParams(location.search).has('demo');
function exampleStrokes(){
 const a=[],teal='#079b89',navy='#15213c',purple='#783dd8';
 const shape=(kind,x,y,w,h,ink=teal,fill)=>a.push({kind,points:[[x,y],[x+w,y+h]],ink,fill,width:3});
 const line=(pts,ink=teal,kind='pen')=>a.push({kind,points:pts,ink,width:3});
 const txt=(x,y,text,size=22,ink=navy)=>a.push({kind:'text',points:[[x,y]],ink,text,size});
 const note=(x,y,w,h,fill,text,ink=navy,size=20)=>{shape('rect',x,y,w,h,fill,fill);txt(x+13,y+10,text,size,ink)};
 shape('ellipse',375,20,140,57,purple,'#f0e8fc');txt(420,35,'Goal',25);
 note(332,90,260,67,'#f0e8fc','Launch a modern, user-friendly\nwebsite for Horizon Studio.',navy,19);
 shape('cloud',590,104,290,205,teal,'#c7f3ee');txt(675,171,'Website\nLaunch',30);
 shape('rect',36,105,170,125,navy,'#fff');line([[36,135],[206,135]],navy);for(let i=0;i<3;i++)shape('ellipse',48+i*15,116,6,6,navy);
 shape('rect',50,145,63,45,navy);line([[53,182],[73,163],[84,174],[94,160],[109,184]],navy);line([[128,149],[190,149]],navy);line([[128,165],[190,165]],navy);line([[128,181],[180,181]],navy);for(let i=0;i<3;i++)shape('rect',50+i*49,202,39,17,navy);txt(57,240,'Homepage (draft)',19,teal);line([[207,188],[280,183],[308,167]],teal,'arrow');
 line([[592,137],[570,117]],teal);line([[878,147],[935,119],[983,114]],teal,'arrow');shape('ellipse',982,80,178,63,teal,'#fff');txt(1007,98,'Key Areas',25);
 for(const [i,label,fill] of [[0,'Design & UX','#d9f4ee'],[1,'Development','#e5f4d6'],[2,'Launch & Promotion','#dceafa']]){line([[1160,111],[1185,65+i*48],[1204,65+i*48]]);note(1204,45+i*48,210,39,fill,label,navy,19);}
 line([[615,263],[548,292],[492,292]],teal,'arrow');shape('ellipse',366,263,125,55,teal,'#fff');txt(400,279,'Ideas',23);line([[427,317],[427,349]]);line([[410,318],[219,338],[135,350]]);line([[445,318],[274,349]]);
 note(36,350,140,86,'#fff3ad','✓ New\nhomepage',navy,19);note(188,350,143,86,'#d7ecf7','✓ Product\ntour',navy,19);note(343,350,145,86,'#e5f4d6','✓ Customer\nstories',navy,19);
 line([[881,256],[951,266],[1040,263]],teal,'arrow');note(1040,235,260,140,'#fce7ed','Next Steps','#ae174b',24);txt(1060,275,'☐ Finalise design\n☐ Review content\n☐ Prepare launch assets',20);
 line([[725,309],[735,341]]);note(690,340,336,100,'#f0eafd','Timeline',purple,23);line([[733,388],[996,388]],teal,'arrow');for(const x of [756,856,956])shape('ellipse',x-9,379,18,18,teal,'#fff');txt(704,405,'Design → Build → Launch',16);
 return a;
}

function samplePlan(title,steps){const out=[{kind:'text',points:[[45,28]],ink:'#15213c',text:title,size:34}];steps.forEach(([heading,body],i)=>{const x=45+i*340,y=105,fill=['#e5f4d6','#f0e8fc','#dceafa','#fff3ad'][i%4];out.push({kind:'rect',points:[[x,y],[x+290,y+240]],ink:'#079b89',fill,width:2},{kind:'text',points:[[x+16,y+18]],ink:'#15213c',text:heading,size:23},{kind:'text',points:[[x+16,y+72]],ink:'#15213c',text:body,size:20});if(i<steps.length-1)out.push({kind:'arrow',points:[[x+294,y+125],[x+335,y+125]],ink:'#079b89',width:3});});return out;}
const images=new Map(),status=t=>{const e=get('status');if(e&&e.textContent!==t)e.textContent=t;};
const collectionKey=key+'.boards.v2';let boards=[],boardId=null;let attachmentDB=null;let attachmentRows=[];let dirty=false;let saveTimer;
let lastRaw=null,legacyRaw=null,loadError='',recoveryRaw=null,externalConflict=false;
const cloud=!!window.kypynNativeStorage;
const gestureBusy=()=>!!(active||drag);
const editable=()=>!locked&&!loadError;
const conflictText='Board collection changed in another tab. Your open copy is protected. Export JSON before reloading.';
function mode(t){if(!editable()||gestureBusy()||textEdit)return;if(t!==tool){selected=null;imageGeneration++;if(t!=='image')pendingImage=null;}if(window.kypynNativeStorage&&t==='image'){status('Images are not enabled in private cloud board pilot.');return;}tool=t;document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===t)));canvas.style.cursor=t==='pan'?'grab':t==='select'?'default':'crosshair';if(t==='image')get('imageFile').click();redraw();}
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>mode(b.dataset.tool));
function imageFor(src){if(images.has(src))return images.get(src);const im=new Image();images.set(src,im);im.onload=()=>{if(!locked)redraw()};im.src=src;return im;}
function paint(s){if(!s?.points?.length)return;const a=s.points[0],b=s.points.at(-1),kind=s.kind||'pen',w=s.width||6;ctx.save();ctx.strokeStyle=ctx.fillStyle=s.ink||'#15233b';ctx.globalAlpha=s.opacity??1;ctx.lineWidth=w;ctx.lineCap='round';ctx.lineJoin='round';
if(kind==='image'){const im=imageFor(s.src);if(im.complete&&im.naturalWidth){const x=Math.min(a[0],b[0]),y=Math.min(a[1],b[1]),ww=Math.abs(b[0]-a[0]),hh=Math.abs(b[1]-a[1]);if(ww&&hh)ctx.drawImage(im,x,y,ww,hh);}}
else if(kind==='text'||kind==='sticky'){if(kind==='sticky'){ctx.fillStyle=s.bg||'#fff18a';ctx.fillRect(a[0],a[1],300,210);ctx.fillStyle=s.ink||'#111827';}ctx.font=(s.size||36)+'px system-ui';ctx.textBaseline='top';const size=s.size||36,step=size*1.35;let lines=String(s.text||'').split('\n');if(kind==='sticky'){const wrapped=[];for(const line of lines){let part='';for(const ch of line){if(part&&ctx.measureText(part+ch).width>270){wrapped.push(part);part=ch;}else part+=ch;}wrapped.push(part);}const limit=Math.max(1,Math.floor(182/step));lines=wrapped.slice(0,limit);if(wrapped.length>limit){let tail=lines.at(-1);while(tail&&ctx.measureText(tail+'…').width>270)tail=tail.slice(0,-1);lines[lines.length-1]=tail+'…';}ctx.beginPath();ctx.rect(a[0]+10,a[1]+10,280,190);ctx.clip();}lines.forEach((v,i)=>ctx.fillText(v,a[0]+(kind==='sticky'?14:0),a[1]+(kind==='sticky'?14:0)+i*step,kind==='sticky'?270:Math.max(1,canvas.width-a[0])));}
else if(['line','arrow','rect','ellipse','triangle','cloud'].includes(kind)){ctx.beginPath();if(kind==='cloud'){const x=a[0],y=a[1],w=b[0]-x,h=b[1]-y;ctx.moveTo(x+w*.23,y+h*.16);ctx.bezierCurveTo(x+w*.35,y-h*.07,x+w*.62,y-h*.07,x+w*.74,y+h*.15);ctx.bezierCurveTo(x+w*1.04,y+h*.06,x+w*1.11,y+h*.42,x+w*.94,y+h*.53);ctx.bezierCurveTo(x+w*1.13,y+h*.86,x+w*.85,y+h*1.07,x+w*.70,y+h*.91);ctx.bezierCurveTo(x+w*.59,y+h*1.10,x+w*.37,y+h*1.04,x+w*.28,y+h*.88);ctx.bezierCurveTo(x-w*.02,y+h*1.01,x-w*.10,y+h*.70,x+w*.08,y+h*.53);ctx.bezierCurveTo(x-w*.09,y+h*.30,x+w*.02,y+h*.13,x+w*.23,y+h*.16);ctx.closePath();}else if(kind==='rect')ctx.rect(a[0],a[1],b[0]-a[0],b[1]-a[1]);else if(kind==='ellipse')ctx.ellipse((a[0]+b[0])/2,(a[1]+b[1])/2,Math.abs(b[0]-a[0])/2,Math.abs(b[1]-a[1])/2,0,0,2*Math.PI);else if(kind==='triangle'){ctx.moveTo((a[0]+b[0])/2,a[1]);ctx.lineTo(b[0],b[1]);ctx.lineTo(a[0],b[1]);ctx.closePath();}else{ctx.moveTo(...a);ctx.lineTo(...b);if(kind==='arrow'){const ang=Math.atan2(b[1]-a[1],b[0]-a[0]),n=Math.max(16,w*3);ctx.moveTo(b[0]-n*Math.cos(ang-.5),b[1]-n*Math.sin(ang-.5));ctx.lineTo(...b);ctx.lineTo(b[0]-n*Math.cos(ang+.5),b[1]-n*Math.sin(ang+.5));}}if(s.fill){ctx.fillStyle=s.fill;ctx.fill();}ctx.stroke();}
else {if(kind==='eraser'){ctx.globalCompositeOperation='destination-out';ctx.strokeStyle=ctx.fillStyle='#000';ctx.globalAlpha=1;}if(kind==='pencil')ctx.lineWidth=Math.max(1,w*.45);if(kind==='marker')ctx.lineWidth=w*2;if(kind==='brush')ctx.lineWidth=w*1.5;if(kind==='highlighter'){ctx.globalAlpha=Math.min(s.opacity??1,.35);ctx.lineWidth=w*3;ctx.lineCap='square';}ctx.beginPath();if(s.points.length===1){ctx.arc(a[0],a[1],ctx.lineWidth/2,0,Math.PI*2);ctx.fill();}else{ctx.moveTo(...a);s.points.slice(1).forEach(p=>ctx.lineTo(...p));ctx.stroke();}}
ctx.restore();}
function redraw(showSelection=true){if(locked)return;ctx.clearRect(0,0,canvas.width,canvas.height);strokes.forEach(paint);if(active)paint(active);ctx.save();ctx.globalAlpha=1;ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#d3e5e2';for(let y=8;y<canvas.height;y+=22)for(let x=8;x<canvas.width;x+=22){ctx.beginPath();ctx.arc(x,y,1,0,Math.PI*2);ctx.fill();}ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore();
 const has=selected&&strokes.includes(selected);if(!has)selected=null;
 if(showSelection&&selected){const b=bounds(selected),m=8;ctx.save();ctx.strokeStyle='#087e83';ctx.lineWidth=2;ctx.setLineDash([7,5]);ctx.strokeRect(b.left-m,b.top-m,Math.max(1,b.right-b.left)+m*2,Math.max(1,b.bottom-b.top)+m*2);ctx.restore();}
 const blocked=!editable()||gestureBusy()||!!textEdit;
 get('undo').disabled=blocked||!past.length;get('redo').disabled=blocked||!future.length;get('clearBoard').disabled=blocked||!strokes.length;
 get('selectionInfo').textContent=selected?'Selected: '+(selected.kind||'pen'):'No object selected';
 for(const id of ['applyStyle','editText','duplicateObject','deleteObject','clearSelection'])get(id).disabled=blocked||!selected||(id==='editText'&&!['text','sticky'].includes(selected.kind))||(id==='applyStyle'&&selected.kind==='image');
}
function validStroke(s){
 if(!s||typeof s!=='object'||!Array.isArray(s.points)||!s.points.length||s.points.length>100000||
 !s.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p.every(v=>Math.abs(v)<=1000000)))return false;
 if(s.kind==='image'&&(
  typeof s.src!=='string'||s.src.length>4000000||!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(s.src)))return false;
 if(s.width!==undefined&&(!Number.isFinite(s.width)||s.width<=0||s.width>1000))return false;
 if(s.size!==undefined&&(!Number.isFinite(s.size)||s.size<1||s.size>1000))return false;
 if(s.opacity!==undefined&&(!Number.isFinite(s.opacity)||s.opacity<0||s.opacity>1))return false;
 return true;
}
function validateCollection(v){
 if(!v||!Array.isArray(v.boards)||!v.boards.length||v.boards.some(b=>!b||typeof b.id!=='string'||!b.id||typeof b.title!=='string'||!Array.isArray(b.strokes)||!b.strokes.every(validStroke)||(b.height!==undefined&&(!Number.isInteger(b.height)||b.height<100||b.height>4096)))||new Set(v.boards.map(b=>b.id)).size!==v.boards.length)
  throw Error('Invalid board collection. Original records were not modified.');
 return v;
}
function fromLegacy(v){
 if(!Array.isArray(v)||!v.every(validStroke))throw Error('Invalid legacy drawing. Original records were not modified.');
 const id=uid();return {boards:[{id,title:'My Whiteboard',strokes:v,updatedAt:new Date().toISOString()}],activeId:id};
}
window.kypynWhiteboardModel=Object.freeze({validateCollection,fromLegacy,canReplace:()=>!dirty&&!gestureBusy()});
function record(action){past.push(action);if(past.length>HISTORY_LIMIT)past.shift();future=[];}
function add(s){if(!editable())return;strokes.push(s);record({kind:'add',stroke:s});redraw();queueBoardSave();}
function bounds(s){
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
 for(const [x,y] of s.points){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
 if(s.kind==='sticky'){right=left+300;bottom=top+210;}
 if(s.kind==='text'){
  const size=s.size||36,lines=String(s.text||'').split('\n');ctx.save();ctx.font=size+'px system-ui';
  for(const line of lines)right=Math.max(right,left+Math.min(Math.max(0,canvas.width-left),ctx.measureText(line).width));ctx.restore();
  bottom=top+Math.max(1,lines.length)*size*1.35;
 }
 return {left,right,top,bottom};
}
function distanceToSegment(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy,t=d?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/d)):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);}
function hitStroke(p){for(let i=strokes.length-1;i>=0;i--){const s=strokes[i];if(s.kind==='eraser')continue;const b=bounds(s),margin=Math.max(15,(s.width||4)*(s.kind==='highlighter'?1.5:1));if(p[0]<b.left-margin||p[0]>b.right+margin||p[1]<b.top-margin||p[1]>b.bottom+margin)continue;
 if(s.kind==='ellipse'){const rx=(b.right-b.left)/2+margin,ry=(b.bottom-b.top)/2+margin;if(((p[0]-(b.left+b.right)/2)/rx)**2+((p[1]-(b.top+b.bottom)/2)/ry)**2<=1)return s;continue;}
 if(closedShapes.has(s.kind)||['text','sticky','image'].includes(s.kind))return s;
 if(s.points.some((a,j)=>distanceToSegment(p,a,s.points[j+1]||a)<=margin))return s;
 }return null;}
function updateStyleLabels(){get('widthValue').textContent=get('width').value+' px';get('opacityValue').textContent=get('opacity').value+'%';document.querySelectorAll('[data-ink]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ink===get('ink').value)));}
function selectObject(s){selected=s;if(s){if(/^#[0-9a-f]{6}$/i.test(s.ink||''))get('ink').value=s.ink;get('width').value=s.width||6;get('opacity').value=Math.round((s.opacity??1)*100);get('fontSize').value=s.size||26;if(/^#[0-9a-f]{6}$/i.test(s.bg||''))get('stickyInk').value=s.bg;get('shapeFill').checked=!!s.fill;if(/^#[0-9a-f]{6}$/i.test(s.fill||''))get('fillInk').value=s.fill;updateStyleLabels();}redraw();}
function styleFor(kind){const v={kind,ink:get('ink').value,width:Number(get('width').value),opacity:Number(get('opacity').value)/100};if(closedShapes.has(kind)&&get('shapeFill').checked)v.fill=get('fillInk').value;if(['text','sticky'].includes(kind)){v.size=Math.min(96,Math.max(10,Number(get('fontSize').value)||26));if(kind==='sticky')v.bg=get('stickyInk').value;}return v;}
function changeObject(s,patch){const before={...s},after={...s,...patch};if(JSON.stringify(before)===JSON.stringify(after))return;Object.assign(s,after);record({kind:'change',stroke:s,before,after});redraw();queueBoardSave();}
function beginText(style,target=null){if(!editable()||gestureBusy()||textEdit)return;textEdit={style,target,boardId};get('wbTextHeading').textContent=target?'Edit '+target.kind:style.kind==='sticky'?'New sticky note':'New text';get('wbTextValue').value=target?.text||'';get('wbTextDialog').showModal();get('wbTextValue').focus();redraw();}
get('wbTextDialog').addEventListener('close',()=>{textEdit=null;redraw()});
get('wbTextCancel').onclick=()=>get('wbTextDialog').close();
get('wbTextForm').onsubmit=e=>{e.preventDefault();const edit=textEdit,t=get('wbTextValue').value.trim();if(!edit||!t||!editable()||edit.boardId!==boardId)return;if(edit.target&&strokes.includes(edit.target))changeObject(edit.target,{text:t});else if(!edit.target)add({...edit.style,text:t});get('wbTextDialog').close();};
get('applyStyle').onclick=()=>{if(!selected||!editable()||gestureBusy()||textEdit||selected.kind==='image')return;const patch=styleFor(selected.kind);if(closedShapes.has(selected.kind)&&!get('shapeFill').checked)patch.fill=null;changeObject(selected,patch);};
get('editText').onclick=()=>{if(selected&&['text','sticky'].includes(selected.kind))beginText(null,selected);};
get('duplicateObject').onclick=()=>{if(!selected||!editable()||gestureBusy()||textEdit)return;const b=bounds(selected),dx=b.right+24<=canvas.width?24:-24,dy=b.bottom+24<=canvas.height?24:-24;const copy={...selected,points:selected.points.map(([x,y])=>[x+dx,y+dy])};add(copy);selectObject(copy);};
function deleteSelected(){if(!selected||!editable()||gestureBusy()||textEdit)return;const i=strokes.indexOf(selected);if(i<0)return;record({kind:'remove',stroke:selected,index:i});strokes.splice(i,1);selected=null;redraw();queueBoardSave();}
get('deleteObject').onclick=deleteSelected;get('clearSelection').onclick=()=>selectObject(null);
canvas.ondblclick=e=>{if(tool==='select'&&editable()&&!gestureBusy()){const hit=hitStroke(point(e));if(hit&&['text','sticky'].includes(hit.kind)){selectObject(hit);beginText(null,hit);}}};

function point(e){const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(canvas.width,Math.round((e.clientX-r.left)*canvas.width/r.width))),Math.max(0,Math.min(canvas.height,Math.round((e.clientY-r.top)*canvas.height/r.height)))];}
canvas.onpointerdown=e=>{if(!editable()||active||drag||textEdit||e.button!==0||e.isPrimary===false)return;const p=point(e);if(tool==='pan'){const box=canvas.parentElement;drag={kind:'pan',id:e.pointerId,x:e.clientX,y:e.clientY,left:box.scrollLeft,top:box.scrollTop};canvas.setPointerCapture(e.pointerId);return;}if(tool==='select'){const hit=hitStroke(p);selectObject(hit);if(hit){drag={kind:'move',id:e.pointerId,p,stroke:hit,original:hit.points.map(x=>[...x])};canvas.setPointerCapture(e.pointerId);}return;}const style={...styleFor(tool),points:[p]};if(tool==='text'||tool==='sticky'){beginText(style);return;}if(tool==='image'&&!pendingImage){get('imageFile').click();return;}if(tool==='image')style.src=pendingImage;if(tool==='eraser')style.width*=3;active=style;pointer=e.pointerId;canvas.setPointerCapture(pointer);redraw();};
canvas.onpointermove=e=>{if(drag&&drag.id===e.pointerId){if(drag.kind==='pan'){canvas.parentElement.scrollLeft=drag.left+drag.x-e.clientX;canvas.parentElement.scrollTop=drag.top+drag.y-e.clientY;}else{const p=point(e);drag.stroke.points=drag.original.map(a=>[a[0]+p[0]-drag.p[0],a[1]+p[1]-drag.p[1]]);redraw();}return;}if(!active||pointer!==e.pointerId)return;const p=point(e);if(['line','arrow','rect','ellipse','triangle','cloud','image'].includes(active.kind)){const a=active.points[0];let b=p;if(e.shiftKey&&['line','arrow'].includes(active.kind)){const dx=p[0]-a[0],dy=p[1]-a[1],angle=Math.round(Math.atan2(dy,dx)/(Math.PI/4))*Math.PI/4,r=Math.hypot(dx,dy);b=[a[0]+Math.cos(angle)*r,a[1]+Math.sin(angle)*r];}else if(e.shiftKey&&['rect','ellipse','triangle'].includes(active.kind)){const dx=p[0]-a[0],dy=p[1]-a[1],d=Math.max(Math.abs(dx),Math.abs(dy));b=[a[0]+Math.sign(dx||1)*d,a[1]+Math.sign(dy||1)*d];}active.points=[a,b];}else if(active.points.length<100000){const last=active.points.at(-1);if(last[0]!==p[0]||last[1]!==p[1])active.points.push(p);}redraw();};
function end(e,cancel=false){if(drag&&drag.id===e.pointerId){if(!cancel)canvas.onpointermove(e);const d=drag;drag=null;if(d.kind==='move'){if(cancel)d.stroke.points=d.original;else if(d.stroke.points.some((p,i)=>p[0]!==d.original[i][0]||p[1]!==d.original[i][1])){record({kind:'move',stroke:d.stroke,before:d.original,after:d.stroke.points.map(p=>[...p])});queueBoardSave();}redraw();}if(dirty&&!saveTimer&&!cloud)queueBoardSave();return;}if(!active||pointer!==e.pointerId)return;if(!cancel)canvas.onpointermove(e);const s=active;active=null;pointer=null;if(!cancel&&s.kind==='image'){const a=s.points[0],b=s.points.at(-1);if(Math.abs(a[0]-b[0])<4&&Math.abs(a[1]-b[1])<4){const im=imageFor(s.src);let w=Math.min(480,canvas.width-a[0]),h=w*(im.naturalHeight/im.naturalWidth||.65);if(h>canvas.height-a[1]){h=canvas.height-a[1];w=h*(im.naturalWidth/im.naturalHeight||1);}s.points=[a,[a[0]+w,a[1]+h]];}pendingImage=null;mode('pen');}if(!cancel&&(!closedShapes.has(s.kind)&&!['line','arrow'].includes(s.kind)||s.points.length>1&&Math.hypot(s.points[1][0]-s.points[0][0],s.points[1][1]-s.points[0][1])>=3&&(!closedShapes.has(s.kind)||Math.min(Math.abs(s.points[1][0]-s.points[0][0]),Math.abs(s.points[1][1]-s.points[0][1]))>=2)))add(s);else{redraw();if(dirty&&!saveTimer&&!cloud)queueBoardSave();}}
canvas.onpointerup=e=>end(e);canvas.onpointercancel=e=>end(e,true);canvas.onlostpointercapture=e=>end(e,true);
get('imageFile').onchange=async e=>{if(window.kypynNativeStorage||!editable()){e.target.value='';return;}const f=e.target.files[0];if(!f)return;const targetBoard=boardId,g=++imageGeneration;try{if(f.size>15*1024*1024)throw Error('Choose an image under 15 MB.');const bitmap=await createImageBitmap(f),c=document.createElement('canvas'),scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();if(locked||boardId!==targetBoard||imageGeneration!==g||tool!=='image')return;pendingImage=c.toDataURL('image/webp',.8);imageFor(pendingImage);status('Image ready. Drag on the canvas to place it.');}catch(err){if(!locked&&boardId===targetBoard&&imageGeneration===g){status(err.message||'Could not read image.');mode('pen');}}finally{e.target.value='';}};
function applyHistory(action,redo){
 if(action.kind==='add'){if(redo)strokes.push(action.stroke);else {const i=strokes.indexOf(action.stroke);if(i>=0)strokes.splice(i,1);}}
 else if(action.kind==='move')action.stroke.points=(redo?action.after:action.before).map(p=>[...p]);
 else if(action.kind==='clear')strokes=redo?[]:action.before.slice();
 else if(action.kind==='remove'){if(redo){const i=strokes.indexOf(action.stroke);if(i>=0)strokes.splice(i,1);}else strokes.splice(action.index,0,action.stroke);}
 else if(action.kind==='change'){const v=redo?action.after:action.before;for(const k of Object.keys(action.stroke))if(!(k in v))delete action.stroke[k];Object.assign(action.stroke,v);}
 selected=null;
}
get('undo').onclick=()=>{if(editable()&&!gestureBusy()&&past.length){const a=past.pop();applyHistory(a,false);future.push(a);redraw();queueBoardSave();}};
get('redo').onclick=()=>{if(editable()&&!gestureBusy()&&future.length){const a=future.pop();applyHistory(a,true);past.push(a);redraw();queueBoardSave();}};
get('clearBoard').onclick=()=>{if(editable()&&!gestureBusy()&&strokes.length&&confirm('Clear this drawing? You can Undo during this editing session.')){record({kind:'clear',before:strokes.slice()});strokes=[];redraw();queueBoardSave();}};
get('save').onclick=()=>saveBoard();
function download(type,ext){if(locked)return;if(gestureBusy()){status('Finish the current gesture before exporting.');return;}redraw(false);canvas.toBlob(blob=>{if(!blob){status('Export failed.');return;}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(currentBoard()?.title||'WeavlyBoard').replace(/[\\/:*?"<>|]/g,'_')+'.'+(blob.type==='image/webp'?'webp':'png');a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);},type,.94);redraw();}
get('download').onclick=()=>download('image/png','png');get('downloadWebp').onclick=()=>download('image/webp','webp');
function zoomBy(n){zoom=Math.min(250,Math.max(50,zoom+n));canvas.style.width=zoom+'%';get('zoomValue').textContent=zoom+'%';get('zoomSelect').value=String(zoom);}
get('zoomSelect').onchange=e=>zoomBy(Number(e.target.value)-zoom);
get('zoomIn').onclick=()=>zoomBy(25);get('zoomOut').onclick=()=>zoomBy(-25);
get('width').oninput=get('opacity').oninput=get('ink').oninput=updateStyleLabels;
document.querySelectorAll('[data-ink]').forEach(b=>b.onclick=()=>{get('ink').value=b.dataset.ink;if(tool==='eraser')mode('pen');updateStyleLabels();});updateStyleLabels();

function currentBoard(){return boards.find(b=>b.id===boardId)}
function uid(){return crypto.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2)}
try{
 lastRaw=kypynDataStore.getItem(collectionKey);
 if(lastRaw!==null){recoveryRaw=lastRaw;const v=validateCollection(JSON.parse(lastRaw));boards=v.boards;boardId=v.activeId;}
 else {legacyRaw=kypynDataStore.getItem(key);recoveryRaw=legacyRaw;if(legacyRaw!==null){const v=fromLegacy(JSON.parse(legacyRaw));boards=v.boards;boardId=v.activeId;strokes=boards[0].strokes;}}
 recoveryRaw=null;
}catch{loadError='Saved board data could not be read safely. Nothing was overwritten. Export the original data and reload after checking it.';boards=[];strokes=[];}
if(!loadError&&demoMode&&(!boards.length||(boards.length===1&&boards[0].title==='My Whiteboard'&&!boards[0].strokes.length))&&!strokes.length){boards=['Website Launch','Community Day','Member Onboarding'].map((title,i)=>({id:'kypy-demo-'+i,title,strokes:i===0?exampleStrokes():i===1?samplePlan(title,[['Plan venue','Priya · checklist\nConfirm access'],['Volunteers','Jordan · roster\nBrief team'],['Event day','Welcome desk\nActivities'],['Review','Collect feedback\nRecord outcomes']]):samplePlan(title,[['Discover','Alex · welcome needs'],['Design','Sam · quick start'],['Test','Review with team'],['Launch','Publish guide']]),height:470,updatedAt:new Date().toISOString()}));boardId=boards[0].id;}if(!boards.length){boards=[{id:uid(),title:'My Whiteboard',strokes,updatedAt:new Date().toISOString()}];boardId=boards[0].id}
if(!currentBoard())boardId=boards[0].id;strokes=currentBoard().strokes;canvas.height=currentBoard().height||900;
function workingCopy(){const b=currentBoard();if(b)b.strokes=strokes;return {boards,activeId:boardId};}
function saveBoard(){
 clearTimeout(saveTimer);saveTimer=null;
 if(!editable()){if(loadError)status(loadError);return false;}
 if(gestureBusy()){status('Finish the current gesture before saving.');return false;}
 try{
  if(!cloud&&(externalConflict||kypynDataStore.getItem(collectionKey)!==lastRaw||(lastRaw===null&&kypynDataStore.getItem(key)!==legacyRaw))){externalConflict=true;status(conflictText);return false;}
  const copy=workingCopy();const raw=JSON.stringify(copy);
  if(raw!==lastRaw)kypynDataStore.setItem(collectionKey,raw);
  lastRaw=raw;dirty=false;status(cloud?'Working copy · check cloud status':demoMode?'Demo board saved in this tab.':'Board saved on this device.');return true;
 }catch{dirty=true;status('Board save could not be confirmed. Export JSON before leaving or retry.');return false;}
}
function queueBoardSave(){
 if(!editable())return;
 dirty=true;const b=currentBoard();if(b){b.strokes=strokes;b.updatedAt=new Date().toISOString();}
 clearTimeout(saveTimer);saveTimer=null;
 if(externalConflict){status(conflictText);return;}
 status('Saving…');if(cloud)saveBoard();else saveTimer=setTimeout(saveBoard,350);
}
function exportJSON(){
 if(locked||gestureBusy())return;
 const raw=loadError?recoveryRaw:JSON.stringify(workingCopy(),null,2);
 if(typeof raw!=='string'){status('No readable recovery data is available.');return;}
 const a=document.createElement('a'),u=URL.createObjectURL(new Blob([raw],{type:loadError?'text/plain':'application/json'}));
 a.href=u;a.download=loadError?'weavlyboard-original-recovery.txt':'weavlyboard-working-copy.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);
}
get('exportBoardJSON').onclick=exportJSON;
get('reloadBoard').onclick=()=>{if(gestureBusy())return;if(dirty&&!confirm('Discard this open working copy and reload the saved collection? Export JSON first if needed.'))return;dirty=false;clearTimeout(saveTimer);location.reload();};
if(!cloud&&!demoMode)window.addEventListener('storage',e=>{if(e.key===null||e.key===collectionKey||(e.key===key&&lastRaw===null)){try{if(kypynDataStore.getItem(collectionKey)!==lastRaw||(lastRaw===null&&kypynDataStore.getItem(key)!==legacyRaw)){externalConflict=true;clearTimeout(saveTimer);saveTimer=null;status(conflictText);}}catch{status('Storage unavailable. Export the working copy.');}}});
function renderBoards(){const list=get('boardList'),q=get('boardSearch').value.toLowerCase();list.replaceChildren();if(!boards.some(b=>b.title.toLowerCase().includes(q))){const p=document.createElement('p');p.textContent='No boards match your search. Clear the search or create a new board.';list.append(p);}for(const b of boards.filter(b=>b.title.toLowerCase().includes(q))){const row=document.createElement('div');row.className='wb-list-row';const open=document.createElement('button');open.type='button';open.innerHTML="<svg viewBox=\"0 0 24 24\" width=\"23\" height=\"23\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"3\" width=\"18\" height=\"13\" rx=\"1\"/><path d=\"M12 16v3m-5 3 5-3 5 3\"/></svg>";const label=document.createElement('span');label.textContent=b.title;open.append(label);open.setAttribute('aria-pressed',String(b.id===boardId));open.onclick=()=>switchBoard(b.id);const more=document.createElement('button');more.type='button';more.textContent='⋯';more.setAttribute('aria-label','Rename board '+b.title);more.onclick=()=>{const name=prompt('Rename board',b.title)?.trim();if(name&&editable()&&!gestureBusy()){b.title=name.slice(0,120);dirty=true;if(b.id===boardId)get('boardTitle').value=b.title;saveBoard();renderBoards()}};row.append(open);list.append(row)}}
function switchBoard(id){if(!editable()||gestureBusy()||id===boardId||!boards.some(b=>b.id===id))return;if(dirty&&!saveBoard())return;boardId=id;strokes=currentBoard().strokes;canvas.height=currentBoard().height||900;past=[];future=[];selected=null;pendingImage=null;imageGeneration++;mode('select');get('boardTitle').value=currentBoard().title;renderBoards();redraw();dirty=true;saveBoard();renderAttachments()}
get('newBoard').onclick=()=>{if(!editable()||gestureBusy()||externalConflict||dirty&&!saveBoard())return;const title=prompt('Board name','Untitled board')?.trim();if(!title)return;const b={id:uid(),title:title.slice(0,120),strokes:[],updatedAt:new Date().toISOString()};boards.push(b);switchBoard(b.id)};
get('boardSearch').oninput=renderBoards;get('boardTitle').onchange=e=>{if(!editable()||gestureBusy()){e.target.value=currentBoard().title;return;}currentBoard().title=e.target.value.trim()||'Untitled board';e.target.value=currentBoard().title;renderBoards();queueBoardSave()};
get('attachImage').onclick=()=>mode('image');get('attachFile').onclick=()=>{if(!editable())return;if(window.kypynNativeStorage){status('Use private cloud files for attachments.');return;}if(demoMode){status('Demo only — use the illustrative attachments. No files are uploaded.');return;}get('wbAttachmentInput').click();};
if(editable()&&!demoMode&&!window.kypynNativeStorage){try{const request=indexedDB.open(collectionKey+'.attachments',1);request.onupgradeneeded=()=>request.result.createObjectStore('files',{keyPath:'id'});request.onsuccess=()=>{attachmentDB=request.result;renderAttachments()};request.onerror=()=>status('Attachment storage unavailable.');}catch{status('Attachment storage unavailable.');}}
function renderAttachments(){const id=boardId,list=get('attachmentList');list.replaceChildren();if(demoMode&&id==='kypy-demo-0'){for(const [name,kind] of [['Homepage.png','image'],['Website_Plan.pdf','pdf'],['Content_Draft.docx','document']]){const row=document.createElement('div');row.className='demo-file file-'+kind;row.innerHTML=({"image":"<svg viewBox=\"0 0 24 24\" width=\"23\" height=\"23\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"3\"/><circle cx=\"8\" cy=\"8\" r=\"1.5\"/><path d=\"m3 17 6-6 4 4 3-3 5 5\"/></svg>","pdf":"<svg viewBox=\"0 0 24 24\" width=\"23\" height=\"23\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M5 3h9l5 5v13H5zM14 3v5h5M8 12h8M8 16h8\"/></svg>","document":"<svg viewBox=\"0 0 24 24\" width=\"23\" height=\"23\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M5 3h9l5 5v13H5zM14 3v5h5M8 12h8M8 16h8\"/></svg>"})[kind];const label=document.createElement('span');label.textContent=name;row.append(label);row.title='Illustrative demo attachment';list.append(row);}get('attachmentCount').textContent='(3 example files)';return;}if(!attachmentDB){get('attachmentCount').textContent='(0)';return}const req=attachmentDB.transaction('files').objectStore('files').getAll();req.onsuccess=()=>{if(id!==boardId)return;attachmentRows=req.result.filter(a=>a.boardId===id);get('attachmentCount').textContent='('+attachmentRows.length+')';list.replaceChildren();if(!attachmentRows.length){list.textContent='No attachments yet.';return}for(const a of attachmentRows){const card=document.createElement('article');card.className='wb-attachment';const icon=document.createElement('span');icon.textContent=a.file.type.startsWith('image/')?'▧':'▤';const title=document.createElement('strong');title.textContent=a.file.name;const size=document.createElement('small');size.textContent=(a.file.size/1024).toFixed(1)+' KB';const down=document.createElement('button');down.type='button';down.textContent='Download';down.onclick=()=>{const u=URL.createObjectURL(a.file),l=document.createElement('a');l.href=u;l.download=a.file.name;l.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';remove.onclick=()=>{if(confirm('Remove this attachment?')){const tx=attachmentDB.transaction('files','readwrite');tx.objectStore('files').delete(a.id);tx.oncomplete=renderAttachments;tx.onerror=()=>status('Could not remove attachment.')}};card.append(icon,title,size,down,remove);list.append(card)}}}
get('wbAttachmentInput').onchange=e=>{const files=[...e.target.files];e.target.value='';if(!editable())return;if(!attachmentDB)return status('Attachment storage is not ready.');if(files.some(f=>f.size>25*1024*1024))return status('Choose files under 25 MB each.');const tx=attachmentDB.transaction('files','readwrite');for(const file of files)tx.objectStore('files').add({id:uid(),boardId,file});tx.oncomplete=()=>{renderAttachments();status('Attachments saved locally.')};tx.onerror=()=>status('Unable to save attachments.');tx.onabort=()=>status('Attachment save cancelled.')};
get('wbShare').onclick=()=>{if(demoMode){get('demoShareDialog').showModal();return;}const b=document.querySelector('.kypy-share-trigger');if(b)b.click();else status('Sharing unavailable in this session.')};get('wbFull').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.querySelector('.wb-main').requestFullscreen()}catch{status('Full screen is unavailable.')}};
function cancelGesture(){if(drag?.kind==='move')drag.stroke.points=drag.original;drag=null;active=null;pointer=null;}
window.addEventListener('pagehide',()=>{cancelGesture();if(dirty&&!cloud)saveBoard()});
window.addEventListener('beforeunload',e=>{cancelGesture();if(dirty&&!cloud&&!saveBoard()){e.preventDefault();e.returnValue=''}});
window.addEventListener('kypyn-whiteboard-lock',()=>{locked=true;imageGeneration++;clearTimeout(saveTimer);cancelGesture();selected=null;textEdit=null;if(get('wbTextDialog').open)get('wbTextDialog').close();boards=[];strokes=[];past=[];future=[];pendingImage=null;images.clear();});
get('boardTitle').value=currentBoard().title;renderBoards();
if(loadError){status(loadError);get('boardTitle').disabled=true;get('newBoard').disabled=true;get('save').disabled=true;}
else if(!cloud&&lastRaw===null)saveBoard();
else status(cloud?'Private cloud working copy. Check the sync status.':demoMode?'Demo board · this tab only.':'Board loaded from this device.');
mode('select');

if(demoMode){get('demoAvatars').hidden=false;get('demoLink').textContent='Exit demo';get('demoLink').href=location.pathname;const map={'personal':'pins','whiteboard':'board','my-to-do':'tasks','workspace':'docs','archive':'files','team-management':'projects','event-management':'events','voting':'polls','meetings':'meet','chatmates':'chat'};document.querySelectorAll('.wb-nav nav a,.wb-logo').forEach(a=>{const u=new URL(a.href),p=u.pathname.match(/\/components\/([^/]+)/)?.[1];if(p==='whiteboard')a.href='?demo=1';else if(p)a.href='../../demo.html#'+(a.textContent.trim()==='Reports'?'reports':map[p]||'home');else a.href='../../demo.html#home';});document.querySelectorAll('.end-menu a[data-account-signin],.end-menu a[data-account-signup],.end-menu a[href="../../settings.html"],#storageMenu,#attachmentMenu').forEach(a=>a.hidden=true);}
get('attachmentMenu').onclick=()=>{if(!editable())return;if(demoMode){status('Demo only — attachments are illustrative.');return;}get('wbAttachmentInput').click();};
get('storageMenu').onclick=()=>{const b=document.querySelector('.kypy-storage-trigger');if(b)b.click();else status('Storage unavailable.');};
document.addEventListener('keydown',e=>{if(!document.getElementById('board')||textEdit||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)||document.activeElement.isContentEditable)return;if(e.key==='Escape'){selectObject(null);return;}if(e.key==='Delete'&&selected){e.preventDefault();deleteSelected();return;}if((e.ctrlKey||e.metaKey)){if(e.key.toLowerCase()==='z'){e.preventDefault();get(e.shiftKey?'redo':'undo').click();}if(e.key.toLowerCase()==='s'){e.preventDefault();saveBoard();}}});
document.querySelectorAll('.wb-nav details').forEach(d=>d.addEventListener('toggle',()=>{if(d.open)document.querySelectorAll('.wb-nav details[open]').forEach(o=>{if(o!==d)o.open=false})}));
if(demoMode)renderAttachments();
redraw();
if(window.kypynNativeStorage&&!loadError)window.kypynNativeBoardReady=true;
})();