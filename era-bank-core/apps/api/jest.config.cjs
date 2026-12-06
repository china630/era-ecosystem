/** @type {import("jest").Config} */
const eraJestBase = require("../../../jest.base.cjs");

module.exports = {
  ...eraJestBase,
  testEnvironment: "node",
  rootDir: ".",
  testMatch: ["**/__tests__/**/*.spec.ts"],
  moduleNameMapper: {
    "^@era/satellite-kit/tenancy$":
      "<rootDir>/../../../packages/satellite-kit/src/tenancy/satellite-tenant-extension.ts",
    "^@era/satellite-kit/tenancy/boot$":
      "<rootDir>/../../../packages/satellite-kit/src/tenancy/organization-bind-core.ts",
    "^@era/satellite-kit/time$":
      "<rootDir>/../../../packages/satellite-kit/src/time/baku.ts",
    "^@era/satellite-kit$":
      "<rootDir>/../../../packages/satellite-kit/src/index.ts",
  },
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          module: "commonjs",
          moduleResolution: "node",
          esModuleInterop: true,
        },
        diagnostics: false,
      },
    ],
  },
};
