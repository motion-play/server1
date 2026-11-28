import type { GameModule } from "./types.js";

export const reactionGame: GameModule = {
  id: "reaction",
  title: "Reaction Challenge",
  onPose({ player, addScore }, landmarks, timestamp) {
    const ls = landmarks[11];
    const rs = landmarks[12];
    const lw = landmarks[15];
    const rw = landmarks[16];
    if (!ls || !rs || !lw || !rw) return;

    const shoulders = (ls.y + rs.y) / 2;
    const bothHandsUp = lw.y < shoulders - 0.16 && rw.y < shoulders - 0.16;
    const memory = (player as any).__reaction ?? { raised: false, last: 0 };

    if (bothHandsUp && !memory.raised && timestamp - memory.last > 700) {
      addScore(1, "reaction");
      memory.last = timestamp;
    }
    memory.raised = bothHandsUp;
    (player as any).__reaction = memory;
  },
};
