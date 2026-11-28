export type PoseLandmark = {
  x: number;
  y: number;
  z: number;
  visibility: number;
};

export type GamePlayer = {
  sessionId: string;
  name: string;
  ready: boolean;
  score: number;
  connected: boolean;
};

export type GameContext = {
  player: GamePlayer;
  previousLandmarks?: PoseLandmark[];
  addScore: (points: number, reason: string) => void;
};

export interface GameModule {
  id: string;
  title: string;
  onStart?: () => void;
  onPose: (
    context: GameContext,
    landmarks: PoseLandmark[],
    timestamp: number
  ) => void;
}
