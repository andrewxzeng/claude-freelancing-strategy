const PART=process.argv[2],PORT=8126;
const {chromium}=require('playwright'),http=require('http'),fs=require('fs');
const root=require('path').join(__dirname,'../');
// box city glb, local ENU: x east, y up, z south
function glb(){const P=[],N=[],I=[];const box=(x,z,w,h)=>{const F=[[[1,0,0],[[1,0,1],[1,0,-1],[1,1,-1],[1,1,1]]],[[-1,0,0],[[-1,0,-1],[-1,0,1],[-1,1,1],[-1,1,-1]]],[[0,1,0],[[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]]],[[0,0,1],[[-1,0,1],[1,0,1],[1,1,1],[-1,1,1]]],[[0,0,-1],[[1,0,-1],[-1,0,-1],[-1,1,-1],[1,1,-1]]]];for(const[n,v]of F){const b=P.length/3;for(const q of v){{const X=x+q[0]*w,Z=z+q[2]*w,c=.8746,k=.4848;P.push(c*X-k*Z,q[1]*h-30,k*X+c*Z);N.push(...n)}}I.push(b,b+1,b+2,b,b+2,b+3)}};
box(0,0,9000,1);let s=1;const r=()=>(s=s*16807%2147483647)/2147483647;for(let x=-4000;x<4000;x+=160)for(let z=-7000;z<4000;z+=160)box(x,z,45,20+r()**4*350);
const p=Buffer.from(new Float32Array(P).buffer),n=Buffer.from(new Float32Array(N).buffer),i=Buffer.from(new Uint32Array(I).buffer),bin=Buffer.concat([p,n,i]);
let j=JSON.stringify({asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2,material:0}]}],materials:[{pbrMetallicRoughness:{baseColorFactor:[.8,.75,.68,1],metallicFactor:0}}],buffers:[{byteLength:bin.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:p.length},{buffer:0,byteOffset:p.length,byteLength:n.length},{buffer:0,byteOffset:p.length*2,byteLength:i.length}],accessors:[{bufferView:0,componentType:5126,count:P.length/3,type:'VEC3',min:[-14000,-31,-14000],max:[14000,400,14000]},{bufferView:1,componentType:5126,count:P.length/3,type:'VEC3'},{bufferView:2,componentType:5125,count:I.length,type:'SCALAR'}]});while(j.length%4)j+=' ';
const h=Buffer.alloc(20);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(28+j.length+bin.length,8);h.writeUInt32LE(j.length,12);h.writeUInt32LE(0x4E4F534A,16);const c=Buffer.alloc(8);c.writeUInt32LE(bin.length,0);c.writeUInt32LE(0x004E4942,4);return Buffer.concat([h,Buffer.from(j),c,bin])}
const lo=-73.985*Math.PI/180,la=40.75*Math.PI/180,[sl,cl,sp,cp]=[Math.sin(lo),Math.cos(lo),Math.sin(la),Math.cos(la)],Nn=6378137/Math.sqrt(1-.00669438*sp*sp);
const tr=[-sl,cl,0,0,-sp*cl,-sp*sl,cp,0,cp*cl,cp*sl,sp,0,Nn*cp*cl,Nn*cp*sl,Nn*(1-.00669438)*sp,1];
const ts=JSON.stringify({asset:{version:'1.1'},geometricError:500,root:{transform:tr,boundingVolume:{box:[0,0,200,14000,0,0,0,14000,0,0,0,400]},geometricError:0,refine:'ADD',content:{uri:'c.glb'}}});
const G=fs.readFileSync('mock.glb');
const srv=http.createServer((q,r)=>{r.setHeader('Access-Control-Allow-Origin','*');const u=q.url.split('?')[0];if(u=='/ts.json')return r.end(ts);if(u=='/c.glb')return r.end(G);try{r.setHeader('content-type',u.endsWith('html')?'text/html':u.endsWith('js')?'text/javascript':'image/png');r.end(fs.readFileSync(root+u.slice(1)))}catch{r.statusCode=404;r.end()}}).listen(PORT);
(async()=>{const b=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const ctx=await b.newContext({viewport:{width:1024,height:576},deviceScaleFactor:1.25});const p=await ctx.newPage();
p.on('pageerror',e=>console.log('PAGEERR',e.message));p.on('console',m=>m.type()=='error'&&console.log('console:',m.text().slice(0,200)));
const st=()=>p.evaluate(()=>({...cam,status:document.getElementById('status').textContent,setup:!document.getElementById('setup').hidden,controls:!document.getElementById('controls').hidden,loaded:!!tileset}));

await p.route('**/api.cesium.com/**',r=>r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({type:'3DTILES',externalType:'3DTILES',options:{url:'http://localhost:'+PORT+'/ts.json'},attributions:[]})}));
await p.goto('http://localhost:'+PORT+'/index.html');await p.evaluate(()=>livelyPropertyListener('token','mock'));
await p.waitForFunction(()=>tileset&&document.getElementById('status').hidden,null,{timeout:40000});

const ok=(n,c,x='')=>console.log(c?'PASS':'FAIL',n,x);
await p.evaluate(()=>{livelyPropertyListener('look',2);cam.lon=-73.9805;cam.lat=40.7512;Math.random=()=>.5});
await p.getByText('Drive a taxi here').click();await p.waitForTimeout(6000);
await p.screenshot({path:'d1.png'});
const S=()=>p.evaluate(()=>({s:drive.s,v:drive.v,name:drive.pose.name,hud:$('hud').textContent,ch:widget.camera.positionCartographic.height,g:drive.pose.z+drive.base,m:!!(drive.model&&drive.model.ready)}));
let a=await S();ok('car drives',a.s>12&&a.v>2,JSON.stringify(a));ok('camera at street level',a.ch-a.g>1&&a.ch-a.g<6,(a.ch-a.g).toFixed(2));
await p.getByText('Change view').click();await p.waitForTimeout(700);await p.screenshot({path:'d2.png'});await p.getByText('Change view').click();
await p.evaluate(()=>livelyPropertyListener('look',3));await p.waitForTimeout(2500);await p.screenshot({path:'d3.png'});
// logic: simulate fast, no rendering
const R=await p.evaluate(()=>{paused=true;let bad=0,maxJump=0,maxTurn=0,streets=new Set(),turns=0,miss=0;
 const run=(sec)=>{for(let i=0;i<sec*20;i++){const q=drive.pose;const e0=pointAt(drive.s).edge;lastInput=1e12;driveTick(.05,0);const r=drive.pose;maxJump=Math.max(maxJump,Math.hypot(r.x-q.x,r.y-q.y));maxTurn=Math.max(maxTurn,Math.abs(wrap(r.heading-q.heading)));const e1=pointAt(drive.s).edge;if(e1!==e0&&!graph.out[e0.to].includes(e1))bad++;streets.add(r.name)}};
 drive.gear=3;for(let k=0;k<60;k++){const dir=k%2?'left':'right';driveCommand(dir);let t=0,d=0;while(!drive.turn&&t++<120)run(1);if(drive.turn){const i=drive.path.findIndex(q=>q.d===drive.turn.d),P=drive.path,B=(a,b)=>Math.atan2(b.x-a.x,b.y-a.y);d=wrap(B(P[i],P[i+1])-B(P[i-1],P[i]))}t=0;while((drive.want||drive.turn)&&t++<120)run(1);if((dir=='right'?d:-d)>.4)turns++;else miss++;run(3)}
 run(1800);drive.gear=0;run(20);const v=drive.v;paused=false;return{bad,maxJump,maxTurn,streets:streets.size,turns,miss,v,len:drive.path.length}});
ok('60 requested turns go the right way',R.turns>=55,JSON.stringify(R));ok('only legal connections',R.bad===0);ok('no jumps',R.maxJump<1.2);ok('smooth steering',R.maxTurn<.2);ok('brakes to a stop',R.v<.02);
await p.evaluate(()=>{lastInput=performance.now();livelyPropertyListener('look',1)});await p.keyboard.press('d');ok('keyboard turn',await p.evaluate(()=>!!(drive.want||drive.turn)));
await p.evaluate(()=>{drive.gear=3;lastInput=performance.now()-700000});await p.waitForTimeout(500);ok('parks after 10 min',(await S()).hud.includes('Parked'));
await p.getByText('Exit car').click();await p.waitForTimeout(800);ok('exit returns to air',await p.evaluate(()=>!drive.on&&$('hud').hidden&&!$('places').hidden&&widget.camera.positionCartographic.height>200));ok('draws every screen pixel',await p.evaluate(()=>widget.canvas.width===Math.round(innerWidth*devicePixelRatio)),await p.evaluate(()=>widget.canvas.width+' at scaling '+devicePixelRatio));
await p.evaluate(()=>{livelyPropertyListener('look',3);goTo(2,false);cam.lon=-73.98;cam.lat=40.752;cam.range=900;cam.h=60});await p.waitForTimeout(3000);await p.screenshot({path:'d4.png'});
await b.close();srv.close()})().catch(e=>{console.log('ERR',e);process.exit(1)});