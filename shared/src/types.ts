// Player
export interface Player {
  id: string;
  name: string;
  isHost: boolean;
  ready: boolean;
}

// Room phase
export type RoomPhase = "lobby" | "clue" | "vote" | "reveal";

// Timers (server-authoritative)
export interface RoomTimers {
  phaseEndsAt: number | null;
  turnOrder?: string[];
  currentTurnIndex?: number;
  currentTurnPlayerId?: string | null;
}

// Round summary (for reveal)
export interface RoundSummary {
  imposterId: string;
  targetWord: string;
  voteCounts: Record<string, number>;
  correct: boolean;
}

// Room state (server model)
export interface RoomState {
  code: string;
  hostId: string;
  players: Player[];
  phase: RoomPhase;
  category: string | null;
  words: string[];
  targetWord: string | null;
  imposterId: string | null;
  clues: { playerId: string; clue: string }[];
  votes: { playerId: string; targetPlayerId: string }[];
  timers: RoomTimers;
  roundSummary: RoundSummary | null;
}

// Your role (private to each client)
export interface YourRole {
  isImposter: boolean;
  targetWord?: string;
}

// --- Client -> Server events (payloads) ---
export interface RoomCreatePayload {
  name: string;
}

export interface RoomJoinPayload {
  roomCode: string;
  name: string;
}

export interface PlayerReadyPayload {
  ready: boolean;
}

export interface GameStartPayload {
  category?: string | null;
}

export interface ClueSubmitPayload {
  clue: string;
}

export interface VoteSubmitPayload {
  targetPlayerId: string;
}

// --- Server -> Client events (payloads) ---
export interface RoomCreatedPayload {
  roomCode: string;
  you: { playerId: string; isHost: boolean };
}

export interface RoomStatePayload {
  roomCode: string;
  players: Player[];
  phase: RoomPhase;
  timers: RoomTimers;
  roundSummary: RoundSummary | null;
  clues?: { playerId: string; clue: string }[];
  votes?: { playerId: string; targetPlayerId: string }[];
}

export interface GameStartedPayload {
  phase: "clue";
  category: string;
  words: string[];
  yourRole: YourRole;
}

export interface ClueUpdatePayload {
  clues: { playerId: string; clue: string }[];
}

export interface VoteUpdatePayload {
  votes: { playerId: string; targetPlayerId: string }[];
}

export interface GameRevealPayload {
  imposterId: string;
  targetWord: string;
  voteCounts: Record<string, number>;
  correct: boolean;
}
