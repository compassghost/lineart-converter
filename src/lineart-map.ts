/** RGBA pixels, as in ImageData. */
export type Raster={width:number;height:number;data:Uint8ClampedArray};
/** One byte per pixel: 255 is paper, darker is line. */
export type LineMap={width:number;height:number;evidence:Uint8Array};

export const defaultLineRadius=2,maxLineRadius=6;
/** Lightness below this counts as one black: the division would otherwise turn invisible steps there into marks. */
export const blackPoint=12;

/**
 * Grain removal levels; 0 is the plain recipe. `range` is how big a lightness step still counts as
 * grain and is smoothed over, `offset` stops grain in dark areas being magnified by the division, and
 * `floor` turns the faintest remaining marks white.
 */
export const grainLevels=[{range:0,offset:1,floor:0},{range:14,offset:8,floor:14},{range:20,offset:16,floor:24},{range:28,offset:20,floor:32}] as const;

/** Edge-preserving (bilateral) smoothing of a 5 x 5 neighbourhood: grain is averaged away, ink edges stay. */
function smooth(light:Float32Array,width:number,height:number,range:number){
 const out=new Float32Array(light.length),near:[number,number,number][]=[],likeness=Float32Array.from({length:256},(_,d)=>Math.exp(-d*d/(2*range*range)));
 for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)if(x*x+y*y<=4)near.push([x,y,Math.exp(-(x*x+y*y)/(2*1.6*1.6))]);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*width+x,own=light[i];let sum=0,total=0;for(const [dx,dy,w] of near){const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=width||yy>=height)continue;const v=light[yy*width+xx],k=w*likeness[Math.min(255,Math.round(Math.abs(v-own)))];sum+=k*v;total+=k;}out[i]=sum/total;}
 return out;
}

/**
 * Method from the r/Gunpla thread "Creating your own line art for dummies":
 * https://www.reddit.com/r/Gunpla/comments/2e3wpq/creating_your_own_line_art_for_dummies/
 *
 * The Photoshop line extraction recipe (desaturate, duplicate, invert, colour dodge, Minimum) as a
 * soft line map: each pixel's lightness divided by the brightest lightness within `radius`. Flat areas
 * become white whatever their tone; detail darker than its surroundings stays dark, even when faint.
 * One level is added to both sides so that flat pure black turns white like any other flat area.
 *
 * Each disk contains the smaller ones, so one sweep outwards yields every radius from `first` to
 * `last`, smallest first, for the price of the largest.
 */
export function lineartSeries(r:Raster,first:number,last:number,each:(radius:number,map:LineMap)=>void,grain=0){
 const level=grainLevels[grain];if(!level)throw Error('Grain removal level must be a whole number from 0 to 3');
 for(const radius of [first,last])if(!Number.isInteger(radius)||radius<1||radius>maxLineRadius)throw Error('Line filter radius must be a whole number from 1 to 6');
 const {width,height}=r,n=width*height;let light=new Float32Array(n);
 for(let i=0;i<n;i++){const j=i*4,a=r.data[j+3]/255,max=Math.max(r.data[j],r.data[j+1],r.data[j+2]),min=Math.min(r.data[j],r.data[j+1],r.data[j+2]);light[i]=Math.max(blackPoint,(max+min)/2*a+255*(1-a));}
 if(level.range)light=smooth(light,width,height,level.range);
 const brightest=light.slice(),inside=(x:number,y:number,radius:number)=>radius>0?x*x+y*y<=radius*radius+radius*.5:!x&&!y;
 for(let radius=1;radius<=last;radius++){
  const ring:[number,number][]=[];
  for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++)if(inside(x,y,radius)&&!inside(x,y,radius-1))ring.push([x,y]);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*width+x;let best=brightest[i];for(const [dx,dy] of ring){const xx=x+dx,yy=y+dy;if(xx>=0&&yy>=0&&xx<width&&yy<height&&light[yy*width+xx]>best)best=light[yy*width+xx];}brightest[i]=best;}
  if(radius<first)continue;
  const evidence=new Uint8Array(n);for(let i=0;i<n;i++){const v=255*(light[i]+level.offset)/(brightest[i]+level.offset);evidence[i]=Math.round(level.floor?255-Math.max(0,255-v-level.floor)*255/(255-level.floor):v);}
  each(radius,{width,height,evidence});
 }
}

export function lineartMap(r:Raster,radius=defaultLineRadius):LineMap{
 let map:LineMap|undefined;lineartSeries(r,radius,radius,(_,m)=>{map=m;});return map!;
}
