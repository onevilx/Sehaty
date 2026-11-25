import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import {
  circleMutationPaths,
  mutationNotifications,
} from './mutation-notifications.interceptor';

// Session/OTP challenges are not domain CRUD. Notification acknowledgements must
// not create another notification. Actual 2FA changes ARE in the coverage map.
const acknowledgements = new Set([
  'POST /auth/login',
  'POST /auth/logout',
  'POST /auth/refresh',
  'POST /auth/2fa/login/verify',
  'POST /auth/2fa/enable',
  'POST /auth/2fa/disable',
  'POST /notifications/:id/read',
  'POST /notifications/read-all',
]);

describe('Application mutation coverage', () => {
  it('requires an explicit notification policy for every registered HTTP mutation', () => {
    const sourceRoot = join(__dirname, '..');
    const uncovered: string[] = [];
    for (const file of readdirSync(sourceRoot, {
      recursive: true,
    }) as string[]) {
      if (!file.endsWith('.controller.ts')) continue;
      const source = ts.createSourceFile(
        file,
        readFileSync(join(sourceRoot, file), 'utf8'),
        ts.ScriptTarget.Latest,
        true,
      );
      const decorators = (node: ts.Node) =>
        ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : [];
      const call = (decorator: ts.Decorator) =>
        ts.isCallExpression(decorator.expression) ? decorator.expression : null;
      const name = (value: ts.CallExpression | null) =>
        value && ts.isIdentifier(value.expression) ? value.expression.text : '';
      const argument = (value: ts.CallExpression) =>
        value.arguments[0] && ts.isStringLiteral(value.arguments[0])
          ? value.arguments[0].text
          : '';
      for (const node of source.statements) {
        if (!ts.isClassDeclaration(node)) continue;
        const controller = decorators(node)
          .map(call)
          .find((value) => name(value) === 'Controller');
        if (!controller) continue;
        for (const member of node.members) {
          for (const decorator of decorators(member)) {
            const route = call(decorator);
            const method = name(route).toUpperCase();
            if (!route || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(method))
              continue;
            const path =
              '/' +
              [argument(controller), argument(route)].filter(Boolean).join('/');
            const key = `${method} ${path}`;
            if (
              !(key in mutationNotifications) &&
              !acknowledgements.has(key) &&
              !circleMutationPaths.has(path)
            )
              uncovered.push(key);
          }
        }
      }
    }
    expect(uncovered).toEqual([]);
  });
});
