import React from 'react';
import {Composition,registerRoot,useCurrentFrame,AbsoluteFill,interpolate,spring} from 'remotion';
const palette={aurora:['#063e3a','#0b5953','#a4edbf','#ffcd65'],starry:['#122249','#203461','#ace2ff','#fcc675'],sunset:['#6c2131','#853545','#ffdfae','#ffb06a'],mono:['#20242c','#353b46','#e5ebfa','#fff']};
const ink='#fffbee';
const range=n=>Array.from({length:n},(_,i)=>i);
const pad=i=>String(i).padStart(2,'0');
function Diagram({type,f,colors,live}){
 const [bg,panel,mint,sun]=colors;
 const t=live?(1-Math.cos(Math.PI*Math.min(1,Math.max(0,(f-22)/128))))/2:.65;
 const r=48+t*69, cx=190, cy=176;
 const iris=type==='iris';
 const txt=(x,y,s,c=ink,size=30)=><text x={x} y={y} fill={c} fontSize={size} fontWeight="bold" textAnchor="middle">{s}</text>;
 return <svg width="396" height="390" viewBox="0 0 380 390">
 {iris?<g>
 {range(60).map(i=><line key={i} transform={'rotate('+6*i+' 190 176)'} x1="190" y1="10" x2="190" y2={i%5===0?26:17} stroke={i%5===0?sun:mint} strokeWidth="2"/>)}
 <circle cx={cx} cy={cy} r={140} fill={panel} stroke={mint} strokeWidth="3"/>
 {range(9).map(i=><path key={i} transform={'rotate('+40*i+' 190 176)'} d={'M190 36 Q290 60 '+(190+r)+' 176'} stroke={mint} fill="none" strokeWidth={3}/>)}
 <circle cx="190" cy="176" r={r} fill={sun}/><circle cx="190" cy="176" r={r*.74} fill={ink} opacity=".5"/>
 {txt(190,382,live?'小开口   →   大开口':'光圈开口',mint,26)}</g>:
 type==='motion'?<g>
 {range(7).map(i=><path key={i} d={'M 28 '+(72+38*i)+' H 352'} stroke={mint} strokeDasharray="4 9" opacity=".34"/>)}
 {range(17).map(i=><circle key={i} cx={278-i*(1-t*.95)*13} cy={184+Math.sin(f/40)*14} r="38" opacity={.6-i*.035} fill={sun}/>)}
 <path d="M48 74H324l-18 -10m18 10l-18 10" stroke={ink} strokeWidth="4" fill="none"/>
 {txt(190,338,'长曝光    →    短曝光',mint,26)}</g>:type==='signal'?<g>
 {range(120).map(i=><rect key={i} x={24+i%12*28} y={33+Math.floor(i/12)*28} rx={3} width={24} height={24} fill={i%12>3&&i%12<9&&i>26&&i<92?sun:mint} opacity={.12+.29*t+(.22+.27*t)*Math.sin(i*31.84)**2+(i%12>3&&i%12<9&&i>26&&i<92?.25:0)}/>)}
 {txt(190,358,'ISO  100    →    800',mint,28)}</g>:type==='ev'?<g>
 <rect x="24" y="26" width="332" height="211" rx="14" fill={'rgb('+(80+t*70)+','+(129+t*66)+','+(145+t*75)+')'}/>
 <circle cx="282" cy="93" r="29" fill={sun}/><path d="M24 213L122 80 207 179 257 129 356 216V237H24Z" fill={ink} opacity={.5+.49*t}/>
 {range(17).map(i=><line key={i} x1={30+20*i} x2={30+20*i} y1={267} y2={i%4?278:288} stroke={ink} strokeWidth={2}/>)}
 <circle cx={190+80*t} cy={304} r="9" fill={sun}/>{txt(190,357,'−2      −1       0      +1      +2',mint,22)}</g>:<g>{[1,2,3].map((v,i)=><g key={i}><rect x="76" y={220-73*i} width="228" height="64" fill={i===2?sun:mint} rx={8}/>{txt(190,264-i*73,v,bg,32)}</g>)}</g>}
 </svg>
}
function Film({nodes,scenes,frames,animated,theme,title}){
 const frame=useCurrentFrame(),s=scenes.find(a=>frame>=a.start&&frame<a.start+a.frames),f=frame-s.start;
 const colors=palette[theme]||palette.aurora,[bg,panel,mint,sun]=colors;
 const i=nodes.findIndex(n=>n.id===s.point),p=nodes[i]||nodes[0],q=p.quiz;
 const ready=animated?spring({frame:f,fps:30,config:{damping:20,stiffness:125}}):1;
 const reveal=f>=s.frames*.58;
 const top={fontSize:22,color:mint,letterSpacing:2,fontWeight:600};
 const big={fontSize:72,lineHeight:1.3,fontWeight:800,letterSpacing:1};
 return <AbsoluteFill style={{fontFamily:'Microsoft YaHei, sans-serif',color:ink,background:bg,padding:'45px 72px',overflow:'hidden'}}>
 <div style={{display:'flex',...top,alignItems:'center',gap:14}}><svg width={32} height={32} viewBox="0 0 32 32">{range(6).map(k=><path key={k} transform={'rotate('+60*k+' 16 16)'} d="M6 4H21L14 13Z" fill={sun}/>)}</svg>启思　/　{title.split('·')[0].trim()}<span style={{marginLeft:'auto',fontFamily:'Consolas',fontSize:20}}>{i>=0?pad(i+1)+'  /  '+pad(nodes.length):'MICRO  LESSON'}</span></div>
 <div style={{flex:1,display:'flex',alignItems:'center',transform:'translateY('+(1-ready)*18+'px)'}}>
 {s.kind==='title'&&<><div style={{flex:1}}><div style={{...top,color:sun,fontSize:26}}>这一课　/　{nodes.length} 个知识点</div><div style={{...big,fontSize:77,margin:'23px 0 36px'}}>{title.split('·').pop().trim()}</div><div style={{fontSize:29,lineHeight:1.7,color:mint}}>{nodes.map(n=>n.name).join('　/　')}</div></div><div style={{transform:'scale('+(animated?.78+.22*ready:1)+')'}}><Diagram type={p.diagram} colors={colors} f={f*1.42} live={animated}/></div></>}
 {s.kind==='concept'&&<><div style={{width:700}}><div style={{...top,color:sun,fontSize:25}}>原理　/　{p.objective||'读懂关键概念'}</div><div style={{...big,margin:'10px 0 26px',fontSize:p.name.length>8?53:66}}>{p.name}</div>
 <div style={{fontSize:p.key.length>30?29:42,lineHeight:1.55,marginBottom:18}}>{p.key}</div>
 <div style={{color:mint,fontSize:p.trap.length>22?25:32,lineHeight:1.52}}>{p.trap}</div>
 {p.example&&<div style={{color:sun,marginTop:38,fontSize:26}}>应用　{p.example}</div>}</div>
 <div style={{marginLeft:'auto',background:panel,borderRadius:32,padding:'27px 12px'}}><Diagram f={f} type={p.diagram} colors={colors} live={animated}/></div></>}
 {s.kind==='quiz'&&<div style={{width:'100%'}}><div style={{...top,color:sun,fontSize:25}}>随堂测试　/　{p.name}<span style={{float:'right'}}>{reveal?'核对答案':Math.ceil((s.frames*.58-f)/30)+' 秒'}</span></div>
 <div style={{fontWeight:700,fontSize:q.question.length>23?36:46,margin:'24px 0 31px'}}>{q.question}</div>
 <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
 {q.options.map((o,j)=>{const hit=reveal&&j===q.answer;return <div key={j} style={{padding:'20px 32px',fontWeight:600,fontSize:32,borderRadius:14,background:hit?sun:panel,color:hit?bg:ink,display:'flex',alignItems:'center'}}><b style={{fontFamily:'Consolas',marginRight:24,color:hit?bg:mint}}>{'ABCD'[j]}</b>{o}</div>})}</div>
 <div style={{color:reveal?sun:mint,fontSize:30,height:53,marginTop:33}}>{reveal?'答案 '+ 'ABCD'[q.answer]+'　'+q.explanation:'先选一项，再看解析。'}</div></div>}
 {s.kind==='bridge'&&<div style={big}>{p.name}</div>}
 {s.kind==='end'&&<div style={{width:'100%'}}><div style={{...big,fontSize:54,marginBottom:40}}>再想一遍，如何判断？</div><div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:20}}>{nodes.map((n,k)=><div key={k} style={{background:panel,borderRadius:16,padding:'24px 26px'}}><div style={{color:sun,fontWeight:700,fontSize:27}}>{pad(k+1)}　{n.name}</div><div style={{fontSize:26,marginTop:10}}>{n.objective||n.key.split('。')[0]}</div></div>)}</div></div>}
 </div>
 <div style={{display:'flex',alignItems:'center',gap:28,color:mint,fontSize:20}}><span>{({title:'导入',concept:'讲解',quiz:'练习',bridge:'回想',end:'回顾'})[s.kind]}</span><div style={{height:5,background:panel,flex:1}}><div style={{height:'100%',background:sun,width:100*(frame+1)/frames+'%'}}/></div><span style={{fontFamily:'Consolas'}}>{Math.floor(frame/30)}s / {frames/30}s</span></div>
 </AbsoluteFill>
}
const Main=()=> <Composition id="Qisi" component={Film} fps={30} width={1280} height={720} durationInFrames={30} calculateMetadata={({props})=>({durationInFrames:props.frames})}/>;
registerRoot(Main);
