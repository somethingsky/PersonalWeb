import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../public/portal/sw.js',import.meta.url),'utf8');
const origin='https://signal.example';
const request=(path,options)=>new Request(new URL(path,origin),options);

function worker() {
  const data=new Map(), handlers={}, removed=[];
  const cache={
    addAll(requests){
      for(const req of requests) {
        const path=new URL(req.url).pathname;
        data.set(path,new Response(path));
      }
    },
    add(path){ this.addAll([path]); },
    put(path,response){ data.set(path,response); },
    match(path){return data.get(path)?.clone();},
    keys(){return Array.from(data.keys(),path=>request(path));},
    delete(key){data.delete(new URL(key.url).pathname);}
  };
  const caches={open:async()=>cache,keys:async()=>['another-app','signal-portal-old'],
    delete:async name=>removed.push(name)};
  const self={addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting(){},clients:{claim(){}}};
  let online=true, requests=0;
  runInNewContext(source,{URL,Request,Response,self,caches,location:{origin},
    async fetch(req){
      requests++;
      if(!online) throw new Error('offline');
      return new Response(JSON.stringify({path:new URL(req.url).pathname}));
    }});
  async function dispatch(type,request) {
    const pending=[];
    let response;
    handlers[type]({request,waitUntil:p=>pending.push(p),respondWith:p=>{response=p;}});
    const result=await response;
    await Promise.all(pending);
    return result;
  }
  return {data,removed,dispatch,get:(path,init)=>dispatch('fetch',request(path,init)),
    offline(){online=false;},get requests(){return requests;}};
}

test('offline shell and public snapshots are recoverable without mixing other caches or private content',async()=>{
  const w=worker();
  await w.dispatch('install');
  await w.dispatch('activate');
  assert.deepEqual(w.removed,['signal-portal-old']);
  assert.ok(w.data.has('/'));
  for (const url of ['/player.js','/player.css','/signal.svg','/icon-192.png','/icon-512.png','/icon-maskable.png']) assert.ok(w.data.has(url));
  for (const file of ['lighting-moment','something-just-like-this','sinos-de-natal']) {
    assert.equal(w.data.has('/audio/'+file+'.mp3'),false);
    assert.equal(await w.get('/audio/'+file+'.mp3',{method:'HEAD'}),undefined);
  }
  assert.ok(w.data.has('/vendor/lightweight-charts.js'));
  assert.equal(await w.get('/api/search?q=query'),undefined);
  assert.equal(await w.get('/api/lookup?url=old'),undefined);
  assert.equal(await w.get('/audio/sinos-de-natal.mp3'),undefined);
  assert.equal(await w.get('/confession/'),undefined);
  assert.equal(await w.get('https://other.example/'),undefined);
  assert.equal(await w.get('/api/data',{method:'POST'}),undefined);
  assert.equal(await w.get('/app.js',{headers:{Range:'bytes=0-100'}}),undefined);
  const response=await w.get('/api/data');
  assert.equal(response.headers.has('X-Signal-Offline'),false);
  w.offline();
  assert.equal(await (await w.get('/')).text(),'/');
  for (const art of ['/art/aurora-noel.jpg','/assets/img/aurora.webp','/icon-maskable.png']) {
    assert.equal(await (await w.get(art)).text(),art);
  }
  const saved=await w.get('/api/data');
  assert.equal(saved.headers.get('X-Signal-Offline'),'1');
  assert.deepEqual(await saved.json(),{path:'/api/data'});
  assert.equal((await w.get('/api/archive/news/2026-12-11')).status,503);
});

test('only twenty recent visited archives are kept offline',async()=>{
  const w=worker();
  await w.dispatch('install');
  for(let i=1;i<=23;i++) await w.get('/api/archive/news/2026-01-'+String(i).padStart(2,'0'));
  assert.equal([...w.data.keys()].filter(k=>k.startsWith('/api/archive/')).length,20);
  w.offline();
  assert.equal((await w.get('/api/archive/news/2026-01-01')).status,503);
  assert.equal((await w.get('/api/archive/news/2026-01-23')).status,200);
  assert.ok(w.data.has('/api/data'));
});

test('the worker loads GPU code on demand, reuses libraries and keeps live data fresh',async()=>{
  const w=worker();
  await w.dispatch('install');
  const core='/vendor/three/three.core.min.js';
  assert.equal(w.data.has(core),false);
  await w.get(core);
  await w.get(core);
  await w.get('/vendor/lightweight-charts.js');
  assert.equal(w.requests,1);
  await w.get('/api/data');
  await w.get('/api/data');
  assert.equal(w.requests,3);
});
