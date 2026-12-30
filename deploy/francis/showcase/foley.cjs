// Original non-musical foley: air, mechanical ticks, taps and a notification.
const fs=require('fs'),rate=48000,pcm=Buffer.alloc(4*rate*21)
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
for(let t of [.03,.52,2.47,2.94,3.38,4.4,5,6.54,7.51,8.5,9,10,11,12.5,14.95,15.45,19])hit(t,.11,.42,0)
for(let t of [1.85,3.81,5.79,6.81,8.24,10.22,12.25,14.24,18.23])hit(t,.64,.32,1)
for(let t of [0,2.4,4.25,6.4,8.94,10.1,10.86,12.99,14.98,19])hit(t,.42,.38,2)
for(let i=0;i<12;i++)hit(12.52+i*.04,.042,.21,0)
hit(10.06,.44,.09,3);hit(14.99,.75,.16,3);hit(19,.64,.1,3)
fs.writeFileSync('fx.pcm',pcm)
