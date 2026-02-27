import React, { createContext, useContext, useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";
import type {
  Player,
  RoomPhase,
  RoomTimers,
  RoundSummary,
  YourRole,
  GameStartedPayload,
  RoomStatePayload,
  ClueUpdatePayload,
  VoteUpdatePayload,
  GameRevealPayload,
} from "shared";

type Screen = "home" | "lobby" | "clue" | "vote" | "reveal";

interface SocketContextValue {
  socket: Socket | null;
  connected: boolean;
  screen: Screen;
  roomCode: string | null;
  you: { playerId: string; isHost: boolean } | null;
  players: Player[];
  phase: RoomPhase;
  timers: RoomTimers;
  roundSummary: RoundSummary | null;
  clues: { playerId: string; clue: string }[];
  votes: { playerId: string; targetPlayerId: string }[];
  gameStarted: GameStartedPayload | null;
  reveal: GameRevealPayload | null;
  error: string | null;
  setError: (s: string | null) => void;
  categories: string[];
}

const SocketContext = createContext<SocketContextValue | null>(null);

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "";

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [screen, setScreen] = useState<Screen>("home");
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [you, setYou] = useState<{ playerId: string; isHost: boolean } | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [phase, setPhase] = useState<RoomPhase>("lobby");
  const [timers, setTimers] = useState<RoomTimers>({ phaseEndsAt: null });
  const [roundSummary, setRoundSummary] = useState<RoundSummary | null>(null);
  const [clues, setClues] = useState<{ playerId: string; clue: string }[]>([]);
  const [votes, setVotes] = useState<{ playerId: string; targetPlayerId: string }[]>([]);
  const [gameStarted, setGameStarted] = useState<GameStartedPayload | null>(null);
  const [reveal, setReveal] = useState<GameRevealPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([]);

  useEffect(() => {
    const url = SOCKET_URL || (window.location.port === "5173" ? "http://localhost:3000" : "");
    const s = io(url, { path: "/socket.io", transports: ["websocket", "polling"] });
    s.on("connect", () => {
      setConnected(true);
      s.emit("get:categories");
    });
    s.on("disconnect", () => setConnected(false));
    s.on("categories", (data: { categories: string[] }) => setCategories(data.categories));

    s.on("room:created", (data: { roomCode: string; you: { playerId: string; isHost: boolean } }) => {
      setRoomCode(data.roomCode);
      setYou(data.you);
      setScreen("lobby");
      setError(null);
    });

    s.on("room:state", (data: RoomStatePayload) => {
      setRoomCode(data.roomCode);
      setPlayers(data.players);
      setPhase(data.phase);
      setTimers(data.timers);
      setRoundSummary(data.roundSummary ?? null);
      if (data.clues) setClues(data.clues);
      if (data.votes) setVotes(data.votes);
      if (data.phase === "lobby") {
        setGameStarted(null);
        setReveal(null);
        setScreen("lobby");
      } else if (data.phase === "clue") {
        setScreen("clue");
      } else if (data.phase === "vote") {
        setScreen("vote");
      } else if (data.phase === "reveal") {
        setScreen("reveal");
      }
    });

    s.on("game:started", (data: GameStartedPayload) => {
      setGameStarted(data);
      setClues([]);
      setVotes([]);
      setReveal(null);
      setScreen("clue");
    });

    s.on("clue:update", (data: ClueUpdatePayload) => setClues(data.clues));
    s.on("vote:update", (data: VoteUpdatePayload) => setVotes(data.votes));

    s.on("game:reveal", (data: GameRevealPayload) => {
      setReveal(data);
      setScreen("reveal");
    });

    s.on("error", (data: { message?: string }) => setError(data?.message ?? "Error"));

    s.on("room:left", () => {
      setScreen("home");
      setRoomCode(null);
      setYou(null);
      setPlayers([]);
      setPhase("lobby");
      setGameStarted(null);
      setReveal(null);
      setClues([]);
      setVotes([]);
      setRoundSummary(null);
    });

    setSocket(s);
    return () => {
      s.removeAllListeners();
      s.close();
    };
  }, []);

  const value: SocketContextValue = {
    socket,
    connected,
    screen,
    roomCode,
    you,
    players,
    phase,
    timers,
    roundSummary,
    clues,
    votes,
    gameStarted,
    reveal,
    error,
    setError,
    categories,
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error("useSocket must be used within SocketProvider");
  return ctx;
}
