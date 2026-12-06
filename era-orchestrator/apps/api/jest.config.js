/** @type {import("jest").Config} */
const eraJestBase = require("../../../jest.base.cjs");

module.exports = {
  ...eraJestBase,
  moduleFileExtensions: ["js", "json", "ts"],
  rootDir: "src",
  testRegex: ".*\\.spec\\.ts$",
  transform: {
    "^.+\\.(t|j)s$": [
      "ts-jest",
      {
        // Avoid whole-program typecheck failures in unrelated modules blocking unit specs.
        isolatedModules: true,
      },
    ],
  },
  testEnvironment: "node",
  moduleNameMapper: {
    "^@era/satellite-kit/auth/client-ip$":
      "<rootDir>/../../../../packages/satellite-kit/src/auth/client-ip.ts",
    "^@era/satellite-kit/auth/limiter$":
      "<rootDir>/../../../../packages/satellite-kit/src/auth/limiter/index.ts",
    "^@era/satellite-kit/integration/person-name$":
      "<rootDir>/../../../../packages/satellite-kit/src/integration/person-name.ts",
    "^@era/satellite-kit$":
      "<rootDir>/../../../../packages/satellite-kit/dist/auth/staff-pin.js",
    "^@era/satellite-kit/auth/staff-pin$":
      "<rootDir>/../../../../packages/satellite-kit/dist/auth/staff-pin.js",
  },
};
