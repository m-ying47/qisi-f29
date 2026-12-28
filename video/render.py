"""Remotion 视频和可复用的本地中文旁白。"""
from pathlib import Path
from time import perf_counter
import os,datetime,subprocess,sys,json,shutil,wave,uuid
here=Path(__file__).resolve().parent
def command(*args):
    return subprocess.run([str(x) for x in args],cwd=here,check=True,capture_output=False)
def binary(name):
    return (shutil.which(name) or next((here/'node_modules/@remotion').glob('compositor-*/'+name+'.exe'),None) or name)
def read(file):return json.loads(file.read_text(encoding='utf8'))
def save(file,obj):file.write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf8')
def narrate(p,folder):
    lines=[];nodes={n['id']:n for n in p['nodes']}
    def add(s,text,start=0,length=None):
        if text:lines.append(dict(id=str(len(lines)),text=text,start=round(1000*(s['start']/30+start+.12)),
                                  length=round((length or s['seconds'])-.25,2)))
    for s in p['scenes']:
        n=nodes.get(s['point'])
        if s['kind']=='title':add(s,'摄影入门。'+p['title'].split('·')[-1] if n is None and p['nodes'][0]['diagram']=='iris' else p['title'])
        if s['kind']=='concept':add(s,n['voice'] or n['key'])
        if s['kind']=='quiz':
            add(s,n['quiz']['question'],0,s['seconds']*.54)
            add(s,n['reveal'] or n['quiz']['explanation'],s['seconds']*.58,s['seconds']*.42)
        if s['kind']=='end':add(s,'记住这四个判断，试试课后练习。' if len(nodes)==4 else '再试一次。')
    save(folder/'lines.json',lines)
    command('powershell.exe','-NoProfile','-ExecutionPolicy','Bypass','-File',here/'narrate.ps1',folder)
    return lines
def render(out,silent=False):
    out=Path(out).resolve();p=read(out/'props.json');t=perf_counter()
    job_id=datetime.datetime.now().strftime('%Y%m%d_%H%M%S_')+uuid.uuid4().hex[:6]
    job=dict(job_id=job_id,status='running',version='Remotion 4.0.552',frames=p['frames'])
    save(out/'render.json',job);cmd=['node',here/'film.cjs',out,'--fast']
    if os.getenv('STILLS'):cmd.pop()
    command(*cmd)
    meta=read(out/'progress.json');job['render_sec']=round(perf_counter()-t,3)
    if not silent:
        folder=out/'speech';folder.mkdir(exist_ok=True)
        lines=narrate(p,folder);params=[];filters=[]
        for i,line in enumerate(lines):
            wav=folder/(str(i)+'.wav')
            with wave.open(str(wav)) as f:duration=f.getnframes()/f.getframerate()
            speed=max(1,duration/line['length']);line.update(duration=duration,speed=speed)
            params+=['-i',wav]
            filters.append(f"[{i+1}:a]atempo={speed:.5f},adelay={line['start']}:all=1[a{i}]")
        filters.append(''.join('[a%d]'%i for i in range(len(lines)))+f'amix=inputs={len(lines)}:normalize=0,apad[a]')
        command(binary('ffmpeg'),'-v','error','-y','-i',out/'film.mp4',*params,'-filter_complex',';'.join(filters),
                '-map','0:v','-map','[a]','-c:v','copy','-c:a','aac','-b:a','128k','-t',p['est_seconds'],'-movflags','+faststart',out/'video.mp4')
        save(out/'narration.json',lines);(out/'film.mp4').unlink()
    else:(out/'film.mp4').replace(out/'video.mp4')
    info=json.loads(subprocess.check_output([binary('ffprobe'),'-v','error','-show_entries','stream=codec_name,width,height,r_frame_rate,nb_frames,duration','-of','json',out/'video.mp4']))
    assert int(info['streams'][0]['nb_frames'])==p['frames']
    sec=round(perf_counter()-t,3);meta['log'].append(dict(progress=100,s=sec,status='done'))
    save(out/'progress.json',meta)
    job.update(status='done',elapsed_sec=sec,setup=meta['setup'],bytes=(out/'video.mp4').stat().st_size,streams=info['streams'])
    save(out/'render.json',job);print(job,flush=True)
if __name__=='__main__':render(sys.argv[1],'--silent' in sys.argv)
