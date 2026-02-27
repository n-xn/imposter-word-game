import { useState, useEffect } from "react";
import { useSocket } from "../context/SocketContext";

export default function VotePhase() {
  const { socket, players, you, clues, votes, timers } = useSocket();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [voted, setVoted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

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

  const alreadyVoted = votes.some((v) => v.playerId === you?.playerId);
  const others = players.filter((p) => p.id !== you?.playerId);

  const handleVote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || selectedId === you?.playerId) return;
    socket?.emit("vote:submit", { targetPlayerId: selectedId });
    setVoted(true);
  };

  return (
    <div>
      <h1>Vote for the imposter</h1>
      {secondsLeft !== null && (
        <p className="timer">Time left: {secondsLeft}s</p>
      )}

      <p>Clues:</p>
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

      <p>Who is the imposter?</p>
      {!voted && !alreadyVoted && (
        <form onSubmit={handleVote}>
          <ul className="vote-list">
            {others.map((p) => (
              <li key={p.id}>
                <label>
                  <input
                    type="radio"
                    name="vote"
                    checked={selectedId === p.id}
                    onChange={() => setSelectedId(p.id)}
                  />
                  {" "}{p.name}
                </label>
              </li>
            ))}
          </ul>
          <button type="submit" disabled={!selectedId}>
            Submit vote
          </button>
        </form>
      )}
      {(voted || alreadyVoted) && <p>Vote submitted.</p>}
      <p>Votes: {votes.length} / {players.length}</p>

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
