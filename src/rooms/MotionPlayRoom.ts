import { Room, Client } from "colyseus";
import { getGame } from "../games/registry.js";
import type { GamePlayer, PoseLandmark } from "../games/types.js";

type GameStatus = "waiting" | "countdown" | "playing" | "finished";

type PlayerRecord = GamePlayer & {
  lastPoseAt: number;
  previousLandmarks?: PoseLandmark[];
  role: "host" | "player";
};

type RoomOptions = {
  gameType?: string;
};

const MAX_PLAYERS = 4;
const MAX_LANDMARKS = 33;
const POSE_RATE_LIMIT_MS = 45; // ~22 pose packets/sec/player
const MAX_SCORE_DELTA = 100;

function cleanName(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const cleaned = value.replace(/[<>]/g, "").trim().slice(0, 20);
  return cleaned || fallback;
}

function validateLandmarks(input: unknown): PoseLandmark[] | null {
  if (!Array.isArray(input) || input.length !== MAX_LANDMARKS) return null;

  const result: PoseLandmark[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") return null;
    const point = item as Record<string, unknown>;
    const values = [point.x, point.y, point.z, point.visibility];
    if (!values.every((v) => typeof v === "number" && Number.isFinite(v))) return null;

    const x = point.x as number;
    const y = point.y as number;
    const z = point.z as number;
    const visibility = point.visibility as number;

    if (Math.abs(x) > 5 || Math.abs(y) > 5 || Math.abs(z) > 5) return null;
    result.push({
      x,
      y,
      z,
      visibility: Math.max(0, Math.min(1, visibility)),
    });
  }
  return result;
}

export class MotionPlayRoom extends Room {
  maxClients = MAX_PLAYERS + 1;

  private gameId = "punch-up";
  private gameTitle = "Punch Up";
  private status: GameStatus = "waiting";
  private hostSessionId: string | null = null;
  private players = new Map<string, PlayerRecord>();
  private gameStartedAt: number | null = null;

  onCreate(options: RoomOptions) {
    const requestedGame = typeof options.gameType === "string" ? options.gameType : "punch-up";
    const game = getGame(requestedGame);
    if (!game) throw new Error("Unsupported game type");

    this.gameId = game.id;
    this.gameTitle = game.title;
    this.setMetadata({
      gameId: this.gameId,
      gameTitle: this.gameTitle,
      status: this.status,
    });

    this.onMessage("ready", (client: Client) => {
      const player = this.players.get(client.sessionId);
      if (!player || player.role !== "player" || this.status !== "waiting") return;
      player.ready = true;
      this.publishLobby();
    });

    this.onMessage("start-game", (client: Client) => {
      if (client.sessionId !== this.hostSessionId || this.status !== "waiting") return;

      const participants = [...this.players.values()].filter((p) => p.role === "player");
      if (participants.length < 1 || participants.some((p) => !p.ready)) {
        client.send("server-error", { message: "All joined players must be ready before starting." });
        return;
      }

      this.status = "playing";
      this.gameStartedAt = Date.now();
      this.setMetadata({ gameId: this.gameId, gameTitle: this.gameTitle, status: this.status });
      this.broadcast("game-started", {
        gameId: this.gameId,
        startedAt: this.gameStartedAt,
      });
      this.publishLobby();
    });

    this.onMessage("pose", (client: Client, payload: unknown) => {
      this.handlePose(client, payload);
    });

    this.onMessage("finish-game", (client: Client) => {
      if (client.sessionId !== this.hostSessionId || this.status !== "playing") return;
      this.status = "finished";
      this.broadcast("game-finished", { scoreboard: this.scoreboard() });
      this.publishLobby();
    });

    this.onMessage("get-lobby", (client: Client) => {
      client.send("lobby", this.lobbySnapshot());
    });
  }

  onJoin(client: Client, options: { nickname?: unknown }) {
    // The first connection is always the host. A client cannot self-assign a host role.
    const isHost = this.hostSessionId === null;
    if (isHost) this.hostSessionId = client.sessionId;

    const role = isHost ? "host" : "player";
    const currentPlayers = [...this.players.values()].filter((p) => p.role === "player").length;

    if (!isHost && currentPlayers >= MAX_PLAYERS) {
      throw new Error("This MotionPlay session is full.");
    }

    const player: PlayerRecord = {
      sessionId: client.sessionId,
      name: cleanName(options?.nickname, isHost ? "Host" : `Player ${currentPlayers + 1}`),
      ready: isHost,
      score: 0,
      connected: true,
      lastPoseAt: 0,
      role,
    };

    this.players.set(client.sessionId, player);
    client.send("joined", { role, roomId: this.roomId, gameId: this.gameId });
    this.publishLobby();
  }

  onLeave(client: Client) {
    const player = this.players.get(client.sessionId);
    if (player) {
      player.connected = false;
      this.players.delete(client.sessionId);
    }

    if (client.sessionId === this.hostSessionId) {
      this.broadcast("host-disconnected", { message: "The host left this session." });
      this.disconnect();
      return;
    }

    this.publishLobby();
  }

  private handlePose(client: Client, payload: unknown) {
    if (this.status !== "playing") return;
    const player = this.players.get(client.sessionId);
    if (!player || player.role !== "player") return;

    const now = Date.now();
    if (now - player.lastPoseAt < POSE_RATE_LIMIT_MS) return;
    player.lastPoseAt = now;

    const data = payload as { landmarks?: unknown; timestamp?: unknown };
    const landmarks = validateLandmarks(data?.landmarks);
    if (!landmarks) return;

    const game = getGame(this.gameId);
    if (!game) return;

    const addScore = (points: number, reason: string) => {
      if (!Number.isFinite(points) || points <= 0 || points > MAX_SCORE_DELTA) return;
      player.score += Math.floor(points);
      this.broadcast("score-event", {
        sessionId: player.sessionId,
        nickname: player.name,
        points: Math.floor(points),
        score: player.score,
        reason,
      });
    };

    game.onPose(
      { player, previousLandmarks: player.previousLandmarks, addScore },
      landmarks,
      now
    );

    player.previousLandmarks = landmarks;
  }

  private scoreboard() {
    return [...this.players.values()]
      .filter((p) => p.role === "player")
      .map(({ sessionId, name, score, ready, connected }) => ({
        sessionId, name, score, ready, connected,
      }))
      .sort((a, b) => b.score - a.score);
  }

  private lobbySnapshot() {
    return {
      roomId: this.roomId,
      gameId: this.gameId,
      gameTitle: this.gameTitle,
      status: this.status,
      maxPlayers: MAX_PLAYERS,
      players: [...this.players.values()]
        .filter((p) => p.role === "player")
        .map(({ sessionId, name, ready, score, connected }) => ({
          sessionId, name, ready, score, connected,
        })),
      scoreboard: this.scoreboard(),
    };
  }

  private publishLobby() {
    const snapshot = this.lobbySnapshot();
    this.broadcast("lobby", snapshot);
    this.setMetadata({
      gameId: this.gameId,
      gameTitle: this.gameTitle,
      status: this.status,
      playerCount: snapshot.players.length,
    });
  }
}
