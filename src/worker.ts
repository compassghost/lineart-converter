import {lineartSeries,maxLineRadius} from './lineart-map';

export type Job={id:number;width:number;height:number;data:Uint8ClampedArray;grains:number[]};
export type Reply={id:number;error:string}|{id:number;grain:number;radius:number;lines:Uint8Array};

/** Every thickness of a grain level comes from one sweep; each is sent as soon as it is finished. */
self.onmessage=(event:MessageEvent<Job>)=>{const job=event.data;try{
 for(const grain of job.grains)lineartSeries({width:job.width,height:job.height,data:job.data},1,maxLineRadius,(radius,map)=>self.postMessage({id:job.id,grain,radius,lines:map.evidence} satisfies Reply,{transfer:[map.evidence.buffer]}),grain);
}catch(e){self.postMessage({id:job.id,error:(e as Error).message} satisfies Reply);}};
