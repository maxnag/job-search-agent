import path from 'node:path';

const FILE_NAME_PART = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const FREE_FILE_NAME = /^[._[(@]/;

const DTO_FILE = /\.d-t-o\.[cm]?tsx?$/;

const TICKET = /\b(?!(?:ADR|AES|BCP|CVE|ES|GPT|HMAC|HTTP|ISO|MD|RFC|RS|SHA|TLS|UTF|WCAG)-)[A-Z]{2,5}-\d+\b/;

const COUNTED = {
  ClassDeclaration: 'class',
  TSInterfaceDeclaration: 'interface',
  TSTypeAliasDeclaration: 'type',
  TSEnumDeclaration: 'enum'
};

const FORBIDDEN_CODE = String.fromCodePoint(0x72, 0x75);

const FORBIDDEN_LOCALE = new RegExp(`^${FORBIDDEN_CODE}$|(?:^|[^a-z])${FORBIDDEN_CODE}[-_]${FORBIDDEN_CODE}(?:[^a-z]|$)`, 'i');

/**
 * @param {import('estree').Program} program
 *
 * @returns {{ node: object, kind: string, name: string }[]} classes, interfaces, types and enums the file exports
 */
function listExported(program) {
  const declared = new Map(program.body.filter(node => COUNTED[node.type] && node.id).map(node => [node.id.name, node]));

  const nodes = program.body.flatMap(node => {
    if (node.type === 'ExportDefaultDeclaration' || (node.type === 'ExportNamedDeclaration' && node.declaration)) {
      return [node.declaration.type === 'Identifier' ? declared.get(node.declaration.name) : node.declaration];
    }

    if (node.type === 'ExportNamedDeclaration' && !node.source) {
      return node.specifiers.map(({ local }) => declared.get(local.name));
    }

    return [];
  });

  return nodes.filter(node => node && COUNTED[node.type]).map(node => ({ node, kind: COUNTED[node.type], name: node.id?.name ?? '' }));
}

/**
 * @param {string} description
 * @param {Record<string, string>} messages
 * @param {(context: import('eslint').Rule.RuleContext) => import('eslint').Rule.RuleListener} create
 *
 * @returns {import('eslint').Rule.RuleModule}
 */
function rule(description, messages, create) {
  return { meta: { type: 'problem', docs: { description }, schema: [], messages }, create };
}

const onlyJSDoc = rule('JSDoc is the only comment', { comment: 'Only JSDoc comments are allowed.' }, context => ({
  Program() {
    for (const comment of context.sourceCode.getAllComments()) {
      const isJSDoc = comment.type === 'Block' && comment.value.startsWith('*');

      if (!isJSDoc && comment.type !== 'Shebang') {
        context.report({ loc: comment.loc, messageId: 'comment' });
      }
    }
  }
}));

const noTicket = rule('Comments carry no ticket ids', { ticket: 'A comment must not name the ticket {{id}}.' }, context => ({
  Program() {
    for (const comment of context.sourceCode.getAllComments()) {
      const [id] = comment.value.match(TICKET) ?? [];

      if (id) {
        context.report({ loc: comment.loc, messageId: 'ticket', data: { id } });
      }
    }
  }
}));

const oneExport = rule(
  'A file exports one class, interface, type or enum',
  { many: 'A file exports at most one class, interface, type or enum: {{names}}.' },
  context => ({
    Program(program) {
      const exported = listExported(program);
      const isInterfaces = exported.every(({ kind }) => kind === 'interface');
      const isDTOs = exported.every(({ kind, name }) => kind === 'class' && name.endsWith('DTO'));

      if (exported.length > 1 && !isInterfaces && !isDTOs) {
        const names = exported.map(({ name }) => name).join(', ');

        context.report({ node: exported[1].node, messageId: 'many', data: { names } });
      }
    }
  })
);

const oneEnum = rule('A file holds one enum', { many: 'One enum per file.' }, context => ({
  Program(program) {
    const enums = program.body.map(node => node.declaration ?? node).filter(node => node.type === 'TSEnumDeclaration');

    for (const node of enums.slice(1)) {
      context.report({ node, messageId: 'many' });
    }
  }
}));

const fileName = rule('File names are kebab-case', { name: 'The file name "{{name}}" is not kebab-case.' }, context => ({
  Program(program) {
    const name = path.basename(context.filename);

    if (!FREE_FILE_NAME.test(name) && !name.split('.').every(part => FILE_NAME_PART.test(part))) {
      context.report({ node: program, loc: { line: 1, column: 0 }, messageId: 'name', data: { name } });
    }
  }
}));

const dtoName = rule('Data transfer objects end with DTO', { name: '"{{name}}" must end with DTO.' }, context => ({
  Program(program) {
    const isDTOFile = DTO_FILE.test(context.filename);

    for (const { node, kind, name } of listExported(program)) {
      const isWrong = name.endsWith('Dto') || (isDTOFile && kind === 'class' && !name.endsWith('DTO'));

      if (isWrong) {
        context.report({ node, messageId: 'name', data: { name } });
      }
    }
  }
}));

const noForbiddenLocale = rule('The forbidden locale is never used', { locale: 'This locale is forbidden.' }, context => {
  /**
   * @param {object} node
   * @param {unknown} text
   */
  function check(node, text) {
    if (typeof text === 'string' && FORBIDDEN_LOCALE.test(text)) {
      context.report({ node, messageId: 'locale' });
    }
  }

  return {
    Literal: node => check(node, node.value),
    TemplateElement: node => check(node, node.value.cooked),
    JSXText: node => check(node, node.value),
    Program() {
      for (const comment of context.sourceCode.getAllComments()) {
        if (FORBIDDEN_LOCALE.test(comment.value)) {
          context.report({ loc: comment.loc, messageId: 'locale' });
        }
      }
    }
  };
});

/** Rules of the shared instructions that no published plugin checks */
export default {
  meta: { name: 'core' },
  rules: {
    'dto-name': dtoName,
    'file-name': fileName,
    'no-forbidden-locale': noForbiddenLocale,
    'no-ticket': noTicket,
    'one-enum': oneEnum,
    'one-export': oneExport,
    'only-jsdoc': onlyJSDoc
  }
};
