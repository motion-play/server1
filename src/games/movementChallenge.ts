import type { GameModule } from "./types.js";

export const movementChallengeGame: GameModule = {
  id: "movement-challenge",
  title: "Movement Challenge",
  onPose({ player, previousLandmarks, addScore }, landmarks, timestamp) {
    if (!previousLandmarks || previousLandmarks.length < 17) return;

    const wristIndices = [15, 16];
    let movement = 0;
    for (const index of wristIndices) {
      const before = previousLandmarks[index];
      const after = landmarks[index];
      if (before && after) {
        movement += Math.hypot(after.x - before.x, after.y - before.y);
      }
    }

    const memory = (player as any).__movement ?? { last: 0 };
    if (movement > 0.09 && timestamp - memory.last > 250) {
      addScore(1, "movement");
      memory.last = timestamp;
    }
    (player as any).__movement = memory;
  },
};
