const apiUrl = process.env.API_URL ?? 'http://localhost:3000/api/v1';

async function healthCheck() {
  for (const path of ['/health', '/health/database']) {
    const response = await fetch(`${apiUrl}${path}`);
    if (!response.ok) throw new Error(`${path} respondeu ${response.status}.`);
  }
  console.log(JSON.stringify({ status: 'ok', apiUrl }));
}

healthCheck().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Health check falhou.');
  process.exit(1);
});
