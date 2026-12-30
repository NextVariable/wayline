// Load the private deployment environment at runtime only.
process.env.WAYLINE_HOSTED = "1";
process.env.NODE_ENV = "production";
await import("../server/index.mjs");
