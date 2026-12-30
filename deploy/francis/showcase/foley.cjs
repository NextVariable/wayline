// Original non-musical foley: air, mechanical ticks, taps and a notification.
const fs=require('fs'),rate=48000,pcm=Buffer.alloc(4*rate*16.2)
let seed=217,noise=0
function hit(t,d,v,k){
 let prev=0
 for(let j=0;j<rate*d;j++){
 const a=j/rate,x=a/d,idx=(Math.floor(t*rate)+j)*4
 seed=(Math.imul(seed,1664525)+1013904223)>>>0
 const r=seed/2147483648-1
 noise+=((k===1?.008+.06*x:.22))*(r-noise)
 let y=k===1?(noise-prev)*Math.sin(Math.PI*x)**3*5:k===2?Math.sin(6.283*(90-44*x)*a)*Math.exp(-7*x):k===3?(Math.sin(6.283*920*a)+.24*Math.sin(6.283*1847*a))*Math.exp(-7*x):noise*Math.exp(-18*x)
 prev+=.008*(noise-prev)
 for(let ch=0;ch<2;ch++){let i=idx+ch*2;pcm.writeInt16LE(Math.min(30000,Math.max(-30000,pcm.readInt16LE(i)+28000*y*v*(k===1?.55+(ch?x:1-x)*.42:1)*Math.min(1,j/80))),i)}
 }
}
for(let t of [.04,.3,2.08,3.58,4.92,6.57,8.07,8.8,10.7,12.2,14.95])hit(t,.1,.48,0)
for(let t of [1.52,3,4.4,5.54,7.24,10.06,11.65,14.38])hit(t,.74,.36,1)
for(let t of [.29,1.99,3.52,5.94,7.88,8.88,10.84,12.32,14.94])hit(t,.43,.48,2)
for(let i=0;i<12;i++)hit(8.53+i*.05,.042,.22,0)
hit(6.65,.42,.12,3);hit(12.18,.8,.19,3)
fs.writeFileSync('fx.pcm',pcm)
