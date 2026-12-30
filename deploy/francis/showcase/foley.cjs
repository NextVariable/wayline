// Original non-musical foley: air, mechanical ticks, taps and a notification.
const fs=require('fs'),rate=48000,pcm=Buffer.alloc(4*rate*22.1)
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
for(let n of [0,.58,3.28,3.43,3.58,5.45,5.88,6.92,10.82,13.37,16,19.88])hit(n,.12,.54,0)
for(let n of [2.4,4.24,6.34,10.06,12.2,15.14,18.91])hit(n,.9,.34,1)
for(let n of [.1,3.3,5.2,7.04,10.94,13.41,16.03,19.98])hit(n,.53,.42,2)
for(let i=0;i<12;i++)hit(12.38+i*.08,.055,.34,0)
hit(16.07,.86,.19,3)
fs.writeFileSync('fx.pcm',pcm)
