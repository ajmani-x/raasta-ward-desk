let endCapture=null, generation=0;
export const isListening=()=>!!endCapture;
export function stopListening(discard=false){
 if(discard)generation++;
 endCapture?.(discard);
}
export function silence(){window.speechSynthesis?.cancel()}
export function say(text,lang){
 silence();
 if(!window.speechSynthesis)return;
 const voice=new SpeechSynthesisUtterance(text);
 voice.lang=lang==='hi'?'hi-IN':'en-IN';
 const installed=window.speechSynthesis.getVoices();
 const match=installed.find(v=>v.lang===voice.lang)||installed.find(v=>v.lang.startsWith(voice.lang.slice(0,2)));
 if(match)voice.voice=match;
 window.speechSynthesis.speak(voice);
}
export async function listen({local,lang,text,error,status}){
 if(endCapture){stopListening();return;}
 silence();
 const ticket=++generation;
 const valid=()=>ticket===generation;
 const clear=()=>{endCapture=null;status('')};
 if(local && window.MediaRecorder && navigator.mediaDevices){
   let stream;
   try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})}
   catch{error('Microphone unavailable. Allow microphone access or use the text box.');return}
   if(!valid()){stream.getTracks().forEach(t=>t.stop());return}
   const pieces=[];
   const recorder=new MediaRecorder(stream);
   endCapture=()=>{if(recorder.state==='recording')recorder.stop()};
   recorder.ondataavailable=e=>{if(e.data.size)pieces.push(e.data)};
   let timer;
   recorder.onstop=async()=>{
     clearTimeout(timer);stream.getTracks().forEach(t=>t.stop());endCapture=null;
     if(!valid()){status('');return}
     status('Transcribing…');
     try{
       const body=new Blob(pieces,{type:recorder.mimeType});
       const res=await fetch('/api/speech/transcribe?lang='+(lang==='hi'?'hi':'auto'),{method:'POST',body});
       const data=await res.json();if(!res.ok)throw Error(data.error||'Speech service unavailable.');
       if(valid()){status('');await text(data.text)}
     }catch(e){if(valid()){status('');error(e.message)}}
   };
   recorder.start();timer=setTimeout(()=>endCapture?.(),25000);status('Stop recording');return;
 }
 const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!Recognition){error('Live dictation is unavailable here. Use a supported browser, start the local speech worker, or type below.');return}
 const recognizer=new Recognition();
 recognizer.lang=lang==='hi'?'hi-IN':'en-IN';recognizer.interimResults=false;
 let received=false;
 endCapture=discard=>discard?recognizer.abort():recognizer.stop();
 recognizer.onresult=e=>{
   received=true;if(valid())text(e.results[0][0].transcript);
 };
 recognizer.onerror=e=>{if(valid()&&e.error!=='aborted')error('Microphone: '+e.error+'. Try again, use the local speech worker or type your words.')};
 recognizer.onend=()=>{if(valid())clear();else endCapture=null};
 try{recognizer.start();status('Stop listening')}catch(e){clear();error(e.message)}
}
