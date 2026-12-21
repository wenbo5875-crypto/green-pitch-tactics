'use strict';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const uid = () => Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
const stats = {pace:'速度',stamina:'体能',passing:'传球',shooting:'射门',defense:'防守',control:'控球',keeper:'门将',
  nutmeg:'穿裆',cutInside:'内切',dribbling:'盘带',longPass:'长传',interception:'拦截',tackling:'抢断'};
const roles = {GK:'门将',LB:'左后卫',CB:'中后卫',RB:'右后卫',LWB:'左翼卫',RWB:'右翼卫',DM:'后腰',CM:'中场',AM:'前腰',LM:'左中场',RM:'右中场',LW:'左边锋',RW:'右边锋',ST:'前锋'};
const formations = {
  '4-3-3':[['GK'],['LB','CB','CB','RB'],['CM','DM','CM'],['LW','ST','RW']],
  '4-2-3-1':[['GK'],['LB','CB','CB','RB'],['DM','DM'],['LM','AM','RM'],['ST']],
  '4-4-2':[['GK'],['LB','CB','CB','RB'],['LM','CM','CM','RM'],['ST','ST']],
  '3-5-2':[['GK'],['CB','CB','CB'],['LWB','CM','DM','CM','RWB'],['ST','ST']],
  '3-4-3':[['GK'],['CB','CB','CB'],['LM','CM','CM','RM'],['LW','ST','RW']],
  '5-3-2':[['GK'],['LWB','CB','CB','CB','RWB'],['CM','DM','CM'],['ST','ST']],
  '4-1-4-1':[['GK'],['LB','CB','CB','RB'],['DM'],['LM','CM','CM','RM'],['ST']]
};
const weights = {
  GK:[0,0,1,0,1,0,12],CB:[1,2,2,0,7,1,0],LB:[4,3,2,0,5,1,0],RB:[4,3,2,0,5,1,0],
  LWB:[4,4,3,1,3,2,0],RWB:[4,4,3,1,3,2,0],DM:[1,3,5,0,5,2,0],CM:[2,3,5,2,2,4,0],
  AM:[2,2,5,3,1,5,0],LM:[4,3,4,2,2,3,0],RM:[4,3,4,2,2,3,0],
  LW:[5,2,3,4,0,5,0],RW:[5,2,3,4,0,5,0],ST:[3,2,1,8,0,4,0]
};
// Additional weights follow the order of the six new attributes in stats.
const extraWeights = {
  GK:[0,0,0,3,0,0], CB:[0,0,0,4,5,5], LB:[0,1,2,3,3,4], RB:[0,1,2,3,3,4],
  LWB:[1,3,4,3,2,3], RWB:[1,3,4,3,2,3], DM:[0,0,1,4,5,5],
  CM:[1,1,3,5,3,3], AM:[3,4,5,4,1,1], LM:[2,4,4,3,2,2], RM:[2,4,4,3,2,2],
  LW:[4,6,6,2,0,0], RW:[4,6,6,2,0,0], ST:[3,4,4,1,0,0]
};
Object.keys(weights).forEach(role => weights[role].push(...extraWeights[role]));
const family = r => r==='GK'?'g': ['LB','CB','RB','LWB','RWB'].includes(r)?'d':['DM','CM','AM','LM','RM'].includes(r)?'m':'a';
function sample(){
  const rows=[
    ['林守门','GK',[48,58,65,25,55,48,82]],['陈远','CB',[65,73,65,35,83,60,10]],
    ['周岩','CB',[62,76,61,34,81,58,10]],['李航','LB',[78,78,67,42,72,65,10]],
    ['王启','RB',[77,79,69,40,73,64,10]],['赵宁','DM',[64,82,76,48,78,70,10]],
    ['许晨','CM',[70,80,84,64,62,79,10]],['沈亦','CM',[73,77,80,68,60,78,10]],
    ['唐风','LW',[87,72,68,75,35,83,10]],['高泽','ST',[76,70,58,86,30,73,10]],
    ['陆川','RW',[85,73,69,76,35,81,10]],['何明','CB',[66,72,62,36,76,58,10]],
    ['江雨','AM',[71,68,82,71,42,82,10]],['宋一','ST',[80,72,57,79,30,70,10]]
  ];
  return {version:1,players:rows.map(([name,role,vals],i)=>({id:'s'+i,name,role,number:i+1,stats:Object.fromEntries(Object.keys(stats).map((k,j)=>[k,vals[j] ?? (role==='GK'?25:55)]))})),
    board:{formation:'4-3-3',style:'balanced',width:60,press:60,tempo:55,line:55,positions:{},lineup:[]},saved:[]};
}
const styles={balanced:'均衡',possession:'控球组织',counter:'快速反击',pressing:'高位压迫',compact:'紧凑防守'};
const presets={balanced:[60,60,55,55],possession:[72,55,42,57],counter:[62,42,85,40],pressing:[65,85,72,80],compact:[38,40,55,30]};
const storageKey='green-pitch-studio-v1';
function validPlayer(p){
  return p && typeof p.name==='string' && p.name.trim().length>0 && Object.hasOwn(roles,p.role) &&
    p.stats && Object.keys(stats).every(k=>Number.isFinite(p.stats[k]) && p.stats[k]>=0 && p.stats[k]<=100);
}
function validBoard(b){
  return b && Object.hasOwn(formations,b.formation) && Object.hasOwn(styles,b.style) &&
    ['width','press','tempo','line'].every(k=>Number.isFinite(b[k]) && b[k]>=0 && b[k]<=100) &&
    b.positions && typeof b.positions==='object' && Array.isArray(b.lineup);
}
function validData(d){
  return d && d.version===1 && Array.isArray(d.players) && d.players.length<=80 &&
    d.players.every(p=>validPlayer(p)&&typeof p.id==='string'&&Number.isInteger(p.number)&&p.number>=0&&p.number<=99) &&
    new Set(d.players.map(p=>p.id)).size===d.players.length && validBoard(d.board) &&
    Array.isArray(d.saved) && d.saved.every(s=>s && typeof s.id==='string' && typeof s.name==='string' && validBoard(s.board));
}
let data;
function migrate(raw) {
  if (!raw || raw.version !== 1 || !Array.isArray(raw.players)) return raw;
  for (const player of raw.players) {
    if (!player.stats) continue;
    for (const key of Object.keys(stats)) {
      if (player.stats[key] === undefined) player.stats[key] = 50;
    }
  }
  return raw;
}
try { const raw=migrate(JSON.parse(localStorage.getItem(storageKey))); data=validData(raw)?raw:sample(); } catch { data=sample(); }
let page='board', editingArchiveId=null, installPrompt=null, toastTimer;
function toast(s){const t=$('#toast');t.textContent=s;t.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.style.display='none',2600);}
function persist(){try{localStorage.setItem(storageKey,JSON.stringify(data));return true;}catch{toast('设备存储失败，请导出备份');return false;}}
function slots(formation){
  const rows=formations[formation], out=[];
  rows.forEach((row,ri)=>row.forEach((role,j)=>out.push({role,x:row.length===1?50:12+76*j/(row.length-1),y:ri===0?91:91-ri*79/(rows.length-1)})));
  return out;
}
function fit(p,role){
  const w=weights[role], vals=Object.keys(stats).map(k=>p.stats[k]);
  const base=w.reduce((s,n,i)=>s+n*vals[i],0)/w.reduce((a,b)=>a+b,0);
  const penalty=p.role===role?0:family(p.role)===family(role)?5:family(p.role)==='g'||family(role)==='g'?45:15;
  return Math.round(clamp(base-penalty,0,100));
}
// Assign distinct players to slots using the rectangular Hungarian algorithm.
function assign(formation){
  const ss=slots(formation), ps=data.players.slice();
  while(ps.length<ss.length) ps.push(null);
  const n=ss.length,m=ps.length, cost=ss.map(s=>ps.map(p=>p?100-fit(p,s.role):100));
  const u=Array(n+1).fill(0),v=Array(m+1).fill(0),p=Array(m+1).fill(0),way=Array(m+1).fill(0);
  for(let i=1;i<=n;i++){
    p[0]=i;let j0=0;const min=Array(m+1).fill(Infinity),used=Array(m+1).fill(false);
    do{
      used[j0]=true;const i0=p[j0];let delta=Infinity,j1=0;
      for(let j=1;j<=m;j++)if(!used[j]){const cur=cost[i0-1][j-1]-u[i0]-v[j];if(cur<min[j]){min[j]=cur;way[j]=j0;}if(min[j]<delta){delta=min[j];j1=j;}}
      for(let j=0;j<=m;j++){if(used[j]){u[p[j]]+=delta;v[j]-=delta;}else min[j]-=delta;}j0=j1;
    }while(p[j0]!==0);
    do{const j1=way[j0];p[j0]=p[j1];j0=j1;}while(j0);
  }
  const lineup=Array(n).fill(null);for(let j=1;j<=m;j++)if(p[j])lineup[p[j]-1]=ps[j-1];
  return {lineup:lineup.map(p=>p?p.id:null),score:Math.round(lineup.reduce((s,p,i)=>s+(p?fit(p,ss[i].role):0),0)/n),filled:lineup.filter(Boolean).length};
}
function resetLineup(f){data.board.formation=f;data.board.positions={};data.board.routes=[];data.board.lineup=assign(f).lineup;}
if(data.board.lineup.length!==11)resetLineup(data.board.formation);
const iconPaths={
  board:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 12h18"/><circle cx="12" cy="12" r="3"/>',
  players:'<circle cx="9" cy="7" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 4a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5"/>',
  analysis:'<path d="M4 20V9M10 20V4M16 20v-8M22 20H2"/>',
  training:'<path d="M3 12h4m10 0h4M7 6v12m10-12v12M10 8v8m4-8v8M10 12h4"/>',
  saved:'<path d="M5 3h14v18l-7-4-7 4z"/>'
};
const pages={board:'战术板',players:'球员',analysis:'分析',training:'训练',saved:'战术库'};
function nav(){
  $('#nav').innerHTML=Object.entries(pages).map(([k,v])=>'<button data-page="'+k+'" class="'+(page===k?'active':'')+'" aria-current="'+(page===k?'page':'false')+'"><svg viewBox="0 0 24 24" aria-hidden="true">'+iconPaths[k]+'</svg>'+v+'</button>').join('');
}
function heading(k,title,sub,action=''){
  return '<div class="page-head"><div><p class="eyebrow">'+k+'</p><h1>'+title+'</h1><p class="muted">'+sub+'</p></div>'+action+'</div>';
}
function modal(html){$('#modalBody').innerHTML=html;$('#modal').showModal();}
function closeModal(){if($('#modal').open)$('#modal').close();}
function modalActions(label){return '<div class="row"><button class="primary" type="submit">'+label+'</button><button type="button" class="ghost" data-action="close">取消</button></div>';}
function pitchLines(){
  return '<svg viewBox="0 0 360 480" preserveAspectRatio="none" aria-hidden="true" fill="none" stroke="#e4f6df" stroke-width="2" opacity=".8"><rect x="13" y="13" width="334" height="454"/><path d="M13 240h334 M112 13v73h136V13 M148 13v25h64V13 M112 467v-73h136v73 M148 467v-25h64v25 M153 86q27 32 54 0 M153 394q27-32 54 0"/><circle cx="180" cy="240" r="42"/><circle cx="180" cy="240" r="2" fill="#e4f6df"/><path d="M13 23q10 0 10-10 M337 13q0 10 10 10 M13 457q10 0 10 10 M337 467q0-10 10-10"/></svg>';
}
function boardPage(){
  const b=data.board;
  const controls=[['width','进攻宽度','收窄','拉宽'],['press','压迫强度','低压','高压'],['tempo','进攻节奏','缓慢','快速'],['line','防线高度','回撤','前压']];
  const ss=slots(b.formation);
  const tokens=ss.map((s,i)=>{
    const p=data.players.find(x=>x.id===b.lineup[i]);const pos=b.positions[i]||s;
    return '<button class="token '+(s.role==='GK'?'gk':'')+'" data-slot="'+i+'" style="left:'+clamp(Number(pos.x)||s.x,3,97)+'%;top:'+clamp(Number(pos.y)||s.y,3,97)+'%" aria-label="'+esc(roles[s.role]+' '+(p?p.name:'空位'))+'">'+(p?p.number:'—')+'<span>'+esc(s.role)+'</span></button>';
  }).join('');
  return heading('TACTICS BOARD','战术板','选择阵型，拖动球员调整站位，保存你的战术方案。',
    '<button class="primary" data-action="save">保存战术</button>')+
    '<div class="layout"><section class="card"><div class="cardhead"><h2>球场站位</h2><span class="pill">进攻方向 ↑</span></div>'+
    '<div class="field"><label for="formation">我方阵型</label><select id="formation">'+Object.keys(formations).map(f=>'<option '+(f===b.formation?'selected':'')+'>'+f+'</option>').join('')+'</select></div>'+
    opponentControls()+drawingControls()+'<div class="pitch" id="pitch">'+pitchLines()+opponentTokens()+tokens+drawingOverlay()+'</div><p class="pitch-note">选择球员后拖出直线箭头，继续拖向下一点形成穿插路线，最后点击完成标注。</p>'+drawingList()+
    '<div class="row"><button class="ghost" data-action="auto-lineup">自动排兵</button><button class="ghost" data-action="reset-positions">重置站位</button></div></section>'+
    '<div class="stack"><section class="card"><div class="cardhead"><h2>战术指令</h2><span class="pill">可调整</span></div>'+
    '<div class="field"><label for="style">战术风格</label><select id="style">'+Object.entries(styles).map(([k,v])=>'<option value="'+k+'" '+(b.style===k?'selected':'')+'>'+v+'</option>').join('')+'</select></div>'+
    controls.map(([k,label,low,high])=>'<div class="field"><div class="range-label"><label for="r-'+k+'">'+label+'</label><b id="v-'+k+'">'+b[k]+'</b></div><input id="r-'+k+'" data-range="'+k+'" type="range" min="0" max="100" value="'+b[k]+'"><div class="row subtle" style="justify-content:space-between"><span>'+low+'</span><span>'+high+'</span></div></div>').join('')+
    '</section><section class="card"><div class="cardhead"><h2>针对对手</h2><span class="pill">'+opponentSettings().formation+'</span></div>'+
    opponentAdvice().map(x=>'<p class="notice" style="margin-bottom:9px">'+esc(x)+'</p>').join('')+
    '<button class="primary" data-page="analysis">查看针对性排兵</button></section>'+
    '<section class="card"><div class="cardhead"><h2>即时观察</h2></div><div id="quick-insights">'+insights().slice(0,3).map(x=>'<p class="muted">• '+esc(x)+'</p>').join('')+'</div><button class="ghost" data-page="analysis">查看完整分析</button></section></div></div>';
}
function insights(){
  const b=data.board, ss=slots(b.formation), ps=b.lineup.map(id=>data.players.find(p=>p.id===id)).filter(Boolean);
  const out=[];
  if(ps.length<11)out.push('当前首发只有 '+ps.length+' 人，请补齐球员或重新排兵。');
  if(b.press>=70)out.push('高压需要全队持续跑动，注意体能和身后空间。');
  if(b.line>=70)out.push('防线较高，关注中卫回追速度及门将出击能力。');
  if(b.width>=70)out.push('进攻拉得较宽，可利用边路，同时留意中路衔接。');
  if(b.width<=35)out.push('站位偏窄，注意对手利用边路进攻的空间。');
  if(b.tempo>=70)out.push('快速推进依赖接应和传球准确性，丢球后需及时保护。');
  if(b.style==='possession')out.push('控球组织需要中场提供接应线路，观察传球与控球能力。');
  const weak=ss.map((s,i)=>({s,p:data.players.find(p=>p.id===b.lineup[i])})).filter(x=>x.p).map(x=>({...x,score:fit(x.p,x.s.role)})).sort((a,b)=>a.score-b.score)[0];
  if(weak&&weak.score<65)out.push(weak.p.name+' 在'+roles[weak.s.role]+'位置的匹配分较低，可考虑换人或针对训练。');
  if(!out.length)out.push('当前设置较均衡。可结合比赛录像观察跑位和攻守转换。');
  return out;
}
function playerPage(){
  return heading('PLAYER ROSTER','球员档案','手动记录位置与能力，数据采用 0–100 分。',
    '<button class="primary" data-action="add-player">添加球员</button>')+
    '<section class="card"><div class="cardhead"><h2>球员名单</h2><span class="pill">'+data.players.length+' 人</span></div><div class="list">'+
    (data.players.length?data.players.map(p=>'<div class="item player-row"><div class="avatar">'+p.number+'</div><div class="info"><strong>'+esc(p.name)+'</strong><span class="subtle">'+esc(roles[p.role])+' · '+p.role+'</span></div><button class="ghost" data-edit="'+esc(p.id)+'">编辑</button></div>').join(''):'<p class="empty">还没有球员，点击添加球员开始。</p>')+'</div></section>';
}
function playerModal(id){
  const p=data.players.find(x=>x.id===id)||{name:'',number:Math.min(data.players.length+1,99),role:'CM',stats:Object.fromEntries(Object.keys(stats).map(k=>[k,60]))};
  modal('<form id="player-form" data-id="'+esc(id||'')+'"><h2>'+(id?'编辑球员':'添加球员')+'</h2>'+
    '<div class="grid2"><div class="field"><label>姓名</label><input name="name" required maxlength="40" value="'+esc(p.name)+'"></div><div class="field"><label>球衣号码</label><input name="number" type="number" min="0" max="99" required value="'+p.number+'"></div></div>'+
    '<div class="field"><label>主要位置</label><select name="role">'+Object.entries(roles).map(([k,v])=>'<option value="'+k+'" '+(p.role===k?'selected':'')+'>'+v+' · '+k+'</option>').join('')+'</select></div>'+
    Object.entries(stats).map(([k,v])=>'<div class="field"><div class="range-label"><label>'+v+'</label><b id="stat-'+k+'">'+p.stats[k]+'</b></div><input type="range" min="0" max="100" name="'+k+'" value="'+p.stats[k]+'" data-stat="'+k+'"></div>').join('')+
    modalActions('保存球员')+(id?'<hr class="divider"><button type="button" class="danger" data-delete="'+esc(id)+'">删除球员</button>':'')+'</form>');
}
function tacticalFit(f,style){
  const a=assign(f), ss=slots(f), ps=a.lineup.map(id=>data.players.find(p=>p.id===id)).filter(Boolean);
  const relevant={balanced:['stamina','passing','defense'],possession:['passing','control'],counter:['pace','shooting'],pressing:['stamina','pace'],compact:['defense','stamina'] }[style];
  const quality=ps.length?ps.reduce((sum,p)=>sum+relevant.reduce((s,k)=>s+p.stats[k],0)/relevant.length,0)/ps.length:0;
  const structural={
    balanced:{},possession:{'4-3-3':3,'4-2-3-1':2,'4-1-4-1':2},
    counter:{'4-4-2':3,'3-5-2':2,'4-2-3-1':2},pressing:{'4-3-3':3,'3-4-3':3,'4-2-3-1':2},
    compact:{'5-3-2':4,'4-4-2':3,'4-1-4-1':2}
  }[style][f]||0;
  return {...a,formation:f,score:Math.round(clamp(a.score*.8+quality*.2+structural+opponentAdjustment(f,style),0,100)*10)/10,quality:Math.round(quality)};
}
function ranked(){return Object.keys(formations).map(f=>tacticalFit(f,data.board.style)).sort((a,b)=>b.score-a.score);}
function analysisPage(){
  const ranks=ranked(), best=ranks[0];
  const combinations=Object.keys(styles).flatMap(style=>Object.keys(formations).map(f=>({...tacticalFit(f,style),style}))).sort((a,b)=>b.score-a.score);
  const recommended=combinations[0];
  return heading('TACTICAL ANALYSIS','战术分析','结合球员能力、对手阵型和站位计算参考评分。')+
  '<section class="card" style="margin-bottom:18px"><h2>对手 · '+opponentSettings().formation+'</h2>'+
  opponentAdvice().map(x=>'<p class="notice" style="margin-bottom:8px">'+esc(x)+'</p>').join('')+
  '<button class="ghost" data-page="board">调整对手阵型</button></section>'+
  '<section class="card" style="margin-bottom:18px"><div class="cardhead"><h2>综合推荐</h2><span class="pill">参考分 '+recommended.score+'</span></div>'+
  '<h3>'+recommended.formation+' · '+styles[recommended.style]+'</h3><p class="muted">比较全部阵型与风格组合后，此方案的参考分最高。首发位置已匹配 '+recommended.filled+'/11 人。</p>'+
  '<button class="primary" data-combo="'+recommended.formation+'" data-style="'+recommended.style+'">应用推荐方案</button></section>'+
  '<div class="layout"><div class="stack"><section class="card"><div class="cardhead"><h2>阵型推荐</h2><span class="pill">'+styles[data.board.style]+'</span></div>'+
  '<div class="field"><label for="analysis-style">比较风格</label><select id="analysis-style">'+Object.entries(styles).map(([k,v])=>'<option value="'+k+'" '+(data.board.style===k?'selected':'')+'>'+v+'</option>').join('')+'</select></div>'+
  '<div class="list">'+ranks.map((r,i)=>'<div class="item"><div class="rank"><span class="ranknum">'+(i+1)+'</span><div class="grow" style="flex:1"><strong>'+r.formation+'</strong><div class="subtle">首发 '+r.filled+'/11 · 风格能力 '+r.quality+'</div></div><span class="score">'+r.score+'</span></div><div class="statbar" style="margin:10px 0"><i style="width:'+r.score+'%"></i></div><button class="ghost" data-apply="'+r.formation+'">应用阵型</button></div>').join('')+'</div></section></div>'+
  '<div class="stack"><section class="card"><h2>当前战术观察</h2>'+insights().map(x=>'<p class="notice" style="margin-bottom:9px">'+esc(x)+'</p>').join('')+'</section>'+
  '<section class="card"><h2>推荐首发 · '+best.formation+'</h2><div class="list">'+slots(best.formation).map((s,i)=>{const p=data.players.find(x=>x.id===best.lineup[i]);return '<div class="item row"><span class="pill">'+s.role+'</span><span style="flex:1">'+esc(p?p.name:'空位')+'</span><b>'+ (p?fit(p,s.role):0)+'</b></div>';}).join('')+'</div></section>'+
  '<p class="muted">评分使用能力权重、位置适配和风格加权，无法替代实战评估。比赛结果还受配合、状态和对手影响。</p></div></div>';
}
function trainingPage(){
  const logs=Array.isArray(data.logs)?data.logs:[];
  const plans=data.players.map(p=>{
    const w=weights[p.role], keys=Object.keys(stats);
    const priorities=keys.map((k,i)=>({k,priority:w[i]*(100-p.stats[k])})).sort((a,b)=>b.priority-a.priority).slice(0,2);
    return {p,priorities};
  });
  return heading('PLAYER DEVELOPMENT','针对性训练','按位置重要性和能力短板生成训练重点。',
    '<button class="primary" data-action="log-training">记录训练</button>')+
    '<div class="layout"><section class="card"><h2>训练建议</h2><div class="list">'+plans.map(({p,priorities})=>'<div class="item"><div class="cardhead"><h3>'+esc(p.name)+'</h3><span class="pill">'+roles[p.role]+'</span></div>'+
    priorities.map(({k})=>'<div class="statline"><span>'+stats[k]+'</span><div class="statbar"><i style="width:'+p.stats[k]+'%"></i></div><b>'+p.stats[k]+'</b></div>').join('')+
    '<p class="subtle" style="margin-top:8px">'+priorities.map(({k})=>drills[k]).join('；')+'。</p></div>').join('')+'</div></section>'+
    '<section class="card"><h2>训练记录</h2><div class="list">'+(logs.length?logs.slice().reverse().map(l=>'<div class="item"><strong>'+esc(l.name)+' · '+esc(stats[l.skill]||'训练')+'</strong><p class="subtle">'+esc(l.date)+' · '+esc(l.minutes)+' 分钟</p><p>'+esc(l.note||'')+'</p></div>').join(''):'<p class="muted">记录训练后，可在这里查看训练历史。</p>')+'</div></section></div>';
}
const drills={pace:'短距离加速与变向跑',stamina:'分组间歇跑与恢复练习',passing:'小范围传接球和一脚出球',shooting:'不同角度的射门练习',defense:'一对一防守与站位练习',control:'接球转身与带球练习',keeper:'门将接扑球与脚下配合',
  nutmeg:'面对标志门练习穿裆传球',cutInside:'边路接球内切后射门',dribbling:'绕杆变向与护球练习',longPass:'定点长传与转移练习',interception:'判断传球线路并提前移动',tackling:'一对一控制距离与抢断练习'};
function trainingModal(){
  if(!data.players.length){toast('请先添加球员');return;}
  modal('<form id="training-form"><h2>记录训练</h2><div class="field"><label>球员</label><select name="player">'+data.players.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select></div>'+
    '<div class="field"><label>训练项目</label><select name="skill">'+Object.entries(stats).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></div>'+
    '<div class="field"><label>时长（分钟）</label><input name="minutes" type="number" min="1" max="600" required value="30"></div>'+
    '<div class="field"><label>训练备注</label><textarea name="note" maxlength="300" placeholder="记录练习内容和表现"></textarea></div>'+
    '<div class="field"><label>训练后评估分（选填，手动更新能力）</label><input name="rating" type="number" min="0" max="100" placeholder="留空则保留原分数"></div>'+modalActions('保存记录')+'</form>');
}
function savedPage(){
  return heading('TACTICS LIBRARY','战术库','保存和载入战术方案，并备份全部数据。','<button class="primary" data-action="save">保存当前战术</button>')+
    '<div class="layout"><section class="card"><h2>已保存方案</h2><div class="list">'+(data.saved.length?data.saved.slice().reverse().map(s=>'<div class="item"><div class="cardhead"><h3>'+esc(s.name)+'</h3><span class="pill">'+s.board.formation+' · V'+(s.revision||1)+'</span></div><p class="muted">'+styles[s.board.style]+' · '+esc(s.date||'')+' · '+(s.board.routes||[]).length+' 条跑位</p><div class="row"><button class="primary" data-load="'+esc(s.id)+'">载入并改进</button><button class="ghost" data-remove="'+esc(s.id)+'">删除</button></div></div>').join(''):'<p class="muted">还没有保存的战术。点击保存当前战术创建方案。</p>')+'</div></section>'+
    '<section class="card"><h2>数据备份</h2><p class="muted">数据保存在当前浏览器。导出后可在另一台设备导入。</p><div class="row"><button class="primary" data-action="export">导出备份</button><label class="file-label">导入备份<input id="import-file" type="file" accept=".json,application/json"></label></div></section></div>';
}
function render(){
  stopPlayback();
  nav();$('#main').innerHTML=({board:boardPage,players:playerPage,analysis:analysisPage,training:trainingPage,saved:savedPage}[page])();
  if(page==='board'){bindPitch();bindDrawing();bindOpponent();}
}
function go(p){if(!Object.hasOwn(pages,p))return;drawingDraft=null;page=p;render();window.scrollTo(0,0);}
function bindPitch(){
  const pitch=$('#pitch');
  if(drawingMode!=='position')return;
  pitch.querySelectorAll('.token').forEach(el=>{
    let start=null, moved=false;
    el.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      start={x:e.clientX,y:e.clientY};moved=false;el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove',e=>{
      if(!start)return;
      if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>5)moved=true;
      if(!moved)return;
      const rect=pitch.getBoundingClientRect();
      const x=clamp((e.clientX-rect.left)/rect.width*100,5,95),y=clamp((e.clientY-rect.top)/rect.height*100,5,95);
      data.board.positions[el.dataset.slot]={x,y};
      el.style.left=x+'%';el.style.top=y+'%';el.classList.add('dragging');
    });
    const finish=e=>{
      if(!start)return;
      start=null;el.classList.remove('dragging');
      if(moved){persist();moved=false;}else if(e.type==='pointerup')slotModal(Number(el.dataset.slot));
    };
    el.addEventListener('pointerup',finish);el.addEventListener('pointercancel',finish);
    el.addEventListener('click',e=>{if(e.detail===0)slotModal(Number(el.dataset.slot));});
  });
}
function slotModal(i){
  const b=data.board,s=slots(b.formation)[i];
  if(!s)return;
  modal('<form id="slot-form" data-slot="'+i+'"><h2>更换球员 · '+roles[s.role]+'</h2>'+
    '<div class="field"><label>选择球员</label><select name="player"><option value="">空位</option>'+
    data.players.map(p=>'<option value="'+esc(p.id)+'" '+(b.lineup[i]===p.id?'selected':'')+'>'+esc(p.number+' · '+p.name+' · '+roles[p.role]+' · 匹配 '+fit(p,s.role))+'</option>').join('')+
    '</select></div>'+modalActions('确认')+'</form>');
}
function setStyle(k){
  if(!Object.hasOwn(styles,k))return;
  data.board.style=k;
  ['width','press','tempo','line'].forEach((key,i)=>data.board[key]=presets[k][i]);
  persist();render();
}
function copy(v){return JSON.parse(JSON.stringify(v));}
function saveModal(){
  const parent=data.saved.find(s=>s.id===editingArchiveId);
  modal('<form id="save-form"><h2>保存战术方案</h2><p class="muted">'+data.board.formation+' · '+styles[data.board.style]+'</p><div class="field"><label>方案名称</label><input name="name" required maxlength="60" value="'+esc(parent?parent.name:data.board.formation+' '+styles[data.board.style])+'"></div>'+
    (parent?'<div class="field"><label><input type="checkbox" name="revision" checked style="width:auto"> 从载入方案创建新版本</label></div>':'')+
    modalActions('保存方案')+'</form>');
}
function confirmAction(title,detail,fn){
  modal('<h2>'+esc(title)+'</h2><p>'+esc(detail)+'</p><div class="row"><button id="confirm-yes" class="danger">确认</button><button class="ghost" data-action="close">取消</button></div>');
  $('#confirm-yes').onclick=()=>{closeModal();fn();};
}
function exportData(){
  if(window.AndroidBackup){window.AndroidBackup.save(JSON.stringify(data));return;}
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='football-tactics-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
document.addEventListener('click',e=>{
  const el=e.target.closest('button');if(!el)return;
  const d=el.dataset;
  if(d.drawMode && Object.hasOwn(drawingLabels,d.drawMode)){
    drawingMode=d.drawMode;drawingDraft=null;
    if(drawingMode==='opponent')opponentSettings().visible=true;
    persist();render();return;
  }
  if(d.removeRoute!==undefined){data.board.routes.splice(Number(d.removeRoute),1);persist();render();return;}
  if(d.page){go(d.page);return;}
  if(d.edit){playerModal(d.edit);return;}
  if(d.delete){
    const id=d.delete,p=data.players.find(x=>x.id===id);if(!p)return;
    confirmAction('删除球员','删除 '+p.name+' 后，相关首发位置会变为空位。',()=>{
      data.players=data.players.filter(x=>x.id!==id);
      data.board.lineup=data.board.lineup.map(x=>x===id?null:x);
      data.saved.forEach(s=>s.board.lineup=s.board.lineup.map(x=>x===id?null:x));
      persist();render();toast('球员已删除');
    });return;
  }
  if(d.apply){resetLineup(d.apply);persist();go('board');toast('已应用推荐阵型和首发');return;}
  if(d.load){
    const s=data.saved.find(x=>x.id===d.load);if(!s)return;
    data.board=copy(s.board);editingArchiveId=s.id;drawingMode='move';drawingDraft=null;
    data.board.lineup=data.board.lineup.map(id=>data.players.some(p=>p.id===id)?id:null);
    persist();go('board');toast('已载入战术');return;
  }
  if(d.remove){confirmAction('删除战术','确认删除此方案？',()=>{data.saved=data.saved.filter(s=>s.id!==d.remove);persist();render();});return;}
  if(d.combo&&Object.hasOwn(formations,d.combo)&&Object.hasOwn(styles,d.style)){
    data.board.style=d.style;
    ['width','press','tempo','line'].forEach((key,i)=>data.board[key]=presets[d.style][i]);
    resetLineup(d.combo);persist();go('board');toast('已应用推荐战术和首发');return;
  }
  switch(d.action){
    case 'finish-draft':finishDrawing();break;
    case 'cancel-draft':cancelDrawing();break;
    case 'undo-route':data.board.routes?.pop();drawingDraft=null;persist();render();break;
    case 'close':closeModal();break;
    case 'save':if(drawingDraft){toast('请先完成或取消当前标注');break;}saveModal();break;
    case 'play-routes':playRoutes();break;
    case 'add-player':if(data.players.length>=80)toast('最多保存 80 名球员');else playerModal();break;
    case 'log-training':trainingModal();break;
    case 'auto-lineup':data.board.lineup=assign(data.board.formation).lineup;persist();render();toast('已自动安排首发');break;
    case 'reset-positions':data.board.positions={};persist();render();toast('站位已重置');break;
    case 'reset-opponent':opponentSettings().positions={};persist();render();toast('对手站位已重置');break;
    case 'export':exportData();break;
  }
});
document.addEventListener('input',e=>{
  const el=e.target,d=el.dataset;
  if(d.range){
    data.board[d.range]=Number(el.value);$('#v-'+d.range).textContent=el.value;
    persist();$('#quick-insights').innerHTML=insights().slice(0,3).map(x=>'<p class="muted">• '+esc(x)+'</p>').join('');
  }
  if(d.stat)$('#stat-'+d.stat).textContent=el.value;
});
document.addEventListener('change',async e=>{
  const el=e.target;
  if(el.id==='drawing-slot'){drawingSlot=Number(el.value);cancelDrawing();}
  if(el.id==='formation'){resetLineup(el.value);persist();render();}
  if(el.id==='opponent-formation'){
    const opponent=opponentSettings();opponent.formation=el.value;opponent.positions={};persist();render();
  }
  if(el.id==='show-opponent'){
    opponentSettings().visible=el.checked;
    if(!el.checked && drawingMode==='opponent')drawingMode='move';
    persist();render();
  }
  if(el.id==='style'||el.id==='analysis-style')setStyle(el.value);
  if(el.id==='import-file'){
    const file=el.files[0];if(!file)return;
    try{
      if(file.size>5000000)throw Error('size');
      const incoming=migrate(JSON.parse(await file.text()));
      if(!validData(incoming))throw Error('format');
      confirmAction('导入备份','导入会替换当前球员、战术和训练记录。',()=>{
        data=incoming;persist();render();toast('备份已导入');
      });
    }catch{toast('备份格式无效或文件过大');}
    el.value='';
  }
});
document.addEventListener('submit',e=>{
  const form=e.target;if(!['player-form','save-form','slot-form','training-form'].includes(form.id))return;
  e.preventDefault();const f=new FormData(form);
  if(form.id==='player-form'){
    const name=String(f.get('name')).trim();if(!name){toast('请输入姓名');return;}
    const id=form.dataset.id;
    const p={id:id||uid(),name,number:Number(f.get('number')),role:f.get('role'),stats:Object.fromEntries(Object.keys(stats).map(k=>[k,Number(f.get(k))]))};
    if(id){const i=data.players.findIndex(x=>x.id===id);if(i>=0)data.players[i]=p;}else data.players.push(p);
    toast('球员档案已保存');
  }
  if(form.id==='save-form'){
    const name=String(f.get('name')).trim();if(!name){toast('请输入方案名称');return;}
    const parent=f.get('revision')?data.saved.find(s=>s.id===editingArchiveId):null;
    const id=uid();
    data.saved.push({id,name,parentId:parent?parent.id:null,revision:parent?(parent.revision||1)+1:1,
      date:new Date().toLocaleString('zh-CN'),board:copy(data.board)});
    editingArchiveId=id;
    toast('战术方案已保存');
  }
  if(form.id==='slot-form'){
    const i=Number(form.dataset.slot),id=f.get('player')||null,old=data.board.lineup[i];
    const other=id?data.board.lineup.indexOf(id):-1;
    if(other>=0&&other!==i)data.board.lineup[other]=old;
    data.board.lineup[i]=id;
  }
  if(form.id==='training-form'){
    const p=data.players.find(x=>x.id===f.get('player'));if(!p)return;
    const skill=f.get('skill'),rating=f.get('rating');
    if(rating!==''&&Object.hasOwn(stats,skill))p.stats[skill]=Number(rating);
    if(!Array.isArray(data.logs))data.logs=[];
    data.logs.push({id:uid(),playerId:p.id,name:p.name,skill,minutes:Number(f.get('minutes')),note:String(f.get('note')),date:new Date().toLocaleDateString('zh-CN')});
    toast('训练记录已保存');
  }
  persist();closeModal();render();
});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('#install').hidden=false;});
$('#install').onclick=async()=>{if(!installPrompt)return;await installPrompt.prompt();installPrompt=null;$('#install').hidden=true;};
window.addEventListener('appinstalled',()=>{$('#install').hidden=true;installPrompt=null;});
if(window.AndroidBackup)$('#apk-download').hidden=true;
if('serviceWorker' in navigator && location.protocol!=='file:')window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
render();
