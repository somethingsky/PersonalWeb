(function fireflies(){
  const layer=document.querySelector('#fireflies');
  if(!layer)return;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const tints=['#c6ff52','#3ceaff','#ffd166','#ff54b4','#8ef5ff','#a6ff8a'];

  // Rough capability signal. Screen size is deliberately not part of it: a phone
  // is not a weak device by definition, and treating it as one was what left the
  // mobile backdrop almost empty.
  const cores=navigator.hardwareConcurrency||4;
  const memory=navigator.deviceMemory||8;
  const lowPower=cores<=4||memory<=4;
  let built=0;

  function build(){
    layer.replaceChildren();
    if(reduce.matches)return;
    const area=window.innerWidth*window.innerHeight;
    // One dot per ~26k CSS pixels, so a phone still gets a visible field while a
    // desktop gets a generous one. Floored so the effect never disappears.
    const density=Math.round(area/26000);
    const count=Math.max(10,Math.min(lowPower?16:26,density));
    const frag=document.createDocumentFragment();
    // Mobile screens are dense and physically small, so the dots need to be
    // bigger to read at all.
    const sizeFloor=window.innerWidth<760?3.4:2.2;
    const sizeRange=window.innerWidth<760?2.6:3;
    for(let i=0;i<count;i++){
      const dot=document.createElement('span');
      dot.className='firefly';
      dot.style.setProperty('--size',(Math.random()*sizeRange+sizeFloor).toFixed(1)+'px');
      dot.style.setProperty('--tint',tints[i%tints.length]);
      dot.style.left=(Math.random()*100).toFixed(2)+'%';
      dot.style.top=(Math.random()*100).toFixed(2)+'%';
      dot.style.setProperty('--dur',(Math.random()*22+18).toFixed(1)+'s');
      dot.style.setProperty('--delay',(-Math.random()*30).toFixed(1)+'s');
      dot.style.setProperty('--peak',(Math.random()*.5+.35).toFixed(2));
      dot.style.setProperty('--dx1',(Math.random()*80-40).toFixed(0)+'px');
      dot.style.setProperty('--dy1',(-Math.random()*90-30).toFixed(0)+'px');
      dot.style.setProperty('--dx2',(Math.random()*100-50).toFixed(0)+'px');
      dot.style.setProperty('--dy2',(-Math.random()*160-70).toFixed(0)+'px');
      dot.style.setProperty('--dx3',(Math.random()*70-35).toFixed(0)+'px');
      dot.style.setProperty('--dy3',(-Math.random()*80-20).toFixed(0)+'px');
      frag.append(dot);
    }
    layer.append(frag);
    built=Date.now();
  }

  build();
  let timer=0;
  window.addEventListener('resize',()=>{window.clearTimeout(timer);timer=window.setTimeout(()=>{if(Date.now()-built>2000)build()},600)},{passive:true});
  reduce.addEventListener('change',build);

  // Nothing in the backdrop needs to run while the tab is hidden.
  document.addEventListener('visibilitychange',()=>{
    layer.style.animationPlayState=document.hidden?'paused':'running';
    layer.querySelectorAll('.firefly').forEach(f=>{
      f.style.animationPlayState=document.hidden?'paused':'running';
    });
  });
})();
