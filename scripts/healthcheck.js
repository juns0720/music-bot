try {
  const port = Number(process.env.HEALTH_PORT || 8080);
  const response = await fetch(`http://127.0.0.1:${port}/ready`, { signal: AbortSignal.timeout(4000) });
  process.exitCode = response.ok ? 0 : 1;
} catch { process.exitCode = 1; }
