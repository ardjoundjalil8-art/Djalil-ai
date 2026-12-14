import app from '../server.ts';

// Route all /api/* requests through the existing Express application.
// The Vite frontend remains served as static output from /dist.
export default app;
