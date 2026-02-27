import type { Server, Socket } from "socket.io";
import type { FastifyInstance } from "fastify";
import type {
  RoomStatePayload,
  GameStartedPayload,
  ClueUpdatePayload,
  VoteUpdatePayload,
  GameRevealPayload,
  YourRole,
} from "shared";
import {
  getRoom,
  getSocketIdByPlayerId,
  setPlayerSocket,
  removePlayerSocket,
  createRoom,
  joinRoom,
  leaveRoom,
  setReady,
  startGame,
  submitClue,
  submitVote,
  advanceToVoteIfNeeded,
  advanceToRevealIfNeeded,
  playAgain,
  restartGame,
  getAllRoomCodes,
} from "./rooms.js";
import { getCategories } from "./wordBank.js";

const TICK_MS = 500;

function broadcastRoomState(io: Server, roomCode: string, room: import("shared").RoomState): void {
  const payload: RoomStatePayload = {
    roomCode: room.code,
    players: room.players,
    phase: room.phase,
    timers: room.timers,
    roundSummary: room.roundSummary,
  };
  if (room.clues.length) payload.clues = room.clues;
  if (room.votes.length) payload.votes = room.votes;
  io.to(roomCode).emit("room:state", payload);
}

function emitGameStarted(socket: Socket, room: import("shared").RoomState, playerId: string): void {
  const isImposter = room.imposterId === playerId;
  const yourRole: YourRole = {
    isImposter,
    ...(isImposter ? {} : { targetWord: room.targetWord! }),
  };
  const payload: GameStartedPayload = {
    phase: "clue",
    category: room.category!,
    words: room.words,
    yourRole,
  };
  socket.emit("game:started", payload);
}

export function registerSocketHandlers(fastify: FastifyInstance): void {
  const io = fastify.io;

  io.on("connection", (socket: Socket) => {
    let currentPlayerId: string | null = null;
    let currentRoomCode: string | null = null;

    socket.on("get:categories", () => {
      socket.emit("categories", { categories: getCategories() });
    });

    socket.on("room:create", (data: { name?: string }) => {
      const name = (data?.name ?? "Host").toString().trim().slice(0, 32) || "Host";
      const { room, playerId } = createRoom(name);
      currentPlayerId = playerId;
      currentRoomCode = room.code;
      setPlayerSocket(playerId, socket.id);
      socket.join(room.code);
      socket.emit("room:created", {
        roomCode: room.code,
        you: { playerId, isHost: true },
      });
      broadcastRoomState(io, room.code, room);
    });

    socket.on("room:join", (data: { roomCode?: string; name?: string }) => {
      const roomCode = (data?.roomCode ?? "").toString().trim();
      const name = (data?.name ?? "Player").toString().trim().slice(0, 32) || "Player";
      if (!roomCode) {
        socket.emit("error", { message: "Room code required" });
        return;
      }
      const result = joinRoom(roomCode, name);
      if ("error" in result) {
        socket.emit("error", { message: result.error });
        return;
      }
      const { room, playerId } = result;
      currentPlayerId = playerId;
      currentRoomCode = room.code;
      setPlayerSocket(playerId, socket.id);
      socket.join(room.code);
      socket.emit("room:created", {
        roomCode: room.code,
        you: { playerId, isHost: room.players.find((p) => p.id === playerId)?.isHost ?? false },
      });
      broadcastRoomState(io, room.code, room);
    });

    socket.on("room:leave", () => {
      if (!currentPlayerId || !currentRoomCode) return;
      const room = leaveRoom(currentPlayerId);
      if (room) {
        socket.leave(currentRoomCode);
        broadcastRoomState(io, currentRoomCode, room);
        socket.emit("room:left");
      }
      currentPlayerId = null;
      currentRoomCode = null;
    });

    socket.on("player:ready", (data: { ready?: boolean }) => {
      if (!currentRoomCode || currentPlayerId == null) return;
      const room = setReady(currentRoomCode, currentPlayerId, Boolean(data?.ready));
      if (room) broadcastRoomState(io, currentRoomCode, room);
    });

    socket.on("game:start", (data: { category?: string | null }) => {
      if (!currentRoomCode || !currentPlayerId) return;
      const result = startGame(currentRoomCode, currentPlayerId, data?.category);
      if ("error" in result) {
        socket.emit("error", { message: result.error });
        return;
      }
      const room = result;
      broadcastRoomState(io, room.code, room);
      for (const p of room.players) {
        const sid = getSocketIdByPlayerId(p.id);
        const sock = sid ? io.sockets.sockets.get(sid) : null;
        if (sock) emitGameStarted(sock, room, p.id);
      }
    });

    socket.on("clue:submit", (data: { clue?: string }) => {
      if (!currentRoomCode || !currentPlayerId) return;
      const result = submitClue(currentRoomCode, currentPlayerId, (data?.clue ?? "").toString());
      if ("error" in result) {
        socket.emit("error", { message: result.error });
        return;
      }
      const room = result;
      io.to(currentRoomCode).emit("clue:update", { clues: room.clues } satisfies ClueUpdatePayload);
      broadcastRoomState(io, currentRoomCode, room);
    });

    socket.on("vote:submit", (data: { targetPlayerId?: string }) => {
      if (!currentRoomCode || !currentPlayerId) return;
      const targetPlayerId = (data?.targetPlayerId ?? "").toString().trim();
      if (!targetPlayerId) {
        socket.emit("error", { message: "targetPlayerId required" });
        return;
      }
      const result = submitVote(currentRoomCode, currentPlayerId, targetPlayerId);
      if ("error" in result) {
        socket.emit("error", { message: result.error });
        return;
      }
      const room = result;
      io.to(currentRoomCode).emit("vote:update", { votes: room.votes } satisfies VoteUpdatePayload);
      broadcastRoomState(io, currentRoomCode, room);
    });

    socket.on("game:playAgain", () => {
      if (!currentRoomCode || !currentPlayerId) return;
      const result = playAgain(currentRoomCode, currentPlayerId);
      if ("error" in result) {
        socket.emit("error", { message: result.error });
        return;
      }
      const room = result;
      broadcastRoomState(io, room.code, room);
    });

    socket.on("game:restart", () => {
      if (!currentRoomCode || !currentPlayerId) return;
      const result = restartGame(currentRoomCode, currentPlayerId);
      if ("error" in result) {
        socket.emit("error", { message: result.error });
        return;
      }
      const room = result;
      broadcastRoomState(io, room.code, room);
    });

    socket.on("disconnect", () => {
      if (currentPlayerId) removePlayerSocket(currentPlayerId);
      if (!currentPlayerId || !currentRoomCode) return;
      const room = leaveRoom(currentPlayerId);
      if (room) {
        socket.leave(currentRoomCode);
        broadcastRoomState(io, currentRoomCode, room);
      }
    });
  });

  // Server-authoritative timer: tick and advance phases (iterate our in-memory rooms)
  setInterval(() => {
    const roomCodes = Array.from(getAllRoomCodes());
    for (const code of roomCodes) {
      const state = getRoom(code);
      if (!state) continue;
      if (state.phase === "clue") {
        const changed = advanceToVoteIfNeeded(state);
        if (changed) broadcastRoomState(io, state.code, state);
      } else if (state.phase === "vote") {
        const changed = advanceToRevealIfNeeded(state);
        if (changed) {
          const payload: GameRevealPayload = {
            imposterId: state.roundSummary!.imposterId,
            targetWord: state.roundSummary!.targetWord,
            voteCounts: state.roundSummary!.voteCounts,
            correct: state.roundSummary!.correct,
          };
          io.to(state.code).emit("game:reveal", payload);
          broadcastRoomState(io, state.code, state);
        }
      }
    }
  }, TICK_MS);
}
