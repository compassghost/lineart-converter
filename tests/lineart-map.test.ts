import {describe,it,expect} from 'vitest';
import {blackPoint,lineartMap,lineartSeries,type Raster} from '../src/lineart-map';

const W=80,H=60;
const picture=(tone:(x:number,y:number)=>number,alpha=255):Raster=>{const data=new Uint8ClampedArray(W*H*4);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const v=tone(x,y);data.set([v,v,v,alpha],(y*W+x)*4);}return {width:W,height:H,data};};

describe('line map',()=>{
 it('turns flat areas of any tone white, including pure black and transparency',()=>{
  for(const tone of [0,40,128,255])expect(lineartMap(picture(()=>tone)).evidence.every(v=>v===255)).toBe(true);
  expect(lineartMap(picture(()=>0,0)).evidence.every(v=>v===255)).toBe(true);
 });
 it('keeps a faint line on a mid tone darker than its surroundings',()=>{
  const map=lineartMap(picture((_,y)=>y===30?60:150));
  expect(map.evidence[30*W+40]).toBeLessThan(110);expect(map.evidence[20*W+40]).toBe(255);
 });
 it('ignores invisible steps inside solid black and still outlines it',()=>{
  const map=lineartMap(picture((x,y)=>x>=20&&x<60&&y>=15&&y<45?((x*7+y*13)%5):200));
  for(let y=18;y<42;y++)for(let x=23;x<57;x++)expect(map.evidence[y*W+x]).toBe(255);
  expect(map.evidence[30*W+20]).toBeLessThan(40);
 });
 it('rejects an unusable radius',()=>{for(const radius of [0,1.5,7,NaN])expect(()=>lineartMap(picture(()=>255),radius)).toThrow(/radius/);});
});
describe('all radii from one sweep',()=>{
 it('matches a direct search of each whole disk',()=>{
  const r=picture((x,y)=>(x*37+y*91+x*y*13)%256),seen:number[]=[];
  lineartSeries(r,1,6,(radius,map)=>{seen.push(radius);
   for(const [x,y] of [[0,0],[1,58],[40,30],[79,59]]){let best=0;for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){const xx=x+dx,yy=y+dy;if(dx*dx+dy*dy<=radius*radius+radius*.5&&xx>=0&&yy>=0&&xx<W&&yy<H)best=Math.max(best,blackPoint,r.data[(yy*W+xx)*4]);}
    expect(map.evidence[y*W+x]).toBe(Math.round(255*(Math.max(blackPoint,r.data[(y*W+x)*4])+1)/(best+1)));}
  });
  expect(seen).toEqual([1,2,3,4,5,6]);
 });
});
describe('grain removal',()=>{
 // A dark, grainy surface crossed by one ink line.
 const grainy=picture((x,y)=>y===30||y===31?4:60+((x*7919+y*104729+x*y*31)%17)-8);
 const at=(grain:number)=>{let map!:Uint8Array;lineartSeries(grainy,2,2,(_,m)=>{map=m.evidence;},grain);const flat=map.subarray(5*W,20*W),marked=flat.reduce((n,v)=>n+(v<235?1:0),0)/flat.length;return {marked,line:map[30*W+40]};};
 it('clears speckle from a dark surface and keeps the ink line',()=>{
  const none=at(0),medium=at(2);expect(none.marked).toBeGreaterThan(.2);expect(medium.marked).toBeLessThan(.01);expect(medium.line).toBeLessThan(120);
 });
 it('leaves the plain recipe alone at level 0 and rejects unknown levels',()=>{
  expect(at(0).line).toBe(lineartMap(grainy,2).evidence[30*W+40]);expect(()=>at(4)).toThrow(/Grain/);
 });
});
