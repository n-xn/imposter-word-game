import { useSocket } from "../context/SocketContext";

export default function Reveal() {
  const { socket, reveal, players, you, roundSummary } = useSocket();

  const handlePlayAgain = () => {
    socket?.emit("game:playAgain");
  };

  const data = reveal ?? roundSummary;
  if (!data) return <p>Loading...</p>;

  const imposter = players.find((p) => p.id === data.imposterId);

  return (
    <div>
      <h1>Reveal</h1>
      <p>The imposter was: <strong>{imposter?.name ?? "?"}</strong></p>
      <p>Target word: <strong>{data.targetWord}</strong></p>
      <p>Vote counts:</p>
      <ul>
        {players.map((p) => (
          <li key={p.id}>
            {p.name}: {data.voteCounts[p.id] ?? 0} votes
          </li>
        ))}
      </ul>
      <p>
        {data.correct ? (
          <span className="reveal-correct">The group guessed correctly!</span>
        ) : (
          <span className="reveal-wrong">The group did not guess the imposter.</span>
        )}
      </p>
      {you?.isHost && (
        <button onClick={handlePlayAgain}>Play again</button>
      )}
      {!you?.isHost && (
        <p>Waiting for host to start the next round...</p>
      )}
    </div>
  );
}
