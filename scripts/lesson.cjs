// Render the original timing lesson. Supply a dry narration track as argument 1.
// Frames stream into ffmpeg and never leave the machine. No fonts or scripts are fetched.
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs'),path=require('node:path');
const sharp=require('sharp');
const dir=path.join(__dirname,'../sample');
const wav=path.resolve(process.argv[2]);
fs.mkdirSync(dir,{recursive:true});
const dest=path.join(dir,'lesson.webm');
if (fs.existsSync(dest)) throw new Error('The rendered lesson already exists. Use a clean authoring directory.');
const fps=12, length=42;
const navy='#092537', dark='#123748', aqua='#48dfb4', muted='#546879', paper='#eef6f4';
const clamp=x=>Math.min(1,Math.max(0,x));
const ease=x=>0.5-0.5*Math.cos(Math.PI*clamp(x));
const label=(s,x,y,sz,color=navy,weight=600,anchor='start')=>
  '<text x="'+x+'" y="'+y+'" font-size="'+sz+'" fill="'+color+'" text-anchor="'+anchor+'" font-family="Segoe UI,Arial" font-weight="'+weight+'">'+s+'</text>';
const rect=(x,y,w,h,r,c)=>'<rect x="'+x+'" y="'+y+'" width="'+Math.max(0,w)+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>';
function dial(cx,cy,r,progress,reverse=false){
  const n=2*Math.PI*progress-Math.PI/2;
  let str='<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="'+navy+'"/>';
  for(let i=0;i<60;i++){
    const a=2*Math.PI*i/60, x=Math.cos(a),y=Math.sin(a),l=i%5?7:13;
    str+='<line x1="'+(cx+(r-10)*x)+'" y1="'+(cy+(r-10)*y)+'" x2="'+(cx+(r-10-l)*x)+'" y2="'+(cy+(r-10-l)*y)+'" stroke="'+(i%5?'#5c7e89':paper)+'" stroke-width="'+(i%5?1.5:3)+'" stroke-linecap="round"/>';
  }
  str+='<circle transform="rotate(-90 '+cx+' '+cy+')" cx="'+cx+'" cy="'+cy+'" r="'+(r-33)+'" fill="none" stroke="'+(reverse?'#ffb981':aqua)+'" stroke-width="8" stroke-linecap="round" stroke-dasharray="'+(2*Math.PI*(r-33)*progress)+' '+(2*Math.PI*(r-33))+'"/>';
  return str+'<path d="M'+cx+' '+(cy-53)+'V'+cy+'L'+(cx+(r-47)*Math.cos(n))+' '+(cy+(r-47)*Math.sin(n))+'" stroke="#f8ffff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="'+cx+'" cy="'+cy+'" r="7" fill="'+aqua+'"/>';
}
function frame(t) {
  let s='<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540">'+rect(0,0,960,540,0,paper);
  const title=t<12.2?'What speed do you need?':t<17.5?'Divide the two times':t<24.6?'One minute at 1.5×':t<30?'Ten minutes saved':t<36.25?'Replay a difficult line':'Back to your pace';
  s+=label(title,60,101,49,navy,710);
  const top=t<17.5||t>=24.6?'30 min':'90 sec',bottom=t<17.5||t>=24.6?'20 min':'60 sec';
  if(t<12.2 || (t>=17.5 && t<30)){
    const factor=t<12.2?ease(t/3):1;
    const factor2=t<12.2?ease((t-5.8)/2):1;
    s+=label('Video left',60,211,27,muted,500)+label(top,530,211,34,navy,710,'end');
    s+=rect(60,239,470,21,10,'#cedfdf')+rect(60,239,470*factor,21,10,navy);
    s+=label('Watch time',60,331,27,muted,500)+label(bottom,530,331,34,navy,710,'end');
    s+=rect(60,359,470,21,10,'#cedfdf')+rect(60,359,470*2/3*factor2,21,10,'#10a581');
    if(t>=24.6)s+=rect(381,359,149,21,10,'#ffa977')+label('10 min',455,419,25,navy,650,'middle');
    s+=dial(740,277,125,t<12.2?(0.5-ease((t-6)/5)/6):t<24.6?clamp((t-17.5)/7.1):1/3);
  } else if(t<17.5) {
    s+=label('30 ÷ 20',60,299,103,navy,730);
    if(t>=14.8)s+=label('= 1.5×',485,299,103,'#00866a',760);
    s+=label('Video length',67,367,24,muted,500)+label('Time available',303,367,24,muted,500);
    if(t>=14.8)s+=label('Playback speed',666,367,24,muted,500);
  } else {
    const back=t<36.25;
    s+=label(back?'1×':'1.5×',57,300,120,navy,770);
    s+=label(back?'Ten seconds at normal speed':'Keep watching from here',65,372,31,muted,500);
    s+=dial(740,277,125,back?(1-ease((t-30)/6.25))/6:(t-36.25)/10,back);
  }
  for(let i=0;i<5;i++){
    const x=60+i*170, a=[0,12.2,17.5,24.6,30,42];
    s+=rect(x,461,158,5,2.5,'#c7dadb')+rect(x,461,158*clamp((t-a[i])/(a[i+1]-a[i])),5,2.5,dark);
  }
  return Buffer.from(s+'</svg>');
}
async function render(){
  const proc=spawn('ffmpeg',['-hide_banner','-v','error','-n','-f','rawvideo','-pix_fmt','rgb24','-s','960x540','-r',String(fps),
    '-i','pipe:0','-i',wav,'-map','0:v:0','-map','1:a:0','-c:v','libvpx-vp9','-pix_fmt','yuv420p','-b:v','0','-crf','30',
    '-deadline','good','-cpu-used','4','-g','24','-threads','3','-c:a','libopus','-b:a','56k','-ac','1','-ar','48000',
    '-metadata','title=What speed do you need?','-t','42',dest],{stdio:['pipe','ignore','inherit'],windowsHide:true});
  const exit=once(proc,'exit');
  for(let f=0;f<length*fps;f++){
    const raw=await sharp(frame(f/fps)).removeAlpha().raw().toBuffer();
    if(raw.length!==960*540*3)throw new Error('Incorrect frame');
    if(!proc.stdin.write(raw))await once(proc.stdin,'drain');
  }
  proc.stdin.end();
  const [code]=await exit;
  if(code)throw new Error('Encoder failed with code '+code);
  console.log('Rendered',length*fps,'frames',fs.statSync(dest).size,'bytes');
}
render().catch(e=>{console.error(e);process.exitCode=1;});
