const fs = require('fs');
const path = require('path');

const modulesDir = 'src/modules';
const dirs = fs.readdirSync(modulesDir);
for (const dir of dirs) {
  const routesPath = path.join(modulesDir, dir, 'infra', 'http', 'routes.ts');
  if (fs.existsSync(routesPath)) {
    let content = fs.readFileSync(routesPath, 'utf8');
    // Fix ensureAuthenticated import missing .js
    content = content.replace(
      /from \"(\.\.\/){4}shared\/infra\/http\/middlewares\/ensureAuthenticated\"/g,
      'from "../../../../shared/infra/http/middlewares/ensureAuthenticated.js"'
    );
    fs.writeFileSync(routesPath, content);
    console.log('Fixed:', routesPath);
  }
}
