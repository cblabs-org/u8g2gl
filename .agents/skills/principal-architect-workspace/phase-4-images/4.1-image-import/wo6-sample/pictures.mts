import { writeFileSync } from 'node:fs';
import { guessSettings } from '/Users/mcneillm/Documents/Projects/.worktrees/U8G2GL/data-row-lost-names-b01c7f/designer/src/image-import/guess.ts';
import { resample } from '/Users/mcneillm/Documents/Projects/.worktrees/U8G2GL/data-row-lost-names-b01c7f/designer/src/image-import/resample.ts';
import { reduce } from '/Users/mcneillm/Documents/Projects/.worktrees/U8G2GL/data-row-lost-names-b01c7f/designer/src/image-import/reduce.ts';
import { writeXbm, findByteArrays, arrayToXbm } from '/Users/mcneillm/Documents/Projects/.worktrees/U8G2GL/data-row-lost-names-b01c7f/cli/src/core/images/index.ts';
const out = '/Users/mcneillm/Documents/Projects/.worktrees/U8G2GL/data-row-lost-names-b01c7f/.agents/skills/principal-architect-workspace/phase-4-images/4.1-image-import/board-test/ui/images/';
function pic(w:number,h:number,f:(x:number,y:number)=>number[]){const rgba=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++)rgba.set(f(x,y),(y*w+x)*4);return{width:w,height:h,rgba};}
// A landscape: sky, sun, two hills.
const c=(v:number)=>Math.max(0,Math.min(255,Math.round(v)));
const photo=pic(640,640,(x,y)=>{const hill1=420-180*Math.exp(-(((x-170)/130)**2));const hill2=520-150*Math.exp(-(((x-470)/190)**2));
 if(y>hill2)return[30,26,34,255];if(y>hill1)return[c(95-(y-hill1)/6),c(85-(y-hill1)/6),c(110-(y-hill1)/6),255];
 const d=Math.hypot(x-420,y-190);const g=40+y*0.34+ (d<70?255:255*Math.exp(-(d-70)/60));return[c(g+20),c(g),c(g-10),255];});
// A dark logo on transparency: a ring and a bolt.
const logo=pic(640,640,(x,y)=>{const d=Math.hypot(x-320,y-320);const inBolt=(x>250+ (y-150)*-0.1)&&((y>130&&y<345&&x>370-(y-130)*0.65&&x<440-(y-130)*0.45)||(y>=300&&y<510&&x>270+(y-300)*0.0&&x<430-(y-300)*0.72&&x>225));return (d<310&&d>255)||inBolt?[20,40,110,255]:[0,0,0,0];});
const save=(n:string,p:any,size:number,o:object={})=>{const s={...guessSettings(p,{width:size,height:size}),...o};const g=resample(p,s.crop,s.width,s.height);const i=reduce(g,s);writeFileSync(out+n+'.xbm',writeXbm(n,i));console.log(n,s.method,s.invert,i.width,i.height);};
save('logo',logo,64);
save('photo',photo,64);
for(const m of ['threshold','floyd-steinberg','atkinson','ordered'])save(m.split('-')[0],photo,52,{method:m});
const code='// smile, 16x16px\nconst unsigned char smile [] PROGMEM = {0x07,0xe0,0x18,0x18,0x20,0x04,0x40,0x02,0x44,0x22,0x84,0x21,0x84,0x21,0x80,0x01,0x80,0x01,0x90,0x09,0x88,0x11,0x47,0xe2,0x40,0x02,0x20,0x04,0x18,0x18,0x07,0xe0};';
const a=findByteArrays(code)[0]!;console.log(a.name,a.size);writeFileSync(out+'smile.xbm',writeXbm('smile',arrayToXbm(a.bytes,16,16,'row-msb') as any));
