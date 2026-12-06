/** @type {import("jest").Config} */
const eraJestBase = require("../jest.base.cjs");

module.exports = {
  ...eraJestBase,
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.spec.ts"],
  modulePathIgnorePatterns: ["<rootDir>/.next/"],
  moduleNameMapper: {
    "^@/lib/production-calendar$": "<rootDir>/__tests__/mocks/production-calendar.ts",
    "^@/(.*)$": "<rootDir>/src/$1",
    "^@era/clinic-domain$": "<rootDir>/../packages/clinic-domain/src/index.ts",
    "^@era/satellite-kit$": "<rootDir>/__tests__/mocks/satellite-kit.ts",
    "^@era/satellite-kit/integration/person-identity.client$":
      "<rootDir>/../packages/satellite-kit/src/integration/person-identity.client.ts",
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
          jsx: "react-jsx",
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          useDefineForClassFields: false,
        },
      },
    ],
  },
};
