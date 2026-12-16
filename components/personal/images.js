/* Pinboard raster attachments. A note contains one small local JPEG or an opaque private file name. */
(() => {
  'use strict';
  const INPUT_MAX=5*1024*1024, OUTPUT_MAX=256*1024, MAX_SIDE=1024;
  const cloudName=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}--pinboard-image\.jpg$/;
  const localPrefix='data:image/jpeg;base64,';
  const controllers=new Set();
  const cloud=()=>window.kypynPinboardCloudImages;
  const validRef=(ref)=>{
    if(!ref||typeof ref!=='object')return null;
    if(cloud())return ref.kind==='cloud'&&typeof ref.name==='string'&&cloudName.test(ref.name)?{kind:'cloud',name:ref.name}:null;
    return ref.kind==='local'&&typeof ref.data==='string'&&ref.data.startsWith(localPrefix+'/9j/')&&
      ref.data.length<=localPrefix.length+Math.ceil(OUTPUT_MAX/3)*4&&
      /^[A-Za-z0-9+/]+={0,2}$/.test(ref.data.slice(localPrefix.length))?{kind:'local',data:ref.data}:null;
  };
  const same=(a,b)=>a===b||(!a&&!b)||!!(a&&b&&a.kind===b.kind&&(a.kind==='local'?a.data===b.data:a.name===b.name));
  function signature(bytes,type){
    if(type==='image/jpeg')return bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
    if(type==='image/png')return [137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n);
    if(type==='image/webp')return String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
    return false;
  }
  async function checked(blob,type,max){
    if(!(blob instanceof Blob)||blob.size<12||blob.size>max)throw Error('Image size is outside the supported limit.');
    if(!signature(new Uint8Array(await blob.slice(0,12).arrayBuffer()),type))throw Error('Select a valid JPEG, PNG or WebP image.');
    return blob;
  }
  async function decode(file){
    const url=URL.createObjectURL(file);
    const img=new Image();
    try{
      const loaded=new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('Could not read this image.'));});
      img.src=url;await loaded;
      if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>24000000)throw Error('Image dimensions are too large (maximum 24 megapixels).');
      const ratio=Math.min(1,MAX_SIDE/Math.max(img.naturalWidth,img.naturalHeight));
      const canvas=document.createElement('canvas');
      const ctx=canvas.getContext('2d');
      for(const [scale,quality] of [[1,.78],[.8,.68],[.6,.6],[.4,.5]]){
        canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio*scale));
        canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio*scale));
        ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(img,0,0,canvas.width,canvas.height);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
        if(blob&&blob.type==='image/jpeg'&&blob.size<=OUTPUT_MAX)return await checked(blob,'image/jpeg',OUTPUT_MAX);
      }
      throw Error('Image cannot be compressed to the attachment limit.');
    }finally{URL.revokeObjectURL(url);img.src='';}
  }
  function dataUrl(blob){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Could not read compressed image.'));
      reader.readAsDataURL(blob);
    });
  }
  function make(paper,anchor){
    const box=document.createElement('section');box.className='pin-image-box';box.setAttribute('aria-label','Note image attachment');
    const actions=document.createElement('div');actions.className='pin-image-actions';
    const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp';input.hidden=true;input.setAttribute('aria-label','Choose note image');
    const attach=document.createElement('button');attach.type='button';attach.textContent='Add image';
    const remove=document.createElement('button');remove.type='button';remove.textContent='Remove image';remove.hidden=true;
    const show=document.createElement('button');show.type='button';show.textContent='Show image';show.hidden=true;
    const preview=document.createElement('img');preview.className='pin-image-preview';preview.alt='Attached note image';preview.hidden=true;preview.loading='lazy';
    const status=document.createElement('span');status.className='pin-image-status';status.setAttribute('role','status');
    actions.append(attach,remove,show,input);box.append(preview,actions,status);anchor.after(box);
    let current=null,objectUrl=null,epoch=0,disposed=false,loading=false;
    const active=g=>!disposed&&g===epoch&&paper.card.isConnected;
    function clearPreview(){if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}preview.removeAttribute('src');preview.hidden=true;}
    function render(){
      if(disposed)return;
      attach.disabled=!!paper.imageBusy||!!paper.deleted;attach.hidden=!!paper.deleted;
      remove.disabled=!!paper.imageBusy||!!paper.deleted;
      attach.textContent=paper.image?'Replace image':'Add image';
      remove.hidden=!!paper.deleted||!paper.image;
      if(same(current,paper.image))return;
      current=paper.image;epoch++;loading=false;show.disabled=false;clearPreview();status.textContent='';
      show.hidden=current?.kind!=='cloud';
      if(current?.kind==='local'){preview.src=current.data;preview.hidden=false;}
      else if(current?.kind==='cloud')status.textContent='Private image attached.';
    }
    async function showCloud(){
      if(loading||disposed||current?.kind!=='cloud'||!cloud())return;
      const g=epoch,ref=current;loading=true;show.disabled=true;status.textContent='Loading private image…';
      try{
        const blob=await cloud().download(ref.name);
        await checked(blob,'image/jpeg',OUTPUT_MAX);
        if(!active(g))return;
        clearPreview();objectUrl=URL.createObjectURL(new Blob([blob],{type:'image/jpeg'}));
        preview.src=objectUrl;preview.hidden=false;show.hidden=true;status.textContent='';
      }catch{if(active(g)){status.textContent='Image unavailable. Check Private Files or try again.';show.hidden=false;}}
      finally{if(active(g)){loading=false;show.disabled=false;}}
    }
    attach.onclick=()=>input.click();
    input.onchange=async()=>{
      const file=input.files?.[0];input.value='';
      if(!file||paper.imageBusy||paper.deleted||disposed)return;
      if(cloud()&&!confirm('Upload a compressed copy to your private cloud files? The image will attach when the note is saved.'))return;
      const g=++epoch;
      loading=false;show.disabled=false;
      paper.imageBusy=true;paper.refresh();status.textContent='Preparing image…';
      try{
        await checked(file,file.type,INPUT_MAX);
        const blob=await decode(file);
        if(!active(g))return;
        let ref;
        if(cloud()){
          status.textContent='Uploading private image…';
          ref={kind:'cloud',name:await cloud().upload(blob)};
        }else ref={kind:'local',data:await dataUrl(blob)};
        if(!active(g))return;
        const next=validRef(ref);if(!next)throw Error('Invalid attachment reference.');
        paper.image=next;paper.imageBusy=false;paper.refresh();
        if(next.kind==='cloud'){
          objectUrl=URL.createObjectURL(blob);preview.src=objectUrl;preview.hidden=false;show.hidden=true;
        }
        status.textContent=cloud()?'Private copy uploaded. Attach when note is saved.':'Image prepared. Keep when note is saved.';
      }catch(error){
        if(active(g)){status.textContent=error instanceof Error?error.message:'Image could not be attached.';}
      }finally{if(active(g)){paper.imageBusy=false;paper.refresh();}}
    };
    remove.onclick=()=>{
      if(paper.imageBusy||paper.deleted)return;
      if(paper.image?.kind==='cloud'&&!confirm('Remove the image from this note? The uploaded file remains in Private Files.'))return;
      paper.image=null;paper.refresh();status.textContent=paper.input.value.trim()||paper.title.value.trim()?'Image removed from draft. Confirm when note is saved.':'Add a title or text to keep this note, or delete it.';
    };
    show.onclick=()=>void showCloud();
    preview.onerror=()=>{if(disposed)return;clearPreview();if(current?.kind==='cloud')show.hidden=false;status.textContent='Image could not be displayed.';};
    function dispose(){disposed=true;epoch++;clearPreview();controllers.delete(dispose);}
    controllers.add(dispose);
    render();
    return {render,dispose};
  }
  window.addEventListener('kypyn-pinboard-lock',()=>{for(const dispose of [...controllers])dispose();});
  window.addEventListener('pagehide',event=>{if(!event.persisted)for(const dispose of [...controllers])dispose();});
  window.kypynPinImages={validRef,same,make};
})();
