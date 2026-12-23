// For the demo and the tests. Newer MongoDB versions do not start on macOS 13.
export const TEST_MONGODB = process.env.MONGOMS_VERSION || '7.0.14';
