import {makeCanvas,canvasData,project,rectify,localRulings,mergedGroups} from './scanner-geometry.js';
import {el,frame,attachStyle,calibrate,reviewHeaders,aborted,scanText} from './scanner-ui.js';

const OCR_BASE=new URL('./ocr/',import.meta.url).href;
const dayNames=['Monday','Tuesday','Wednesday','Thursday','Friday'];
const median=values=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)]||0;
function cleanText(text){return String(text||'').replace(/^[\s|]+|[\s|]+$/g,'').replace(/\s+/gu,' ').trim();}
async function readPhoto(file){
  if(!file || !file.size)throw Error('Choose a PNG, JPEG, or WebP photograph.');
  if(file.size>60*1024*1024)throw Error('Choose a photograph smaller than 60 MB.');
  const url=URL.createObjectURL(file),img=new Image();
  try{
    img.src=url;await img.decode();
    // Browser image decoding applies EXIF orientation before drawing.
    const ratio=Math.min(1,3600/Math.max(img.naturalWidth,img.naturalHeight),Math.sqrt(9000000/(img.naturalWidth*img.naturalHeight)));
    const c=makeCanvas(img.naturalWidth*ratio,img.naturalHeight*ratio);
    c.getContext('2d',{willReadFrequently:true}).drawImage(img,0,0,c.width,c.height);
    if(c.width<64||c.height<64)throw Error('The photograph is too small to read.');
    return c;
  } catch(e){throw Error('Could not read this photograph. Use a clear PNG, JPEG, or WebP image.');}
  finally{URL.revokeObjectURL(url);}
}
// Use cell-local background estimates. Printed subscripts can be much smaller
// than the class code. Retain them when enlarging the normalized crop for OCR.
function normalized(image,rect,turn=false){
  const [x,y,w,h]=rect;
  let source=makeCanvas(w,h),ctx=source.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.drawImage(image,x,y,w,h,0,0,w,h);
  if(turn){const c=makeCanvas(h,w),ct=c.getContext('2d',{willReadFrequently:true});ct.translate(h,0);ct.rotate(Math.PI/2);ct.drawImage(source,0,0);source=c;ctx=ct;}
  const im=canvasData(source),pix=im.data,perChannel=[[],[],[]],lums=[];
  for(let i=0;i<pix.length;i+=16){
    const l=.299*pix[i]+.587*pix[i+1]+.114*pix[i+2];
    lums.push(l);
    if(l>90)for(let j=0;j<3;j++)perChannel[j].push(pix[i+j]);
  }
  const rgb=perChannel.map(median),bg=median(lums), threshold=Math.max(32,bg*.23);
  let ink=0,minX=im.width,minY=im.height,maxX=-1,maxY=-1;
  // Residual ruling at the edge must not turn an empty cell into a lesson.
  // Only exclude an edge stripe when the dark run covers most of that edge.
  const col=new Uint32Array(im.width),row=new Uint32Array(im.height);
  for(let yy=0;yy<im.height;yy++)for(let xx=0;xx<im.width;xx++){
    const k=(yy*im.width+xx)*4;
    if(bg-(.299*pix[k]+.587*pix[k+1]+.114*pix[k+2])>threshold){col[xx]++;row[yy]++;}
  }
  for(let yy=0;yy<im.height;yy++)for(let xx=0;xx<im.width;xx++){
    const k=(yy*im.width+xx)*4,darkness=bg-(.299*pix[k]+.587*pix[k+1]+.114*pix[k+2]);
    const edge=(xx<im.width*.10||xx>im.width*.90)&&col[xx]>im.height*.72 ||
               (yy<im.height*.22||yy>im.height*.78)&&row[yy]>im.width*.64;
    const level=edge?255:Math.max(0,Math.min(255,255-(darkness-threshold*.56)*3.2));
    if(!edge && darkness>threshold){minX=Math.min(minX,xx);minY=Math.min(minY,yy);maxX=Math.max(maxX,xx);maxY=Math.max(maxY,yy);ink++;}
    pix[k]=pix[k+1]=pix[k+2]=level;pix[k+3]=255;
  }
  ctx.putImageData(im,0,0);
  if(maxX<0)return {blank:true,weak:bg<105,im:source,rgb};
  const tw=maxX-minX+1,th=maxY-minY+1;
  const scale=Math.min(5,Math.max(1.25,49/th),1000/tw);
  const out=makeCanvas(tw*scale+20,th*scale+20),ct=out.getContext('2d');
  ct.fillStyle='white';ct.fillRect(0,0,out.width,out.height);ct.imageSmoothingEnabled=true;
  ct.drawImage(source,minX,minY,tw,th,10,10,tw*scale,th*scale);
  const minInk=Math.max(2,Math.round(im.width*im.height*.0012));
  return {blank:ink<minInk,weak:bg<110||ink<minInk*3||th<4,im:out,rgb};
}
function bounds(group,grid,rulings) {
  const x=group.map(p=>p.c),y=group.map(p=>p.r),l=Math.min(...x),r=Math.max(...x)+1,t=Math.min(...y),b=Math.max(...y)+1;
  const {xs,ys}=grid;
  const left=rulings?Math.max(...rulings.vertical.slice(t,b).map(row=>row[l].at)):xs[l];
  const right=rulings?Math.min(...rulings.vertical.slice(t,b).map(row=>row[r].at)):xs[r];
  const top=rulings?Math.max(...rulings.horizontal.slice(l,r).map(col=>col[t].at)):ys[t];
  const bottom=rulings?Math.min(...rulings.horizontal.slice(l,r).map(col=>col[b].at)):ys[b];
  const cw=right-left,ch=bottom-top;
  const insetX=Math.min(4,Math.max(1.5,cw*.022)),insetY=Math.min(3.5,Math.max(1.5,ch*.084));
  return {rect:[left+insetX,top+insetY,Math.max(2,cw-2*insetX),Math.max(2,ch-2*insetY)],l,r,t,b,rectangular:(r-l)*(b-t)===group.length};
}
function parseTimes(text){
  const parts=String(text).match(/\b(?:[01]?\d|2[0-3])\s*[:.]\s*[0-5]\d\b/g)||[];
  const format=s=>{const [h,m]=s.split(/[:.]/).map(x=>x.trim());return h.padStart(2,'0')+':'+m;};
  return parts.length===2 && format(parts[1])>format(parts[0])?parts.map(format):['',''];
}
function headerBand(calib){
  const {source,corners,image,grid}=calib, map=project(corners);
  const vh=Math.min(.55,6.3*(grid.ys[1]-grid.ys[0])/image.height);
  const strip=rectify(source,[map(0,-vh),map(1,-vh),map(1,0),map(0,0)],image.width,600);
  const im=canvasData(strip),scores=[];
  for(let y=0;y<im.height;y++){
    let hits=0,n=0;
    for(let x=3;x<im.width-3;x+=3){
      const i=(y*im.width+x)*4;
      if(im.data[i]+im.data[i+1]+im.data[i+2]<393)hits++;
      n++;
    }
    scores.push(hits/Math.max(1,n));
  }
  const lines=[];
  for(let y=0;y<scores.length;y++){
    if(scores[y]<.45)continue;
    let b=y;
    while(b+1<scores.length&&scores[b+1]>=.45)b++;
    const m=Math.round((b+y)/2);
    if(m>2 && m<im.height*.87)lines.push(m);
    y=b;
  }
  const timeTop=lines.at(-1)??Math.round(strip.height*.42);
  const idTop=lines.at(-2)??Math.max(0,timeTop-Math.round((strip.height-timeTop)*.42));
  return {strip,idTop,timeTop};
}
function crop(image,rect){
  const c=makeCanvas(rect[2],rect[3]),ct=c.getContext('2d');ct.drawImage(image,rect[0],rect[1],rect[2],rect[3],0,0,c.width,c.height);return c;
}
async function readHeaders(calib,recognize,notify){
  const {grid,image,ids}=calib,{strip,idTop,timeTop}=headerBand(calib),factor=strip.width/image.width;
  const out=[];
  for(let i=0;i<ids.length;i++){
    notify('Reading period headers',i+1,ids.length);
    const x=Math.round(grid.xs[i]*factor)+2,w=Math.max(4,Math.round((grid.xs[i+1]-grid.xs[i])*factor)-4);
    const timeRect=[x,timeTop+2,w,Math.max(3,strip.height-timeTop-5)];
    const t=await recognize(normalized(strip,timeRect,true),'6','0123456789:.-– ');
    const label=await recognize(normalized(strip,[x,idTop+2,w,Math.max(3,timeTop-idTop-4)]),'7','0123456789.-');
    const [start,end]=parseTimes(t.raw);
    const printed=label.raw.replace(/[.\s]+$/,'').replace('.','-');
    const canonical=printed==='6-1'?'6':printed;
    out.push({id:/^\d{1,2}(-\d)?$/.test(canonical)?canonical:ids[i],printedId:printed,raw:label.raw+' | '+t.raw,start,end,thumb:crop(strip,[x,idTop,w,strip.height-idTop])});
  }
  return out;
}
// A source sample is kept with every result. Similar colors remain reviewable;
// no subject name participates in classifying its curriculum.
function category(raw,rgb,reference,mergedRows) {
  if(/\b(?:meeting|department|хурал|тэнхим)\b/iu.test(raw))return 'Meeting';
  if(/^ASC\s*\d*$/i.test(raw))return 'ASC';
  if(/CT\s*$/i.test(raw))return 'CT';
  if(/^151$/.test(raw))return 'Mentoring';
  if(mergedRows||!raw)return raw?'Needs verification':'Standard';
  const [r,g,b]=rgb,[rr,rg,rb]=reference;
  const red=(r-g)-(rr-rg),blue=(b-g)-(rb-rg);
  const grade=Number(/^([6-9]|1[012])[ab]/i.exec(raw)?.[1]);
  // Purple club cells and pink Checkpoint cells can have similar saturation.
  if(red>13 && blue>1)return grade>=6&&grade<=8?'Checkpoint':'Needs verification';
  if(red<-3 && blue>0)return grade===9||grade===10?'IGCSE':'Needs verification';
  if(red>4 && blue< -7 && red<26 && blue> -34)return grade===11||grade===12?'AS & A Level':'Needs verification';
  if(Math.abs(red)<7 && Math.abs(blue)<8)return 'Standard';
  return 'Needs verification';
}
function hex(rgb){return '#'+rgb.map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');}
async function scanTeachers(calib,recognize,notify){
  const records=[];
  for(let r=0;r<calib.grid.ys.length-1;r++){
    notify('Reading teacher rows',r+1,calib.grid.ys.length-1);
    const fields=[];
    for(let c=0;c<3;c++){
      const {rect}=bounds([{r,c}],calib.grid);
      const res=await recognize(normalized(calib.image,rect),'7',c===0?'0123456789':'');
      fields.push(res);
    }
    const [number,name,subject]=fields;
    // Keep unreadable row numbers unset. Position remains independent of the
    // printed ID, so an empty row cannot move all following assignments.
    records.push({row:/^[1-9]\d{0,3}$/.test(number.raw)?Number(number.raw):null,position:r+1,
      name:name.raw,subject:subject.raw,raw:fields.map(v=>v.raw).join(' | '),status:'review',confidence:Math.min(...fields.map(x=>x.confidence))});
  }
  return {teachers:records};
}
// Subscript rooms have a different baseline and x-height from the class
// code. Separate them from adjacent full-height glyphs before recognition.
function codeBands(cell) {
  if(cell.blank || cell.weak)return null;
  const im=canvasData(cell.im),w=im.width,h=im.height;
  const ink=new Uint8Array(w*h);
  for(let i=0;i<ink.length;i++)ink[i]=im.data[4*i]<140?1:0;
  const glyphs=[];
  for(let i=0;i<ink.length;i++){
    if(!ink[i])continue;
    let left=w,right=0,top=h,bottom=0,count=0;
    const stack=[i];ink[i]=0;
    while(stack.length){
      const at=stack.pop(),x=at%w,y=Math.floor(at/w);
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);count++;
      for(const n of [at-1,at+1,at-w,at+w])if(n>=0 && n<ink.length && ink[n]){ink[n]=0;stack.push(n);}
    }
    if(count>6 && bottom-top>3)glyphs.push({left,right,top,bottom});
  }
  const tallest=Math.max(0,...glyphs.map(g=>g.bottom-g.top+1));
  const bands=glyphs.filter(g=>g.bottom-g.top+1>tallest*.26).sort((a,b)=>a.left-b.left);
  if(bands.length<2)return null;
  const top=Math.min(...bands.map(g=>g.top)), bottom=Math.max(...bands.map(g=>g.bottom)), height=bottom-top+1;
  const small=b=>b.top>top+.29*height && b.bottom>top+.67*height;
  let start=bands.findIndex((b,i)=>i>0 && small(b));
  // Adjacent letters and subscripts can touch after camera compression. Find
  // the change in their top outlines when they form one connected component.
  for(let i=0;i<(start<0?bands.length:start);i++){
    const g=bands[i];
    if(g.right-g.left<height*.42 || g.bottom<top+height*.9)continue;
    let lastHigh=g.left;
    for(let x=g.left;x<=g.right;x++)for(let y=g.top;y<top+height*.32;y++){
      if(im.data[(y*w+x)*4]<115){lastHigh=x;break;}
    }
    const split=lastHigh+2;
    if(split-g.left<height*.20 || g.right-split<height*.16)continue;
    const span={left:split,right:g.right,top:h,bottom:0};
    for(let x=split;x<=g.right;x++)for(let y=g.top;y<=g.bottom;y++){
      if(im.data[(y*w+x)*4]<120){span.top=Math.min(span.top,y);span.bottom=Math.max(span.bottom,y);}
    }
    if(!small(span))continue;
    bands.splice(i,1,{...g,right:split-1},span);start=i+1;break;
  }
  if(start<1 || start>6)return null;
  const cut=bands.findIndex((b,i)=>i>start && !small(b));
  const room=bands.slice(start,cut<0?undefined:cut);
  if(!room.length || room.length>4)return null;
  function piece(parts){
    const x=parts[0].left,y=Math.min(...parts.map(b=>b.top));
    const w=parts.at(-1).right-x+1,height=Math.max(...parts.map(b=>b.bottom))-y+1;
    const k=Math.min(4,50/height),out=makeCanvas(w*k+20,height*k+20),ctx=out.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,out.width,out.height);ctx.drawImage(cell.im,x,y,w,height,10,10,w*k,height*k);
    return {im:out,blank:false};
  }
  return {code:piece(bands.slice(0,start)),room:piece(room),tail:cut<0?null:piece(bands.slice(cut))};
}
async function readEntry(sample,recognize){
  const raw=await recognize(sample.cell,sample.b-sample.t>1?'6':'7');
  if(sample.b-sample.t>1 || sample.cell.blank)return raw;
  const bands=codeBands(sample.cell);
  if(!bands)return raw;
  const prefix=await recognize(bands.code,'8','0123456789abABASC');
  if(!/^(?:(?:[6-9]|1[012])(?:ab|a|b)|asc)$/i.test(prefix.raw))return raw;
  const suffix=await recognize(bands.room,'8','0123456789nepNEP');
  if(!/^(?:[0-9]{1,4}|ne|pe)$/i.test(suffix.raw))return raw;
  let tail='';
  if(bands.tail){
    const activity=await recognize(bands.tail,'8','CT');
    if(activity.raw!=='CT')return raw;
    tail=' CT';
  }
  return {raw:prefix.raw+suffix.raw+tail,wholeCellText:raw.raw,confidence:Math.min(prefix.confidence,suffix.confidence)};
}
async function scanDay(calib,periods,options,recognize,notify){
  const {image,grid}=calib,im=canvasData(image),rulings=localRulings(im,grid),groups=mergedGroups(im,grid,rulings),results=[];
  const samples=groups.map(group=>{
    const b=bounds(group,grid,rulings),vertical=(b.b-b.t>1 && b.rect[3]>b.rect[2]*1.28);
    return {...b,group,cell:normalized(image,b.rect,vertical)};
  });
  const ref=Array.from({length:periods.length},(_,c)=>{
    const pool=samples.filter(s=>s.l===c && s.r===c+1 && s.cell.blank);
    const fallback=pool.length>=3?pool:samples.filter(s=>s.l===c&&s.r===c+1);
    return [0,1,2].map(k=>median(fallback.map(s=>s.cell.rgb[k])));
  });
  for(let i=0;i<samples.length;i++){
    const s=samples[i];notify('Reading '+dayNames[options.day]+' cells',i+1,samples.length);
    const result=await readEntry(s,recognize);
    const value=cleanText(result.raw),multi=s.b-s.t>1;
    const cat=category(value,s.cell.rgb,ref[s.l],multi);
    for(const {r,c} of s.group)results.push({row:options.teachers[r].row,period:periods[c].id,raw:value,category:cat,
      status:!value && s.cell.blank && !s.cell.weak && s.rectangular && s.group.length===1?'verified':'review',
      confidence:result.confidence,wholeCellText:result.wholeCellText??result.raw,color:hex(s.cell.rgb),...(s.group.length===1?{}:{
        merged:{firstRow:options.teachers[s.t].row,lastRow:options.teachers[s.b-1].row,firstPeriod:periods[s.l].id,lastPeriod:periods[s.r-1].id,rectangular:s.rectangular}})});
  }
  return {cells:results,periods};
}
export async function scanPhoto(file,options){
  const {kind,teachers,day,mount,onProgress,signal}=options;
  if(!mount || !['teachers','day'].includes(kind))throw Error('Choose a scan stage and a visible review area.');
  if(kind==='day' && (!Number.isInteger(day)||day<0||day>4||!teachers?.length||teachers.some(t=>!Number.isInteger(Number(t.row))||!t.row||!t.name||!t.subject)||
    new Set(teachers.map(t=>Number(t.row))).size!==teachers.length))throw Error('Confirm this timetable’s numbered teacher rows before scanning a weekday.');
  if(signal?.aborted)throw aborted();
  attachStyle();onProgress?.(scanText('Opening photograph'));
  const original=await readPhoto(file),calib=await calibrate(original,options);
  const local=new AbortController(),stop=()=>local.abort();
  const opts={...options,signal:local.signal};
  if(signal?.aborted)throw aborted();
  signal?.addEventListener('abort',stop,{once:true});
  /** @type {{terminate:()=>Promise<unknown>,setParameters:(values:object)=>Promise<unknown>,recognize:(image:HTMLCanvasElement,options:object,output:object)=>Promise<{data:{text:string,confidence:number}}>} | undefined} */
  let worker;
  let finished=false,timer,rejectFailure;
  const fail=new Promise((_,reject)=>{rejectFailure=reject;});
  const onStop=()=>rejectFailure(aborted());
  local.signal.addEventListener('abort',onStop,{once:true});
  function timeout(){
    clearTimeout(timer);timer=setTimeout(()=>rejectFailure(Error('Local OCR stopped responding. Try a sharper or smaller photograph.')),95000);
  }
  let message,progress;
  function panel(){
    const sec=frame(mount,'Reading photograph');
    message=el('p','Loading local OCR',{role:'status'});progress=el('progress',null,{class:'scan-progress',max:1});
    const cancel=el('button','Cancel scan',{type:'button'});cancel.addEventListener('click',stop);
    sec.append(message,progress,cancel);
  }
  function notify(label,i,n){if(local.signal.aborted)throw aborted();message.textContent=scanText(label)+' · '+i+' / '+n;progress.value=i/n;onProgress?.(message.textContent);}
  const task=async()=>{
    panel();timeout();
    const {default:T}=await import('./ocr/tesseract.esm.min.js');
    worker=await T.createWorker(['eng','mon'],1,{
      workerPath:OCR_BASE+'worker.min.js',corePath:OCR_BASE+'tesseract-core-lstm.wasm.js',langPath:OCR_BASE,
      workerBlobURL:false,cacheMethod:'none',logger:()=>{if(!finished)timeout();},
      errorHandler:e=>rejectFailure(Error('Local OCR failed. '+String(e?.message||e)))
    });
    if(finished||local.signal.aborted){await worker.terminate();throw aborted();}
    let params='';
    async function recognize(cell,psm,whitelist=''){
      if(local.signal.aborted||finished)throw aborted();
      if(cell.blank)return {raw:'',confidence:cell.weak?0:100};
      timeout();
      if(params!==psm+'|'+whitelist){
        await worker.setParameters({tessedit_pageseg_mode:psm,user_defined_dpi:'300',tessedit_char_whitelist:whitelist});
        params=psm+'|'+whitelist;
      }
      const data=(await worker.recognize(cell.im,{}, {text:true})).data;
      return {raw:cleanText(data.text),confidence:Math.round(data.confidence||0)};
    }
    let result;
    if(kind==='teachers')result=await scanTeachers(calib,recognize,notify);
    else{
      const headers=await readHeaders(calib,recognize,notify);
      clearTimeout(timer);
      const periods=await reviewHeaders(headers,opts);
      panel();timeout();
      result=await scanDay(calib,periods,options,recognize,notify);
    }
    result.geometry={corners:calib.corners,sourceWidth:calib.source.width,sourceHeight:calib.source.height,
      rectifiedWidth:calib.image.width,rectifiedHeight:calib.image.height,
      columnBoundaries:calib.grid.xs,rowBoundaries:calib.grid.ys};
    return result;
  };
  try{return await Promise.race([task(),fail]);}
  finally{finished=true;clearTimeout(timer);signal?.removeEventListener('abort',stop);local.signal.removeEventListener('abort',onStop);if(worker)await worker.terminate();}
}
