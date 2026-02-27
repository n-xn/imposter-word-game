import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { useSocket } from "../context/SocketContext";

export default function Home() {
  const { code } = useParams<{ code?: string }>();
  const { socket, error, setError } = useSocket();
  const [createName, setCreateName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinName, setJoinName] = useState("");

  useEffect(() => {
    if (code) setJoinCode(code.toUpperCase().slice(0, 6));
  }, [code]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    socket?.emit("room:create", { name: createName.trim() || "Host" });
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!joinCode.trim()) {
      setError("Enter room code");
      return;
    }
    socket?.emit("room:join", { roomCode: joinCode.trim().toUpperCase(), name: joinName.trim() || "Player" });
  };

  return (
    <div>
      <h1>Imposter</h1>
      {error && <p className="error">{error}</p>}

      <section>
        <h2>Create Room</h2>
        <form onSubmit={handleCreate}>
          <input
            type="text"
            placeholder="Your name"
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            maxLength={32}
          />
          <button type="submit">Create Room</button>
        </form>
      </section>

      <section>
        <h2>Join Room</h2>
        <form onSubmit={handleJoin}>
          <input
            type="text"
            placeholder="Room code"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            maxLength={6}
          />
          <input
            type="text"
            placeholder="Your name"
            value={joinName}
            onChange={(e) => setJoinName(e.target.value)}
            maxLength={32}
          />
          <button type="submit">Join</button>
        </form>
      </section>
    </div>
  );
}
