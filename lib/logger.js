'use strict';

const chalk = require('chalk');

module.exports = {
  info: (message) => console.log(chalk.cyan('ℹ'), message),
  ok: (message) => console.log(chalk.green('✓'), message),
  warn: (message) => console.warn(chalk.yellow('⚠'), message),
  error: (message) => console.error(chalk.red('✗'), message),
  field: (label, value) => console.log(`  ${chalk.dim(label + ':')} ${value}`)
};
