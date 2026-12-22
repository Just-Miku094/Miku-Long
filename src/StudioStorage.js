(function createStorage(api){
  'use strict';
  const {signal}=api;
  // Optional local features use their own namespace. A denied origin still
  // has session state. No project or thread data goes to the worker.
  const memory=new Map(),pending=new Map();
  let db=null,opening=null,blocked=false,erasing=null,generation=0;
  function open(){
    if(signal.aborted||blocked)return Promise.resolve(null);
    if(db)return Promise.resolve(db);
    if(opening)return opening;
    opening=new Promise(resolve=>{
      let request,settled=false;
      function done(result){
        if(settled||signal.aborted){result?.close();result=null}
        if(settled)return;
        settled=true;
        clearTimeout(timeout);
        db=result;blocked=!db;
        if(db)db.onversionchange=()=>{db.close();db=null;blocked=true};
        resolve(db);
      }
      const timeout=setTimeout(()=>done(null),3000);
      try{
        request=indexedDB.open('miku-long.studio.local',1);
        request.onupgradeneeded=()=>request.result.createObjectStore('items');
        request.onerror=request.onblocked=()=>done(null);
        request.onsuccess=()=>done(request.result);
      }catch{done(null)}
    });
    return opening;
  }
  async function run(action,key,value){
    const database=await open();
    if(!database||signal.aborted)return {ok:false};
    return new Promise(resolve=>{
      try{
        const tx=database.transaction('items',action==='get'||action==='list'?'readonly':'readwrite');
        const items=tx.objectStore('items');
        const req=action==='get'?items.get(key):action==='list'?items.getAllKeys():
          action==='put'?items.put(value,key):action==='erase'?items.clear():items.delete(key);
        tx.oncomplete=()=>resolve({ok:true,value:req.result});
        tx.onerror=tx.onabort=()=>resolve({ok:false});
      }catch{resolve({ok:false})}
    });
  }
  async function get(key){
    if(erasing)return;
    if(memory.has(key))return memory.get(key);
    const epoch=generation;
    const r=await run('get',key);
    if(epoch===generation)return memory.has(key)?memory.get(key):r.value;
  }
  function put(key,value){
    if(signal.aborted||erasing)return Promise.resolve(false);
    memory.set(key,value);
    // A late write must not beat a newer save or a deliberate erase.
    const job=(pending.get(key)||Promise.resolve()).then(()=>run(value===undefined?'remove':'put',key,value)).then(r=>{
      if(pending.get(key)===job){
        pending.delete(key);
        if(r.ok)memory.delete(key);
      }
      return r.ok;
    });
    pending.set(key,job);
    return job;
  }
  async function keys(prefix){
    const all=new Set((await run('list')).value||[]);
    for(const [key,value] of memory)value===undefined?all.delete(key):all.add(key);
    return [...all].filter(k=>typeof k==='string'&&k.startsWith(prefix));
  }
  async function clear(prefix){
    return (await Promise.all((await keys(prefix)).map(k=>put(k)))).every(Boolean);
  }
  // Drain accepted writes before clearing this namespace in one transaction.
  // Ignore reads started in the old generation. No other app stores are touched.
  function erase(){
    if(erasing)return erasing;
    ++generation;memory.clear();
    erasing=Promise.allSettled([...pending.values()]).then(()=>run('erase')).then(r=>r.ok)
      .finally(()=>{erasing=null});
    return erasing;
  }
  signal.addEventListener('abort',()=>{db?.close();memory.clear()},{once:true});
  return {get,put,keys,clear,erase,get temporary(){return blocked}};
})
