/** @type {import('jest').Config} */
const eraJestBase = require("../../../jest.base.cjs");

module.exports = {
  ...eraJestBase,
  moduleFileExtensions: ["js", "json", "ts"],
  rootDir: ".",
  testRegex: ".*\\.(spec|e2e-spec)\\.ts$",
  transform: {
    "^.+\\.(t|j)s$": "ts-jest",
  },
  testEnvironment: "node",
  roots: ["<rootDir>/src", "<rootDir>/test", "<rootDir>/__tests__"],
  // jose ships ESM-only; kit barrel pulls it — map kit to a CJS stand-in for unit tests.
  moduleNameMapper: {
    "^@era/satellite-kit/auth/client-ip$":
      "<rootDir>/../../../packages/satellite-kit/src/auth/client-ip.ts",
    "^@era/satellite-kit/time$":
      "<rootDir>/../../../packages/satellite-kit/dist/time/baku.js",
    "^@era/satellite-kit$": "<rootDir>/test/helpers/mock-era-satellite-kit.cjs",
  },
};
