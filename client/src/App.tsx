import { useEffect } from "react";
import { Routes, Route, useNavigate, useLocation } from "react-router-dom";
import { useSocket } from "./context/SocketContext";
import Home from "./pages/Home";
import Lobby from "./pages/Lobby";
import CluePhase from "./pages/CluePhase";
import VotePhase from "./pages/VotePhase";
import Reveal from "./pages/Reveal";

export default function App() {
  const { screen, connected, roomCode } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (screen !== "home" && roomCode && location.pathname !== `/join/${roomCode}`) {
      navigate(`/join/${roomCode}`, { replace: true });
    }
  }, [screen, roomCode, location.pathname, navigate]);

  return (
    <>
      {!connected && (
        <p className="error">Disconnected. Check that the server is running.</p>
      )}
      <Routes>
        <Route path="/join/:code" element={<AppContent screen={screen} />} />
        <Route path="/" element={<AppContent screen={screen} />} />
      </Routes>
    </>
  );
}

function AppContent({ screen }: { screen: string }) {
  return (
    <>
      {screen === "home" && <Home />}
      {screen === "lobby" && <Lobby />}
      {screen === "clue" && <CluePhase />}
      {screen === "vote" && <VotePhase />}
      {screen === "reveal" && <Reveal />}
    </>
  );
}
