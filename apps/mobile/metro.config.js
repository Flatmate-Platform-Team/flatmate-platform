const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");

const config = getDefaultConfig(__dirname);
const defaultResolve = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, name, platform) => {
  // The workspace also contains web React. Native packages must share the
  // versions installed for this app, including imports from hoisted packages.
  if (
    (platform === "ios" || platform === "android") &&
    (name === "react" ||
      name.startsWith("react/") ||
      name === "react-native" ||
      name.startsWith("react-native/"))
  ) {
    return context.resolveRequest(
      { ...context, originModulePath: path.join(__dirname, "package.json") },
      name,
      platform,
    );
  }
  return defaultResolve
    ? defaultResolve(context, name, platform)
    : context.resolveRequest(context, name, platform);
};

module.exports = config;
