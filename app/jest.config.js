/** Tests unitaires de la logique pure (src/lib) — ts-jest, environnement Node. */
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src/lib'],
  testMatch: ['**/*.test.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: {
          rootDir: '.',
          module: 'commonjs',
          moduleResolution: 'node10',
          esModuleInterop: true,
          strict: true,
          target: 'ES2022',
          isolatedModules: true,
          ignoreDeprecations: '6.0',
          types: ['jest', 'node'],
        },
      },
    ],
  },
};
