import type { GameModule } from "./types.js";
import { punchUpGame } from "./punchUp.js";
import { reactionGame } from "./reaction.js";
import { movementChallengeGame } from "./movementChallenge.js";

const games: Record<string, GameModule> = {
  [punchUpGame.id]: punchUpGame,
  [reactionGame.id]: reactionGame,
  [movementChallengeGame.id]: movementChallengeGame,
};

export function getGame(gameId: string): GameModule | undefined {
  return games[gameId];
}

export function listGames() {
  return Object.values(games).map(({ id, title }) => ({ id, title }));
}
