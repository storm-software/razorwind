import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootDir = fileURLToPath(new URL(".", import.meta.url));
const coreSrc = resolve(rootDir, "../core/src");

export default defineConfig(() => ({
  root: rootDir,
  cacheDir: "../../node_modules/.vite/packages/preset",
  resolve: {
    alias: {
      "@razorwind/core/plugin": resolve(coreSrc, "plugin.ts"),
      "@razorwind/core/schema": resolve(coreSrc, "schema/index.ts"),
      "@razorwind/core/lib/fonts": resolve(coreSrc, "lib/fonts/index.ts"),
      "@razorwind/core/lib/tokens": resolve(coreSrc, "lib/tokens/index.ts"),
      "@razorwind/core/utils": resolve(coreSrc, "utils/index.ts"),
      "@razorwind/cursor-rules": resolve(
        rootDir,
        "../cursor-rules/src/index.ts"
      ),
      "@razorwind/core": resolve(coreSrc, "plugin.ts")
    }
  },
  test: {
    name: "preset",
    watch: false,
    globals: true,
    environment: "node",
    include: ["tests/**/*.test.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"],
    reporters: ["default"],
    coverage: {
      reportsDirectory: "../../coverage/packages/preset",
      provider: "v8" as const
    }
  }
}));
