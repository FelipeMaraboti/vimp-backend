const fs = require('fs');

const files = [
  'users',
  'gyms',
  'plans',
  'students',
  'memberships',
  'turnstiles'
].map(m => `src/modules/${m}/infra/http/routes.ts`);

files.forEach(f => {
  let c = fs.readFileSync(f, 'utf8');
  if (!c.includes('ensureAuthenticated')) {
    c = `import { ensureAuthenticated } from "../../../../shared/infra/http/middlewares/ensureAuthenticated";\n` + c;
    c = c.replace(/export async function \w+\(.*\) \{/, match => {
        return `${match}\n  app.addHook("onRequest", ensureAuthenticated);\n`;
    });
    fs.writeFileSync(f, c);
    console.log('Patched ' + f);
  }
});
