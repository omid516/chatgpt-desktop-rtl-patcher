'use strict';

const asar = require('@electron/asar');

function extract(archive, destination) {
  asar.extractAll(archive, destination);
}

async function pack(source, archive) {
  await asar.createPackage(source, archive);
}

function list(archive) {
  return asar.listPackage(archive);
}

module.exports = { extract, pack, list };
