// Downloads the demo's MongoDB during the build, so the demo starts fast on a server.
import { MongoBinary } from 'mongodb-memory-server-core';
import { TEST_MONGODB } from './mongodb-version.js';

console.log(await MongoBinary.getPath({ version: TEST_MONGODB }));
