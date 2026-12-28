(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const stage = $('stage'), viewport = $('viewport'), zoomer = $('zoomer');
  const slides = [...stage.querySelectorAll('.slide')];
  if (!slides.length) return;
  const W = 1920, H = 1080, N = slides.length;
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const hashIndex = h => {
    const m = /^#slide-(\d+)$/.exec(h);
    return clamp(m ? Number(m[1])-1 : 0, 0, N-1);
  };
  let toastTimer = 0;
  function toast(text){
    const t=$('toast');t.textContent=text;t.classList.add('show');
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2200);
  }
  // ปุ่มคัดลอกในกล่องคำสั่งทุกกล่อง
  document.querySelectorAll('.os:not(.nocopy)').forEach(box=>{
    const pre=box.querySelector('pre');if(!pre)return;
    const b=document.createElement('button');b.type='button';b.className='copy';b.textContent='คัดลอก';
    b.addEventListener('click',async()=>{
      try{await navigator.clipboard.writeText(pre.textContent.trim());toast('คัดลอกแล้ว')}
      catch{const g=getSelection();g.removeAllRanges();const n=document.createRange();n.selectNodeContents(pre);g.addRange(n);toast('เลือกข้อความให้แล้ว กด Ctrl + C หรือ Command + C')}
    });
    box.append(b);
  });
  function toggleNotes(){
    const p=$('notes-panel');p.hidden=!p.hidden;$('notes').setAttribute('aria-pressed',String(!p.hidden));
  }
  let current = -1, zoom = 1, tx = 0, ty = 0, mode = '', drag = null, swipe = null, stroke = null;
  const canvas = $('ink'), ctx = canvas.getContext('2d'), strokes = slides.map(()=>[]);
  const dialog = $('overview-dialog'), overview = $('overview-list');
  function fit(){
    stage.style.setProperty('--s', Math.min(viewport.clientWidth/W,viewport.clientHeight/H));
  }
  function point(e,el=stage){
    const r=el.getBoundingClientRect();
    return [(e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height];
  }
  function applyZoom(){
    tx=clamp(tx,W*(1-zoom),0);ty=clamp(ty,H*(1-zoom),0);
    zoomer.style.transform=zoom===1?'':`translate(${tx}px,${ty}px) scale(${zoom})`;
    $('zoom-level').textContent=Math.round(zoom*100)+'%';
  }
  function zoomAt(x,y,next){
    next=clamp(next,1,4);
    tx=x-(x-tx)*next/zoom;ty=y-(y-ty)*next/zoom;zoom=next;applyZoom();
  }
  function resetZoom(){zoom=1;tx=ty=0;applyZoom()}
  function drawInk(){
    if(!ctx||current<0)return;
    ctx.clearRect(0,0,W,H);
    for(const s of [...strokes[current],...(stroke?[stroke]:[])]){
      if(!s.points.length)continue;
      ctx.strokeStyle=ctx.fillStyle=s.color;
      ctx.lineWidth=8;ctx.lineJoin=ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(...s.points[0]);
      if(s.points.length===1){ctx.arc(...s.points[0],4,0,Math.PI*2);ctx.fill()}
      else {for(const p of s.points.slice(1))ctx.lineTo(...p);ctx.stroke()}
    }
  }
  function finishStroke(){if(stroke&&current>=0){strokes[current].push(stroke);stroke=null;drawInk()}}
  function setMode(next){
    finishStroke();mode=next;
    document.body.classList.toggle('zoom-on',mode==='zoom');
    document.body.classList.toggle('pen-on',mode==='pen');
    $('zoom').setAttribute('aria-pressed',String(mode==='zoom'));
    $('pen').setAttribute('aria-pressed',String(mode==='pen'));
    $('zoom-tools').hidden=mode!=='zoom';$('pen-tools').hidden=mode!=='pen';
    if(mode!=='zoom') resetZoom();
  }
  function go(index,updateHash=true){
    index=clamp(index,0,N-1);
    if(index!==current){
      finishStroke();drag=swipe=null;resetZoom();
      slides.forEach((s,i)=>{
        const active=i===index;
        s.classList.toggle('on',active);s.setAttribute('aria-hidden',String(!active));s.inert=!active;
      });
      current=index;drawInk();
      $('page').textContent=`${String(index+1).padStart(2,'0')} / ${String(N).padStart(2,'0')}`;
      $('notes-text').textContent=slides[index].querySelector('.notes')?.textContent||'';
      $('progress').style.width=`${100*(index+1)/N}%`;
      $('prev').disabled=index===0;$('next').disabled=index===N-1;
      [...overview.children].forEach((b,i)=>b.setAttribute('aria-current',String(i===index)));
    }
    const hash='#slide-'+(index+1);
    if(updateHash&&location.hash!==hash)history.replaceState(null,'',hash);
  }
  const prev=()=>go(current-1),next=()=>go(current+1);
  function closeOverview(){if(dialog.open)dialog.close()}
  function toggleOverview(){
    if(dialog.open){closeOverview();return}
    setMode('');dialog.showModal();overview.children[current]?.focus();
  }
  slides.forEach((s,i)=>{
    const b=document.createElement('button');
    b.textContent=`${String(i+1).padStart(2,'0')} · ${s.dataset.title||'สไลด์'}`;
    b.addEventListener('click',()=>{go(i);closeOverview()});overview.append(b);
  });
  $('overview').addEventListener('click',toggleOverview);
  $('close-overview').addEventListener('click',closeOverview);
  $('prev').addEventListener('click',prev);$('next').addEventListener('click',next);
  async function fullscreen(){
    try{if(document.fullscreenElement)await document.exitFullscreen(); else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen(); else throw Error('unsupported')}
    catch{toast('เปิดเต็มจอจากปุ่มนี้ไม่ได้ ลองกด F11 หรือเปิดสไลด์ในแท็บใหม่')}
  }
  $('fullscreen').addEventListener('click',fullscreen);
  $('print').addEventListener('click',()=>{closeOverview();setMode('');window.print()});
  // หน้าที่ฝังอยู่ในกรอบสั่งพิมพ์ไม่ได้ จึงซ่อนปุ่ม PDF
  if(window.self!==window.top)$('print').hidden=true;
  $('notes').addEventListener('click',toggleNotes);
  $('zoom').addEventListener('click',()=>setMode(mode==='zoom'?'':'zoom'));
  $('zoom-in').addEventListener('click',()=>zoomAt(W/2,H/2,zoom*1.5));
  $('zoom-out').addEventListener('click',()=>zoomAt(W/2,H/2,zoom/1.5));
  $('zoom-reset').addEventListener('click',resetZoom);
  $('pen').addEventListener('click',()=>setMode(mode==='pen'?'':'pen'));
  $('undo').addEventListener('click',()=>{strokes[current].pop();drawInk()});
  $('clear').addEventListener('click',()=>{strokes[current]=[];stroke=null;drawInk()});
  canvas.addEventListener('pointerdown',e=>{
    if(mode!=='pen'||(e.pointerType==='mouse'&&e.button!==0))return;
    canvas.setPointerCapture(e.pointerId);stroke={color:$('ink-color').value,points:[point(e,canvas)]};drawInk();
  });
  canvas.addEventListener('pointermove',e=>{if(stroke){stroke.points.push(point(e,canvas));drawInk()}});
  canvas.addEventListener('pointerup',finishStroke);
  canvas.addEventListener('pointercancel',finishStroke);
  const interactive=e=>e.target.closest?.('button,a,input,select,textarea,video,[contenteditable]');
  viewport.addEventListener('pointerdown',e=>{
    if(interactive(e)||mode==='pen')return;
    if(mode==='zoom'){drag={x:e.clientX,y:e.clientY,tx,ty};viewport.setPointerCapture(e.pointerId)}
    else if(e.pointerType==='touch')swipe={x:e.clientX,y:e.clientY};
  });
  viewport.addEventListener('pointermove',e=>{
    if(!drag||mode!=='zoom')return;
    const r=stage.getBoundingClientRect(),k=W/r.width;
    tx=drag.tx+(e.clientX-drag.x)*k;ty=drag.ty+(e.clientY-drag.y)*k;applyZoom();
  });
  viewport.addEventListener('pointerup',e=>{
    if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag=null;
      if(Math.hypot(dx,dy)<6)zoomAt(...point(e),zoom===4?1:zoom*1.5);
    } else if(swipe&&mode===''){const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
      if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy))dx<0?next():prev();}
    swipe=null;
  });
  viewport.addEventListener('pointercancel',()=>{drag=swipe=null});
  viewport.addEventListener('wheel',e=>{if(mode==='zoom'){e.preventDefault();zoomAt(...point(e),zoom*Math.exp(-e.deltaY*.002))}},{passive:false});
  window.addEventListener('keydown',e=>{
    if(e.target.closest?.('input,select,textarea,video,[contenteditable]'))return;
    if(e.target.closest?.('button,a')&&[' ','Enter'].includes(e.key))return;
    if(e.ctrlKey||e.metaKey){
      if(e.key.toLowerCase()==='z'&&mode==='pen'){e.preventDefault();strokes[current].pop();drawInk()}
      return;
    }
    if(e.altKey)return;
    const k=e.key.toLowerCase();
    if(dialog.open){if(k==='escape'||k==='o'){e.preventDefault();closeOverview()}return}
    if(['arrowright','pagedown',' '].includes(k)){e.preventDefault();next()}
    else if(['arrowleft','pageup'].includes(k)){e.preventDefault();prev()}
    else if(k==='home'){e.preventDefault();go(0)}
    else if(k==='end'){e.preventDefault();go(N-1)}
    else if(k==='o')toggleOverview();
    else if(k==='f')fullscreen();
    else if(k==='z')setMode(mode==='zoom'?'':'zoom');
    else if(k==='p')setMode(mode==='pen'?'':'pen');
    else if(k==='n')toggleNotes();
    else if(k==='0')resetZoom();
    else if(k==='c'&&mode==='pen'){strokes[current]=[];drawInk()}
    else if(k==='escape')setMode('');
  });
  window.addEventListener('resize',fit);
  window.addEventListener('hashchange',()=>go(hashIndex(location.hash)));
  fit();go(hashIndex(location.hash));
})();
