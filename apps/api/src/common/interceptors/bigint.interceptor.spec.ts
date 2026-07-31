import { serializeBigInts } from './bigint.interceptor';

describe('serializeBigInts', () => {
  it('serializa valores monetários aninhados sem usar ponto flutuante no banco', () => {
    expect(serializeBigInts({ amountCents: 12599n, nested: [150050n] })).toEqual({
      amountCents: 12599,
      nested: [150050],
    });
  });
});
