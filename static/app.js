import {esc as e, icon, hydrate, wave, label, wardMap} from './ui.js';
import {advance,bridgeOf,timeOf,phrase,fresh,yes,cancel,id} from './dialog-flow.js';
import {listen,say,silence,stopListening,isListening} from './speech.js';

const $=s=>document.querySelector(s);
const view=$('#view'),modal=$('#dialog');
const routes={desk:'Ward desk',resident:'Resident line',field:'Field checks'};
let role='desk',room='',ward,records={reports:[],inspections:[]},sim=null,local=false;
let lang=localStorage.getItem('raasta.lang')==='hi'?'hi':'en',call=fresh(lang);
let fieldDraft=null, focusJob=null,activeSpeech='',notifyTimer,busy=false,revision=0;
let readback=localStorage.getItem('raasta.readback')!=='off',voiceMessage='',deskMessage='',lastRoomData='';
const time=v=>new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hour12:true,day:'numeric',month:'short'}).format(new Date(v));
const observationHint=()=>lang==='hi'?'आपने क्या देखा?':'Type what you would say…';
const btn=(act,title,k='',cls='btn')=>'<button type="button" data-act="'+e(act)+'" class="'+cls+'">'+(k?icon(k):'')+e(title)+'</button>';
const panelTitle=(small,title)=>'<div><span class="micro">'+e(small)+'</span><h2>'+e(title)+'</h2></div>';
function notify(s){$('#notice').textContent=s;clearTimeout(notifyTimer);notifyTimer=setTimeout(()=>$('#notice').textContent='',5500)}
async function api(path,body){
 const opts=body!==undefined?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{};
 const r=await fetch(path,opts);
 const data=await r.json().catch(()=>({}));
 if(!r.ok)throw Object.assign(Error(data.error||'Could not reach the ward desk. Try again.'),{status:r.status});
 return data;
}
async function action(name,data){
 records=await api('/api/rooms/'+room+'/'+name,data);
 revision++;lastRoomData=JSON.stringify(records);
}
function changeRole(newRole){
 if(!routes[newRole])newRole='desk';
 if(role!==newRole){stopListening(true);silence();activeSpeech='';voiceMessage='';}
 role=newRole;
 history.replaceState(null,'',location.pathname+location.search+'#'+role);
 render();
}
function intro(k,title,sub,controls=''){
 return '<span class="eyebrow">'+e(k)+'</span><div class="titlebar"><div><h1>'+e(title)+'</h1><p class="sub">'+e(sub)+'</p></div>'+controls+'</div>';
}
function mic(title){return btn('mic',activeSpeech||title,'mic','btn '+(activeSpeech?'recording':'primary'));}
function textInput(placeholder){return '<form class="textform" id="words"><input maxlength="1200" autocomplete="off" aria-label="Voice transcript or typed reply" id="wordsInput" placeholder="'+e(placeholder)+'"><button class="btn sm" aria-label="Send reply">'+icon('send')+'</button></form>'}
function msg(){return '<div class="hint err" role="status" id="speechNote">'+e(voiceMessage)+'</div>'}
function stats(){
 const n=records.inspections.filter(x=>!x.closed).length;
 return '<div class="statrow">'+[[records.reports.length,'Resident reports','file'],[n,'Open inspections','flag'],[records.inspections.length-n,'Field checks complete','check']].map(([val,t,k])=>'<div class="stat"><span class="stat-icon">'+icon(k)+'</span><div><strong>'+val+'</strong><small>'+t+'</small></div></div>').join('')+'</div>';
}
function timeline(){
 const items=[...records.reports.map(r=>({date:r.created,title:label(r.bridge),note:r.observation,meta:'Resident report · Seen: '+r.observed,icon:'file'})),
 ...records.inspections.flatMap(j=>[{date:j.created,title:label(j.bridge),note:'Field crew assigned to inspect this crossing.',meta:'Inspection assigned',icon:'flag'},...(j.closed?[{date:j.closed,title:label(j.bridge),note:j.finding,meta:'Field finding · Seen: '+j.observed,icon:'check'}]:[])])].sort((a,b)=>b.date.localeCompare(a.date));
 return '<section class="panel pad timeline"><div class="panel-title">'+panelTitle('Shift log','Activity ledger')+'<span class="right-note">'+items.length+' events</span></div>'+(items.length?'<ul class="list">'+items.map(r=>'<li class="entry"><span class="badgeicon">'+icon(r.icon)+'</span><div><strong>'+e(r.title)+'</strong><p>'+e(r.note)+'</p><small>'+e(r.meta)+' · '+time(r.date)+' IST</small></div></li>').join('')+'</ul>':'<p class="note">Confirmed resident reports, assignments and field findings appear here in time order.</p>')+'</section>';
}
function desk(){
 const open=records.inspections.filter(x=>!x.closed);
 const inspection=sim&&open.find(job=>job.bridge===sim.bridge);
 const simulation=sim?'<div class="assessment" aria-live="polite"><div class="assessment-copy"><span class="micro">Possible impact · '+e(label(sim.bridge))+'</span><p class="impact">'+e(simText())+'</p></div>'+
 (inspection?btn('field','View assigned check','clipboard','btn'):btn('assign:'+sim.bridge,'Assign '+label(sim.bridge),'flag','btn primary'))+'</div>':'';
 const crossings=['school','market'].map(bridge=>btn('sim:'+bridge,label(bridge),'route','chip '+(sim?.bridge===bridge?'current':''))).join('');
 const map='<section class="panel"><div class="maphead">'+panelTitle('Vehicle access','Crossing map')+'<span class="status '+(sim?'warn':'')+'">'+(sim?'Simulation':'Baseline')+'</span></div>'+
 '<div class="sims"><b>Simulate a closure</b><div class="row">'+crossings+(sim?btn('baseline','Restore baseline','','chip'):'')+'</div>'+simulation+'</div>'+
 '<div class="mapbox">'+wardMap(ward,sim)+'</div><div class="legend"><span><b class="key"></b>Public clinic</span><span><b class="key road"></b>Vehicle route</span>'+(sim?'<span><b class="key cross"></b>Simulated closure</span>':'')+(sim?.bridge==='market'?'<span><b class="key detour"></b>Clinic detour</span>':'')+'</div></section>';
 const commands='<section class="panel pad voice-console"><div class="panel-title"><div><h2>Ask the ward desk</h2></div>'+icon('mic')+'</div><p class="note">“Which streets lose clinic access if School Bridge closes?”</p>'+
 '<div class="controls">'+mic('Speak a command')+'</div>'+textInput('Ask about a bridge or assign a check…')+msg()+
 (deskMessage&&(!sim||deskMessage!==label(sim.bridge)+': '+simText())?'<p class="impact">'+e(deskMessage)+'</p>':'')+'</section>';
 const queue='<section class="panel pad"><div class="panel-title"><h2>Crew queue</h2><span class="status">'+open.length+' open</span></div>'+
 (open.length?open.map(job=>'<div class="aside-detail"><b>'+e(label(job.bridge))+'</b><small>Awaiting field check</small></div>').join(''):'<p class="note">Assigned crossings will appear here.</p>')+
 btn('field','View field checks','clipboard','btn full')+'</section>';
 return intro('Ward 07 · Monsoon drill','Ward overview','Check which roads keep neighbourhoods connected to their clinics.',btn('resident','Report a crossing','mic','btn primary'))+
 stats()+'<div class="workspace">'+map+'<div class="stack">'+commands+queue+'</div></div>'+timeline();
}
function simText(){if(!sim)return '';return sim.affected.length?sim.affected.join(' and ')+' would lose their vehicle route to both clinics.':'No residential street loses clinic access. Bazaar Lane retains its route via Station Road.';}
function tips(){
 if(call.stage==='place')return [['School Bridge','School Bridge'],['Market Bridge','Market Bridge'],['Unknown','Location unresolved']];
 if(call.stage==='time')return [['Just now','Just now'],['Ten minutes ago','Ten minutes ago']];
 if(call.stage==='confirm')return [['Confirm','Confirm report'],['Actually, the market one','Correct to market'],['Actually, the school one','Correct to school'],['Cancel','Discard']];
 return [];
}
function resident(){
 const ended=call.stage==='saved';
 return intro('Ward 07 · Resident line','Report a crossing','Tell the ward desk what you saw, where it happened and when.',langSelect())+
 '<div class="forms"><section class="panel call"><div class="callhero"><div><span class="micro">Ward 07 · Resident line</span><h2>Voice report</h2></div>'+wave+'</div><div class="chat" role="log" aria-label="Conversation">'+call.lines.map(l=>'<div class="message '+(l.who==='You'?'user':'')+'"><small>'+e(l.who)+'</small>'+e(l.text)+'</div>').join('')+'</div>'+
 (ended?'<div class="actions">'+btn('desk','View ward desk','map','btn primary')+btn('newcall','New report','plus')+'</div>':'<div class="controls">'+mic('Speak a reply')+btn('repeat','Hear prompt','sound','btn sm')+'</div>'+textInput(observationHint())+'<div class="options">'+tips().map(([value,title])=>btn('reply:'+value,title,'','chip')).join('')+'</div>')+msg()+'</section>'+
 '<aside class="stack"><section class="panel pad"><div class="panel-title">'+'<h2>Read-back details</h2>'+'</div>'+[['Crossing',call.bridge?label(call.bridge):call.unplaced?'Location unresolved':'Waiting for landmark'],['Observation time',call.observed||'Waiting for time'],['Status',ended?'Confirmed':call.stage==='confirm'?'Awaiting confirmation':'Draft']].map(([a,b])=>'<div class="aside-detail"><small>'+a+'</small><b>'+e(b)+'</b></div>').join('')+'</section><section class="panel pad"><h3>Try a sample call</h3><p class="note">Play a recorded example and continue with its supplied transcript.</p>'+btn('sample','Use '+(lang==='hi'?'Hindi':'English')+' sample','play','btn sm')+'</section></aside></div>';
}
function langSelect(){return '<label class="row"><span class="hint">Voice language</span><select id="language" aria-label="Voice language"><option value="en">English / Hinglish</option><option value="hi" '+(lang==='hi'?'selected':'')+'>हिन्दी / Hinglish</option></select></label>'}
function field(){
 const open=records.inspections.filter(j=>!j.closed),closed=records.inspections.filter(j=>j.closed);
 const job=open.find(j=>j.id===focusJob)||open[0];
 if(job)focusJob=job.id;
 return intro('Ward 07 · Field team','Field checks','Record what the crew saw at the crossing. Confirm the finding before closing the inspection.',langSelect())+
 '<div class="forms"><section class="panel pad"><div class="panel-title">'+panelTitle('Field crew','Current assignment')+'</div>'+(job?
 '<div class="field-item active"><span class="status">Assigned</span><h2 class="gap">'+e(label(job.bridge))+'</h2><p>Assigned '+time(job.created)+' IST</p></div>'+
 (fieldDraft?'<p class="impact"><b>Confirm field finding</b><br>'+e(fieldDraft.finding)+'<br>Seen: '+e(fieldDraft.observed)+'</p>':'<p class="note">Say what you observed and when. For example, “I saw a van cross at eleven.”</p>')+
 '<div class="controls">'+mic(fieldDraft?'Speak confirmation':'Dictate finding')+(fieldDraft?btn('closejob','Confirm & close','check','btn lime')+btn('editfinding','Record again','','btn sm'):'')+'</div>'+textInput(fieldDraft?'Confirm, cancel or correct your finding…':'Describe the field observation…')+msg():
 '<div class="empty">'+icon('clipboard')+'<h3>No open field checks</h3><p>Assign a crossing from the ward desk to start an inspection.</p>'+btn('desk','Open ward desk','map','btn sm gap')+'</div>')+'</section><aside class="panel pad">'+panelTitle('Inspection history','Crew assignments')+
 (records.inspections.length?[...open,...closed].map(j=>'<div class="field-item"><span class="status">'+(j.closed?'Completed':'Open')+'</span><p><b>'+e(label(j.bridge))+'</b></p>'+(j.closed?'<p>'+e(j.finding)+'</p><small>Seen: '+e(j.observed)+'</small>':btn('job:'+j.id,'Select assignment','','chip'))+'</div>').join(''):'<p class="note">Completed checks stay here for the next shift.</p>')+'</aside></div>';
}
function render(){
 if(!ward||!room)return;
 const input=$('#wordsInput'),saved=input?.value,focused=input&&document.activeElement===input;
 $('#where').textContent=routes[role];
 document.querySelectorAll('[data-view]').forEach(b=>{b.classList.toggle('sel',b.dataset.view===role);b.setAttribute('aria-current',b.dataset.view===role?'page':'false')});
 view.innerHTML=role==='desk'?desk():role==='field'?field():resident();
 if(focused&&$('#wordsInput')){$('#wordsInput').value=saved;$('#wordsInput').focus()}
 const chat=view.querySelector('.chat');if(chat)chat.scrollTop=chat.scrollHeight;
 hydrate();
}
async function simulateBridge(b,speak=true){
 sim=await api('/api/simulate/'+b);deskMessage=label(b)+': '+simText();
 if(speak&&readback)say(deskMessage,lang);render();
}
async function assign(b){
 await action('assign',{bridge:b,id:id()});
 deskMessage=label(b)+' is in the field crew queue.';notify(deskMessage);
 if(readback)say(deskMessage,lang); render();
}
function append(who,text){call.lines.push({who,text})}
async function reply(s){
 const orig=role;
 if(busy||!s.trim())return;
 busy=true;voiceMessage='';
 try{
 if(orig==='resident'){
 if(call.stage==='saved')return;
 const result=advance(call,s);
 if(result.cancel){call=fresh(lang);notify('Draft discarded.');}
 else if(result.save){
 await action('report',{id:call.id,bridge:call.bridge,observation:call.observation,observed:call.observed,lang});
 call.stage='saved';append('You',s);append('Raasta',phrase('saved',lang));if(readback)say(phrase('saved',lang),lang);
 }else{append('You',s);append('Raasta',result.reply);if(readback)say(result.reply,lang)}
 }else if(orig==='desk'){
 const b=bridgeOf(s);
 if(/baseline|restore|सामान्य|रीसेट/iu.test(s)){sim=null;deskMessage='Baseline routes restored.';}
 else if(!b){deskMessage='Which crossing: School Bridge or Market Bridge? Please repeat the command with the crossing name.';if(readback)say(deskMessage,lang);}
 else if(/assign|inspect|send|भेज|जाँच|जांच|bhej/iu.test(s))await assign(b);
 else await simulateBridge(b);
 }else{
 if(!focusJob)return;
 if(fieldDraft&&cancel(s)){fieldDraft=null;return}
 if(fieldDraft&&yes(s)){await finishJob();return}
 fieldDraft={id:focusJob,finding:s,observed:timeOf(s)||''};
 if(!fieldDraft.observed)fieldDraft.observed='Time unspecified by worker';
 if(readback)say(s+'. '+(lang==='hi'?'सही है?':'Is that right? Say confirm to close.'),lang);
 }
 }finally{busy=false;render();if($('#wordsInput'))$('#wordsInput').value=''}
}
async function finishJob(){
 if(!fieldDraft)return;await action('close',fieldDraft);fieldDraft=null;focusJob=null;notify('Inspection completed. Finding saved.');render();
}
async function micClick(){
 if(isListening()){stopListening();return}
 await listen({local,lang,text:s=>reply(s).catch(fail),status:s=>{activeSpeech=s;render()},error:s=>{voiceMessage=s;notify(s);render()}});
}
function settings(){
 $('#dialogBody').innerHTML='<h2>Drill settings</h2><p>Share this room with another device on the same server. Anyone with its link can participate in the drill.</p>'+btn('share','Copy room link','layers')+'<div class="field-item"><b>Voice engine</b><p>'+e(local?'Local multilingual Whisper worker':'Browser speech recognition')+'</p>'+btn('readback',readback?'Mute spoken replies':'Enable spoken replies','sound','btn sm')+'</div><div class="field-item"><b>Reset this room</b><p>Remove this drill’s reports and inspections.</p>'+btn('askreset','Reset demo','refresh','btn sm')+'</div>';
 if(!modal.open)modal.showModal();
}
let demoAudio;
async function handle(act){
 const [key,...rest]=act.split(':'),v=rest.join(':');
 if(routes[key]){changeRole(key);return}
 switch(key){
 case 'mic':return micClick();
 case 'sim':return simulateBridge(v);
 case 'assign':return assign(v);
 case 'baseline':sim=null;deskMessage='';break;
 case 'reply':return reply(v);
 case 'repeat':say(call.lines.at(-1).text,lang);return;
 case 'job':focusJob=v;fieldDraft=null;break;
 case 'closejob':return finishJob();
 case 'editfinding':fieldDraft=null;break;
 case 'newcall':call=fresh(lang);break;
 case 'sample':{
   if(call.stage!=='start' && call.stage!=='saved'){notify('Finish or discard your current report before starting a sample.');return;}
   call=fresh(lang);silence();demoAudio?.pause();demoAudio=new Audio('/audio/report-'+lang+'.wav');
   const sampleLang=lang,sampleId=call.id;
   const sampleText=lang==='hi'?'दूध के बूथ के पीछे वाले पुल से दो बाइक निकल गईं। एक वैन वापस मुड़ गई।':'At the bridge behind the milk booth, two bikes crossed. A van turned back.';
   demoAudio.onended=()=>{if(role==='resident'&&call.id===sampleId&&lang===sampleLang&&call.stage==='start')reply(sampleText).catch(fail)};
   await demoAudio.play();notify('Playing recorded example…');break;}
 case 'readback':readback=!readback;localStorage.setItem('raasta.readback',readback?'on':'off');silence();settings();return;
 case 'share':{
 const url=location.origin+location.pathname+'?room='+room;
 try{await navigator.clipboard.writeText(url);notify('Room link copied.')}catch{$('#dialogBody').innerHTML='<h2>Share drill room</h2><p class="break">'+e(url)+'</p>'}return;}
 case 'askreset':$('#dialogBody').innerHTML='<h2>Clear this drill?</h2><p>This clears the reports and inspections for everyone using this room.</p><div class="actions">'+btn('reset','Clear room','refresh','btn primary')+btn('dismiss','Keep records')+'</div>';return;
 case 'reset':await action('reset',{confirm:'RESET'});sim=null;fieldDraft=null;call=fresh(lang);deskMessage='';modal.close();notify('Drill reset.');break;
 case 'dismiss':modal.close();return;
 }
 render();
}
const fail=err=>{voiceMessage=err.message||'Something went wrong. Try again.';notify(voiceMessage);render()};
document.addEventListener('click',ev=>{
 const el=ev.target.closest('[data-view],[data-act],[data-map],#settings');
 if(!el)return;
 if(el.dataset.view)return changeRole(el.dataset.view);
 if(el.id==='settings')return settings();
 Promise.resolve(el.dataset.map?simulateBridge(el.dataset.map):handle(el.dataset.act)).catch(fail)
});
document.addEventListener('keydown',evt=>{if((evt.key==='Enter'||evt.key===' ')&&evt.target.dataset.map){evt.preventDefault();simulateBridge(evt.target.dataset.map).catch(fail)}});
document.addEventListener('submit',evt=>{if(evt.target.id==='words'){evt.preventDefault();const input=$('#wordsInput');const s=input.value;input.value='';reply(s).catch(fail)}});
document.addEventListener('change',evt=>{if(evt.target.id==='language'){lang=evt.target.value;localStorage.setItem('raasta.lang',lang);stopListening(true);silence();call.lang=lang;if(call.stage==='start')call=fresh(lang);render()}});
window.addEventListener('hashchange',()=>changeRole(location.hash.slice(1)));
async function init(){
 const url=new URL(location.href);
 room=url.searchParams.get('room')||localStorage.getItem('raasta.room')||'';
 if(room&&!/^[a-f0-9]{32}$/.test(room))throw Error('Invalid drill link. Open the home URL for a new room.');
 if(room){try{records=await api('/api/rooms/'+room)}catch(err){if(err.status!==404||url.searchParams.has('room'))throw err;room=''}}
 if(!room)room=(await api('/api/rooms',{})).room;
 localStorage.setItem('raasta.room',room);
 ward=await api('/api/ward');changeRole(location.hash.slice(1));
 api('/api/speech/status').then(x=>{local=x.available}).catch(()=>{});
 setInterval(async()=>{if(document.hidden||busy)return;const seq=revision;
 try{const d=await api('/api/rooms/'+room),serialized=JSON.stringify(d);if(seq!==revision||serialized===lastRoomData)return;
 lastRoomData=serialized;records=d;render()}catch{notify('Connection interrupted. Reconnecting…')}},4000)
}
hydrate();init().catch(err=>{view.innerHTML='<div class="panel pad"><h2>Unable to open drill</h2><p>'+e(err.message)+'</p><a href="/">Open workspace</a></div>'});
