"""数理动画路线：在固定焦距下，以 r = f / (2N) 绘制孔径变化。"""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
from render import read,save
from imageio_ffmpeg import get_ffmpeg_exe
import os,subprocess,sys,math,time,functools
folder=Path(sys.argv[1]).resolve()
p=read(folder/'new/props.json')['nodes'][0];q=p['quiz']
out=folder/'math';out.mkdir(exist_ok=True)
start=time.perf_counter()
font=functools.lru_cache(None)(lambda sz:ImageFont.truetype(os.getenv('LESSON_FONT','C:/Windows/Fonts/msyhbd.ttc'),sz))
paper='#fff7df';ink='#143e39';warm='#d3542e';light='#83bea5'
def frame(i):
    im=Image.new('RGB',(1280,720),paper);d=ImageDraw.Draw(im)
    def label(x,y,s,sz,c=ink):d.text((x,y),s,font=font(sz),fill=c,anchor='lm')
    label(76,65,'启思    /    光圈实验',26)
    label(1050,65,f'{i/30:04.1f}  /  20 s',22)
    d.line((76,108,1204,108),fill=ink,width=2)
    if i<300:
        t=min(1,max(0,(i-90)/190));n=8/(1+3*(1-math.cos(t*math.pi))/2)
        label(76,205,'同一镜头',32,warm)
        label(76,300,'光圈值与开口',62)
        label(76,410,p['key'],37);label(76,482,p['trap'],28)
        label(76,576,'焦距固定时，开口直径 = 焦距 ÷ 光圈值',24)
        x,y=958,358;r=294/n
        for j in range(2):
            a=204-13*j;d.ellipse((x-a,y-a,x+a,y+a),outline=ink,width=3)
        d.ellipse((x-r,y-r,x+r,y+r),fill='#f3b45d',outline=warm,width=3)
        d.line((x-r,y,x+r,y),fill=ink,width=3)
        for dx in [x-r,x+r]:d.line((dx,y-10,dx,y+10),fill=ink,width=3)
        label(888,602,'f / %.1f'%n,32,warm)
    elif i<540:
        label(76,210,q['question'],48)
        for n,a in enumerate(q['options']):
            x=76+578*(n%2);y=292+122*(n//2);hit=i>=440 and n==q['answer']
            d.rounded_rectangle((x,y,x+550,y+100),radius=16,fill=ink if hit else '#f4ebce',outline=ink,width=2)
            label(x+30,y+50,'ABCD'[n]+'     '+a,34,paper if hit else ink)
        label(76,595,q['explanation'] if i>=440 else '选一档，想想镜头的开口。',32,warm)
    else:
        label(76,253,'再想一遍',44,warm);label(76,395,p['key'],68)
    d.line((76,666,1204,666),fill=light,width=7);d.line((76,666,76+1128*(i+1)/600,666),fill=warm,width=7)
    return im
for i in [0,230,481]:frame(i).save(out/f'frame{i}.png')
setup=time.perf_counter()-start
proc=subprocess.Popen([get_ffmpeg_exe(),'-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1280x720','-r','30','-i','-','-an','-vcodec','libx264','-threads','4','-pix_fmt','yuv420p','-crf','19','-movflags','+faststart',out/'video.mp4'],stdin=subprocess.PIPE)
for i in range(600):proc.stdin.write(frame(i).tobytes())
proc.stdin.close()
assert proc.wait()==0
secs=time.perf_counter()-start
save(out/'render.json',dict(engine='Python/Pillow + FFmpeg',status='done',setup=round(setup,3),elapsed_sec=round(secs,3),frames=600,bytes=(out/'video.mp4').stat().st_size))
