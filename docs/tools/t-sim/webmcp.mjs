import { registerWebMCP, schema } from '../shared/webmcp.mjs';

const nonNegative = { type: 'number', minimum: 0 };

export function registerActions({ computeFees, breakEvenMove, feePresets }) {
  registerWebMCP({
    name: 't_sim_calculate_fees',
    description: 'Calculate simulated A-share stock or ETF order fees in CNY and the same-price round-trip break-even move as a percentage, using a T-Sim fee preset. No order is placed.',
    inputSchema: schema({
      side: { type: 'string', enum: ['buy', 'sell'] },
      price: { type: 'number', minimum: 0.0001, maximum: 1_000_000 },
      shares: { type: 'integer', minimum: 1, maximum: 100_000_000 },
      kind: { type: 'string', enum: ['stock', 'etf'] },
      preset: { type: 'string', enum: ['user', 'lowCommission', 'zeroFee'] },
    }, ['side', 'price', 'shares', 'kind']),
    outputSchema: schema({ amount: nonNegative, commission: nonNegative, stampDuty: nonNegative, transferFee: nonNegative, total: nonNegative, breakEvenPercent: nonNegative }),
    execute({ side, price, shares, kind, preset = 'user' }) {
      const instrument = { kind };
      const config = feePresets[preset].config;
      return { ...computeFees(side, price, shares, instrument, config), breakEvenPercent: breakEvenMove(price, shares, instrument, config) };
    },
  });
}
