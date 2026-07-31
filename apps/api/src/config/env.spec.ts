describe('loadConfig', () => {
  const original = process.env;

  afterEach(() => {
    process.env = original;
    jest.resetModules();
  });

  it('aplica padrões seguros para desenvolvimento', async () => {
    process.env = { ...original, NODE_ENV: 'development' };
    const { loadConfig } = await import('./env');
    expect(loadConfig()).toMatchObject({ port: 3000, frontendUrl: 'http://localhost:5173' });
  });

  it('interrompe a inicialização de produção sem segredos', async () => {
    process.env = { NODE_ENV: 'production' };
    await expect(import('./env')).rejects.toThrow('Variáveis obrigatórias ausentes');
  });
});
