// Drives the built single-file site in a hidden window. Set IMPULSE_TRACE_FIXTURE to try a real picture.
const {_electron:electron}=require('@playwright/test');const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const root=path.resolve(__dirname,'..'),page_=path.join(root,'index.html'),fixture=process.env.IMPULSE_TRACE_FIXTURE,name=process.env.IMPULSE_TEST_NAME||'sample',out=path.join(root,'test-results','lineart-site');await fs.mkdir(out,{recursive:true});
 const env={...process.env,CUDA_VISIBLE_DEVICES:''};delete env.ELECTRON_RUN_AS_NODE;
 const app=await electron.launch({args:[path.join(__dirname,'test-main.cjs')],env});const page=await app.firstWindow();const errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))requests.push(r.url());});
 const settled=async()=>{await page.waitForFunction(()=>document.querySelector('#status').getAttribute('aria-busy')==='false',null,{timeout:60000,polling:100});assert.equal(await page.locator('#png').isDisabled(),false,await page.locator('#status').textContent());};
 const sized=(width,height)=>page.waitForFunction(([w,h])=>{const c=document.querySelector('#filtered');return c.width===w&&c.height===h&&!document.querySelector('#sheet').hidden;},[width,height]);
 // The prompt must be gone, nothing extra written, and the two pictures share the space: side by side, or stacked when narrow.
 const tidy=async()=>{assert.equal(await page.locator('#empty').isVisible(),false,'prompt must go once there is a picture');assert.equal(await page.locator('#status').textContent(),'');const g=await page.evaluate(()=>{const box=s=>document.querySelector(s).getBoundingClientRect(),s=box('#stage'),a=box('#source'),b=box('#filtered'),stacked=innerWidth<=700;return {stacked,order:stacked?a.bottom<=b.y:a.right<=b.x,dx:(a.x+b.right)/2-s.x-s.width/2,dy:(a.y+b.bottom)/2-s.y-s.height/2,inside:a.x>=s.x&&a.y>=s.y&&b.right<=s.right+1&&b.bottom<=s.bottom+1,even:Math.abs(a.width-b.width)<=1&&Math.abs(a.height-b.height)<=1,shown:a.width>100&&a.height>100};});assert.ok(g.order&&g.inside&&g.even&&g.shown&&Math.abs(g.dx)<=1&&Math.abs(g.dy)<=1,JSON.stringify(g));};
 try{
  assert.equal(await fs.readFile(page_,'utf8'),await fs.readFile(path.join(root,'docs','index.html'),'utf8'),'root and docs pages must match');
  // Save downloads straight into the results folder and remember how each one ended.
  await app.evaluate(({session},dir)=>{globalThis.downloads=[];session.defaultSession.on('will-download',(_,item)=>{item.setSavePath(dir+(process.platform==='win32'?'\\':'/')+item.getFilename());item.once('done',(_,state)=>globalThis.downloads.push(item.getFilename()+' '+state));});},out);
  await page.goto(pathToFileURL(page_).href);assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().some(w=>w.isVisible())),false);
  assert.equal(await page.title(),'Lineart Converter');assert.equal(await page.locator('#credit').getAttribute('href'),'https://www.reddit.com/r/Gunpla/comments/2e3wpq/creating_your_own_line_art_for_dummies/');assert.equal(await page.locator('#empty').isVisible(),true);assert.equal(await page.locator('#png').isDisabled(),true);assert.equal(await page.locator('#unbuilt').count(),0,'the script must remove the unbuilt notice');
  let picture=fixture;
  if(!picture){const url=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=420;c.height=300;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,420,300);x.fillStyle='#9aa4bd';x.strokeStyle='#161616';x.lineWidth=2;x.beginPath();x.moveTo(60,60);x.lineTo(340,40);x.lineTo(370,220);x.lineTo(90,260);x.closePath();x.fill();x.stroke();for(let i=0;i<5;i++){x.beginPath();x.moveTo(120,100+i*14);x.lineTo(300,92+i*14);x.stroke();}return c.toDataURL('image/png');});picture=path.join(out,'sample.png');await fs.writeFile(picture,Buffer.from(url.slice(22),'base64'));}
  const start=Date.now();await page.locator('#file').setInputFiles(picture);await settled();console.log(`all thicknesses: ${((Date.now()-start)/1000).toFixed(1)} s`);await tidy();
  const measure=()=>page.evaluate(()=>{const c=document.querySelector('#filtered'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let dark=0,light=0,sum=0;for(let i=0;i<d.length;i+=4){if(d[i]<128)dark++;if(d[i]>240)light++;sum+=d[i];}return {dark,light,sum,width:c.width,height:c.height};});
  const two=await measure();assert.ok(two.dark>50&&two.light>two.dark,JSON.stringify(two));
  await page.screenshot({path:path.join(out,name+'-page.png')});
  // Every thickness is already cached: switching must redraw at once, without filtering again.
  const sums=[];for(const radius of ['1','2','3','4','5','6']){await page.locator('#thickness').fill(radius);assert.equal(await page.locator('#status').getAttribute('aria-busy'),'false');sums.push((await measure()).sum);}
  assert.ok(sums.every((v,i)=>!i||v<=sums[i-1])&&sums[5]<sums[0],'a thicker setting should darken more: '+sums);
  await page.locator('#thickness').focus();await page.keyboard.press('ArrowRight');assert.equal(await page.locator('#thickness').inputValue(),'6');await page.locator('#thickness').fill('2');assert.equal((await measure()).sum,two.sum);
  // Every grain level is cached too; more removal never darkens the picture, and level 0 is unchanged.
  const grains=[];for(const level of ['1','2','3']){await page.locator('#grain').fill(level);assert.equal(await page.locator('#status').getAttribute('aria-busy'),'false');await page.screenshot({path:path.join(out,name+'-grain-'+level+'.png')});grains.push(await measure());}
  assert.ok(grains[0].sum>two.sum&&grains[1].sum>grains[0].sum&&grains[2].sum>=grains[1].sum&&grains[2].dark>20,JSON.stringify(grains));
  await page.locator('#grain').fill('0');assert.equal((await measure()).sum,two.sum);
  assert.equal(await page.locator('#source').isVisible(),true);assert.equal(await page.locator('#filtered').isVisible(),true);
  const base=path.basename(picture).replace(/\.[^.]*$/,''),pngFile=path.join(out,base+'-lines-thickness-2.png');
  const wait=async file=>{for(let i=0;i<150;i++){try{if((await fs.stat(file)).size>100)return;}catch{}await new Promise(r=>setTimeout(r,100));}throw Error('No download: '+file+' | events: '+JSON.stringify(await app.evaluate(()=>globalThis.downloads)));};
  await fs.rm(pngFile,{force:true});await page.locator('#png').click();await wait(pngFile);
  const png=await fs.readFile(pngFile);assert.equal(png.subarray(1,4).toString(),'PNG');assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[two.width,two.height]);console.log('Download:',png.length,'bytes of PNG');
  // The transparent download is pure black everywhere, with the line darkness as opacity.
  const clearFile=path.join(out,base+'-lines-thickness-2-transparent.png');await fs.rm(clearFile,{force:true});await page.locator('#cutout').click();await wait(clearFile);
  let wrong=-1;for(let i=0;i<20&&wrong!==0;i++){await new Promise(r=>setTimeout(r,200));wrong=await page.evaluate(async data=>{try{const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0)),image=await createImageBitmap(new Blob([bytes],{type:'image/png'})),shown=document.querySelector('#filtered');if(image.width!==shown.width||image.height!==shown.height)return -2;const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const x=c.getContext('2d');x.drawImage(image,0,0);const a=x.getImageData(0,0,c.width,c.height).data,b=shown.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let j=0;j<a.length;j+=4)if(a[j]||a[j+1]||a[j+2]||a[j+3]!==255-b[j])n++;return n;}catch{return -3;}},(await fs.readFile(clearFile)).toString('base64'));}
  assert.equal(wrong,0,'transparent PNG must be black with matching opacity');console.log('Transparent download: black channels, opacity matches the line image');
  // Dropping a file replaces the picture; something that is not a picture is reported and keeps the page usable.
  await page.evaluate(()=>{const t=new DataTransfer();t.items.add(new File(['not a picture'],'notes.png',{type:'image/png'}));dispatchEvent(new DragEvent('drop',{dataTransfer:t,cancelable:true}));});
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('could not be read'));assert.equal(await page.locator('#png').isDisabled(),false);
  // Pasting is simulated so the test never touches the real clipboard.
  const paste=()=>page.evaluate(()=>{const c=document.createElement('canvas');c.width=200;c.height=120;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,200,120);x.fillStyle='#111';x.fillRect(20,60,160,2);return new Promise(done=>c.toBlob(blob=>{const t=new DataTransfer();t.items.add(new File([blob],'image.png',{type:'image/png'}));dispatchEvent(new ClipboardEvent('paste',{clipboardData:t,cancelable:true}));done();},'image/png'));});
  await paste();await sized(200,120);await settled();await tidy();
  await page.evaluate(()=>{const t=new DataTransfer();t.setData('text/plain','hello');dispatchEvent(new ClipboardEvent('paste',{clipboardData:t,cancelable:true}));});
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('No picture on the clipboard'));
  await page.evaluate(()=>{const c=document.createElement('canvas');c.width=160;c.height=100;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,160,100);x.fillStyle='#111';x.fillRect(80,10,2,80);return new Promise(done=>c.toBlob(blob=>{Object.defineProperty(navigator.clipboard,'read',{configurable:true,value:async()=>[{types:['text/html','image/png'],getType:async()=>blob}]});done();},'image/png'));});
  await page.locator('#paste').click();await sized(160,100);await settled();await tidy();
  await page.evaluate(()=>{Object.defineProperty(navigator.clipboard,'read',{configurable:true,value:async()=>{throw new DOMException('denied','NotAllowedError');}});});
  await page.locator('#paste').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('did not allow'));
  console.log('Paste: keyboard event, button, non-picture and refusal handled');
  // A new picture clears the message.
  await paste();await sized(200,120);await settled();
  await page.setViewportSize({width:900,height:600});await tidy();
  await page.setViewportSize({width:390,height:780});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'narrow layout scrolls sideways');await tidy();await page.screenshot({path:path.join(out,name+'-narrow.png')});
  assert.equal((await page.locator('#local').textContent()).trim(),'All image processing is done locally on your device.');
  assert.ok(await page.evaluate(()=>document.querySelector('#local').getBoundingClientRect().bottom<=document.querySelector('#choose').getBoundingClientRect().top),'banner must sit above Choose picture');
  assert.equal((await page.locator('#tagline').textContent()).trim(),'Convert images into black and white line art that you can color in yourself. NOT GENERATIVE AI.');
  // The note sits at the bottom left and leads to the explanation page.
  await page.setViewportSize({width:1280,height:860});
  assert.match(await page.locator('#about').textContent(),/entirely mathematical.*not generative AI/s);assert.equal(await page.locator('#about a').getAttribute('href'),'how-it-works.html');
  assert.ok(await page.evaluate(()=>{const a=document.querySelector('#about').getBoundingClientRect(),s=document.querySelector('aside').getBoundingClientRect();return s.x===0&&s.bottom-a.bottom<=40;}),'note must sit at the bottom of the left panel');
  await page.screenshot({path:path.join(out,name+'-note.png')});
  const how=path.join(root,'how-it-works.html');assert.equal(await fs.readFile(how,'utf8'),await fs.readFile(path.join(root,'docs','how-it-works.html'),'utf8'));
  await page.goto(pathToFileURL(how).href);assert.equal(await page.locator('h1').textContent(),'How it works');await page.screenshot({path:path.join(out,'how-it-works.png'),fullPage:true});
  await page.setViewportSize({width:390,height:780});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'explanation page scrolls sideways');
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);console.log('PASS:',name);
 }finally{await app.evaluate(({app})=>app.exit(0)).catch(()=>{});}
})().catch(e=>{console.error(e);process.exitCode=1;});
