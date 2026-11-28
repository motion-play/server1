import { defineRoom, defineServer } from "colyseus";
import { MotionPlayRoom } from "./rooms/MotionPlayRoom.js";
import { listGames } from "./games/registry.js";

const port = Number(process.env.PORT || 2567);
const startedAt = Date.now();

const server = defineServer({
  rooms: {
    motionplay: defineRoom(MotionPlayRoom),
  },
  express: (app) => {
    app.get("/", (_req, res) => {
      res.status(200).json({
        service: "motionplay-server",
        status: "ok",
        games: listGames(),
      });
    });

    // Render uses this endpoint for health checks. The web app's /api/wake
    // endpoint also polls it until a sleeping service has finished starting.
    app.get("/health", (_req, res) => {
      res.status(200).json({
        status: "healthy",
        service: "motionplay-server",
        uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
        timestamp: new Date().toISOString(),
      });
    });

    app.get("/games", (_req, res) => {
      res.status(200).json({ games: listGames() });
    });
  },
});

server.listen(port);
console.log(`MotionPlay server listening on port ${port}`);
