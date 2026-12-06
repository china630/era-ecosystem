/** @type {import('jest').Config} */
const eraJestBase = require("../../jest.base.cjs");

module.exports = {
  ...eraJestBase,
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/src"],
  testMatch: ["**/*.spec.ts"],
};
