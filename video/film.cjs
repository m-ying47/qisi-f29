const {bundle}=require('@remotion/bundler');
const {renderStill,renderMedia,selectComposition}=require('@remotion/renderer');
const fs=require('fs'),path=require('path');
const out=path.resolve(process.argv[2]),inputProps=JSON.parse(fs.readFileSync(path.join(out,'props.json'),'utf8'));
const browserExecutable=process.env.BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
(async()=>{
 const t=Date.now(),serveUrl=await bundle({entryPoint:path.join(__dirname,'src.jsx')});
 const opt={serveUrl,inputProps,browserExecutable,logLevel:'error',timeoutInMilliseconds:90000};
 const composition=await selectComposition({...opt,id:'Qisi'});
 const shots=inputProps.scenes.map(s=>[s.kind+'_'+s.point,s.start+Math.floor(s.frames*.8)]);
 if(!process.argv.includes('--fast'))for(const [i,[name,frame]] of shots.entries()){
 if(i>2&&i<shots.length-1&&!process.argv.includes('--all'))continue;
 await renderStill({...opt,composition,frame,output:path.join(out,name+'.png'),imageFormat:'png'});
 }
 if(process.argv.includes('--still'))return;
 const setup=(Date.now()-t)/1000;
 let last=-1;const log=[];
 await renderMedia({...opt,composition,codec:'h264',crf:19,pixelFormat:'yuv420p',concurrency:8,muted:true,
 outputLocation:path.join(out,'film.mp4'),onProgress:({renderedFrames,encodedFrames})=>{
 const progress=Math.min(99,Math.floor((85*renderedFrames+15*encodedFrames)/composition.durationInFrames));
 if(progress>last){log.push({progress,renderedFrames,encodedFrames,s:(Date.now()-t)/1000});last=progress;if(progress%20===0)console.log(progress+'%');}
 }});
 fs.writeFileSync(path.join(out,'progress.json'),JSON.stringify({setup,log},null,2));
})().catch(e=>{console.error(e);process.exitCode=1})
