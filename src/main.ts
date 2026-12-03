/// <reference types="vite/client" />
import FilterWorker from './worker?worker&inline';
import type {Job,Reply} from './worker';
import {grainLevels,maxLineRadius} from './lineart-map';

const get=<T extends Element=HTMLInputElement>(s:string)=>document.querySelector<T>(s)!;
const stage=get<HTMLElement>('#stage'),sheet=get<HTMLElement>('#sheet'),status=get<HTMLElement>('#status');
const source=get<HTMLCanvasElement>('#source'),filtered=get<HTMLCanvasElement>('#filtered');
const file=get('#file'),thickness=get('#thickness'),grain=get('#grain');
const pngButton=get<HTMLButtonElement>('#png'),cutoutButton=get<HTMLButtonElement>('#cutout'),empty=get<HTMLElement>('#empty');

get<HTMLElement>('#unbuilt').remove();
let picture:ImageBitmap|undefined,name='lineart',worker:Worker|undefined,revision=0,timer:ReturnType<typeof setTimeout>|undefined;
/** Line images by "grain:thickness", and the grain levels the running job will deliver. */
const cache=new Map<string,Uint8Array>();let shown='',pending:number[]=[];
const busy=(on:boolean)=>status.setAttribute('aria-busy',String(on));
/** Text appears only when something has gone wrong. */
const say=(message:string)=>{status.textContent=message;};

/** Draws the chosen thickness (the filter radius) and grain level from the cache once it is there; no filtering happens here. */
function show(){
 const wanted=`${grain.value}:${thickness.value}`,lines=cache.get(wanted);
 pngButton.disabled=cutoutButton.disabled=!lines;
 if(!lines||shown===wanted)return;
 const pixels=new ImageData(filtered.width,filtered.height);for(let i=0;i<lines.length;i++){const v=lines[i],j=i*4;pixels.data[j]=pixels.data[j+1]=pixels.data[j+2]=v;pixels.data[j+3]=255;}filtered.getContext('2d')!.putImageData(pixels,0,0);shown=wanted;
}

/** Runs for a new picture, which replaces the running job and empties the cache. */
function run(){
 if(!picture)return;
 const current=++revision;busy(true);cache.clear();shown='';pngButton.disabled=cutoutButton.disabled=true;say('');worker?.terminate();clearTimeout(timer);
 const failed=(message:string)=>{say(message);busy(false);};
 timer=setTimeout(()=>{try{
  // The line images keep the picture's own size.
  const {width,height}=picture!;
  for(const canvas of [source,filtered]){canvas.width=width;canvas.height=height;}
  const context=source.getContext('2d',{willReadFrequently:true})!;context.fillStyle='#fff';context.fillRect(0,0,width,height);context.drawImage(picture!,0,0);
  sheet.hidden=false;empty.hidden=true;
  const data=context.getImageData(0,0,width,height).data;
  // The chosen grain level comes first. Very large pictures keep only that one, to save memory.
  const chosen=Number(grain.value);pending=width*height>12_000_000?[chosen]:[chosen,...grainLevels.map((_,i)=>i).filter(i=>i!==chosen)];
  worker=new FilterWorker();
  worker.onerror=()=>{if(current===revision)failed('Filtering failed. The picture may be too large for this device.');};
  worker.onmessage=(event:MessageEvent<Reply>)=>{const reply=event.data;if(reply.id!==revision)return;
   if('error' in reply){failed(reply.error);return;}
   cache.set(`${reply.grain}:${reply.radius}`,reply.lines);show();
   if(cache.size===maxLineRadius*pending.length){busy(false);worker?.terminate();}
  };
  const job:Job={id:current,width,height,data,grains:pending};
  worker.postMessage(job,[data.buffer]);
 }catch(e){failed((e as Error).message);}},60);
}

async function open(blob:Blob,label:string){
 try{
  if(blob.size>40*1024*1024)throw Error('Choose a picture smaller than 40 MB.');
  const next=await createImageBitmap(blob);
  if(next.width*next.height>64_000_000){next.close();throw Error('Choose a picture under 64 megapixels.');}
  picture?.close();picture=next;name=label.replace(/\.[^.]*$/,'')||'lineart';run();
 }catch(e){say(e instanceof DOMException?'That file could not be read as a picture.':(e as Error).message);}
}

function save(blob:Blob,filename:string){const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10_000);}
function download(canvas:HTMLCanvasElement,suffix=''){canvas.toBlob(blob=>{if(blob)save(blob,`${name}-lines-thickness-${thickness.value}${grain.value==='0'?'':`-grain-${grain.value}`}${suffix}.png`);},'image/png');}
pngButton.onclick=()=>download(filtered);
/** Black ink on nothing, ready to colour underneath: darkness becomes opacity, so over white it matches the line image. */
cutoutButton.onclick=()=>{
 const lines=cache.get(shown);if(!lines)return;
 const canvas=document.createElement('canvas');canvas.width=filtered.width;canvas.height=filtered.height;
 const pixels=new ImageData(canvas.width,canvas.height);for(let i=0;i<lines.length;i++)pixels.data[i*4+3]=255-lines[i];
 canvas.getContext('2d')!.putImageData(pixels,0,0);download(canvas,'-transparent');
};

get<HTMLButtonElement>('#choose').onclick=()=>file.click();
file.onchange=()=>{const f=file.files?.[0];if(f)void open(f,f.name);file.value='';};
const noPicture='No picture on the clipboard.';
const isPicture=(type:string)=>type.startsWith('image/');
addEventListener('paste',e=>{
 const data=e.clipboardData;if(!data)return;
 // Some sources list a copied image only among the items, not the files.
 const found=[...data.files].find(f=>isPicture(f.type))??[...data.items].find(i=>i.kind==='file'&&isPicture(i.type))?.getAsFile();
 if(found){e.preventDefault();void open(found,'pasted');}
 else say(noPicture);
});
get<HTMLButtonElement>('#paste').onclick=async()=>{
 if(!navigator.clipboard?.read){say('Press Ctrl+V to paste in this browser.');return;}
 try{
  for(const item of await navigator.clipboard.read()){const type=item.types.find(isPicture);if(type){await open(await item.getType(type),'pasted');return;}}
  say(noPicture);
 }catch{say('The browser did not allow clipboard access. Press Ctrl+V.');}
};
addEventListener('dragover',e=>{e.preventDefault();stage.classList.add('over');});
addEventListener('dragleave',e=>{if(!e.relatedTarget)stage.classList.remove('over');});
addEventListener('drop',e=>{e.preventDefault();stage.classList.remove('over');const f=e.dataTransfer?.files[0];if(f)void open(f,f.name);else say('That drag carried a link, not a picture file.');});

thickness.oninput=()=>{if(picture)show();};
grain.oninput=()=>{if(!picture)return;if(!pending.includes(Number(grain.value)))run();else show();};
