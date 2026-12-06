/** @type {import("jest").Config} */
const eraJestBase = require("../jest.base.cjs");

module.exports = {
  ...eraJestBase,
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.spec.ts"],
  modulePathIgnorePatterns: ["<rootDir>/.next/"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
    "^@era/satellite-kit/nest$": "<rootDir>/__tests__/mocks/satellite-kit-nest.ts",
    "^@era/satellite-kit/integration/hotel-revenue-route$":
      "<rootDir>/../packages/satellite-kit/src/integration/hotel-revenue-route.ts",
    "^@era/satellite-kit/integration/folio-charge-ref$":
      "<rootDir>/../packages/satellite-kit/src/integration/folio-charge-ref.ts",
  },
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          module: "commonjs",
          moduleResolution: "node",
          esModuleInterop: true,
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          jsx: "react-jsx",
        },
      },
    ],
  },
};
