import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSocket } from "../context/SocketContext";

export default function Lobby() {
  const navigate = useNavigate();
  const { socket, roomCode, you, players, error, setError, categories } = useSocket();
  const [categoryOverride, setCategoryOverride] = useState("");
  const [copied, setCopied] = useState(false);

  const shareLink = roomCode ? `${window.location.origin}/join/${roomCode}` : "";
  const handleCopyLink = async () => {
    if (!shareLink) return;
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy link");
    }
  };

  const handleLeave = () => {
    navigate("/");
    socket?.emit("room:leave");
  };

  const handleReady = (ready: boolean) => {
    socket?.emit("player:ready", { ready });
  };

  const handleStart = () => {
    setError(null);
    socket?.emit("game:start", { category: categoryOverride.trim() || null });
  };

  const canStart = you?.isHost && players.length >= 2 && players.length <= 8;

  return (
    <div>
      <h1>Lobby</h1>
      {error && <p className="error">{error}</p>}
      <p className="room-code-row">
        Room code: <strong>{roomCode}</strong>
        <button type="button" onClick={handleCopyLink} className="copy-icon-btn" title="Copy link" aria-label="Copy link">
          {copied ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          )}
        </button>
      </p>
      <p>Players ({players.length}/8):</p>
      <ul>
        {players.map((p) => (
          <li key={p.id}>
            {p.name} {p.isHost && "(host)"} {p.ready && "✓"}
          </li>
        ))}
      </ul>

      {!you?.isHost && (
        <p>
          <button onClick={() => handleReady(true)}>Ready</button>
          <button onClick={() => handleReady(false)}>Not Ready</button>
        </p>
      )}

      {you?.isHost && (
        <>
          <p>
            <select
              value={categoryOverride}
              onChange={(e) => setCategoryOverride(e.target.value)}
            >
              <option value="">Random Category</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </p>
          <button onClick={handleStart} disabled={!canStart} style={{ marginBottom: "1.5rem" }}>
            Start Game ({players.length} players)
          </button>
        </>
      )}

      <p>
        <button onClick={handleLeave}>Leave Room</button>
      </p>
    </div>
  );
}
