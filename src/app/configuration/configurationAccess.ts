let accessToken: string | null = null;
export const getConfigurationAccess = () => accessToken;
export const setConfigurationAccess = (token: string | null) => { accessToken = token; };
