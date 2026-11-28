import type { GameModule } from "./types.js";

// MediaPipe Pose landmark indices:
// left shoulder 11, right shoulder 12, left wrist 15, right wrist 16.
export const punchUpGame: GameModule = {
  id: "punch-up",
  title: "Punch Up",
  onPose({ player, addScore }, landmarks, timestamp) {
    const leftShoulder = landmarks[11];
    const rightShoulder = landmarks[12];
    const leftWrist = landmarks[15];
    const rightWrist = landmarks[16];

    if (!leftShoulder || !rightShoulder || !leftWrist || !rightWrist) return;

    const shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
    const wristRaised =
      leftWrist.y < shoulderY - 0.13 ||
      rightWrist.y < shoulderY - 0.13;

    const memory = (player as any).__punchUp ?? { raised: false, last: 0 };
    if (wristRaised && !memory.raised && timestamp - memory.last > 350) {
      addScore(10, "target-hit");
      memory.last = timestamp;
    }
    memory.raised = wristRaised;
    (player as any).__punchUp = memory;
  },
};
