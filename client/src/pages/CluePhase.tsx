import { useState, useEffect, useRef } from "react";
import { useSocket } from "../context/SocketContext";

export default function CluePhase() {
  const { socket, gameStarted, clues, players, you, timers } = useSocket();
  const [clue, setClue] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const clueRef = useRef(clue);
  clueRef.current = clue;

  const phaseEndsAt = timers.phaseEndsAt;
  useEffect(() => {
    if (phaseEndsAt == null) {
      setSecondsLeft(null);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((phaseEndsAt - Date.now()) / 1000));
      setSecondsLeft(left);
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [phaseEndsAt]);

  const currentTurnPlayerId = timers.currentTurnPlayerId;
  const turnOrder = timers.turnOrder ?? [];
  const currentTurnIndex = timers.currentTurnIndex ?? 0;
  const isMyTurn = currentTurnPlayerId === you?.playerId;
  const alreadySubmitted = clues.some((c) => c.playerId === you?.playerId);
  const currentPlayer = players.find((p) => p.id === currentTurnPlayerId);
  const submittedRef = useRef(submitted || alreadySubmitted);
  submittedRef.current = submitted || alreadySubmitted;

  useEffect(() => {
    if (!isMyTurn || submittedRef.current) return;
    if (phaseEndsAt == null) return;
    const ms = phaseEndsAt - Date.now();
    if (ms <= 0) return;
    const timeout = setTimeout(() => {
      if (submittedRef.current) return;
      const text = clueRef.current.trim().slice(0, 80) || "Did not give clue";
      socket?.emit("clue:submit", { clue: text });
      setSubmitted(true);
    }, ms);
    return () => clearTimeout(timeout);
  }, [isMyTurn, phaseEndsAt, socket]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = clue.trim().slice(0, 80);
    if (!trimmed) return;
    socket?.emit("clue:submit", { clue: trimmed });
    setSubmitted(true);
  };

  if (!gameStarted) return <p>Loading...</p>;

  const { category, words, yourRole } = gameStarted;
  const targetWord = yourRole.targetWord;

  return (
    <div>
      <h1>Clue Phase</h1>
      {secondsLeft !== null && (
        <p className="timer">Time left: {secondsLeft}s</p>
      )}
      <p>Category: <strong>{category}</strong></p>
      {yourRole.isImposter && (
        <p className="error">You are the imposter. No word is highlighted — guess which word others are describing.</p>
      )}
      <div className="grid">
        {words.map((w) => (
          <span
            key={w}
            className={!yourRole.isImposter && w === targetWord ? "highlight" : ""}
          >
            {w}
          </span>
        ))}
      </div>

      <p style={{ marginBottom: "0.5rem" }}>
        <strong>Turn {currentTurnIndex + 1} of {turnOrder.length}</strong>
        {currentPlayer && (
          <>
            {" — "}
            {isMyTurn ? (
              <span style={{ color: "#0f0" }}>Your turn!</span>
            ) : (
              <span>Waiting for <strong>{currentPlayer.name}</strong>...</span>
            )}
          </>
        )}
      </p>

      {isMyTurn && !submitted && !alreadySubmitted && (
        <form onSubmit={handleSubmit}>
          <input
            type="text"
            placeholder="Your clue (one short phrase)"
            value={clue}
            onChange={(e) => setClue(e.target.value)}
            maxLength={80}
            autoFocus
          />
          <button type="submit">Submit clue</button>
        </form>
      )}
      {(submitted || alreadySubmitted) && !isMyTurn && <p>Clue submitted. Waiting for others...</p>}

      <p>Clues so far: {clues.length} / {players.length}</p>
      {clues.length > 0 && (
        <ul>
          {clues.map((c) => {
            const player = players.find((p) => p.id === c.playerId);
            return (
              <li key={c.playerId}>
                {player?.name ?? "?"}: {c.clue}
              </li>
            );
          })}
        </ul>
      )}

      {you?.isHost && (
        <button
          onClick={() => socket?.emit("game:restart")}
          style={{ marginTop: "1.5rem" }}
        >
          Restart Game
        </button>
      )}
    </div>
  );
}
