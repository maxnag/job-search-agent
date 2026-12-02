const MAX_PARAMS = 5;

/** `max-params` cannot leave constructors out, so the limit is written as selectors. */
export const tooManyParams = [
  'FunctionDeclaration',
  'ArrowFunctionExpression',
  'TSDeclareFunction',
  'TSMethodSignature',
  'MethodDefinition[kind!="constructor"] > FunctionExpression',
  'MethodDefinition[kind!="constructor"] > TSEmptyBodyFunctionExpression',
  'TSAbstractMethodDefinition[kind!="constructor"] > TSEmptyBodyFunctionExpression'
].map(node => ({
  selector: `${node}[params.length>${MAX_PARAMS}]`,
  message: `More than ${MAX_PARAMS} parameters: pass a single readonly params object.`
}));

export const numberCast = {
  selector: 'CallExpression[callee.name="Number"]',
  message: 'Cast with unary plus: +value.'
};
