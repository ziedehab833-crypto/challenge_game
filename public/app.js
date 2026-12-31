const socket = io();
const $ = id => document.getElementById(id);
let myIndex = null;
let roomState = null;
let toastTimer;

function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 3000);
}
function playerName() { return $("playerName").value.trim(); }
function showGame(code) {
  $("lobby").classList.add("hidden");
  $("game").classList.remove("hidden");
  $("codeText").textContent = code;
}
$("createBtn").onclick = () => {
  if (!playerName()) return toast("اكتب اسمك الأول.");
  socket.emit("room:create", { name: playerName() });
};
$("joinBtn").onclick = () => {
  if (!playerName()) return toast("اكتب اسمك الأول.");
  socket.emit("room:join", { code: $("roomCode").value.trim(), name: playerName() });
};
$("copyBtn").onclick = async () => {
  try { await navigator.clipboard.writeText($("codeText").textContent); toast("تم نسخ كود الغرفة."); }
  catch { toast("انسخ الكود يدويًا."); }
};
$("chooseBtn").onclick = () => {
  const number = Number($("questionNumber").value);
  if (!Number.isInteger(number) || number < 1 || number > Number($("questionNumber").max)) return toast("اكتب رقم سؤال صحيح.");
  socket.emit("game:choose", { number });
};
$("answerBtn").onclick = () => {
  const answer = $("answerText").value.trim();
  if (!answer) return toast("اكتب إجابتك الأول.");
  socket.emit("game:answer", { answer });
  $("answerText").value = "";
};

socket.on("room:joined", ({ code, playerIndex }) => {
  myIndex = playerIndex;
  showGame(code);
});
socket.on("game:error", toast);
socket.on("room:update", state => {
  roomState = state;
  $("players").innerHTML = "";
  state.players.forEach((p, i) => {
    const div = document.createElement("div");
    div.className = "player" + (i === state.turn && state.players.length === 2 ? " active" : "");
    const name = document.createElement("strong");
    name.textContent = p.name + (i === myIndex ? " (أنت)" : "");
    const detail = document.createElement("small");
    detail.textContent = p.connected ? (i === state.turn ? "دوره يختار السؤال" : "ينتظر دوره") : "غير متصل";
    div.append(name, detail);
    $("players").append(div);
  });
  $("lastAnswer").classList.toggle("hidden", !state.lastAnswer);
  if (state.lastAnswer) $("lastAnswer").textContent = `إجابة ${state.lastAnswer.player}: ${state.lastAnswer.text}`;
  const ready = state.players.length === 2;
  if (!ready) {
    $("status").textContent = "تم إنشاء الغرفة. ابعت الكود لصاحبك وانتظر دخوله.";
    $("chooseArea").classList.add("hidden");
    $("answerArea").classList.add("hidden");
    return;
  }
  const isChooser = myIndex === state.turn;
  if (state.phase === "answering" && state.currentQuestion) {
    $("status").textContent = isChooser ? "السؤال اتحدد. مستني صاحبك يجاوب." : "دورك تجاوب على السؤال.";
    $("chooseArea").classList.add("hidden");
    $("answerArea").classList.toggle("hidden", isChooser);
    $("questionEmoji").textContent = state.currentQuestion.emoji || "❔";
    $("questionText").textContent = `${state.currentQuestion.number} - ${state.currentQuestion.question}`;
  } else {
    $("status").textContent = isChooser ? "دورك تختار رقم السؤال." : "مستني اللاعب اللي عليه الدور يختار السؤال.";
    $("chooseArea").classList.toggle("hidden", !isChooser);
    $("answerArea").classList.add("hidden");
  }
});
fetch("/api/questions").then(r => r.json()).then(data => {
  const total = data.questions.length;
  $("totalQuestions").textContent = total;
  $("questionNumber").max = total;
}).catch(() => toast("تعذر تحميل ملف الأسئلة."));
