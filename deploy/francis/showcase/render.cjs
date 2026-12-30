const {createCanvas,loadImage}=require('@napi-rs/canvas'),fs=require('fs')
const cv=createCanvas(1280,720),c=cv.getContext('2d'),ink='#102a46',blue='#0b60ed',paper='#f6f8f7',jade='#087a69',gold='#fdc860',pi=Math.PI
let t,screen
const clip=x=>Math.max(0,Math.min(x,1)),ease=x=>{x=clip(x);return x*x*x*(10+x*(6*x-15))},step=(a,b)=>ease((t-a)/(b-a)),mix=(a,b,f)=>a+(b-a)*f
function group(x,y,z,angle,fn,alpha=1){if(alpha<=0)return;c.save();c.globalAlpha*=alpha;c.translate(x,y);c.scale(z,z);c.rotate(angle);fn();c.restore()}
function txt(s,x,y,size,color=ink,w=600,align='left'){c.fillStyle=color;c.font=w+' '+size+'px "Inter","Noto Sans CJK JP"';c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y)}
function rect(x,y,w,h,r,col){c.fillStyle=col;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
function dot(x,y,r,col){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,2*pi);c.fill()}
function line(pts,width,col){c.strokeStyle=col;c.lineWidth=width;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke()}
function lift(fn){c.save();c.shadowColor='#12294226';c.shadowBlur=38;c.shadowOffsetY=16;fn();c.restore()}
function word(s,x,y,size,col,at){let left=x;for(let i=0;i<s.length;i++){let v=step(at+i*.032,at+.34+i*.032);group(left,y+(1-v)*44,1,0,()=>txt(s[i],0,0,size,col,700),v);left+=size}}
function logo(x,y,z,col){group(x,y,z,0,()=>{line([[0,-12],[15,-18],[31,-12],[47,-18],[47,12],[31,18],[15,12],[0,18],[0,-12]],3,col);line([[15,-18],[15,3]],3,col);line([[31,-12],[31,18]],3,col);txt('Wayline',62,1,38,col,700)})}
const red='#ff724c',navy='#07172b',white='#fff',mint='#71edce'
const mid=(s,x,y,z,col=ink)=>txt(s,x,y,z,col,700,'center')
const inAt=(a,d=.34)=>step(a,a+d)
const sky='#e4eeff',gray='#51677c',aqua='#008572',amber='#d55723',tau=pi*2
const out=(x,d=.42)=>1-inAt(x,d)
const ctr=(s,y,z,col=ink)=>mid(s,640,y,z,col)
function over(alpha,fn){group(0,0,1,0,fn,alpha)}
function circle(x,y,r,col,w=2,a=0,b=tau){c.beginPath();c.arc(x,y,r,a,b);c.lineWidth=w;c.strokeStyle=col;c.stroke()}
function icon(i,x,y,z,col){
 group(x,y,z,0,()=>{
 const l=p=>line(p,3,col)
 if(i===0){l([[-16,11],[-16,-13],[-11,-18],[12,-18],[16,-13],[16,11],[-16,11]]);l([[-15,-2],[15,-2]]);for(let s of [-1,1]){dot(s*9,5,2,col);l([[s*9,12],[s*15,19]])}}
 if(i===1){l([[-17,-13],[17,-13],[17,16],[-17,16],[-17,-13]]);l([[-16,-4],[16,-4]]);for(let s of [-1,1])l([[s*9,-18],[s*9,-9]]);l([[-6,6],[-2,10],[7,2]])}
 if(i===2){l([[-19,-14],[-19,15],[-19,6],[19,6],[19,15],[19,-5],[-2,-5],[-2,6]]);dot(-11,-1,4,col)}
 },1)
}
function sphere(x,y,z){
 group(x,y,z,t*.18,()=>{
 for(let j=0;j<11;j++){
 c.save();c.rotate(j*.27);c.scale(1,.28+.17*Math.sin(t*2+j*.4));circle(0,0,177+j*6,'#9cbefa',1.2);let a=t*1.8+j*2.32;circle(0,0,177+j*6,j%3?blue:aqua,4,a,a+.42);c.restore()
 }
 let g=c.createRadialGradient(-37,-51,4,0,0,106);g.addColorStop(0,'#c6fbff');g.addColorStop(.35,'#57b1ff');g.addColorStop(.8,blue);g.addColorStop(1,'#072891');dot(0,0,106,g)
 for(let j=0;j<27;j++){let b=(t*.5+j/27)%1,k=2*b-1,r=Math.sqrt(1-k*k)*104
 c.beginPath();c.ellipse(0,k*97,r,r*.34,.1,0,pi);c.strokeStyle='#d4fbff73';c.lineWidth=1.5;c.stroke()}
 },1)
}
function dots(k){
 for(let i=0;i<165;i++){let a=i*2.4+t*(.16+i%4*.05),r=(50+i*2.7)*(1+k*3),x=936+r*Math.cos(a),y=362+r*Math.sin(a)*.78;dot(x,y,1+i%3,i%5?'#a0bae6':'#4992ed')}
}
const data=[['Gmail  ·  高铁订单','苏州 → 上海','09:10','上海站',blue],['Google 日历','客户拜访','17:20','张江科学之门',aqua],['Gmail  ·  酒店订单','当晚入住','今晚','浦东酒店',amber]]
function base(){rect(0,0,1280,720,0,'#f6f9fd')
 for(let i=0;i<38;i++)for(let j=0;j<20;j++)dot(36*i+12,36*j+14,1.1,'#dae4f0')}
function agentScene(){
 let p=inAt(2.54,.8)
 dots(p)
 group(76-800*p,333,1,0,()=>{
 logo(0,-154,1.65,ink)
 txt('你的个人出行智能体',0,-31,68,ink,800)
 txt('Personal Agent',0,51,45,blue,650)
 let f=inAt(.44);line([[0,118],[500*f,118]],2,'#c2d4eb')
 over(f,()=>txt('整理行程，盯住路况，提醒你出发。',0,173,31,gray,550))
 })
 sphere(936-296*p,358,.86+.07*t+p*3.2)
 for(let i=0;i<3;i++){
 let a=i*tau/3-1.71+.48*t+i*.04,x=936+247*Math.cos(a),y=358+241*Math.sin(a)
 group(x,y,1+.15*Math.sin(a)+p*3,0,()=>{dot(0,0,39,white);circle(0,0,39,'#c3d8f7');icon(i,0,0,1.06,data[i][4])},1-p)
 }
}
function itinerary(){
 const a=inAt(2.85,.53),b=inAt(5.34,.87),q=inAt(8,.9)
 group(640,360,.56+.44*a+.017*(t-3)+q*2.45,-.045*(1-a),()=>{
 group(0,-205-54*b,1,0,()=>{mid('授权后，Wayline 读取日历和订单',0,0,46);mid('只读同步',0,64,25,gray)},1-inAt(5.25,.36))
 group(0,-216+38*(1-b),1,0,()=>mid('早间简报  ·  今天去上海',0,0,43),inAt(5.61,.38))
 let draw=inAt(5.6,.9)
 line([[-345,-52],[-345+690*draw,-52]],4,blue)
 for(let j=0;j<3;j++){
 let m=inAt(2.89+j*.53,.48),d=data[j],x=(j-1)*(370-25*b)
 group(x,66+160*(1-m)+5*b, .84+.16*m-.2*b,(j-1)*.046*(1-b)+.35*(1-m),()=>{
 lift(()=>rect(-161,-134,322,268,25,white))
 icon(j,-118,-87,.68,d[4]);txt(d[0],-88,-87,20,gray)
 line([[-135,-51],[135,-51]],1.5,'#d6e2f1')
 mid(d[1],0,-7,33);mid(d[2],0,58,51,d[4]);mid(d[3],0,103,22,gray)
 },m*(1-q))
 }
 for(let j=0;j<3;j++){
  let x=(j-1)*345,v=inAt(5.51+.28*j,.31)
  over(v*(1-q),()=>{dot(x,-53,11,white);circle(x,-53,10,data[j][4],5);mid(['上午','下午','晚上'][j],x,-99,23,gray)})
 }
 group(0,242,1,0,()=>{rect(-317,-32,634,64,32,ink);mid('下一场拜访，几点从西岸走？',0,0,30,white)},inAt(6.33,.32)*(1-q))
 },a*out(8.2,.4))
}
function route(){
 const r=inAt(8.13,.59),zoom=inAt(9.12,.77),back=inAt(11.25,.68),s=zoom-back
 group(640,353,.42+.53*r+.42*s,.13*(1-r)-.034*s,()=>{
 c.translate(-172*s,0);lift(()=>rect(-612,-330,1224,660,22,white))
 c.beginPath();c.roundRect(-612,-330,1224,660,22);c.clip();c.drawImage(screen,-612,-330)
 let pts=[[-122,34],[-50,8],[-25,100],[93,94],[281,29],[366,14],[506,-44],[500,-85]],v=inAt(9.4,1.6)*7
 let j=Math.min(6,Math.floor(v)),u=v-j,h=[mix(pts[j][0],pts[j+1][0],u),mix(pts[j][1],pts[j+1][1],u)]
 over(s,()=>{line([...pts.slice(0,j+1),h],6,blue);dot(...h,11,white);dot(...h,7,blue);circle(...h,16+18*((t*2)%1),blue,2)})
 },r)
 group(640,101,1,0,()=>{rect(-317,-36,634,72,36,navy);mid('西岸会展中心   →   张江科学之门',0,0,31,white)},s)
 group(640,584+90*(1-back),1,0,()=>{lift(()=>rect(-477,-76,954,152,28,white));txt('17:20 开会',-420,-23,35);txt('车程 27 分钟，预留 10 分钟',-420,30,26,gray)
 txt('16:43 出发',-10,0,39,blue);let tap=inAt(12.98,.24)
 rect(229,-41,212,82,18,tap>.5?aqua:blue);mid(tap>.5?'跟踪中':'确认跟踪',335,0,31,white)
 group(340+95*(1-inAt(12.1,.7)),21+89*(1-inAt(12.1,.7)),1-.23*inAt(12.88,.16),-.19,()=>{c.beginPath();c.moveTo(0,0);c.lineTo(4,44);c.lineTo(15,30);c.lineTo(35,30);c.closePath();c.fillStyle=white;c.fill();c.lineWidth=3;c.strokeStyle=ink;c.stroke()},inAt(12.06,.15)*out(13.2,.24));over(inAt(12.97,.12)*out(13.21,.33),()=>circle(335,0,10+90*inAt(12.96,.64),white,4))
 },back)
 dot(975,584,1250*inAt(13.5,.63),navy)
}
function traffic(){
 const p=inAt(13.75,.57),slow=inAt(16.03,.76),fix=inAt(18.1,.6)
 rect(0,0,1280,720,0,navy)
 for(let j=-12;j<=12;j++){
 let u=(j+12)/24;c.beginPath();c.moveTo(-30,373+j*14);c.bezierCurveTo(340,90+j*17,660+100*Math.sin(t+j*.05),650+j*8,1310,320+j*17)
 c.strokeStyle=j===0?'#3a71be':'#173452';c.lineWidth=j===0?3:1;c.stroke()}
 group(640,360,.65+.35*p,.1*(1-p),()=>{
 mid(slow>.97?'路况变了，原计划会迟到':'你在西岸开会，Wayline 在后台看路况',0,-199,49,white)
 for(let j=0;j<39;j++){
 let x=(j-19)*23,delay=j>26?inAt(16.03+(j-27)*.046,.26):inAt(14.12+j*.022,.29)
 let w=(t*1.26-j*.039)%1,h=delay*(33+25*Math.sin(w*pi)**10+(j>26?24:0))
 rect(x-6,-5-h,12,2*h+.5,6,j>26?red:'#57beff')
 }
 mid('预计车程',-342,-139,25,'#a3c1e4')
 mid((27+Math.round(12*slow))+' 分钟',-340,134,53,slow>.5?red:white)
 mid('预计到达',338,-139,25,'#a3c1e4')
 mid('17:'+Math.round(10+12*slow),340,134,53,slow>.5?red:white)
 mid('16:43 出发',0,134,31,'#c0d7ea')
 let d=10-Math.round(12*slow);mid(d===0?'17:20 准时到达':'比 17:20 '+(d<0?'晚 ':'早 ')+Math.abs(d)+' 分钟',0,224,31,white)
 },p*(1-fix))
 circle(640,360,4+820*fix,blue,12+190*fix)
}
function notice(){
 let a=inAt(18.2,.57),b=inAt(19.26,.5),end=inAt(22.12,.46)
 over(a,base)
 group(640,351,1.24-.24*a+.03*(t-19)+end*.62,.08*(1-a),()=>{
 for(let j=0;j<4;j++){let k=((t-18.2)*.41+j/4)%1;if(k>0)over((1-k)*.6,()=>circle(0,0,195+645*k,'#8cbafa',3))}
 lift(()=>rect(-494,-226,988,452,34,white))
 logo(-429,-157,1,ink);txt('出发提醒    16:30',426,-157,26,gray,500,'right')
 txt('提前 12 分钟走',-430,-57,52,ink,750)
 txt('16:43',-430,60,84,gray);line([[-436,59],[-436+248*b,59]],6,red)
 line([[-144,60],[-46,60]],5,blue);line([[-62,45],[-46,60],[-62,75]],5,blue)
 group(17,60+54*(1-b),1,0,()=>txt('16:31 出发',0,0,80,blue,750),b)
 over(inAt(19.62,.33),()=>txt('路上要 39 分钟，预计 17:10 到，仍有 10 分钟准备。',-428,159,31,ink))
 },a*(1-end))
}
function frame(n){
 const cuts=[[0,0],[2,2.6],[2.5,3.35],[4,5.2],[4.5,6.25],[6,8.05],[6.5,8.79],[8.5,11.28],[9,12],[10,13.1],[10.5,13.56],[11,14.27],[12.5,16.03],[13,16.8],[14.5,18.14],[15,18.84],[15.5,19.71],[18.5,22.17],[19,22.89],[21,25]];let i=cuts.findIndex(u=>u[0]>n/30),[aa,ab]=cuts[i-1],[ba,bb]=cuts[i];t=mix(ab,bb,(n/30-aa)/(ba-aa));c.lineCap=c.lineJoin='round';base()
 if(t<3.36)agentScene()
 if(t>2.85&&t<8.94)itinerary()
 if(t>=8.13&&t<14.12)route()
 if(t>=13.83&&t<18.78)traffic()
 if(t>=18.2&&t<22.9)notice()
 if(t>=22.43){let f=inAt(22.43,.48);group(640,360,1.45-.45*f,0,()=>{
 sphere(-321,0,.55);logo(-128,-69,1.8,ink);txt('你的个人出行智能体',-128,51,47);txt('Personal Agent',-128,118,34,blue)
 },f)}
 if(t>=3.32&&t<22.3){
 let dark=t>=13.9&&t<18.55
 if(t<8.15||dark){logo(46,46,.71,dark?white:ink);txt('Personal Agent',209,48,21,dark?white:blue)}
 rect(1100,22,142,44,22,'#132d4be8');mid('模拟行程',1171,44,21,white)
 }
 fs.writeSync(1,cv.data())
}
loadImage('workspace.png').then(img=>{screen=img;for(let i=0;i<630;i+=Number(process.env.STRIDE||1))frame(i)})
