import { readFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import { config } from '../config.js';
import { HttpError } from '../http.js';
import { ClassRoom, School, User } from '../models.js';

/** The school list of the DNH ICT portal. Only ever reads, and only these few fields. */
async function fromPortal(uri, dbName) {
  let connection;
  try {
    connection = await mongoose.createConnection(uri, { ...(dbName && { dbName }), serverSelectionTimeoutMS: 15000, autoCreate: false, autoIndex: false }).asPromise();
    const rows = await connection.collection('schools')
      .find({ isActive: { $ne: false } }, { projection: { name: 1, udiseCode: 1, block: 1, district: 1 } })
      .toArray();
    return rows
      .filter((r) => typeof r.name === 'string' && r.name.trim())
      .map((r) => ({ code: r.udiseCode || `portal-${r._id}`, name: r.name.trim(), block: r.block ?? '', district: r.district ?? '' }));
  } catch (error) {
    // The full error can contain the database address, so only its type is logged.
    console.error('School portal could not be read:', error.name, error.code ?? '');
    throw new HttpError(502, 'portal_unreachable', 'The school portal could not be read. The current list is unchanged.');
  } finally {
    await connection?.close();
  }
}

async function fetchSchools(builtIn) {
  if (!builtIn && config.portalMongoUri) return { source: 'portal', rows: await fromPortal(config.portalMongoUri, config.portalDbName) };
  // Government schools with computer labs, copied from the portal's code. Names only: it has no UDISE codes.
  return { source: 'list', rows: JSON.parse(await readFile(new URL('./dnh-list.json', import.meta.url), 'utf8')) };
}

/** Add new schools and refresh known ones, matched by code. Real schools are never deleted. */
export async function syncSchools({ builtIn = false } = {}) {
  const { source, rows } = await fetchSchools(builtIn);
  if (rows.length) {
    if (source === 'portal') {
      // A school already in use from the built-in list becomes the portal's school, so its classes stay with it.
      const known = new Set(await School.distinct('code'));
      for (const { code, name } of rows.filter((r) => !known.has(r.code))) {
        await School.updateOne({ source: 'list', name }, { $set: { code, source } });
      }
    }
    await School.bulkWrite(rows.map(({ code, name, block = '', district = '' }) => ({
      updateOne: { filter: { code }, update: { $set: { name, block, district, source } }, upsert: true },
    })));
    if (source === 'portal') {
      // Once the portal's list is here, unused schools of the built-in list can go.
      const used = [...await ClassRoom.distinct('school'), ...await User.distinct('school')].filter(Boolean);
      await School.deleteMany({ source: 'list', _id: { $nin: used } });
    }
  }
  return { source, count: rows.length };
}
