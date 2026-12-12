// Configuration Metro (Expo).
// MODE DÉMO : avec EXPO_PUBLIC_DEMO=1, tout import d'un service `@/services/<nom>` (ou un import
// relatif `./<nom>` depuis src/services/) est redirigé vers `src/services/demo/<nom>.ts` s'il
// existe. Les écrans et les vrais services restent inchangés ; le SDK Firebase n'est jamais chargé.
const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

if (process.env.EXPO_PUBLIC_DEMO === '1') {
  const servicesDir = path.join(__dirname, 'src', 'services');
  const demoDir = path.join(servicesDir, 'demo');
  const EXTS = ['.ts', '.tsx', '.js'];

  /** Fichier démo correspondant au module, ou null. */
  const demoTarget = (context, moduleName) => {
    let abs = null;
    if (moduleName.startsWith('@/services/')) {
      abs = path.join(servicesDir, moduleName.slice('@/services/'.length));
    } else if (moduleName.startsWith('.') && context.originModulePath) {
      abs = path.resolve(path.dirname(context.originModulePath), moduleName);
    }
    if (!abs) return null;
    // Les fichiers démo eux-mêmes ne sont jamais redirigés (imports ./store, ./seed…).
    if (path.dirname(context.originModulePath || '') === demoDir) return null;
    const noExt = abs.replace(/\.(tsx?|js)$/, '');
    if (path.dirname(noExt) !== servicesDir) return null;
    const base = path.basename(noExt);
    for (const ext of EXTS) {
      const candidate = path.join(demoDir, base + ext);
      if (fs.existsSync(candidate)) return candidate;
    }
    return null;
  };

  const upstream = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    const target = demoTarget(context, moduleName);
    if (target) return { type: 'sourceFile', filePath: target };
    return (upstream ?? context.resolveRequest)(context, moduleName, platform);
  };
}

module.exports = config;
