import type { Player, RoomPhase, RoomState, RoomTimers, RoundSummary } from "shared";
import { getRandomCategory, pickNWords, pickTargetWord } from "./wordBank.js";

const ROOM_CODE_LENGTH = 6;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";

function generateRoomCode(): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return code;
}

function makeTimers(phaseEndsAt: number | null, turn?: { turnOrder: string[]; currentTurnIndex: number }): RoomTimers {
  return {
    phaseEndsAt,
    turnOrder: turn?.turnOrder,
    currentTurnIndex: turn?.currentTurnIndex,
    currentTurnPlayerId: turn ? turn.turnOrder[turn.currentTurnIndex] ?? null : null,
  };
}

const rooms = new Map<string, RoomState>();
const playerToRoom = new Map<string, string>();
const playerToSocket = new Map<string, string>();

export function getRoom(code: string): RoomState | undefined {
  return rooms.get(code.toUpperCase());
}

export function getAllRoomCodes(): string[] {
  return [...new Set(playerToRoom.values())];
}

export function getRoomByPlayerId(playerId: string): RoomState | undefined {
  const code = playerToRoom.get(playerId);
  return code ? rooms.get(code) : undefined;
}

export function getSocketIdByPlayerId(playerId: string): string | undefined {
  return playerToSocket.get(playerId);
}

export function setPlayerSocket(playerId: string, socketId: string): void {
  playerToSocket.set(playerId, socketId);
}

export function removePlayerSocket(playerId: string): void {
  playerToSocket.delete(playerId);
}

export function createRoom(hostName: string): { room: RoomState; playerId: string } {
  let code: string;
  do {
    code = generateRoomCode();
  } while (rooms.has(code));
  code = code.toUpperCase();

  const playerId = crypto.randomUUID();
  const host: Player = {
    id: playerId,
    name: hostName,
    isHost: true,
    ready: false,
  };

  const room: RoomState = {
    code,
    hostId: playerId,
    players: [host],
    phase: "lobby",
    category: null,
    words: [],
    targetWord: null,
    imposterId: null,
    clues: [],
    votes: [],
    timers: makeTimers(null),
    roundSummary: null,
  };

  rooms.set(code, room);
  playerToRoom.set(playerId, code);
  return { room, playerId };
}

export function joinRoom(roomCode: string, name: string): { room: RoomState; playerId: string } | { error: string } {
  const code = roomCode.toUpperCase().trim();
  const room = rooms.get(code);
  if (!room) return { error: "Room not found" };
  if (room.players.length >= 8) return { error: "Room is full" };
  if (room.phase !== "lobby") return { error: "Game already started" };

  const playerId = crypto.randomUUID();
  const player: Player = {
    id: playerId,
    name,
    isHost: false,
    ready: false,
  };

  room.players.push(player);
  playerToRoom.set(playerId, code);
  return { room, playerId };
}

export function leaveRoom(playerId: string): RoomState | null {
  const code = playerToRoom.get(playerId);
  if (!code) return null;
  const room = rooms.get(code);
  if (!room) return null;

  room.players = room.players.filter((p) => p.id !== playerId);
  playerToRoom.delete(playerId);
  removePlayerSocket(playerId);

  if (room.players.length === 0) {
    rooms.delete(code);
    return null;
  }

  if (room.hostId === playerId) {
    room.hostId = room.players[0].id;
    room.players[0].isHost = true;
  }
  return room;
}

export function setReady(roomCode: string, playerId: string, ready: boolean): RoomState | null {
  const room = getRoom(roomCode);
  if (!room) return null;
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return null;
  player.ready = ready;
  return room;
}

const CLUE_TURN_SEC = 120;
const VOTE_PHASE_SEC = 180;

export function startGame(roomCode: string, hostPlayerId: string, categoryOverride?: string | null): RoomState | { error: string } {
  const room = getRoom(roomCode);
  if (!room) return { error: "Room not found" };
  if (room.hostId !== hostPlayerId) return { error: "Only host can start" };
  const count = room.players.length;
  if (count < 2 || count > 8) return { error: "Need 2–8 players" };
  if (room.phase !== "lobby") return { error: "Game already started" };

  const category = categoryOverride && categoryOverride.trim() ? categoryOverride.trim() : getRandomCategory();
  let words = pickNWords(category, 16);
  if (words.length < 16) return { error: "Not enough words in category" };

  const targetWord = pickTargetWord(words);
  const imposterIndex = Math.floor(Math.random() * room.players.length);
  const imposterId = room.players[imposterIndex].id;

  room.phase = "clue";
  room.category = category;
  room.words = words;
  room.targetWord = targetWord;
  room.imposterId = imposterId;
  room.clues = [];
  room.votes = [];
  room.roundSummary = null;

  const turnOrder = room.players.map((p) => p.id).sort(() => Math.random() - 0.5);
  if (turnOrder[0] === imposterId && turnOrder.length > 1) {
    const swapIdx = 1 + Math.floor(Math.random() * (turnOrder.length - 1));
    [turnOrder[0], turnOrder[swapIdx]] = [turnOrder[swapIdx], turnOrder[0]];
  }
  const phaseEndsAt = Date.now() + CLUE_TURN_SEC * 1000;
  room.timers = makeTimers(phaseEndsAt, { turnOrder, currentTurnIndex: 0 });

  return room;
}

export function submitClue(roomCode: string, playerId: string, clue: string): RoomState | { error: string } {
  const room = getRoom(roomCode);
  if (!room) return { error: "Room not found" };
  if (room.phase !== "clue") return { error: "Not in clue phase" };
  if (room.clues.some((c) => c.playerId === playerId)) return { error: "Already submitted a clue" };
  if (!room.players.some((p) => p.id === playerId)) return { error: "Not in room" };
  if (room.timers.currentTurnPlayerId !== playerId) return { error: "Not your turn" };

  const trimmed = (clue ?? "").trim().slice(0, 80);
  if (!trimmed) return { error: "Clue cannot be empty" };

  room.clues.push({ playerId, clue: trimmed });
  advanceToNextTurn(room);
  return room;
}

function advanceToNextTurn(room: RoomState): void {
  const turnOrder = room.timers.turnOrder;
  if (!turnOrder) return;
  const nextIndex = (room.timers.currentTurnIndex ?? 0) + 1;
  if (nextIndex >= turnOrder.length) {
    room.phase = "vote";
    room.timers = makeTimers(Date.now() + VOTE_PHASE_SEC * 1000);
  } else {
    room.timers = makeTimers(Date.now() + CLUE_TURN_SEC * 1000, { turnOrder, currentTurnIndex: nextIndex });
  }
}

export function advanceToVoteIfNeeded(room: RoomState): boolean {
  if (room.phase !== "clue") return false;
  const phaseEndsAt = room.timers.phaseEndsAt ?? 0;
  if (Date.now() < phaseEndsAt) return false;

  const skippedPlayerId = room.timers.currentTurnPlayerId;
  if (skippedPlayerId && !room.clues.some((c) => c.playerId === skippedPlayerId)) {
    room.clues.push({ playerId: skippedPlayerId, clue: "Did not give clue" });
  }
  advanceToNextTurn(room);
  return true;
}

export function submitVote(roomCode: string, playerId: string, targetPlayerId: string): RoomState | { error: string } {
  const room = getRoom(roomCode);
  if (!room) return { error: "Room not found" };
  if (room.phase !== "vote") return { error: "Not in vote phase" };
  if (playerId === targetPlayerId) return { error: "Cannot vote for yourself" };
  if (room.votes.some((v) => v.playerId === playerId)) return { error: "Already voted" };
  if (!room.players.some((p) => p.id === targetPlayerId)) return { error: "Invalid player" };

  room.votes.push({ playerId, targetPlayerId });
  return room;
}

export function advanceToRevealIfNeeded(room: RoomState): boolean {
  if (room.phase !== "vote") return false;
  const phaseEndsAt = room.timers.phaseEndsAt ?? 0;
  if (Date.now() < phaseEndsAt && room.votes.length < room.players.length) return false;

  const voteCounts: Record<string, number> = {};
  for (const p of room.players) voteCounts[p.id] = 0;
  for (const v of room.votes) voteCounts[v.targetPlayerId] = (voteCounts[v.targetPlayerId] ?? 0) + 1;

  const maxVotes = Math.max(...Object.values(voteCounts), 0);
  const votedImposter = room.players.find((p) => voteCounts[p.id] === maxVotes && maxVotes > 0);
  const correct = votedImposter?.id === room.imposterId && room.targetWord != null;

  room.roundSummary = {
    imposterId: room.imposterId!,
    targetWord: room.targetWord!,
    voteCounts,
    correct,
  };
  room.phase = "reveal";
  room.timers = makeTimers(null);
  return true;
}

export function playAgain(roomCode: string, hostPlayerId: string): RoomState | { error: string } {
  return restartGame(roomCode, hostPlayerId);
}

export function restartGame(roomCode: string, hostPlayerId: string): RoomState | { error: string } {
  const room = getRoom(roomCode);
  if (!room) return { error: "Room not found" };
  if (room.hostId !== hostPlayerId) return { error: "Only host can restart" };
  if (room.phase === "lobby") return { error: "Already in lobby" };

  room.phase = "lobby";
  room.category = null;
  room.words = [];
  room.targetWord = null;
  room.imposterId = null;
  room.clues = [];
  room.votes = [];
  room.roundSummary = null;
  room.timers = makeTimers(null);
  return room;
}
