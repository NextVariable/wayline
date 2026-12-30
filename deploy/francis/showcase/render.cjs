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
function ring(x,y,r,col,w=3){c.beginPath();c.arc(x,y,r,0,pi*2);c.lineWidth=w;c.strokeStyle=col;c.stroke()}
function tag(s,x,y,w,col=blue){rect(x-w/2,y-27,w,54,27,col);mid(s,x,y,25,white)}
function map(x,y,z,a=0){group(x,y,z,a,()=>c.drawImage(screen,-612,-330))}
function film(n){
 t=n/30;c.lineCap=c.lineJoin='round';rect(0,0,1280,720,0,navy)
 const push=inAt(1.68,.49),zoom=inAt(3.12,.6),pan=inAt(4.46,.64),wide=inAt(5.62,.49)
 if(t<2.2){
 group(640,360,1+.03*t+push*2.1,-.06*(1-inAt(0)),()=>{
 for(let j=-14;j<=14;j++){
 let x=j*64-64*(t%1);line([[x,102],[x,102+(j%5?15:44)]],3,'#7293b7')
 }
 group(-310,0,1,0,()=>{mid('会议开始',0,-148,36,white);mid('17:20',0,-13,154,white)},1-push)
 group(306,0,1.42-.42*inAt(.22),0,()=>{mid('预计到达',0,-148,36,red);mid('17:22',0,-13,154,red)},inAt(.18))
 line([[-553,69],[553,69]],3,'#406083');dot(-303,69,10,white)
 line([[-303,69],[-303+609*inAt(.25,.42),69]],7,red);dot(-303+609*inAt(.25,.42),69,12,red)
 mid('照原计划走，会迟到。',0,205-28*inAt(.48),54,white)
 },1)
 }
 if(t>=1.68&&t<7.95){
 let z=1.01+zoom*.98+pan*.59-wide*1.63
 let x=640-zoom*76+pan*1040-wide*964,y=360-zoom*98+pan*345-wide*247
 group(640,360,.36+.64*push,.12*(1-push),()=>{
 rect(-660,-380,1320,760,0,'#dfeaf4')
 lift(()=>map(x-640,y-360,z,.015*(1-zoom)))
 },push)
 if(t<3.6)group(915,548+70*(1-inAt(2.04)),1,0,()=>{rect(-305,-85,610,170,22,navy);txt('16:05    日历里的下一场会',-266,-39,26,mint);txt('17:20   张江科学之门',-266,22,46,white)},inAt(2.04)*(1-zoom))
 if(t>=3.25&&t<5.02){
 let pts=[[-122,34],[-50,8],[-25,100],[93,94],[281,29],[366,14],[510,-48]]
 group(x,y,z,0,()=>{
 let a=inAt(3.45,.87),k=a*6,i=Math.min(5,Math.floor(k)),q=pts[i],r=pts[i+1],b=[mix(q[0],r[0],k-i),mix(q[1],r[1],k-i)]
 line([...pts.slice(0,i+1),b],4,white);dot(...b,10,blue);dot(...b,6,white)
 },1-pan)
 group(640,128,1,0,()=>tag('西岸会展中心   →   张江',0,0,405,navy),1-inAt(4.28,.2))
 }
 if(t>4.8&&t<6.25)group(640,640,1,0,()=>{tag('27 分钟车程   +   10 分钟余量',0,0,520,navy)},inAt(4.8)*(1-wide))
 }
 if(t>5.7&&t<8.03){
 let p=inAt(5.74),tap=inAt(6.57,.20),out=inAt(7.42,.58)
 rect(0,0,1280,720,0,'rgba(4,22,40,'+(.55*p)+')')
 group(640,370+220*(1-p),.85+.15*p+out*2,.05*(1-p),()=>{
 lift(()=>rect(-410,-205,820,410,32,white))
 txt('已选路线    西岸会展中心 → 张江',-353,-142,32)
 txt('16:43',-355,-39,104,blue,750);txt('出发',-44,-21,32)
 txt('17:10 到达',102,-21,41)
 rect(-355,53,710,104,18,tap>.5?jade:blue);mid(tap>.5?'已开启路线跟踪':'确认跟踪这条路线',0,105,39,white)
 group(215,105,1,0,()=>ring(0,0,12+105*inAt(6.53,.51),white,5),1-inAt(6.64,.40))
 },p)
 dot(855,475,1080*out,navy)
 }
 if(t>=7.85&&t<12.4){
 const late=inAt(8.53,.56),fix=inAt(10.28,.62),wipe=inAt(11.83,.56)
 group(640,360,1+.045*(t-8)+wipe*1.6,-.09*(1-inAt(7.88)),()=>{
 let col=fix>.6?mint:red
 for(let i=-26;i<27;i++){
 let x=i*39-(t*75)%195;line([[x,100],[x,i%5?113:133]],2,'#506783')
 }
 mid(fix>.5?'提前 12 分钟出发':late>.46?'16:30   车程增加 12 分钟':'16:30   Wayline 复查路况',0,-206,50,white)
 mid('出发',-328,-102,28,'#bacfe6');mid('预计到达',328,-102,28,'#bacfe6')
 mid('16:'+Math.round(43-12*fix),-328,-13,102,fix>.5?mint:white)
 mid('17:'+Math.round(10+late*12-12*fix),328,-13,102,late>.5?col:white)
 line([[-146,-10],[146,-10]],4,col);line([[127,-24],[146,-10],[127,4]],4,col)
 mid(Math.round(27+late*12)+' 分钟',0,-48,31,col)
 line([[-463,90],[463,90]],4,'#70879f')
 let end=145+282*(late-fix)
 line([[-463,90],[end,90]],9,late>.5?col:blue);dot(end,90,14,white)
 line([[380,48],[380,148]],3,white);mid('17:20 开会',380,180,25,white)
 txt(fix>.5?'仍有 10 分钟余量':late>.5?'按原计划晚到 2 分钟':'原计划提前 10 分钟到',-462,180,31,fix>.5?mint:white)
 },inAt(7.85,.2)*(1-wipe))
 }
 if(t>=11.83){
 let p=inAt(11.83,.5),end=inAt(14.52,.54)
 dot(640,360,790*p,paper)
 group(640,357+170*(1-p),.86+.14*p-end*.5,0,()=>{
 for(let j=0;j<3;j++){let v=((t-11.83)*.53+j/3)%1;group(0,0,1,0,()=>ring(0,0,250+520*v,blue,2),.26*(1-v))}
 lift(()=>rect(-479,-189,958,378,36,white))
 logo(-410,-115,.96,ink);txt('16:31   路线提醒',402,-115,27,jade,600,'right')
 txt('16:31 出发',-412,-16,84,blue,750)
 txt('去张江要 39 分钟。现在走，预计 17:10 到。',-410,105,36)
 },p*(1-end))
 if(end>0)group(640,360,1.4-.4*end,0,()=>{logo(-230,-61,2,ink);mid('个人商务出行智能体',0,72,42,blue)},end)
 }
 txt('模拟行程',1220,675,19,t<1.98||t>7.75&&t<12.13?'#a2bad3':ink,500,'right')
 fs.writeSync(1,cv.data())
}
loadImage('workspace.png').then(img=>{screen=img;for(let i=0;i<486;i++)film(i)})
