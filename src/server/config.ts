export interface ServerConfig {
  nodeEnv: string;
  isProd: boolean;
  port: number;
  trustProxy: boolean;
  cvrApiBaseUrl: string;
  cvrAppKey: string;
  appOrigins: string[];
  semesterResultsPath: string;
}

export function loadConfig(): ServerConfig {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';
  const rawBaseUrl = (process.env.CVR_API_BASE_URL || 'https://communicator.cvr.ac.in').replace(/\/+$/, '');
  const semesterResultsPath = (
    process.env.SEMESTER_RESULTS_PATH || '/api/v1/students/{roll}/results/semester'
  ).trim();

  const appOrigins = (process.env.APP_ORIGIN || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const port = Number.parseInt(process.env.PORT || '3000', 10);

  return {
    nodeEnv,
    isProd,
    port: Number.isFinite(port) && port > 0 ? port : 3000,
    trustProxy: process.env.TRUST_PROXY === 'true' || process.env.TRUST_PROXY === '1',
    cvrApiBaseUrl: rawBaseUrl,
    cvrAppKey: (process.env.CVR_APP_KEY || '').trim(),
    appOrigins,
    semesterResultsPath: semesterResultsPath.startsWith('/') ? semesterResultsPath : `/${semesterResultsPath}`,
  };
}
