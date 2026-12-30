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
function clock(x,y,z,minute,light=false){group(x,y,z,0,()=>{for(let i=0;i<120;i++){let a=i*pi/60-pi/2,l=i%10===0?27:i%2===0?13:6;line([[Math.cos(a)*275,Math.sin(a)*275],[Math.cos(a)*(275-l),Math.sin(a)*(275-l)]],i%10===0?4:1.7,light?'#ffffff90':'#65829e80')}
c.strokeStyle=light?gold:blue;c.lineWidth=10;c.beginPath();c.arc(0,0,282,-pi/2,minute*pi/30-pi/2);c.stroke();dot(282*Math.sin(minute*pi/30),-282*Math.cos(minute*pi/30),12,light?gold:blue)})}
const road=[[0,0],[80,-20],[119,72],[244,72],[315,44],[363,41],[495,-12],[530,-14],[630,-61],[680,-62],[680,-112],[723,-119]]
function path(p,w,col){let k=clip(p)*(road.length-1),i=Math.min(road.length-2,Math.floor(k)),a=road[i],b=road[i+1],q=[mix(a[0],b[0],k-i),mix(a[1],b[1],k-i)];line([...road.slice(0,i+1),q],w,col);return q}
function stamp(s,x,y,col){lift(()=>rect(x-85,y-26,170,52,13,col));txt(s,x,y,22,'white',650,'center')}
function frame(n){
 const u=n/30;
 t=u<6.83?u:u<10.55?15.40+(u-6.83)*1.44:u<19.45?6.86+(u-10.55)*1.07:20.04+u-19.45;c.lineJoin=c.lineCap='round';rect(0,0,1280,720,0,paper)
 if(u<10.7){
 group(926,357,1.05+.06*u,-.26+u*.036,()=>{
 for(let j=-14;j<16;j++){
 const d=j*68
 line([[d,-710],[d,-110],[d-65,25],[d-65,686]],j%3===0?2:.8,'#bdd0dc')
 line([[-1150,d],[-135,d],[50,d-90],[1320,d-90]],j%4===0?2:.8,'#c5d2db')
 }
 c.strokeStyle='#a4d7e9';c.lineWidth=36;c.beginPath();c.moveTo(-325,-690);c.bezierCurveTo(-510,10,684,-310,300,158);c.bezierCurveTo(140,345,365,435,460,710);c.stroke()
 for(let k=0;k<26;k++){let x=(u*125+79*k)%1700-1100,y=(k%12-6)*68;dot(x,y,3.5,blue)}
 },.32*(1-step(6.77,7.7)))
 }
 if(t<3.5){
 const zoom=step(2.52,3.43);group(880,352,1+zoom*6,zoom*.38,()=>{
 clock(0,0,.93+step(0,.7)*.07,step(-.2,.95)*20)
 txt('17:20',0,-20,121,blue,720,'center');txt('张江科学之门',0,80,29,ink,550,'center')
 },1-step(3,3.47))
 group(0,0,1,0,()=>{logo(76,84,.85,ink);word('下一场在张江。',72,263,65,ink,.04);word('几点得走？',72,354,72,blue,.56);txt('西岸国际会展中心   →   张江科学之门',78,476,23,ink,500);txt('上海  /  示例行程',78,644,19,'#52708a',480)},1-step(2.43,3.02))
 }
 if(u>2.65&&u<6.83){
 let enter=step(2.65,3.55),out=step(6.56,6.92)
 group(640,360,1.03+(1-enter)*1.7+out*3.4,-.21*(1-enter)+out*.27,()=>{
 for(let i=0;i<3;i++){
 let v=step(2.76+i*.14,3.66+i*.14),join=step(4.35+i*.08,5.31+i*.08)
 let x=(-386+i*386)*(1-join),y=(1-v)*400-join*18
 group(x,y,1-join*.58,(1-v)*.23,()=>{lift(()=>rect(-172,-108,344,216,18,'white'));rect(-146,-77,9,25,4,[blue,jade,'#d08231'][i]);txt(['日历','车票','酒店订单'][i],-123,-66,20,'#54718c');txt(['17:20','苏州 → 上海','浦东新区'][i],-146,0,i?35:52,ink,680);txt(['张江客户会面','上午抵达上海站','当晚入住'][i],-145,66,22,ink,470)},v*(1-join))}
 group(-356,10,1,0,()=>{let q=path(step(4.9,5.93),12,blue);dot(...q,14,blue);dot(...q,7,'white');dot(0,0,12,ink);if(t>5.24)stamp('西岸',0,57,ink);if(t>5.9)stamp('张江',718,-174,blue)},step(4.85,5.25))
 },enter*(1-step(7.16,7.66)))
 group(0,0,1,0,()=>{txt('日历和订单，排进同一天。',640,127,48,ink,680,'center');txt('经授权读取  ·  示例行程',640,607,21,'#506a83',480,'center')},step(3.05,3.6)*(1-step(4.26,4.84)))
 group(0,0,1,0,()=>{txt('跟踪这一程',640,109,50,ink,700,'center');txt('路上 27 分钟    +    预留 10 分钟',640,565,28,ink,550,'center');txt('建议 16:43 出发',640,630,41,blue,680,'center')},step(5.14,5.65)*(1-step(6.86,7.26)))
 }
 if(u>=10.55&&t<12.65){
 let in1=step(6.94,7.75),delta=step(8.84,9.95),out=step(11.82,12.63)
 c.save();c.beginPath();c.arc(640,360,765*in1,0,2*pi);c.clip();rect(0,0,1280,720,0,ink)
 group(640,360,1+out*4+(1-in1)*1.1,0,()=>{
 clock(0,0,1.05,43-12*delta,true)
 txt('建议出发',0,-115,27,'#c6dcff',550,'center');txt('16:'+Math.round(43-12*delta),0,-10,144,'white',700,'center')
 txt(delta>.6?'提前 12 分钟':'预留 10 分钟',0,110,34,gold,640,'center')
 group(-580,0,1,0,()=>{txt('后台复查',0,-65,24,'#c0d7ef');txt('路上用时',0,-20,26,'white');txt(Math.round(27+12*delta)+' 分钟',0,51,51,gold,680)})
 txt('到场时间',388,-38,25,'#c0d7ef');txt('17:20',386,26,57,'white',640)
 },1-step(12.14,12.64));c.restore()
 }
 if(u>=10.55&&u<19.45&&t>=12.18){
 let a=step(12.18,12.91),b=step(15.40,16.39)
 group(640,360,1+(1-a)*1.4-b*.46,0,()=>{
 for(let i=0;i<4;i++){let r=(((t-12.18)*.65+i/4)%1);c.strokeStyle='rgba(24,104,234,'+(.26*(1-r))+')';c.lineWidth=2;c.beginPath();c.arc(0,0,790*r,0,pi*2);c.stroke()}
 lift(()=>rect(-435,-135,870,270,32,'white'));logo(-389,-81,.69,blue);txt('出行提醒示例',386,-81,19,'#62758a',480,'right')
 txt('16:31 出发',-389,3,64,ink,700);txt('路上预计 39 分钟，比原计划多 12 分钟。',-389,84,29,ink,460)
 },a*(1-b));group(640,604,1,0,()=>txt('该提前走了，提醒你。',0,0,38,blue,650,'center'),step(13.35,13.96)*(1-b))
 }
 if(u>=6.83&&u<10.55){
 const v=step(15.4,16.48),b=step(19.98,20.8)
 group(640-220*(1-v)-140*b,380,.88+(.97-v)*1.25+.017*(t-16)+b*1.6,.09*(1-v)-.16*b,()=>{
 lift(()=>rect(-612,-330,1224,660,18,'white'));c.beginPath();c.roundRect(-612,-330,1224,660,18);c.clip();c.drawImage(screen,-612,-330,1224,660)
 },v*(1-b))
 group(640,48,1,0,()=>{txt('先选路线，确认跟踪。',0,0,34,ink,670,'center')},step(15.96,16.43)*(1-step(18.25,18.8)))
 }
 if(u>=19.45){
 let z=step(20.04,20.94)
 group(640,320,1,0,()=>{logo(-205,-65,1.85,ink);txt('个人商务出行智能体',0,48,36,blue,600,'center');txt('下一程，我帮你盯着。',0,143,35,ink,550,'center')},z)
 }
 fs.writeSync(1,cv.data())
}
loadImage('workspace.png').then(img=>{screen=img;for(let n=0;n<663;n++)frame(n)})
