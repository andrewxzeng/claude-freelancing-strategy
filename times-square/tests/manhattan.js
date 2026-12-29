const {chromium}=require('playwright'),http=require('http'),fs=require('fs');const PORT=9200+Math.floor(Math.random()*500);
const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0].slice(1);try{r.setHeader('content-type',u.endsWith('html')?'text/html':'text/javascript');r.end(fs.readFileSync(require('path').join(__dirname,'../')+u))}catch{r.statusCode=404;r.end()}}).listen(PORT);
const ok=(n,c,x='')=>console.log(c?'PASS':'FAIL',n,x);
(async()=>{const b=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});const p=await b.newPage({viewport:{width:900,height:640}});const errs=[],ext=[];
p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!/404/.test(m.text())&&errs.push(m.text().slice(0,300)));p.on('request',r=>!/localhost|^blob|^data/.test(r.url())&&ext.push(r.url()));
await p.addInitScript(()=>{window.TEST=1});await p.goto(`http://localhost:${PORT}/index.html`);await p.waitForFunction(()=>window.TS&&TS.ready,null,{timeout:60000});await p.evaluate(()=>{TS.opts.quality=0;TS.applyQuality()});

const fr=n=>p.evaluate(n=>{for(let i=0;i<n;i++)TS.frame(.05,performance.now()+1e6+i*50,true)},n);const A=()=>p.evaluate(()=>({...TS.ac}));
await p.click('#airButton');await p.waitForFunction(()=>TS.air&&TS.man,null,{timeout:60000});ok('Manhattan opens',true);
ok('Times Square controls hidden',!(await p.isVisible('#driveButton'))&&await p.isVisible('#backButton')&&await p.isVisible('#pad')&&!(await p.isVisible('#drivePad')));
let a=await A();await fr(60);let c=await A();ok('camera flies up',c.r>a.r*1.5,c.r.toFixed(0));await fr(140);c=await A();ok('arrives at whole island',Math.abs(c.r-10500)<50,c.r.toFixed(0));
await p.mouse.move(300,300);await fr(200);let e=await A();ok('slowly pans by itself',Math.hypot(e.x-c.x,e.z-c.z)>50&&e.h!==c.h,Math.hypot(e.x-c.x,e.z-c.z).toFixed(0)+'m in 10s');
await fr(30000);e=await A();ok('pan stays over the island',Math.abs(e.x)<9000&&Math.abs(e.z)<13000&&isFinite(e.h),e.x.toFixed()+','+e.z.toFixed());
for(const v of ['Midtown','Downtown','Central Park','Whole island']){await p.click('#airViews >> text='+v);await fr(160);const q=await A();ok('view '+v,q.r>1000&&isFinite(q.x),q.r.toFixed())}
for(const [t,k,s] of [['Zoom in','r',-1],['Zoom out','r',1],['Turn left','h',1],['Tilt up','p',1]]){const q=await p.locator('#pad button',{hasText:t}).boundingBox();const x=await A();await p.mouse.move(q.x+9,q.y+9);await p.mouse.down();await fr(10);await p.mouse.up();const y=await A();ok('button '+t,(y[k]-x[k])*s>0)}
let x=await A();await p.mouse.move(200,300);await p.mouse.down();await p.mouse.move(260,340,{steps:4});await p.mouse.up();let y=await A();ok('drag turns the view',x.h!==y.h&&x.p!==y.p);
{const t=Date.now();await p.waitForFunction(()=>1,null,{timeout:100000});console.log('page free after',Date.now()-t)}await p.click('#backButton',{timeout:90000});ok('back to the square',await p.evaluate(()=>!TS.air)&&await p.isVisible('#squareUI')&&await p.isVisible('#drivePad')&&!(await p.isVisible('#backButton')));await p.evaluate(()=>TS.frame(.05,0));await fr(60);ok('taxi drives again',await p.evaluate(()=>TS.opts.drive&&TS.player.v>0));
await p.evaluate(()=>livelyPropertyListener('aerial',true));await p.waitForTimeout(300);ok('Customise opens Manhattan',await p.evaluate(()=>TS.air));await p.evaluate(()=>{for(const l of [0,1,2,3]){TS.opts.look=l;TS.applyLook();TS.frame(.05,0)}});ok('all times of day draw',true);
await p.evaluate(()=>livelyPropertyListener('aerial',false));ok('Customise closes it',await p.evaluate(()=>!TS.air));
ok('nothing loaded from the internet',!ext.length,ext[0]);ok('no errors',!errs.length,errs[0]);await b.close();srv.close()})().catch(e=>{console.log('ERR',e.message.slice(0,400));process.exit(1)});
