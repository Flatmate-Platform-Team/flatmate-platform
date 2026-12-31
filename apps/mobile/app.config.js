// Only public project metadata belongs in the client config.
module.exports = ({ config }, env = process.env) => {
  const projectId = env.FLATTIK_EXPO_PROJECT_ID?.trim() || config.extra?.eas?.projectId;
  const owner = env.FLATTIK_EXPO_OWNER?.trim() || config.owner;
  const googleServicesFile = env.GOOGLE_SERVICES_JSON?.trim() || config.android?.googleServicesFile;
  const profile = env.EAS_BUILD_PROFILE;
  const release = profile === "preview" || profile === "production" || env.EAS_BUILD === "true";
  if (
    projectId &&
    (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(projectId) ||
      /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(projectId))
  )
    throw Error("Invalid Expo project UUID.");
  if (release) {
    if (!projectId || !owner)
      throw Error("Link the Expo project and set its owner before building.");
    let url;
    try {
      url = new URL(env.EXPO_PUBLIC_API_URL);
    } catch {}
    if (
      !url ||
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      /^(localhost|127\..*|\[::1\])$/.test(url.hostname)
    )
      throw Error("Set a public HTTPS EXPO_PUBLIC_API_URL for mobile builds.");
    if (env.EAS_BUILD_PLATFORM === "android" && !googleServicesFile)
      throw Error("Configure GOOGLE_SERVICES_JSON for Android notifications.");
  }
  return {
    ...config,
    ...(owner ? { owner } : {}),
    android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) },
    extra: {
      ...config.extra,
      localAlertTest: profile === "preview",
      ...(projectId ? { eas: { ...config.extra?.eas, projectId } } : {}),
    },
  };
};
