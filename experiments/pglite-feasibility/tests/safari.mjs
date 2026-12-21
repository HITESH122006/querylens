// Disposable WebDriver probe only. Never enable Remote Automation or alter settings.
import { preview } from "vite";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
});
const port = 51987;
const driver = spawn("safaridriver", ["-p", String(port)]);
let session;
async function command(path, body) {
  const response = await fetch("http://127.0.0.1:" + port + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(25000),
  });
  const { value } = await response.json();
  if (value?.error) throw Error(value.message);
  return value;
}
try {
  await delay(1000);
  if (driver.exitCode !== null) throw Error("Driver failed to start");
  console.log("Starting WebDriver session");
  const result = await command("/session", {
    capabilities: { alwaysMatch: { browserName: "Safari" } },
  });
  session = "/session/" + result.sessionId;
  console.log(result.capabilities.browserVersion);
  await command(session + "/url", { url: "http://127.0.0.1:4173/" });
  for (const req of [
    { op: "init", scale: "representative" },
    { op: "query", sql: "SELECT id FROM orders LIMIT 5" },
  ]) {
    console.log(
      await command(session + "/execute/async", {
        script:
          "const done=arguments[1]; window.lab.run(arguments[0]).then(done,e=>done(String(e)))",
        args: [req],
      }),
    );
  }
} catch (error) {
  console.error(String(error));
  process.exitCode = 1;
} finally {
  if (session)
    await fetch("http://127.0.0.1:" + port + session, { method: "DELETE" });
  driver.kill();
  await server.close();
}
