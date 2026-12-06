/** @type {import('jest').Config} */
const eraJestBase = require("../../../jest.base.cjs");

module.exports = {
  ...eraJestBase,
  rootDir: ".",
  testEnvironment: "node",
  testRegex: ".*\\.(spec|test)\\.ts$",
  moduleFileExtensions: ["ts", "js", "json"],
  transform: {
    "^.+\\.ts$": [
      "ts-jest",
      {
        tsconfig: "tsconfig.test.json",
        diagnostics: false,
      },
    ],
  },
};
