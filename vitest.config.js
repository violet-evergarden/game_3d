import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.js'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      reporter: ['text'],
      include: [
        'src/game/saveData.js',
        'src/game/Progression.js',
        'src/game/Achievements.js',
        'src/game/BikeTypes.js',
        'src/game/Economy.js',
        'src/game/Collectibles.js',
        'src/game/RaceManager.js',
      ],
    },
  },
});
