/** @type {import("jest").Config} */
const eraJestBase = require("../../jest.base.cjs");

module.exports = {
  ...eraJestBase,
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.spec.ts"],
  transform: {
    "^.+\\.tsx?$": ["ts-jest", { tsconfig: { module: "commonjs" } }],
  },
};
