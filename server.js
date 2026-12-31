const express=require("express"),http=require("http"),fs=require("fs"),path=require("path");
const {Server}=require("socket.io");
const app=express(),server=http.createServer(app),io=new Server(server),PORT=process.env.PORT||3000;
app.use(express.static(path.join(__dirname,"public")));
app.get("/api/questions",(_req,res)=>res.sendFile(path.join(__dirname,"questions.json")));
app.get("/health",(_req,res)=>res.json({ok:true}));
let questions=[];try{questions=JSON.parse(fs.readFileSync(path.join(__dirname,"questions.json"),"utf8")).questions||[]}catch(e){console.error(e)}
const rooms=new Map();
function makeCode(){let c;do{c=String(Math.floor(100000+Math.random()*900000))}while(rooms.has(c));return c}
function view(r){return{code:r.code,players:r.players.map(p=>({name:p.name,connected:p.connected})),turn:r.turn,phase:r.phase,currentQuestion:r.currentQuestion,usedNumbers:[...r.usedNumbers],lastAnswer:r.lastAnswer}}
function update(r){io.to(r.code).emit("room:update",view(r))}
function fail(s,m){s.emit("game:error",m)}
io.on("connection",s=>{
 s.on("room:create",({name}={})=>{name=String(name||"").trim().slice(0,24);if(!name)return fail(s,"اكتب اسمك الأول.");let code=makeCode(),r={code,players:[{id:s.id,name,connected:true}],turn:0,phase:"waiting",currentQuestion:null,usedNumbers:new Set(),lastAnswer:null};rooms.set(code,r);s.join(code);s.data.roomCode=code;s.emit("room:joined",{code,playerIndex:0});update(r)});
 s.on("room:join",({code,name}={})=>{code=String(code||"").trim();name=String(name||"").trim().slice(0,24);let r=rooms.get(code);if(!name)return fail(s,"اكتب اسمك الأول.");if(!r)return fail(s,"الكود غير صحيح أو الغرفة انتهت.");if(r.players.length>=2)return fail(s,"الغرفة مكتملة.");r.players.push({id:s.id,name,connected:true});r.phase="choosing";s.join(code);s.data.roomCode=code;s.emit("room:joined",{code,playerIndex:1});update(r)});
 const get=()=>rooms.get(s.data.roomCode),idx=r=>r?r.players.findIndex(p=>p.id===s.id):-1;
 s.on("game:choose",({number}={})=>{let r=get();if(!r||r.phase!=="choosing"||r.players.length!==2)return fail(s,"الغرفة مش جاهزة.");if(idx(r)!==r.turn)return fail(s,"مش دورك تختار.");let n=Number(number),q=questions.find(x=>Number(x.number)===n);if(!q)return fail(s,"رقم السؤال غير موجود.");if(r.usedNumbers.has(n))return fail(s,"السؤال اتسأل قبل كده.");r.usedNumbers.add(n);r.currentQuestion={...q,custom:false};r.phase="answering";update(r)});
 s.on("game:customQuestion",({question}={})=>{let r=get();if(!r||r.phase!=="choosing"||r.players.length!==2)return fail(s,"الغرفة مش جاهزة.");if(idx(r)!==r.turn)return fail(s,"مش دورك تكتب السؤال.");question=String(question||"").trim().slice(0,500);if(question.length<3)return fail(s,"اكتب سؤال واضح.");r.currentQuestion={number:null,emoji:"✍️",question,custom:true};r.phase="answering";update(r)});
 s.on("game:answer",({answer}={})=>{let r=get();if(!r||r.phase!=="answering")return fail(s,"مفيش سؤال مفتوح.");let i=idx(r);if(i<0||i===r.turn)return fail(s,"اللاعب الآخر هو اللي يجاوب.");answer=String(answer||"").trim().slice(0,1000);if(!answer)return fail(s,"اكتب الإجابة.");r.lastAnswer={player:r.players[i].name,text:answer};r.turn=1-r.turn;r.currentQuestion=null;r.phase="choosing";update(r)});
 s.on("disconnect",()=>{let r=get();if(!r)return;let p=r.players.find(x=>x.id===s.id);if(p)p.connected=false;update(r);let c=r.code;setTimeout(()=>{let x=rooms.get(c);if(x&&x.players.some(p=>!p.connected))rooms.delete(c)},600000)});
});
server.listen(PORT,()=>console.log("Challenge game on "+PORT));