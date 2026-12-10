import { registerWebMCP, schema } from '../shared/webmcp.mjs';

export function registerActions({ evaluateExpression }) {
  registerWebMCP({
    name: 'calcflow_evaluate_expression',
    description: 'Evaluate a short, standalone arithmetic expression with CalcFlow. Use ASCII numbers, scientific notation, parentheses and +, -, *, /, %, ^. No variables or function calls.',
    inputSchema: schema({ expression: { type: 'string', minLength: 1, maxLength: 128, pattern: '^(?=.*[0-9])[0-9eE+*/%^(). -]+$' } }),
    outputSchema: schema({ value: { type: 'number' } }),
    async execute({ expression }) {
      const value = await evaluateExpression(expression);
      if (!Number.isFinite(value)) throw new RangeError('The expression must have a finite numeric result.');
      return { value };
    },
  });
}
