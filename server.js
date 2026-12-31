const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const fs = require("fs");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));
app.get("/api/questions", (_req, res) => res.sendFile(path.join(__dirname, "questions.json")));
app.get("/health", (_req, res) => res.json({ ok: true }));

let questionBank = [];
try {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "questions.json"), "utf8"));
  questionBank = Array.isArray(raw.questions) ? raw.questions : [];
} catch (e) {
  console.error("تعذر قراءة questions.json:", e.message);
}
const rooms = new Map();

function makeCode() {
  let code;
  do { code = String(Math.floor(100000 + Math.random() * 900000)); }
  while (rooms.has(code));
  return code;
}
function publicRoom(room) {
  return {
    code: room.code,
    players: room.players.map(p => ({ name: p.name, connected: p.connected })),
    turn: room.turn,
    round: room.round,
    phase: room.phase,
    currentQuestion: room.currentQuestion,
    lastAnswer: room.lastAnswer
  };
}
function sendRoom(room) {
  io.to(room.code).emit("room:update", publicRoom(room));
}
function errorTo(socket, message) {
  socket.emit("game:error", message);
}

io.on("connection", socket => {
  socket.on("room:create", ({ name } = {}) => {
    name = String(name || "").trim().slice(0, 24);
    if (!name) return errorTo(socket, "اكتب اسمك الأول.");
    const code = makeCode();
    const room = {
      code, players: [{ id: socket.id, name, connected: true }],
      turn: 0, round: 1, phase: "waiting", currentQuestion: null, lastAnswer: null
    };
    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    socket.emit("room:joined", { code, playerIndex: 0 });
    sendRoom(room);
  });

  socket.on("room:join", ({ code, name } = {}) => {
    code = String(code || "").trim();
    name = String(name || "").trim().slice(0, 24);
    const room = rooms.get(code);
    if (!name) return errorTo(socket, "اكتب اسمك الأول.");
    if (!room) return errorTo(socket, "كود الغرفة غير صحيح أو الغرفة انتهت.");
    if (room.players.length >= 2) return errorTo(socket, "الغرفة مكتملة بالفعل.");
    room.players.push({ id: socket.id, name, connected: true });
    room.phase = "choosing";
    socket.join(code);
    socket.data.roomCode = code;
    socket.emit("room:joined", { code, playerIndex: 1 });
    sendRoom(room);
  });

  socket.on("game:choose", ({ number } = {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.phase !== "choosing") return errorTo(socket, "اللعبة مش جاهزة لاختيار سؤال.");
    const playerIndex = room.players.findIndex(p => p.id === socket.id);
    if (playerIndex !== room.turn) return errorTo(socket, "الدور مش دورك في اختيار السؤال.");
    const n = Number(number);
    const question = questionBank.find(q => Number(q.number) === n);
    if (!question) return errorTo(socket, "رقم السؤال غير موجود.");
    room.currentQuestion = question;
    room.lastAnswer = null;
    room.phase = "answering";
    sendRoom(room);
  });

  socket.on("game:answer", ({ answer } = {}) => {
    const room = rooms.get(socket.data.roomCode);
    if (!room || room.phase !== "answering") return errorTo(socket, "مفيش سؤال مفتوح للإجابة.");
    const playerIndex = room.players.findIndex(p => p.id === socket.id);
    if (playerIndex === room.turn) return errorTo(socket, "اللاعب الآخر هو اللي يجاوب.");
    answer = String(answer || "").trim().slice(0, 1000);
    if (!answer) return errorTo(socket, "اكتب الإجابة الأول.");
    room.lastAnswer = { player: room.players[playerIndex].name, text: answer };
    room.turn = room.turn === 0 ? 1 : 0;
    room.round += 1;
    room.currentQuestion = null;
    room.phase = "choosing";
    sendRoom(room);
  });

  socket.on("disconnect", () => {
    const code = socket.data.roomCode;
    const room = rooms.get(code);
    if (!room) return;
    const player = room.players.find(p => p.id === socket.id);
    if (player) player.connected = false;
    sendRoom(room);
    // Keep room temporarily so a dropped connection doesn't immediately erase it.
    setTimeout(() => {
      const current = rooms.get(code);
      if (current && current.players.some(p => !p.connected)) rooms.delete(code);
    }, 10 * 60 * 1000);
  });
});

server.listen(PORT, () => console.log(`Challenge game running on port ${PORT}`));
