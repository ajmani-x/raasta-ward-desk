// User-confirmed dialogue slots. Preserve the observation verbatim; resolve only ward landmarks.
export function bridgeOf(s){
 const school=/school|skool|स्कूल|विद्यालय|पाठशाला/iu.test(s);
 const market=/market|bazaar|bazar|बाजार|बाज़ार|मार्केट|मंडी/iu.test(s);
 return school===market?null:school?'school':'market';
}
export function timeOf(s){
 return s.match(/(?:just now|right now|this morning|yesterday|today morning|अभी(?: अभी)?|आज सुबह|कल शाम|(?:\d+|ten|five|twenty|das|paanch|दस|पांच|पाँच|बीस)\s*(?:minutes?|mins?|मिनट|minat)\s*(?:ago|पहले|pehle)|(?:at|करीब|लगभग)\s+(?:\d{1,2}(?::\d{2})?(?:\s*[ap]m)?|eleven|noon)|(?:\d{1,2}|ग्यारह|दस|gyarah|das)\s*(?:बजे|baje))/iu)?.[0]||'';
}
export const yes=s=>/^(yes|yeah|yep|confirm|save|correct|ok|okay|haan|han|ha|sahi|हाँ|हां|सही|ठीक|पुष्टि)(?:\s|$|[.,!।])/iu.test(s.trim());
export const cancel=s=>/^(cancel|discard|रद्द|रहने दो)(?:\s|$|[.!।])/iu.test(s.trim());
export const id=()=>globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2);
const prompts={
 start:['What did you see, and where?','आपने क्या देखा और कहाँ?'],
 place:['Which milk booth was it near, the school or the market?','स्कूल के पास वाला दूध का बूथ या बाज़ार के पास वाला?'],
 time:['When did you see it?','आपने यह कब देखा?'],
 unclear:['I still cannot place the crossing. Say “unresolved” to leave it for review, or tell me school or market.','जगह स्पष्ट नहीं है। समीक्षा के लिए “पता नहीं” कहें, या स्कूल या बाज़ार बताएं।'],
 confirm:['Is that right? Say confirm, correct the bridge or time, or cancel.','क्या यह सही है? हाँ कहें, जगह या समय सुधारें, या रद्द करें।'],
 saved:['Your report is in the ward desk.','आपकी रिपोर्ट वार्ड डेस्क में दर्ज हो गई है।']
};
export const phrase=(k,lang)=>prompts[k][lang==='hi'?1:0];
export function fresh(lang){return {id:id(),lang,stage:'start',observation:'',observed:'',bridge:null,tries:0,unplaced:false,lines:[{who:'Raasta',text:phrase('start',lang)}]}}
function next(d){
 d.stage=!d.bridge&&!d.unplaced?'place':!d.observed?'time':'confirm';
 if(d.stage==='confirm'){
 const name=(d.lang==='hi'?{school:'स्कूल पुल',market:'बाज़ार पुल'}:{school:'School Bridge',market:'Market Bridge'})[d.bridge]||(d.lang==='hi'?'जगह अस्पष्ट':'Location unresolved');
 return name+' · '+d.observed+'. '+d.observation+' '+phrase('confirm',d.lang);
 }
 return phrase(d.stage,d.lang);
}
export function advance(d,raw){
 const s=raw.trim();
 if(!s)return {};
 if(cancel(s))return {cancel:true};
 const b=bridgeOf(s),t=timeOf(s);
 if(d.stage==='confirm' && yes(s) && !b && !t)return {save:true};
 if(d.stage==='start'){d.observation=s;d.bridge=b;d.observed=t;}
 else if(d.stage==='place'){
   if(b)d.bridge=b;
   else if(/unresolved|unknown|not sure|pata nahi|पता नहीं|पता नही/iu.test(s))d.unplaced=true;
   else {d.tries++;return {reply:phrase(d.tries>=2?'unclear':'place',d.lang)};}
   if(t)d.observed=t;
 }else if(d.stage==='time'){d.observed=t||s;if(b)d.bridge=b;}
 else if(d.stage==='confirm'){
   if(b){d.bridge=b;d.unplaced=false;}
   if(t)d.observed=t;
   if(!b&&!t)return {reply:phrase('confirm',d.lang)};
 }
 return {reply:next(d)};
}
