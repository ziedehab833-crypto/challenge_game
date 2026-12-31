const socket=io(),$=id=>document.getElementById(id);let myIndex=null,questions=[],timer;
function toast(m){$("toast").textContent=m;$("toast").classList.add("show");clearTimeout(timer);timer=setTimeout(()=>$("toast").classList.remove("show"),3000)}
function player(){return $("playerName").value.trim()}
$("createBtn").onclick=()=>{if(!player())return toast("اكتب اسمك.");socket.emit("room:create",{name:player()})};
$("joinBtn").onclick=()=>{if(!player())return toast("اكتب اسمك.");socket.emit("room:join",{name:player(),code:$("roomCode").value.trim()})};
$("copyBtn").onclick=async()=>{try{await navigator.clipboard.writeText($("codeText").textContent);toast("تم نسخ الكود")}catch{toast("انسخ الكود يدويًا")}};
$("customBtn").onclick=()=>{let question=$("customQuestion").value.trim();if(question.length<3)return toast("اكتب سؤال واضح.");socket.emit("game:customQuestion",{question});$("customQuestion").value=""};
$("answerBtn").onclick=()=>{let answer=$("answerText").value.trim();if(!answer)return toast("اكتب الإجابة.");socket.emit("game:answer",{answer});$("answerText").value=""};
socket.on("room:joined",d=>{myIndex=d.playerIndex;$("lobby").classList.add("hidden");$("game").classList.remove("hidden");$("codeText").textContent=d.code});
socket.on("game:error",toast);
socket.on("room:update",r=>{ $("players").innerHTML="";r.players.forEach((p,i)=>{let d=document.createElement("div");d.className="player"+(i===r.turn&&r.players.length===2?" active":"");let b=document.createElement("b");b.textContent=p.name+(i===myIndex?" (أنت)":"");let small=document.createElement("small");small.textContent=p.connected?(i===r.turn?"عليه الدور":"ينتظر دوره"):"غير متصل";d.append(b,small);$("players").append(d)});
$("lastAnswer").classList.toggle("hidden",!r.lastAnswer);if(r.lastAnswer)$("lastAnswer").textContent="آخر إجابة من "+r.lastAnswer.player+": "+r.lastAnswer.text;
if(r.players.length<2){$("status").textContent="ابعت كود الغرفة لصاحبك."; $("chooseArea").classList.add("hidden");$("answerArea").classList.add("hidden");return}
let chooser=myIndex===r.turn;
if(r.phase==="answering"&&r.currentQuestion){$("status").textContent=chooser?"السؤال ظاهر للطرفين، مستني الإجابة.":"دورك تجاوب."; $("chooseArea").classList.add("hidden");$("answerArea").classList.remove("hidden");$("answerForm").classList.toggle("hidden",chooser);$("questionKind").textContent=r.currentQuestion.custom?"✍️ سؤال خاص":"السؤال رقم "+r.currentQuestion.number;$("questionEmoji").textContent=r.currentQuestion.emoji||"❔";$("questionText").textContent=r.currentQuestion.question}
else{$("status").textContent=chooser?"دورك تختار رقم أو تكتب سؤال خاص.":"مستني اللاعب اللي عليه الدور."; $("chooseArea").classList.toggle("hidden",!chooser);$("answerArea").classList.add("hidden");let grid=$("numberGrid");grid.innerHTML="";questions.forEach(q=>{let b=document.createElement("button");b.textContent=q.number;b.disabled=(r.usedNumbers||[]).includes(q.number);if(b.disabled)b.className="used";b.onclick=()=>socket.emit("game:choose",{number:q.number});grid.append(b)})}
});
fetch("/api/questions").then(r=>r.json()).then(d=>questions=d.questions||[]).catch(()=>toast("تعذر تحميل الأسئلة"));