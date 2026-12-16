/* Recovery journal for Pinboard edits. Device mode is durable; demo/cloud are tab-scoped. */
(() => {
  const demo=new URLSearchParams(location.search).has('demo');
  const cloud=!!window.kypynNativeStorage;
  const scope=cloud?'cloud.'+window.kypynPinboardRecoveryOwner:demo?'demo':'device';
  const prefix='kypyn.pinboard.recovery.v3.'+scope+'.';
  let storage,tab,auto=true;
  try{
    storage=(cloud||demo)?sessionStorage:localStorage;
    const tabKey=prefix+'tab';
    tab=sessionStorage.getItem(tabKey)||crypto.randomUUID();
    sessionStorage.setItem(tabKey,tab);
    auto=storage.getItem(prefix+'autosave')!=='off';
  }catch{storage=null;tab=crypto.randomUUID();}
  const tabPrefix=prefix+'draft.'+tab+'.';
  const draftPrefix=prefix+'draft.';
  const path=id=>tabPrefix+encodeURIComponent(id);
  const valid=(value)=>{
    const d=value?.draft;
    return value?.version===1&&typeof value.id==='string'&&value.id.length<=200&&
      (value.baseline===null||(typeof value.baseline==='object'&&value.baseline.id===value.id&& !value.baseline.task))&&
      d&&typeof d.title==='string'&&d.title.length<=120&&typeof d.text==='string'&&
      typeof d.color==='string'&&typeof d.tag==='string'&&Number.isFinite(d.order);
  };
  function entries(own){
    if(!storage)return [];
    const list=[];
    try{
      for(let i=0;i<storage.length;i++){
        const name=storage.key(i);
        if(!name?.startsWith(draftPrefix)||name.startsWith(tabPrefix)!==own)continue;
        const raw=storage.getItem(name);
        try{const value=JSON.parse(raw);if(valid(value))list.push({name,raw,value});}catch{}
      }
    }catch{}
    return list;
  }
  function put(paper){
    if(!storage)return false;
    try{
      const raw=JSON.stringify({version:1,id:paper.id,baseline:paper.baseline,
        draft:{title:paper.title.value,text:paper.input.value,tag:paper.tag,color:paper.color,
          order:paper.order,pinned:paper.pinned,archived:paper.archived,image:paper.image}});
      const name=path(paper.id);
      if(storage.getItem(name)!==raw)storage.setItem(name,raw);
      if(paper.recoverySource&&paper.recoverySource.name!==name){
        // Remove an imported checkpoint only when it has not changed and the replacement is safe.
        const source=paper.recoverySource;
        if(storage.getItem(source.name)===source.raw)storage.removeItem(source.name);
        paper.recoverySource=null;
      }
      return true;
    }catch{return false;}
  }
  function clear(paper){try{storage?.removeItem(path(paper.id));}catch{}}
  function discard(entry){try{if(storage?.getItem(entry.name)===entry.raw)storage.removeItem(entry.name);}catch{}}
  function setAuto(value){auto=!!value;try{storage?.setItem(prefix+'autosave',auto?'on':'off');}catch{}}
  const isExternalDraftKey=name=>name===null||(typeof name==='string'&&name.startsWith(draftPrefix)&&!name.startsWith(tabPrefix));
  window.kypynPinRecovery={entries,put,clear,discard,setAuto,isExternalDraftKey,get auto(){return auto;},scope};
})();