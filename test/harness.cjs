/* Isolated test browser. Only serves the bundled sample and synthetic test HTML. */
const path=require('node:path'),fs=require('node:fs'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const chrome=process.env.CHROME_FOR_TESTING || chromium.executablePath();
if(!fs.existsSync(chrome))throw new Error('Set CHROME_FOR_TESTING to the Chrome for Testing executable.');
const root=path.resolve(__dirname,'..');
const out=path.join(root,'output/playwright');
fs.mkdirSync(out,{recursive:true});
const errors=[];
const mark=(p)=>{p.on('pageerror',e=>errors.push(String(e.message)));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('favicon'))errors.push(m.text().slice(0,200));});return p};
const record=(name,obj)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(obj,null,2)+'\n');
const picture=(p,name,opts={})=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled',...opts});
async function launch(opts={}){
 const {profile='',ext=root,locale='en-US',scale=1,viewport={width:1280,height:800}}=opts;
 const args=['--no-first-run','--disable-sync','--disable-background-networking','--mute-audio','--lang='+locale];
 if(opts.dpr)args.push('--screen-info={3600x2850 devicePixelRatio='+opts.dpr+'}','--window-size=1200,900');
 else args.push('--screen-info={1600x1200}');
 if(ext)args.push('--disable-extensions-except='+ext,'--load-extension='+ext);
 const ctx=await chromium.launchPersistentContext(profile,{executablePath:chrome,headless:true,deviceScaleFactor:scale,viewport,locale,args,acceptDownloads:false});
 ctx.setDefaultTimeout(7500);
 const p=mark(ctx.pages()[0]||await ctx.newPage());
 if(!ext)return {ctx,p};
 try {
  const worker=ctx.serviceWorkers().find(w=>w.url().endsWith('/worker.js'))||
    await ctx.waitForEvent('serviceworker',{predicate:s=>s.url().endsWith('/worker.js'),timeout:12000});
  const base=worker.url().replace(/worker\.js$/,'');
  const id=base.split('/')[2];
  return {ctx,p,worker,id,base};
 } catch(e) { await ctx.close();throw e; }
}
const video='<video id="v" controls playsinline width="720" height="405" preload="auto" src="/lesson.webm"></video>';
async function server() {
 const lesson=fs.readFileSync(path.join(root,'sample','lesson.webm'));
 const requests=[];
 const app=http.createServer((req,res)=>{
   const url=new URL(req.url,'http://127.0.0.1');
   const route=url.pathname;
   requests.push(route);
   res.setHeader('Cache-Control','no-store');
   if(route==='/lesson.webm'||route==='/other.webm'){
     const data=lesson;
     const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)/);
     const start=range?+range[1]:0,end=range?.[2]?Math.min(+range[2],data.length-1):data.length-1;
     if(start>end){res.writeHead(416);res.end();return;}
     res.setHeader('Accept-Ranges','bytes');
     res.setHeader('Content-Type','video/webm');
     res.setHeader('Content-Length',String(end-start+1));
     if(range)res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+data.length);
     res.writeHead(range?206:200);res.end(data.subarray(start,end+1));return;
   }
   if(route==='/favicon.ico'){res.writeHead(204);res.end();return;}
   const pages={
    '/':video, '/many':video+'<audio controls id="b" src="/other.webm" preload="auto"></audio>',
    '/empty':'<h2>No player</h2>', '/frame':'<iframe src="/" width="760" height="460"></iframe>',
    '/cross':'<iframe src="http://localhost:'+app.address().port+'/" width="760" height="460"></iframe>',
    '/shadow':'<main id="box"><template shadowrootmode="open">'+video+'</template></main>',
    '/audio':'<audio id="v" controls preload="auto" src="/lesson.webm"></audio>'
   };
   if(!pages[route]){res.writeHead(404);res.end();return;}
   res.setHeader('Content-Type','text/html;charset=utf-8');
   res.end('<!doctype html><meta charset="utf-8"><title>Sample for Second Listen</title><style>body{background:#c9d6db;margin:30px;font:18px system-ui}video,audio{display:block}input{margin-top:24px;padding:10px}</style>'+pages[route]+'<input placeholder="Typing test">');
 });
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 return {origin:'http://127.0.0.1:'+app.address().port,requests,close:()=>{app.closeAllConnections();app.close()}};
}
const {popup}=require('./toolbar.cjs');
module.exports={chromium,chrome,root,out,errors,mark,record,picture,launch,server,popup,assert,path,fs};
