// Decode one file at a time. Only the small, flattened cards live past selection.
async function card(file) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>15*1024*1024)
    throw new Error('请选择 15 MB 以内的 JPG、PNG 或 WebP');
  const image=await createImageBitmap(file);
  try {
    const canvas=document.createElement('canvas');
    canvas.width=896;
    canvas.height=1184;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#f6eddd';
    ctx.fillRect(0,0,896,1184);
    const ratio=Math.min(844/image.width,1030/image.height);
    const width=image.width*ratio, height=image.height*ratio;
    ctx.fillStyle='#10233a';
    ctx.fillRect(26,26,844,1030);
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,(896-width)/2,26+(1030-height)/2,width,height);
    ctx.textAlign='center';
    ctx.font='italic 53px Georgia,serif';
    ctx.fillText('Merry Christmas',448,1140);
    return canvas;
  } finally { image.close(); }
}

export function invite(ui,scene,soundtrack) {
  const get=id=>ui.querySelector('#'+id);
  const choose=get('choose'), input=get('pictures'), note=get('local-note');
  const start=get('light'), skip=get('anonymous'), guest=get('guest');
  const preview=get('thumbnails');
  const controls=[...ui.parentElement.querySelectorAll('.intro,.controls,#music')];
  const busy=state=>{
    choose.disabled=start.disabled=skip.disabled=state;
    start.textContent=state?'正在绘制相框…':'点亮圣诞树';
  };
  busy(false);
  choose.onclick=()=>{
    if (preview.childElementCount) {
      preview.replaceChildren();
      choose.textContent='＋ 选用自己的照片（可选）';
      note.textContent='已恢复默认立绘，可重新选择最多 6 张照片。';
    } else input.click();
  };
  input.onchange=async()=>{
    const files=Array.from(input.files);
    input.value='';
    if(!files.length) return;
    busy(true);
    let failed=0;
    for(const file of files.slice(0,scene.photoCount)){
      try { preview.append(await card(file)); }
      catch { failed++; }
    }
    const total=preview.childElementCount;
    if(total) choose.textContent='清除所选照片';
    note.textContent=(files.length>scene.photoCount?'仅处理前 6 张。':'')+
      (failed?'有照片无法读取，请选 15 MB 以内的 JPG、PNG 或 WebP。':'')+
      '已选 '+total+' 张，仅本页可见，不会上传。';
    busy(false);
  };
  function begin(name) {
    if(start.disabled) return;
    start.disabled=skip.disabled=true;
    soundtrack.prepare();
    get('invitation').hidden=true;
    get('salutation').querySelector('bdi').textContent=(name.trim() || '未知姓名的朋友')+'，';
    guest.value='';
    for(const control of controls) control.inert=true;
    const cards=[...preview.children];
    preview.replaceChildren();
    scene.begin(cards,()=>{
      for(const element of controls) {
        element.inert=false;
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
          element.animate([{opacity:0},{opacity:1}],{duration:700});
      }
    });
  }
  start.onclick=()=>begin(guest.value);
  skip.onclick=()=>begin('');
  guest.onkeydown=event=>{
    if(event.key==='Enter' && !event.isComposing) begin(guest.value);
  };
}
